import Link from 'next/link'
import { Price } from '@/lib/rates'
import { seriesOfListing } from '@/lib/series'

const hrefFor = (l: { id: string, kind: string }): string => `/${l.kind === 'ebook' ? 'book' : 'watch'}/${encodeURIComponent(l.id)}`

/** On a listing page: the series it belongs to (spec §13.16), its place, the previous and next parts, and the bundle offer. */
export async function SeriesStrip ({ listingId }: { listingId: string }) {
  const places = await seriesOfListing(listingId)
  if (places.length === 0) return null
  return (
    <>
      {places.map((s) => (
        <nav key={s.id} className="card series-strip" aria-label={`Series: ${s.title}`}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0, flex: '1 1 220px' }}>
            <span className="muted" style={{ fontSize: 12, fontWeight: 600, letterSpacing: '0.05em' }}>PART {s.index} OF {s.count}</span>
            <Link href={`/series/${s.id}`} style={{ fontWeight: 600, color: 'var(--text)' }}>{s.title}</Link>
            {s.bundlePriceSats != null && <span className="hint">Whole series for <Price sats={s.bundlePriceSats} showFiat={false} /></span>}
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {s.previous != null && <Link href={hrefFor(s.previous)} className="btn" title={s.previous.title}>← Previous</Link>}
            {s.next != null && <Link href={hrefFor(s.next)} className="btn btn-light" title={s.next.title}>Next →</Link>}
            <Link href={`/series/${s.id}`} className="btn">See all</Link>
          </div>
        </nav>
      ))}
    </>
  )
}
