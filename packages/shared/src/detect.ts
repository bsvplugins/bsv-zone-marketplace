import type { ContentKind } from './types.js'

// Works out what a file is (video, audio, ebook or other) and its media type, so a creator never has to
// pick a section by hand and a PDF can't end up in the video player. No BSV library needed.
//
// Order of trust: the file's first bytes, then its name, then what the browser or operating system said.
// The bytes win because names and browser types are often missing or wrong (an .epub with no type, an
// .mkv the browser calls "", an audio file renamed .mp4).

export interface DetectedFile {
  kind: ContentKind
  /** Media type to store with the listing, e.g. video/mp4. application/octet-stream when unknown. */
  mime: string
  /** What settled it, for the note shown under the file. */
  by: 'contents' | 'name' | 'browser' | 'unknown'
}

/** Bytes of the file's start that detectFileType wants. */
export const DETECT_HEAD_BYTES = 4100

const EXT: Record<string, [ContentKind, string]> = {
  // video
  mp4: ['video', 'video/mp4'], m4v: ['video', 'video/mp4'], mov: ['video', 'video/quicktime'], webm: ['video', 'video/webm'],
  mkv: ['video', 'video/x-matroska'], avi: ['video', 'video/x-msvideo'], ogv: ['video', 'video/ogg'], mpg: ['video', 'video/mpeg'],
  mpeg: ['video', 'video/mpeg'], ts: ['video', 'video/mp2t'], '3gp': ['video', 'video/3gpp'], wmv: ['video', 'video/x-ms-wmv'], flv: ['video', 'video/x-flv'],
  // audio
  mp3: ['audio', 'audio/mpeg'], m4a: ['audio', 'audio/mp4'], m4b: ['audio', 'audio/mp4'], aac: ['audio', 'audio/aac'], wav: ['audio', 'audio/wav'],
  flac: ['audio', 'audio/flac'], ogg: ['audio', 'audio/ogg'], oga: ['audio', 'audio/ogg'], opus: ['audio', 'audio/ogg'], weba: ['audio', 'audio/webm'],
  aif: ['audio', 'audio/aiff'], aiff: ['audio', 'audio/aiff'], wma: ['audio', 'audio/x-ms-wma'], mid: ['audio', 'audio/midi'], midi: ['audio', 'audio/midi'],
  // ebooks and reading
  pdf: ['ebook', 'application/pdf'], epub: ['ebook', 'application/epub+zip'], mobi: ['ebook', 'application/x-mobipocket-ebook'],
  azw3: ['ebook', 'application/vnd.amazon.ebook'], azw: ['ebook', 'application/vnd.amazon.ebook'], fb2: ['ebook', 'application/x-fictionbook+xml'], cbz: ['ebook', 'application/vnd.comicbook+zip'],
  // files and software: the kind is 'file'; the type is kept so downloads get the right name and icon
  zip: ['file', 'application/zip'], '7z': ['file', 'application/x-7z-compressed'], rar: ['file', 'application/vnd.rar'], gz: ['file', 'application/gzip'], tar: ['file', 'application/x-tar'],
  dmg: ['file', 'application/x-apple-diskimage'], exe: ['file', 'application/vnd.microsoft.portable-executable'], msi: ['file', 'application/x-msi'], apk: ['file', 'application/vnd.android.package-archive'],
  docx: ['file', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'], xlsx: ['file', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
  pptx: ['file', 'application/vnd.openxmlformats-officedocument.presentationml.presentation'], csv: ['file', 'text/csv'], txt: ['file', 'text/plain'], json: ['file', 'application/json'],
  png: ['file', 'image/png'], jpg: ['file', 'image/jpeg'], jpeg: ['file', 'image/jpeg'], gif: ['file', 'image/gif'], webp: ['file', 'image/webp'], svg: ['file', 'image/svg+xml'], psd: ['file', 'image/vnd.adobe.photoshop'],
  stl: ['file', 'model/stl'], obj: ['file', 'model/obj'], glb: ['file', 'model/gltf-binary'], gltf: ['file', 'model/gltf+json'], blend: ['file', 'application/x-blender']
}

const extOf = (name: string): string => { const m = /\.([a-z0-9]{1,5})$/i.exec(name.trim()); return m == null ? '' : m[1].toLowerCase() }
const ascii = (b: Uint8Array, from: number, len: number): string => { let s = ''; for (let i = from; i < Math.min(b.length, from + len); i++) s += String.fromCharCode(b[i]); return s }
const starts = (b: Uint8Array, sig: number[], at = 0): boolean => b.length >= at + sig.length && sig.every((v, i) => b[at + i] === v)

/** The ebook kind for a browser type, when nothing better is known. */
const kindOfMime = (mime: string): ContentKind | undefined =>
  mime.startsWith('video/') ? 'video' : mime.startsWith('audio/') ? 'audio' : (mime === 'application/pdf' || mime === 'application/epub+zip') ? 'ebook' : undefined

function fromContents (head: Uint8Array, ext: string, browserMime: string): [ContentKind, string] | undefined {
  if (head.length < 12) return undefined
  if (ascii(head, 0, 5) === '%PDF-') return ['ebook', 'application/pdf']
  // MP4 family: a size, then "ftyp" and a brand. Audio-only files carry an audio brand or an audio name.
  if (ascii(head, 4, 4) === 'ftyp') {
    const brand = ascii(head, 8, 4)
    if (brand === 'M4A ' || brand === 'M4B ' || brand === 'M4P ' || ext === 'm4a' || ext === 'm4b' || browserMime.startsWith('audio/')) return ['audio', 'audio/mp4']
    if (brand === 'qt  ') return ['video', 'video/quicktime']
    if (brand.startsWith('3g')) return ['video', 'video/3gpp']
    return ['video', 'video/mp4']
  }
  // Matroska and WebM share a header; the doctype a few bytes in says which.
  if (starts(head, [0x1a, 0x45, 0xdf, 0xa3])) {
    const webm = ascii(head, 0, 64).includes('webm')
    if (ext === 'weba' || browserMime.startsWith('audio/')) return ['audio', webm ? 'audio/webm' : 'audio/x-matroska']
    return ['video', webm ? 'video/webm' : 'video/x-matroska']
  }
  if (ascii(head, 0, 4) === 'RIFF') {
    const form = ascii(head, 8, 4)
    if (form === 'WAVE') return ['audio', 'audio/wav']
    if (form === 'AVI ') return ['video', 'video/x-msvideo']
    if (form === 'WEBP') return ['file', 'image/webp']
  }
  if (ascii(head, 0, 4) === 'OggS') return (ext === 'ogv' || browserMime.startsWith('video/')) ? ['video', 'video/ogg'] : ['audio', 'audio/ogg']
  if (ascii(head, 0, 4) === 'fLaC') return ['audio', 'audio/flac']
  if (ascii(head, 0, 3) === 'ID3') return ['audio', 'audio/mpeg']
  if (ascii(head, 0, 4) === 'FORM' && ascii(head, 8, 3) === 'AIF') return ['audio', 'audio/aiff']
  if (ascii(head, 0, 4) === 'MThd') return ['audio', 'audio/midi']
  // A bare MPEG audio frame (no ID3 tag): only trusted when the name agrees, since the pattern is short.
  if (head[0] === 0xff && (head[1] & 0xe0) === 0xe0 && (ext === 'mp3' || browserMime === 'audio/mpeg')) return ['audio', 'audio/mpeg']
  if (starts(head, [0x00, 0x00, 0x01, 0xba]) || starts(head, [0x00, 0x00, 0x01, 0xb3])) return ['video', 'video/mpeg']
  // Zip containers: an EPUB's first entry is an uncompressed file named "mimetype" holding its type.
  if (starts(head, [0x50, 0x4b, 0x03, 0x04])) {
    if (ascii(head, 30, 28) === 'mimetypeapplication/epub+zip') return ['ebook', 'application/epub+zip']
    const known = EXT[ext]
    if (known != null && ['docx', 'xlsx', 'pptx', 'apk', 'cbz', 'epub'].includes(ext)) return known
    return ['file', 'application/zip']
  }
  if (starts(head, [0x89, 0x50, 0x4e, 0x47])) return ['file', 'image/png']
  if (starts(head, [0xff, 0xd8, 0xff])) return ['file', 'image/jpeg']
  if (ascii(head, 0, 4) === 'GIF8') return ['file', 'image/gif']
  if (starts(head, [0x4d, 0x5a])) return ['file', 'application/vnd.microsoft.portable-executable']
  if (starts(head, [0x37, 0x7a, 0xbc, 0xaf])) return ['file', 'application/x-7z-compressed']
  if (starts(head, [0x1f, 0x8b])) return ['file', 'application/gzip']
  if (ascii(head, 60, 8) === 'BOOKMOBI') return ['ebook', 'application/x-mobipocket-ebook']
  return undefined
}

/**
 * What a file is, from its first bytes (pass up to DETECT_HEAD_BYTES), its name and the browser's type.
 * Never throws; an unknown file is kind 'file' with whatever type the browser gave.
 */
export function detectFileType (name: string, browserMime: string | undefined, head: Uint8Array): DetectedFile {
  const ext = extOf(name)
  const given = (browserMime ?? '').toLowerCase().split(';')[0].trim()
  const c = fromContents(head, ext, given)
  if (c != null) return { kind: c[0], mime: c[1], by: 'contents' }
  const e = EXT[ext]
  if (e != null) return { kind: e[0], mime: given !== '' && kindOfMime(given) === e[0] ? given : e[1], by: 'name' }
  const k = kindOfMime(given)
  if (k != null) return { kind: k, mime: given, by: 'browser' }
  return { kind: 'file', mime: given !== '' ? given : 'application/octet-stream', by: 'unknown' }
}

/** A file extension for a stored media type (without the dot), for naming a download. Undefined when unknown. */
export function extensionForMime (mime: string | undefined): string | undefined {
  const m = (mime ?? '').toLowerCase().split(';')[0].trim()
  if (m === '') return undefined
  const preferred: Record<string, string> = { 'video/mp4': 'mp4', 'audio/mp4': 'm4a', 'audio/mpeg': 'mp3', 'audio/ogg': 'ogg', 'image/jpeg': 'jpg', 'video/mpeg': 'mpg', 'audio/aiff': 'aiff', 'audio/midi': 'mid', 'application/vnd.amazon.ebook': 'azw3' }
  if (preferred[m] != null) return preferred[m]
  for (const [ext, [, type]] of Object.entries(EXT)) if (type === m) return ext
  return undefined
}
