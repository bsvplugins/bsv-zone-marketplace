import Link from 'next/link'

/** Previous / next for paged results. `href(page)` builds the link for a page. */
export function Pager ({ page, pages, href }: { page: number, pages: number, href: (page: number) => string }) {
  if (pages <= 1) return null
  return (
    <nav aria-label="Result pages" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 14, paddingTop: 8 }}>
      {page > 1 ? <Link className="btn" href={href(page - 1)} rel="prev">Previous</Link> : <span className="btn" aria-disabled="true" style={{ opacity: 0.45 }}>Previous</span>}
      <span className="muted" style={{ fontSize: 14, fontVariantNumeric: 'tabular-nums' }}>Page {page} of {pages}</span>
      {page < pages ? <Link className="btn" href={href(page + 1)} rel="next">Next</Link> : <span className="btn" aria-disabled="true" style={{ opacity: 0.45 }}>Next</span>}
    </nav>
  )
}
