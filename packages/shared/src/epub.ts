import type { ListingAccess, MeteredTerms } from './types.js'

/**
 * EPUB reading for the in-app reader and pay per chapter (spec §13.20).
 *
 * An EPUB is a zip of XHTML documents plus a package file that lists them in
 * reading order. This module opens the zip, groups the documents into chapters
 * by the book's own table of contents, and packs each chapter into one
 * self-contained blob, so a chapter can be stored, sold and opened on its own.
 * It never renders anything: turning chapter XHTML into safe HTML is the web
 * app's job.
 */

export const MAX_CHAPTERS = 400
/** Largest book the reader will unpack (guards against zip bombs). */
export const EPUB_MAX_UNPACKED_BYTES = 300 * 1024 * 1024
export const EPUB_MIME = 'application/epub+zip'

export interface EpubFile { path: string, mime: string, bytes: Uint8Array }
export interface EpubChapter {
  title: string
  /** The chapter's documents in reading order (paths inside the book). */
  docs: Array<{ path: string, text: string }>
  /** Images and stylesheets the documents use. */
  files: EpubFile[]
}
export interface EpubBook { title: string, author?: string, chapters: EpubChapter[] }
export interface BookManifest { v: 1, title: string, author?: string, chapters: Array<{ title: string }> }

/** True for the two models sold part by part: pay as you go (media) and pay per chapter (ebooks). */
export const soldInParts = (a: Pick<ListingAccess, 'model'>): boolean => a.model === 'metered' || a.model === 'chapter'

export const isEpub = (mime: string | undefined, name = ''): boolean => mime === EPUB_MIME || /\.epub$/i.test(name)

/**
 * Terms for a book sold by the chapter. Segment 0 is the table of contents
 * (always free), then one segment per chapter; `freeChapters` leading chapters
 * are free. One chapter per payment unless the reader asks for more.
 */
export function chapterTerms (chapterCount: number, freeChapters: number): MeteredTerms {
  if (!Number.isInteger(chapterCount) || chapterCount < 1 || chapterCount > MAX_CHAPTERS) throw new Error(`A book needs between 1 and ${MAX_CHAPTERS} chapters`)
  const free = Math.min(Math.max(Math.trunc(freeChapters) || 0, 0), chapterCount - 1)
  return { segmentSeconds: 0, segmentCount: chapterCount + 1, freeSegments: 1 + free, batchSegments: 1 }
}

// ---------------------------------------------------------------- zip

interface ZipEntry { name: string, method: number, compressedSize: number, size: number, offset: number }

const u16 = (b: Uint8Array, o: number): number => b[o] | (b[o + 1] << 8)
const u32 = (b: Uint8Array, o: number): number => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0
const utf8 = new TextDecoder('utf-8')

function zipEntries (zip: Uint8Array): Map<string, ZipEntry> {
  // The end-of-central-directory record sits in the last 64 KB.
  let eocd = -1
  for (let i = zip.length - 22; i >= Math.max(0, zip.length - 22 - 65_535); i--) if (u32(zip, i) === 0x06054b50) { eocd = i; break }
  if (eocd < 0) throw new Error('Not a valid EPUB (no zip directory)')
  const count = u16(zip, eocd + 10)
  let p = u32(zip, eocd + 16)
  if (count === 0xffff || p === 0xffffffff) throw new Error('This EPUB is too large to open here')
  const out = new Map<string, ZipEntry>()
  let total = 0
  for (let i = 0; i < count; i++) {
    if (p + 46 > zip.length || u32(zip, p) !== 0x02014b50) throw new Error('Not a valid EPUB (damaged zip directory)')
    const nameLen = u16(zip, p + 28)
    const entry: ZipEntry = { name: utf8.decode(zip.subarray(p + 46, p + 46 + nameLen)), method: u16(zip, p + 10), compressedSize: u32(zip, p + 20), size: u32(zip, p + 24), offset: u32(zip, p + 42) }
    total += entry.size
    if (total > EPUB_MAX_UNPACKED_BYTES) throw new Error('This EPUB is too large to open here')
    if (!entry.name.endsWith('/')) out.set(entry.name, entry)
    p += 46 + nameLen + u16(zip, p + 30) + u16(zip, p + 32)
  }
  return out
}

