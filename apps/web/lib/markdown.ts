/**
 * A small, safe Markdown renderer for an operator's own pages (spec §13.22): terms,
 * privacy, legal contacts and anything else they write in their site admin.
 *
 * Everything is HTML-escaped first, so nothing typed can become a tag or a script.
 * Supported: # / ## / ### headings, paragraphs, - and 1. lists, **bold**, *italic*,
 * `code`, and [links](…) to https, mailto: or a path on the same site.
 */
const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')

/** A link target that is safe to put in href, or undefined. Takes already-escaped text. */
function safeHref (raw: string): string | undefined {
  const href = raw.trim()
  if (/^https:\/\/[^\s]+$/i.test(href) || /^mailto:[^\s]+$/i.test(href)) return href
  if (/^\/(?!\/)[^\s]*$/.test(href)) return href
  return undefined
}

function inline (text: string): string {
  let s = esc(text)
  s = s.replace(/`([^`]+)`/g, '<code>$1</code>')
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_m, label: string, target: string) => {
    const href = safeHref(target)
    if (href == null) return label
    const external = href.startsWith('https://')
    return `<a href="${href}"${external ? ' rel="noopener nofollow" target="_blank"' : ''}>${label}</a>`
  })
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
  s = s.replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>')
  return s
}

export function renderMarkdown (md: string): string {
  const out: string[] = []
  let para: string[] = []
  let list: { tag: 'ul' | 'ol', items: string[] } | undefined
  const flushPara = (): void => { if (para.length > 0) { out.push(`<p>${inline(para.join(' '))}</p>`); para = [] } }
  const flushList = (): void => { if (list != null) { out.push(`<${list.tag}>${list.items.map((i) => `<li>${inline(i)}</li>`).join('')}</${list.tag}>`); list = undefined } }
  for (const raw of md.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trimEnd()
    const h = /^(#{1,3})\s+(.+)$/.exec(line)
    const ul = /^\s*[-*]\s+(.+)$/.exec(line)
    const ol = /^\s*\d+[.)]\s+(.+)$/.exec(line)
    if (line.trim() === '') { flushPara(); flushList(); continue }
    if (h != null) { flushPara(); flushList(); const level = h[1].length + 1; out.push(`<h${level}>${inline(h[2])}</h${level}>`); continue }
    if (ul != null || ol != null) {
      flushPara()
      const tag = ul != null ? 'ul' : 'ol'
      if (list != null && list.tag !== tag) flushList()
      list ??= { tag, items: [] }
      list.items.push((ul ?? ol as RegExpExecArray)[1])
      continue
    }
    flushList()
    para.push(line.trim())
  }
  flushPara(); flushList()
  return out.join('\n')
}
