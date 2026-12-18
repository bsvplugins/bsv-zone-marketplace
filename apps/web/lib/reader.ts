import type { EpubChapter } from '@bsvzone/shared'
import { resolveBookPath } from '@bsvzone/shared'

/**
 * Turns a chapter of an ebook into a page for the in-app reader (spec §13.20).
 *
 * Book files are untrusted, so three things stand between a book and the site:
 *  1. Only an allowlist of text elements and attributes is copied across; scripts,
 *     forms, frames, event handlers and inline styles never are.
 *  2. Nothing is loaded from outside the book: images become data: URLs taken
 *     from the chapter itself, and stylesheet url()s and @imports are removed.
 *  3. The page is shown in a sandboxed frame that cannot run script, reach the
 *     site's origin or navigate the window (see BookReader).
 */

export type ReaderTheme = 'light' | 'sepia' | 'dark'
export interface ReaderLook { theme: ReaderTheme, fontPx: number }

const KEEP = new Set(['p', 'div', 'span', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'a', 'em', 'strong', 'b', 'i', 'u', 's', 'sub', 'sup', 'small', 'big', 'br', 'hr', 'blockquote', 'q', 'cite', 'pre', 'code', 'ul', 'ol', 'li', 'dl', 'dt', 'dd', 'table', 'thead', 'tbody', 'tfoot', 'tr', 'td', 'th', 'caption', 'img', 'figure', 'figcaption', 'section', 'article', 'aside', 'header', 'footer', 'abbr', 'dfn', 'kbd', 'samp', 'var', 'mark', 'ruby', 'rt', 'rp', 'wbr', 'del', 'ins', 'address', 'center', 'tt'])
/** Removed together with everything inside them. */
const DROP = new Set(['script', 'style', 'iframe', 'frame', 'frameset', 'object', 'embed', 'applet', 'form', 'input', 'button', 'select', 'textarea', 'link', 'meta', 'base', 'audio', 'video', 'source', 'track', 'template', 'noscript', 'head', 'title', 'canvas', 'dialog', 'math'])
const ATTRS = new Set(['class', 'id', 'lang', 'dir', 'title', 'alt', 'colspan', 'rowspan', 'start', 'reversed', 'type', 'width', 'height'])

const THEMES: Record<ReaderTheme, { bg: string, fg: string, link: string, rule: string }> = {
  light: { bg: '#FFFFFF', fg: '#111318', link: '#2A45D6', rule: '#E3E5EA' },
  sepia: { bg: '#F6EFDF', fg: '#3B2F1E', link: '#7A5800', rule: '#E0D3B8' },
  dark: { bg: '#14161B', fg: '#E4E6EB', link: '#9DB0FF', rule: '#2C2F37' }
}
export const readerBackground = (t: ReaderTheme): string => THEMES[t].bg

/** Publisher CSS with everything that could load something or escape the style block removed. */
export function safeCss (css: string): string {
  return css
    .replace(/\\/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/@import[^;]*;?/gi, '')
    .replace(/@font-face\s*\{[^}]*\}/gi, '')
    .replace(/url\s*\([^)]*\)/gi, 'none')
    .replace(/expression\s*\(/gi, '(')
    .replace(/<\/?style/gi, '')
}

function dataUrl (mime: string, bytes: Uint8Array): string {
  let bin = ''
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return `data:${mime};base64,${btoa(bin)}`
}