async function inflate (data: Uint8Array, expected: number): Promise<Uint8Array> {
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
  const reader = stream.getReader()
  const out = new Uint8Array(expected)
  let n = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    // Never trust the declared size: stop as soon as the data runs past it.
    if (n + value.length > expected) { await reader.cancel(); throw new Error('Not a valid EPUB (a file is larger than it claims)') }
    out.set(value, n); n += value.length
  }
  return n === expected ? out : out.subarray(0, n)
}

async function zipRead (zip: Uint8Array, e: ZipEntry): Promise<Uint8Array> {
  if (e.offset + 30 > zip.length || u32(zip, e.offset) !== 0x04034b50) throw new Error('Not a valid EPUB (damaged file entry)')
  const start = e.offset + 30 + u16(zip, e.offset + 26) + u16(zip, e.offset + 28)
  const data = zip.subarray(start, start + e.compressedSize)
  if (e.method === 0) return data
  if (e.method === 8) return await inflate(data, e.size)
  throw new Error('This EPUB uses a compression method that can’t be opened here')
}

// ---------------------------------------------------------------- package

const attr = (tag: string, name: string): string | undefined => new RegExp(`(?:^|\\s)${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, 'i').exec(tag)?.slice(2).find((v) => v != null)
const unescapeXml = (s: string): string => s.replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d))).replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16))).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')
const plain = (s: string): string => unescapeXml(s.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim()

/** Resolve a link inside the book against the file it appears in. Undefined for anything pointing outside the book. */
export function resolveBookPath (from: string, href: string): string | undefined {
  const clean = href.split('#')[0].split('?')[0]
  if (clean === '' || /^[a-z][a-z0-9+.-]*:/i.test(clean) || clean.startsWith('//')) return undefined
  let decoded = clean
  try { decoded = decodeURIComponent(clean) } catch { /* keep as written */ }
  const parts = decoded.startsWith('/') ? [] : from.split('/').slice(0, -1)
  for (const seg of decoded.split('/')) {
    if (seg === '' || seg === '.') continue
    if (seg === '..') { if (parts.length === 0) return undefined; parts.pop() } else parts.push(seg)
  }
  return parts.join('/')
}

const IMAGE_MIME: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', avif: 'image/avif', css: 'text/css' }
const mimeOf = (path: string, declared?: string): string => declared ?? IMAGE_MIME[path.split('.').pop()?.toLowerCase() ?? ''] ?? 'application/octet-stream'
/** Only images and stylesheets travel with a chapter. SVG stays out: it can carry script. */
const carried = (mime: string): boolean => mime === 'text/css' || (/^image\/(png|jpeg|gif|webp|avif)$/.test(mime))

/** Open an EPUB and group it into chapters by its table of contents. */
export async function readEpub (bytes: Uint8Array): Promise<EpubBook> {
  const entries = zipEntries(bytes)
  const text = async (path: string): Promise<string | undefined> => { const e = entries.get(path); return e != null ? utf8.decode(await zipRead(bytes, e)) : undefined }

  const container = await text('META-INF/container.xml')
  if (entries.has('META-INF/encryption.xml') && /EncryptedData/.test(await text('META-INF/encryption.xml') ?? '')) throw new Error('This EPUB is copy-protected (DRM), so it can’t be read in the app')
  const opfPath = container != null ? attr(/<rootfile\b[^>]*>/i.exec(container)?.[0] ?? '', 'full-path') : undefined
  const opf = opfPath != null ? await text(opfPath) : undefined
  if (opfPath == null || opf == null) throw new Error('Not a valid EPUB (no package file)')

  const manifest = new Map<string, { path: string, mime?: string, properties: string }>()
  for (const m of opf.matchAll(/<item\b[^>]*>/gi)) {
    const id = attr(m[0], 'id'); const href = attr(m[0], 'href')
    const path = href != null ? resolveBookPath(opfPath, unescapeXml(href)) : undefined
    if (id != null && path != null) manifest.set(id, { path, mime: attr(m[0], 'media-type'), properties: attr(m[0], 'properties') ?? '' })
  }
  const mimeByPath = new Map([...manifest.values()].map((m) => [m.path, m.mime]))
  const spine: string[] = []
  for (const m of opf.matchAll(/<itemref\b[^>]*>/gi)) {
    const item = manifest.get(attr(m[0], 'idref') ?? '')
    if (item != null && entries.has(item.path) && !spine.includes(item.path)) spine.push(item.path)
  }
  if (spine.length === 0) throw new Error('Not a valid EPUB (it lists nothing to read)')

  // Chapter titles: the EPUB 3 navigation document, else the EPUB 2 NCX. First title per file wins.
  const titles = new Map<string, string>()
  const note = (from: string, href: string | undefined, label: string): void => {
    const path = href != null ? resolveBookPath(from, unescapeXml(href)) : undefined
    const title = plain(label).slice(0, 120)
    if (path != null && title !== '' && !titles.has(path)) titles.set(path, title)
  }
  const nav = [...manifest.values()].find((m) => /\bnav\b/.test(m.properties))
  const navDoc = nav != null ? await text(nav.path) : undefined
  if (nav != null && navDoc != null) {
    const toc = /<nav\b[^>]*epub:type\s*=\s*["']toc["'][^>]*>([\s\S]*?)<\/nav>/i.exec(navDoc)?.[1] ?? navDoc
    for (const a of toc.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) note(nav.path, attr(a[1], 'href'), a[2])
  }
  if (titles.size === 0) {
    const ncx = [...manifest.values()].find((m) => m.mime === 'application/x-dtbncx+xml')
    const ncxDoc = ncx != null ? await text(ncx.path) : undefined
    if (ncx != null && ncxDoc != null) for (const p of ncxDoc.matchAll(/<navPoint\b[\s\S]*?<text>([\s\S]*?)<\/text>[\s\S]*?<content\b([^>]*)>/gi)) note(ncx.path, attr(p[2], 'src'), p[1])
  }

  // A chapter runs from one titled file up to the next; untitled files join the chapter before them.
  const useToc = spine.some((p) => titles.has(p))
  const groups: Array<{ title?: string, paths: string[] }> = []
  for (const path of spine) {
    if (groups.length === 0 || !useToc || titles.has(path)) groups.push({ title: titles.get(path), paths: [path] })
    else groups[groups.length - 1].paths.push(path)
  }
  if (groups.length > MAX_CHAPTERS) throw new Error(`This EPUB has more than ${MAX_CHAPTERS} chapters`)

  const chapters: EpubChapter[] = []
  for (const g of groups) {
    const docs: EpubChapter['docs'] = []
    const wanted = new Set<string>()
    for (const path of g.paths) {
      const doc = await text(path) ?? ''
      docs.push({ path, text: doc })
      for (const m of doc.matchAll(/\s(?:src|href|xlink:href)\s*=\s*("([^"]*)"|'([^']*)')/gi)) {
        const target = resolveBookPath(path, unescapeXml(m[2] ?? m[3] ?? ''))
        if (target != null && entries.has(target) && carried(mimeOf(target, mimeByPath.get(target)))) wanted.add(target)
      }
    }
    const files: EpubFile[] = []
    for (const path of wanted) files.push({ path, mime: mimeOf(path, mimeByPath.get(path)), bytes: await zipRead(bytes, entries.get(path) as ZipEntry) })
    const heading = /<h[1-3]\b[^>]*>([\s\S]*?)<\/h[1-3]>/i.exec(docs[0].text)?.[1]
    const first = chapters.length === 0 && useToc && g.title == null
    chapters.push({ title: g.title ?? (first ? 'Front matter' : (heading != null && plain(heading) !== '' ? plain(heading).slice(0, 120) : `Part ${chapters.length + 1}`)), docs, files })
  }

  const meta = (name: string): string | undefined => { const m = new RegExp(`<dc:${name}\\b[^>]*>([\\s\\S]*?)</dc:${name}>`, 'i').exec(opf)?.[1]; return m != null && plain(m) !== '' ? plain(m).slice(0, 200) : undefined }
  return { title: meta('title') ?? 'Untitled', author: meta('creator'), chapters }
}

// ---------------------------------------------------------------- chapter packs

const MAGIC = [0x42, 0x5a, 0x43, 0x48, 0x31, 0x0a] // "BZCH1\n"
const enc = new TextEncoder()

/** One chapter as a single blob: a JSON header, then the documents and files back to back. */
export function packChapter (c: EpubChapter): Uint8Array {
  const docs = c.docs.map((d) => ({ path: d.path, bytes: enc.encode(d.text) }))
  const header = enc.encode(JSON.stringify({ title: c.title, docs: docs.map((d) => ({ path: d.path, size: d.bytes.length })), files: c.files.map((f) => ({ path: f.path, mime: f.mime, size: f.bytes.length })) }))
  const body = [...docs.map((d) => d.bytes), ...c.files.map((f) => f.bytes)]
  const out = new Uint8Array(MAGIC.length + 4 + header.length + body.reduce((n, b) => n + b.length, 0))
  out.set(MAGIC, 0)
  new DataView(out.buffer).setUint32(MAGIC.length, header.length)
  out.set(header, MAGIC.length + 4)
  let p = MAGIC.length + 4 + header.length
  for (const b of body) { out.set(b, p); p += b.length }
  return out
}

export function unpackChapter (b: Uint8Array): EpubChapter {
  const bad = new Error('This chapter could not be read')
  if (b.length < MAGIC.length + 4 || MAGIC.some((v, i) => b[i] !== v)) throw bad
  const headerLen = new DataView(b.buffer, b.byteOffset, b.byteLength).getUint32(MAGIC.length)
  let p = MAGIC.length + 4 + headerLen
  if (p > b.length) throw bad
  let header: { title?: unknown, docs?: Array<{ path?: unknown, size?: unknown }>, files?: Array<{ path?: unknown, mime?: unknown, size?: unknown }> }
  try { header = JSON.parse(utf8.decode(b.subarray(MAGIC.length + 4, p))) } catch { throw bad }
  const take = (size: unknown): Uint8Array => {
    if (typeof size !== 'number' || !Number.isInteger(size) || size < 0 || p + size > b.length) throw bad
    const out = b.subarray(p, p + size); p += size; return out
  }
  if (!Array.isArray(header.docs) || !Array.isArray(header.files)) throw bad
  const docs = header.docs.map((d) => ({ path: String(d.path ?? ''), text: utf8.decode(take(d.size)) }))
  const files = header.files.map((f) => ({ path: String(f.path ?? ''), mime: String(f.mime ?? ''), bytes: take(f.size) }))
  return { title: typeof header.title === 'string' ? header.title : '', docs, files }
}

/** The free, public part of a book sold by the chapter: its title and chapter list. */
export const packManifest = (book: Pick<EpubBook, 'title' | 'author' | 'chapters'>): Uint8Array => enc.encode(JSON.stringify({ v: 1, title: book.title, author: book.author, chapters: book.chapters.map((c) => ({ title: c.title })) } satisfies BookManifest))

export function parseManifest (b: Uint8Array): BookManifest {
  let m: Partial<BookManifest>
  try { m = JSON.parse(utf8.decode(b)) } catch { throw new Error('This book’s contents list could not be read') }
  if (m.v !== 1 || !Array.isArray(m.chapters) || m.chapters.length < 1 || m.chapters.length > MAX_CHAPTERS) throw new Error('This book’s contents list could not be read')
  return { v: 1, title: typeof m.title === 'string' ? m.title.slice(0, 200) : 'Untitled', author: typeof m.author === 'string' ? m.author.slice(0, 200) : undefined, chapters: m.chapters.map((c, i) => ({ title: typeof c?.title === 'string' && c.title !== '' ? c.title.slice(0, 120) : `Part ${i + 1}` })) }
}
