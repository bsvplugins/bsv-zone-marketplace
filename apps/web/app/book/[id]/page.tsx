import Link from 'next/link'
import { notFound, permanentRedirect } from 'next/navigation'
import { CoverImage, InfoCard } from '@/components/InfoCard'
import { BookView } from '@/components/BookView'
import { OnChainRecord } from '@/components/OnChainRecord'
import { Comments } from '@/components/Comments'
import { Ratings } from '@/components/Ratings'
import { SeriesStrip } from '@/components/SeriesStrip'
import { ListingActions } from '@/components/ListingActions'
import { ReportButton } from '@/components/ReportButton'
import { ResaleOffers } from '@/components/ResaleOffers'
import { coverFor, extFromMime, formatSize } from '@/lib/format'
import { getListing, getListings } from '@/lib/listings'
import type { Metadata } from 'next'
import { listingMetadata, listingPath, privatePage } from '@/lib/site'
import { JsonLd, listingJsonLd } from '@/lib/jsonld'
import { MatureGate } from '@/components/MatureGate'
import { HeldGate } from '@/components/HeldGate'
import { isForKids, isMature } from '@bsvzone/shared'


export async function generateMetadata ({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params
  const listing = await getListing(decodeURIComponent(id)).catch(() => undefined)
  return listing == null ? privatePage('Not found') : listingMetadata(listing)
}

export default async function BookPage ({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const listing = await getListing(decodeURIComponent(id))
  if (listing == null) notFound()
  // Only ebooks have a book page; anything else belongs on the player page.
  if (listing.kind !== 'ebook') permanentRedirect(listingPath(listing))
  const handle = listing.creatorHandle ?? listing.creatorKey.slice(0, 8)
  const related = (await getListings({ kind: 'ebook' })).filter((l) => l.id !== listing.id).slice(0, 6)
  const [bg, fg] = coverFor(listing.id)

  return (
    <HeldGate held={listing.held === true}>
    <MatureGate mature={isMature(listing)} title={listing.meta.title}>
    <div className="container" style={{ display: 'flex', flexDirection: 'column', gap: 48, paddingTop: 24 }}>
      <JsonLd data={listingJsonLd(listing)} />
      <nav aria-label="Breadcrumb" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginBottom: -24, fontSize: 14, color: 'var(--muted)' }}>
        <Link href="/" style={{ color: 'var(--muted)' }}>Discover</Link><span aria-hidden="true">/</span>
        <Link href="/?kind=ebook" style={{ color: 'var(--muted)' }}>Ebooks</Link><span aria-hidden="true">/</span>
        <span aria-current="page" style={{ color: 'var(--text-2)' }}>{listing.meta.title}</span>
      </nav>
      <section className="book-hero">
        <div className="book-cover" style={{ position: 'relative', overflow: 'hidden', background: bg, color: fg }}>
          <span className="book-cover-author">{(listing.creatorHandle ?? '').toUpperCase()}</span>
          <span className="book-cover-title">{listing.meta.title}</span>
          {/* The creator's own cover, over the generated one; if it fails to load the generated one shows. */}
          <CoverImage listing={listing} className="ic-cover-img" eager />
        </div>
        <div className="book-head">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <span className="pill">{extFromMime(listing.meta.mime)}{listing.meta.pages != null ? ` · ${listing.meta.pages} pages` : ''} · {formatSize(listing.meta.size)}</span>
            <span className="pill pill-teal">On-chain</span>
            {listing.access.preview?.pages != null && <span className="pill">First {listing.access.preview.pages} pages free</span>}
            {listing.access.model === 'chapter' && listing.access.metered != null && <span className="pill">{listing.access.metered.segmentCount - 1} chapters{listing.access.metered.freeSegments > 1 ? ` · first ${listing.access.metered.freeSegments - 1} free` : ''}</span>}
          </div>
          <h1 className="book-title">{listing.meta.title}</h1>
          <div style={{ fontSize: 16, color: 'var(--text-3)' }}>by <Link href={`/creator/${listing.creatorKey}`} style={{ color: 'var(--gold-ink)', fontWeight: 700 }}>@{handle}</Link></div>
        </div>
        <div className="book-buy"><BookView listing={listing} /></div>
        {listing.meta.description != null && <p className="book-desc">{listing.meta.description}</p>}
      </section>

      <section className="grid-2">
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h2 style={{ fontSize: 18 }}>What you own when you buy</h2>
          <ul style={{ margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 8, fontSize: 14, lineHeight: 1.6, color: 'var(--text-2)' }}>
            <li>A purchase receipt stored in your wallet, tied to your identity key</li>
            <li>The decryption key for the file, released to that wallet only</li>
            <li>Reading on any device where you connect the same wallet</li>
          </ul>
        </div>
        <OnChainRecord listing={listing} />
      </section>

      <SeriesStrip listingId={listing.id} />

      <ResaleOffers listing={listing} />

      <Ratings listingId={listing.id} />

      <Comments listingId={listing.id} creatorKey={listing.creatorKey} off={isForKids(listing)} />

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'flex-start' }}>
        <ListingActions id={listing.id} title={listing.meta.title} kind={listing.kind} href={`/book/${encodeURIComponent(listing.id)}`} creatorKey={listing.creatorKey} ownerKeys={[listing.creatorKey, ...listing.access.payees.map((x) => x.identityKey)]} referralBps={listing.access.model === 'metered' ? 0 : listing.access.referralBps} />
        <ReportButton listingId={listing.id} />
      </div>

      {related.length > 0 && (
        <section className="section">
          <h2 style={{ fontSize: 22 }}>Readers also bought</h2>
          <div className="grid-cards">{related.map((l) => <InfoCard key={l.id} listing={l} />)}</div>
        </section>
      )}
    </div>
    </MatureGate>
    </HeldGate>
  )
}
