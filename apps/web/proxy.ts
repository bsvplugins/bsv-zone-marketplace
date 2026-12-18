import { NextResponse, type NextRequest } from 'next/server'
import { existsSync, statSync } from 'node:fs'
import { join, normalize } from 'node:path'
import { listingExists, listingKind, seriesExists } from '@/lib/exists'
import { categoryBySlug, sectionBySlug } from '@/lib/sections'

/** First path segments that have their own routes (everything else at the top level is a section or nothing). */
const ROUTES = new Set(['admin', 'book', 'certificate', 'child-safety', 'connect', 'creator', 'embed', 'guide', 'legal', 'library', 'moderation', 'operators', 'p', 'presales', 'privacy', 'publish', 'report', 'saved', 'search', 'series', 'share-target', 'site', 'start', 'studio', 'support', 'terms', 'transparency', 'vault', 'verify', 'wallet', 'watch', 'pwa-icon', 'pwa-splash'])

/** File types this site never serves; requests for them come from vulnerability scanners. */
const PROBE = /\.(php\d?|aspx?|jsp|cgi|env|sql|bak|ini|ya?ml|log|sh)$/i

/** File-like addresses the app itself answers (not files in public/). */
const GENERATED = new Set(['robots.txt', 'sitemap.xml', 'manifest.json', 'favicon.ico'])
const PUBLIC_DIR = join(process.cwd(), 'public')
const fileChecks = new Map<string, boolean>()

/**
 * True when the address looks like a file (it has an extension) and no such
 * file is served. Without this, a missing file falls through to the not-found
 * page after the 200 status has gone out, which search engines read as a soft 404.
 */
function missingFile (parts: string[]): boolean {
  const last = parts[parts.length - 1]
  if (parts.length === 1 && GENERATED.has(last)) return false
  const rel = normalize(parts.join('/'))
  if (rel.startsWith('..')) return true
  let hit = fileChecks.get(rel)
  if (hit === undefined) {
    try { const p = join(PUBLIC_DIR, rel); hit = existsSync(p) && statSync(p).isFile() } catch { hit = false }
    if (fileChecks.size > 2000) fileChecks.clear()
    fileChecks.set(rel, hit)
  }
  return !hit
}

/**
 * True when no page can exist at this path. Pages stream, so by the time a
 * route calls notFound() the 200 status has already gone out; deciding here
 * lets unknown addresses answer with a real 404.
 */
function unknownPath (pathname: string): boolean {
  const parts = pathname.split('/').filter(Boolean)
  // Dot-folders and server-script names are only ever asked for by scanners: answer them with a real 404, not a page.
  if (parts.length > 0 && ((parts[0].startsWith('.') && parts[0] !== '.well-known') || PROBE.test(parts[parts.length - 1]))) return true
  // Files (anything with an extension) and framework paths are served, or 404, on their own.
  if (parts.length === 0 || ROUTES.has(parts[0]) || parts[0].startsWith('_next') || parts[0].startsWith('.')) return false
  // Anything else with an extension is a file: served from public/, or it doesn't exist.
  if (parts[parts.length - 1].includes('.')) return missingFile(parts)
  const section = sectionBySlug(parts[0])
  if (section == null) return true
  if (parts.length === 1) return false
  return parts.length > 2 || categoryBySlug(section.kind, parts[1]) == null
}

/** The right address for a listing opened under the wrong one of /watch and /book, or undefined when it is fine or unknown. */
async function wrongSection (pathname: string): Promise<string | undefined> {
  const parts = pathname.split('/').filter(Boolean)
  if (parts.length !== 2 || (parts[0] !== 'watch' && parts[0] !== 'book')) return undefined
  let id = parts[1]
  try { id = decodeURIComponent(id) } catch { return undefined }
  const kind = await listingKind(id)
  if (kind == null) return undefined
  const right = kind === 'ebook' ? 'book' : 'watch'
  return right === parts[0] ? undefined : `/${right}/${encodeURIComponent(id)}`
}

/** True when the address names one listing or series and it definitely doesn't exist. */
async function unknownItem (pathname: string): Promise<boolean> {
  const parts = pathname.split('/').filter(Boolean)
  if (parts.length !== 2 || (parts[0] !== 'watch' && parts[0] !== 'book' && parts[0] !== 'series')) return false
  let id = parts[1]
  try { id = decodeURIComponent(id) } catch { return true }
  return (parts[0] === 'series' ? await seriesExists(id) : await listingExists(id)) === false
}

