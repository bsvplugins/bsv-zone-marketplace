import { createHash } from 'node:crypto'
import { mkdir, readFile, rename, stat, unlink, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { ProtoWallet, Utils } from '@bsv/sdk'
import { ADMIN_PROTOCOL, MAX_HIDDEN, adminMessage, pageProblem, type SiteData, type SitePage } from './site-pages'
import { ASSET_TYPES, MAX_ASSET_BYTES, cleanTheme, isAssetName, type SiteTheme } from './site-theme'

/**
 * An independent marketplace's pages and hidden listings, kept on its own server
 * in OPERATOR_DATA_DIR (spec §13.22). Never on bsv.zone, never on BSV Zone's servers.
 */
const file = (): string => join(process.env.OPERATOR_DATA_DIR ?? './data', 'site.json')
const EMPTY: SiteData = { pages: [], hidden: [] }
let cache: { mtime: number, data: Promise<SiteData> } | undefined

/**
 * The site's data. Re-read whenever the file changes (checked by its modified time on every call), so
 * an edit shows at once everywhere: the pages and the admin routes run as separate modules with
 * separate caches.
 */
export async function siteData (): Promise<SiteData> {
  const mtime = await stat(file()).then((s) => s.mtimeMs, () => 0)
  if (cache != null && cache.mtime === mtime) return await cache.data
  const data = readFile(file(), 'utf8')
    .then((t) => { const d = JSON.parse(t) as Partial<SiteData>; const theme = d.theme != null ? cleanTheme(d.theme) : undefined; return { pages: Array.isArray(d.pages) ? d.pages : [], hidden: Array.isArray(d.hidden) ? d.hidden : [], ...(theme != null && typeof theme !== 'string' ? { theme } : {}) } })
    .catch(() => EMPTY)
  cache = { mtime, data }
  return await data
}

let writing: Promise<unknown> = Promise.resolve()
/** Change the data one writer at a time, written to a temporary file and moved into place. */
async function update (change: (d: SiteData) => SiteData): Promise<SiteData> {
  const run = writing.then(async () => {
    cache = undefined
    const next = change(await siteData())
    await mkdir(dirname(file()), { recursive: true })
    const tmp = `${file()}.${process.pid}.tmp`
    await writeFile(tmp, JSON.stringify(next, null, 2))
    await rename(tmp, file())
    cache = undefined
    return next
  })
  writing = run.catch(() => {})
  return await run
}

export async function savePage (p: SitePage): Promise<string | undefined> {
  const problem = pageProblem(p)
  if (problem != null) return problem
  await update((d) => ({ ...d, pages: [...d.pages.filter((x) => x.slug !== p.slug), { slug: p.slug, title: p.title.trim(), body: p.body, footer: p.footer, updatedAt: new Date().toISOString() }].sort((a, b) => a.slug.localeCompare(b.slug)) }))
  return undefined
}

export async function deletePage (slug: string): Promise<boolean> {
  let found = false
  await update((d) => { found = d.pages.some((p) => p.slug === slug); return { ...d, pages: d.pages.filter((p) => p.slug !== slug) } })
  return found
}

export async function setHidden (ids: unknown): Promise<string | undefined> {
  if (!Array.isArray(ids) || ids.length > MAX_HIDDEN || !ids.every((i) => typeof i === 'string' && /^[0-9a-f]{64}\.\d{1,6}$/.test(i))) return 'Give a list of listing IDs (<txid>.<output>)'
  await update((d) => ({ ...d, hidden: [...new Set(ids as string[])] }))
  return undefined
}

/** Save the site's look. Every file it names must have been uploaded first. */
export async function setTheme (raw: unknown): Promise<string | undefined> {
  const theme = cleanTheme(raw)
  if (typeof theme === 'string') return theme
  for (const name of [theme.logo, theme.favicon, theme.customFont, ...Object.values(theme.heroArt).map((a) => a.mode === 'image' ? a.image : undefined)]) if (name != null && await assetBytes(name) == null) return 'Upload that file again: it is no longer on the server'
  await update((d) => ({ ...d, theme }))
  return undefined
}

export async function siteTheme (): Promise<SiteTheme | undefined> { return (await siteData()).theme }

const assetDir = (): string => join(dirname(file()), 'assets')
const MAGIC: Record<string, (b: Buffer) => boolean> = {
  png: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  jpg: (b) => b[0] === 0xff && b[1] === 0xd8,
  webp: (b) => b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP',
  ico: (b) => b.readUInt32BE(0) === 0x00000100,
  svg: (b) => /<svg[\s>]/i.test(b.subarray(0, 2048).toString('utf8')),
  woff2: (b) => b.toString('ascii', 0, 4) === 'wOF2',
  woff: (b) => b.toString('ascii', 0, 4) === 'wOFF',
  ttf: (b) => b.readUInt32BE(0) === 0x00010000 || b.toString('ascii', 0, 4) === 'true',
  otf: (b) => b.toString('ascii', 0, 4) === 'OTTO'
}

/**
 * Keep an uploaded logo, icon or font. Named by its SHA-256, so the same file is kept once and a
 * name always means the same bytes. The content must match its type.
 */
export async function saveAsset (ext: unknown, base64: unknown): Promise<{ name: string } | { error: string }> {
  if (typeof ext !== 'string' || ASSET_TYPES[ext] == null) return { error: 'Upload a PNG, JPEG, WebP, SVG or ICO image, or a WOFF2, WOFF, TTF or OTF font' }
  if (typeof base64 !== 'string' || base64.length > Math.ceil(MAX_ASSET_BYTES / 3) * 4 + 8) return { error: 'Files can be up to 2 MB' }
  const bytes = Buffer.from(base64, 'base64')
  if (bytes.length === 0 || bytes.length > MAX_ASSET_BYTES) return { error: 'Files can be up to 2 MB' }
  if (!(MAGIC[ext]?.(bytes) ?? false)) return { error: `That file is not a ${ext.toUpperCase()} file` }
  const name = `${createHash('sha256').update(bytes).digest('hex')}.${ext}`
  await mkdir(assetDir(), { recursive: true })
  await writeFile(join(assetDir(), name), bytes)
  return { name }
}

export async function assetBytes (name: string): Promise<Buffer | undefined> {
  if (!isAssetName(name)) return undefined
  try { return await readFile(join(assetDir(), name)) } catch { return undefined }
}

/** Delete an uploaded file the theme no longer uses. */
export async function deleteAsset (name: string): Promise<string | undefined> {
  if (!isAssetName(name)) return 'No such file'
  const t = await siteTheme()
  if (t != null && [t.logo, t.favicon, t.customFont, ...Object.values(t.heroArt).map((a) => a.mode === 'image' ? a.image : undefined)].includes(name)) return 'That file is in use. Remove it from the branding first.'
  try { await unlink(join(assetDir(), name)) } catch { return 'No such file' }
  return undefined
}

export async function hiddenListings (): Promise<Set<string>> { return new Set((await siteData()).hidden) }

/** Wallets allowed to change the site: OPERATOR_ADMIN_KEYS, comma-separated. */
const adminKeys = (): string[] => (process.env.OPERATOR_ADMIN_KEYS ?? '').split(',').map((k) => k.trim().toLowerCase()).filter((k) => /^0[23][0-9a-f]{64}$/.test(k))
const seen = new Map<string, number>()
const WINDOW_MS = 5 * 60_000

/**
 * Check a change was signed by an admin wallet: the signature covers the method, path, time and a
 * digest of the body, must be under five minutes old, and is accepted once.
 */
export async function checkAdmin (req: Request, path: string, body: string): Promise<string | undefined> {
  const key = (req.headers.get('x-admin-key') ?? '').toLowerCase()
  const at = req.headers.get('x-admin-time') ?? ''
  const sig = req.headers.get('x-admin-signature') ?? ''
  if (adminKeys().length === 0) return 'No admin wallets are set. Add OPERATOR_ADMIN_KEYS to the site settings.'
  if (!adminKeys().includes(key)) return 'This wallet is not an admin of this site'
  const t = Date.parse(at)
  if (!Number.isFinite(t) || Math.abs(Date.now() - t) > WINDOW_MS) return 'The signature has expired. Try again.'
  for (const [s, until] of seen) if (until < Date.now()) seen.delete(s)
  if (seen.has(sig)) return 'This change was already made'
  const digest = createHash('sha256').update(body).digest('hex')
  try {
    const { valid } = await new ProtoWallet('anyone').verifySignature({ data: Utils.toArray(adminMessage(req.method, path, at, digest), 'utf8'), signature: Utils.toArray(sig, 'base64'), protocolID: ADMIN_PROTOCOL, keyID: '1', counterparty: key })
    if (!valid) return 'Bad signature'
  } catch { return 'Bad signature' }
  seen.set(sig, Date.now() + WINDOW_MS)
  return undefined
}
