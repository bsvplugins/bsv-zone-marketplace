import { brand } from '@/lib/brand'
import { assetBytes, siteTheme } from '@/lib/site-store'
import { ASSET_TYPES } from '@/lib/site-theme'

export const dynamic = 'force-dynamic'

// A transparent 1×1 GIF: what the header asks for before a logo is uploaded (the theme's CSS keeps it hidden).
const EMPTY = Uint8Array.from(atob('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'), (c) => c.charCodeAt(0))

/** The current logo, wherever the site shows it. Checked again on each visit (ETag), so a new upload shows at once. */
export async function GET (req: Request): Promise<Response> {
  if (!brand.operator) return new Response('Not found', { status: 404 })
  const name = (await siteTheme())?.logo
  const bytes = name != null ? await assetBytes(name) : undefined
  if (name == null || bytes == null) return new Response(EMPTY, { headers: { 'Content-Type': 'image/gif', 'Cache-Control': 'no-cache' } })
  const etag = `"${name.slice(0, 32)}"`
  if (req.headers.get('if-none-match') === etag) return new Response(null, { status: 304, headers: { ETag: etag } })
  return new Response(new Uint8Array(bytes), { headers: { 'Content-Type': ASSET_TYPES[name.split('.')[1]], 'Cache-Control': 'no-cache', ETag: etag, 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox" } })
}