/**
 * Content-Security-Policy with a fresh nonce per request (no 'unsafe-inline'
 * for scripts). Next.js reads the nonce from the request's CSP header and puts
 * it on its own scripts; 'strict-dynamic' lets those load their chunks.
 * The root layout opts into dynamic rendering so every page gets a nonce.
 */
export async function proxy (request: NextRequest): Promise<NextResponse> {
  const nonce = btoa(crypto.randomUUID())
  const isDev = process.env.NODE_ENV !== 'production'
  let apiOrigin = ''
  try { apiOrigin = new URL(process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000').origin } catch { /* img-src stays 'self' */ }
  const csp = [
    "default-src 'self'",
    // 'wasm-unsafe-eval' lets the page compile WebAssembly (the Rust crypto module); it does not allow JS eval.
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' 'wasm-unsafe-eval'${isDev ? " 'unsafe-eval'" : ''}`,
    // React and Next set inline style attributes; styles cannot run code.
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self'",
    // Covers are served by the API from on-chain data (spec §4.5); nothing else loads remote images.
    `img-src 'self' data: blob: ${apiOrigin}`,
    // The API serves free preview clips (spec §6.2).
    `media-src 'self' blob: ${apiOrigin}`,
    // BRC-100 desktop wallets listen on the user's own machine: JSON API (3321),
    // secure JSON API (2121) and Cicada wire (3301). Without these, wallet connect breaks.
    `connect-src 'self' https: wss: http://localhost:3321 http://127.0.0.1:3321 https://localhost:2121 http://localhost:3301${isDev ? ' http://localhost:* ws://localhost:*' : ''}`,
    "worker-src 'self'",
    "manifest-src 'self'",
    // The PDF reader shows a decrypted file from memory in a frame (spec §13.20).
    "frame-src 'self' blob:",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
    ...(isDev ? [] : ['upgrade-insecure-requests'])
  ].join('; ')

  // Embed cards (/embed/<id>) are script-free HTML meant for other sites' iframes: their own, tighter policy, framable anywhere.
  if (request.nextUrl.pathname.startsWith('/embed/')) {
    const response = NextResponse.next()
    response.headers.set('Content-Security-Policy', `default-src 'none'; img-src 'self' data: ${apiOrigin}; media-src https: ${apiOrigin}; style-src 'unsafe-inline'; frame-ancestors *; base-uri 'none'; form-action 'none'`)
    return response
  }

  // Ebooks live at /book/<id>, everything else at /watch/<id>. A link with the wrong one (an old link, a
  // pasted ID) is sent to the right page before anything renders, so a PDF never lands in the video player.
  const moved = await wrongSection(request.nextUrl.pathname)
  if (moved != null) {
    const to = request.nextUrl.clone()
    to.pathname = moved
    return NextResponse.redirect(to, 308)
  }

  const headers = new Headers(request.headers)
  headers.set('x-nonce', nonce)
  headers.set('Content-Security-Policy', csp)
  const response = unknownPath(request.nextUrl.pathname) || await unknownItem(request.nextUrl.pathname)
    ? NextResponse.rewrite(request.nextUrl, { status: 404, request: { headers } })
    : NextResponse.next({ request: { headers } })
  response.headers.set('Content-Security-Policy', csp)
  // The home banner's picture is the largest thing on the page and is set in CSS, so the browser finds it late.
  // A Link header asks for it with the very first bytes (the page itself streams, so a tag would arrive later).
  if (request.nextUrl.pathname === '/' && !request.nextUrl.searchParams.has('q')) response.headers.append('Link', '</hero/tv-signal.png>; rel=preload; as=image; fetchpriority=high')
  return response
}

export const config = {
  matcher: [
    {
      // Pages only: static files, images, icons and the manifest need no nonce.
      source: '/((?!_next/static|_next/image|favicon.ico|pwa-icon|pwa-splash|manifest.json|sw.js).*)',
      missing: [
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'purpose', value: 'prefetch' }
      ]
    }
  ]
}
