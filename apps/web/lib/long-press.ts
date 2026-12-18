/** Attributes that let a card open the long-press menu. */
export function lpAttrs (l: { id: string, kind: string, creatorKey: string, creatorHandle?: string, meta: { title: string } }): Record<string, string> {
  return {
    'data-lp-id': l.id,
    'data-lp-title': l.meta.title,
    'data-lp-href': `/${l.kind === 'ebook' ? 'book' : 'watch'}/${encodeURIComponent(l.id)}`,
    'data-lp-kind': l.kind,
    'data-lp-creator': l.creatorKey,
    'data-lp-handle': l.creatorHandle ?? l.creatorKey.slice(0, 8)
  }
}