function copySafe (node: Node, into: Element, out: Document, path: string, images: Map<string, string>): void {
  for (const child of Array.from(node.childNodes)) {
    if (child.nodeType === Node.TEXT_NODE) { into.appendChild(out.createTextNode(child.nodeValue ?? '')); continue }
    if (child.nodeType !== Node.ELEMENT_NODE) continue
    const el = child as Element
    const tag = el.localName.toLowerCase()
    if (DROP.has(tag)) continue
    // An SVG wrapper around a picture (common for covers) becomes a plain image.
    if (tag === 'image' || tag === 'img') {
      const src = images.get(resolveBookPath(path, el.getAttribute('src') ?? el.getAttribute('xlink:href') ?? el.getAttributeNS('http://www.w3.org/1999/xlink', 'href') ?? el.getAttribute('href') ?? '') ?? '')
      if (src == null) continue
      const img = out.createElement('img')
      img.setAttribute('src', src)
      img.setAttribute('alt', el.getAttribute('alt') ?? '')
      into.appendChild(img)
      continue
    }
    if (!KEEP.has(tag)) { copySafe(el, into, out, path, images); continue }
    const safe = out.createElement(tag)
    for (const a of Array.from(el.attributes)) {
      const name = a.name.toLowerCase()
      if (ATTRS.has(name)) safe.setAttribute(name, a.value.slice(0, 300))
    }
    // Links work inside the chapter only; anything else is left as plain text.
    const href = tag === 'a' ? el.getAttribute('href') : null
    if (href != null && /^#[\w.:-]+$/.test(href)) safe.setAttribute('href', href)
    copySafe(el, safe, out, path, images)
    into.appendChild(safe)
  }
}

/** A complete HTML page for one chapter, safe to put in a sandboxed frame's srcdoc. */
export function chapterPage (chapter: EpubChapter, look: ReaderLook): string {
  const images = new Map(chapter.files.filter((f) => /^image\/(png|jpeg|gif|webp|avif)$/.test(f.mime)).map((f) => [f.path, dataUrl(f.mime, f.bytes)]))
  const css = chapter.files.filter((f) => f.mime === 'text/css').map((f) => safeCss(new TextDecoder().decode(f.bytes))).join('\n')
  const out = document.implementation.createHTMLDocument('')
  const body = out.createElement('main')
  for (const d of chapter.docs) {
    let parsed = new DOMParser().parseFromString(d.text, 'application/xhtml+xml')
    if (parsed.querySelector('parsererror') != null || parsed.body == null) parsed = new DOMParser().parseFromString(d.text, 'text/html')
    const section = out.createElement('section')
    copySafe(parsed.body ?? parsed.documentElement, section, out, d.path, images)
    body.appendChild(section)
  }
  const t = THEMES[look.theme]
  const size = Math.min(Math.max(Math.round(look.fontPx), 12), 32)
  // The reader's own look goes last and wins, so a book can't make itself unreadable in a theme.
  const own = `html{background:${t.bg}!important}body{margin:0 auto!important;padding:28px 22px 64px!important;max-width:42em!important;background:${t.bg}!important;color:${t.fg}!important;font:${size}px/1.7 Georgia,'Iowan Old Style','Times New Roman',serif!important;overflow-wrap:break-word}*{color:inherit!important;background-color:transparent!important;max-width:100%!important;position:static!important;float:none}img{height:auto!important;display:block;margin:1em auto}a[href]{color:${t.link}!important}h1,h2,h3,h4{line-height:1.25;font-family:system-ui,-apple-system,'Segoe UI',sans-serif}hr{border:0;border-top:1px solid ${t.rule}}pre,code{white-space:pre-wrap;font-size:.9em}table{border-collapse:collapse}td,th{border:1px solid ${t.rule};padding:4px 8px}section+section{margin-top:2em}`
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style><style>${own}</style></head><body>${body.outerHTML}</body></html>`
}

/** A plain-text file as a single chapter. */
export function textChapter (title: string, text: string): EpubChapter {
  const esc = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  return { title, docs: [{ path: 'text.xhtml', text: `<html xmlns="http://www.w3.org/1999/xhtml"><body><pre>${esc}</pre></body></html>` }], files: [] }
}

const PREFS = 'bsvzone.reader'
export function loadLook (): ReaderLook {
  try {
    const p = JSON.parse(localStorage.getItem(PREFS) ?? '{}') as Partial<ReaderLook>
    return { theme: p.theme === 'sepia' || p.theme === 'dark' ? p.theme : 'light', fontPx: typeof p.fontPx === 'number' ? Math.min(Math.max(p.fontPx, 12), 32) : 18 }
  } catch { return { theme: 'light', fontPx: 18 } }
}
export function saveLook (look: ReaderLook): void { try { localStorage.setItem(PREFS, JSON.stringify(look)) } catch { /* private mode: the choice lasts for this visit */ } }
export function loadPlace (listingId: string): number { try { return Math.max(0, Number(localStorage.getItem(`${PREFS}.at:${listingId}`)) || 0) } catch { return 0 } }
export function savePlace (listingId: string, chapter: number): void { try { localStorage.setItem(`${PREFS}.at:${listingId}`, String(chapter)) } catch { /* not remembered */ } }
