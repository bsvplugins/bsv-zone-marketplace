import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { BundleBuy } from '@/components/BundleBuy'
import { ResultsList } from '@/components/ResultsList'
import { Price } from '@/lib/rates'
import { getSeries } from '@/lib/series'
import { privatePage } from '@/lib/site'
import { SITE } from '@/lib/brand'

export async function generateMetadata ({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const series = await getSeries((await params).id)
  if (series == null) return privatePage('Not found')
  const description = series.description ?? `${series.listings.length} ${series.listings.length === 1 ? 'item' : 'items'} by @${series.creatorHandle ?? 'a creator'} on ${SITE}.`
  return { title: series.title, description, alternates: { canonical: `/series/${series.id}` }, openGraph: { title: series.title, description, url: `/series/${series.id}` } }
}

/** A series (spec §13.16): a creator's listings in order, and the bundle price for all of them when there is one. */
export default async function SeriesPage ({ params }: { params: Promise<{ id: string }> }) {
  const series = await getSeries((await params).id)
  if (series == null) notFound()
  const handle = series.creatorHandle ?? series.creatorKey.slice(0, 8)
  const saving = series.bundlePriceSats != null && series.separateSats > 0 ? Math.round((1 - series.bundlePriceSats / series.separateSats) * 100) : 0
  return (
    <div className="container" style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <span className="pill" style={{ alignSelf: 'flex-start' }}>Series · {series.listings.length} {series.listings.length === 1 ? 'part' : 'parts'}</span>
        <h1 style={{ fontSize: 36, letterSpacing: '-0.02em' }}>{series.title}</h1>
        <span className="muted">by <Link href={`/creator/${series.creatorKey}`}>@{handle}</Link></span>
        {series.description != null && <p style={{ margin: 0, maxWidth: 760, lineHeight: 1.65, color: 'var(--text-2)' }}>{series.description}</p>}
      </div>

      {series.bundlePriceSats != null && series.bundleOnSale && (
        <section className="card series-bundle" aria-labelledby="bundle-title">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
            <h2 id="bundle-title" style={{ fontSize: 20 }}>Get the whole series</h2>
            <span className="muted">All {series.listings.length} for <strong><Price sats={series.bundlePriceSats} /></strong> instead of <Price sats={series.separateSats} showFiat={false} />{saving > 0 ? `: save ${saving}%` : ''}. One payment, and each part is yours to keep.</span>
          </div>
          <BundleBuy seriesId={series.id} listingIds={series.listings.map((l) => l.id)} title={series.title} priceSats={series.bundlePriceSats} />
        </section>
      )}

      {series.listings.length === 0
        ? <p className="muted">Nothing in this series is available right now.</p>
        : <ResultsList results={series.listings} />}
    </div>
  )
}
