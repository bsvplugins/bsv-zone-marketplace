import Link from 'next/link'
import { isForKids, isMature, isShort } from '@bsvzone/shared'
import { notFound, permanentRedirect } from 'next/navigation'
import { Comments } from '@/components/Comments'
import { Ratings } from '@/components/Ratings'
import { SeriesStrip } from '@/components/SeriesStrip'
import { FollowButton } from '@/components/FollowButton'
import { ListingActions } from '@/components/ListingActions'
import { ReportButton } from '@/components/ReportButton'
import { OnChainRecord } from '@/components/OnChainRecord'
import { ResaleOffers } from '@/components/ResaleOffers'
import { WatchView } from '@/components/WatchView'
import { Price } from '@/lib/rates'
import { accentFor, extFromMime, formatDuration, formatSize, toneFor } from '@/lib/format'
import { getListing, getListings } from '@/lib/listings'
import type { Metadata } from 'next'
import { listingMetadata, listingPath, privatePage } from '@/lib/site'
import { AudienceBadge, CoverImage } from '@/components/InfoCard'
import { MatureGate } from '@/components/MatureGate'
import { HeldGate } from '@/components/HeldGate'
import { VerifiedBadge } from '@/components/VerifiedBadge'
import { memberStatus } from '@/lib/member-status'
import { JsonLd, listingJsonLd } from '@/lib/jsonld'


export async function generateMetadata ({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params
  const listing = await getListing(decodeURIComponent(id)).catch(() => undefined)
  return listing == null ? privatePage('Not found') : listingMetadata(listing)
}

export default async function WatchPage ({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const [listing, status] = await Promise.all([getListing(decodeURIComponent(id)), memberStatus()])
  if (listing == null) notFound()
  // Ebooks have their own page with a reader; a /watch link to one (an old link, a pasted ID) goes there.
  if (listing.kind === 'ebook') permanentRedirect(listingPath(listing))
  const next = (await getListings({ kind: listing.kind })).filter((l) => l.id !== listing.id).slice(0, 7)
  const handle = listing.creatorHandle ?? listing.creatorKey.slice(0, 8)

  return (
    <HeldGate held={listing.held === true}>
    <MatureGate mature={isMature(listing)} title={listing.meta.title}>
    <div className="container row-wrap" style={{ maxWidth: 1600 }}>
      <JsonLd data={listingJsonLd(listing)} />
      <div style={{ flex: '999 1 640px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 20 }}>
        <WatchView listing={listing} />
        <SeriesStrip listingId={listing.id} />

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <span className="pill">{extFromMime(listing.meta.mime)} · {formatSize(listing.meta.size)}{listing.meta.durationSec != null ? ` · ${formatDuration(listing.meta.durationSec)}` : ''}</span>
            <span className="pill pill-teal">On-chain</span>
            <AudienceBadge listing={listing} />
            {(listing.meta.tags ?? []).map((t) => <span key={t} className="pill">{t}</span>)}
          </div>
          <h1 style={{ fontSize: 30, lineHeight: 1.15 }}>{listing.meta.title}</h1>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 14, paddingBottom: 20, borderBottom: '1px solid var(--border)' }}>
          <span className="avatar" style={{ width: 48, height: 48, fontSize: 18, background: accentFor(handle) }}>{handle.charAt(0).toUpperCase()}</span>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <Link href={`/creator/${listing.creatorKey}`} style={{ fontWeight: 600, color: 'var(--text)' }}>@{handle}</Link>{status.verified.has(listing.creatorKey) && <> <VerifiedBadge size={16} /></>}
            <span className="muted" style={{ fontSize: 13 }}>Creator</span>
          </div>
          <FollowButton creatorKey={listing.creatorKey} />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginLeft: 'auto' }}>
            <ListingActions id={listing.id} title={listing.meta.title} kind={listing.kind} href={`/watch/${encodeURIComponent(listing.id)}`} creatorKey={listing.creatorKey} ownerKeys={[listing.creatorKey, ...listing.access.payees.map((x) => x.identityKey)]} referralBps={listing.access.model === 'metered' ? 0 : listing.access.referralBps} />
            <ReportButton listingId={listing.id} />
          </div>
        </div>

        <div className="grid-2" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 340px), 1fr))' }}>
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <h2 style={{ fontSize: 18 }}>About</h2>
            <p style={{ margin: 0, fontSize: 14, lineHeight: 1.7, color: 'var(--text-2)' }}>{listing.meta.description ?? 'No description yet.'}</p>
            <p style={{ margin: 0, fontSize: 14 }}><Price sats={listing.access.priceSats} /></p>
          </div>
          <OnChainRecord listing={listing} />
        </div>

        <ResaleOffers listing={listing} />

        <Ratings listingId={listing.id} />

      <Comments listingId={listing.id} creatorKey={listing.creatorKey} off={isForKids(listing)} />
      </div>

      {next.length > 0 && <aside aria-label="Up next" style={{ flex: '1 1 340px', maxWidth: 420, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <h2 style={{ fontSize: 18 }}>Up next</h2>
        {next.map((n) => (
          <Link key={n.id} href={listingPath(n)} style={{ display: 'flex', gap: 12, color: 'var(--text)', textDecoration: 'none' }}>
            <div className="thumb" data-shape={isShort(n) ? 'short' : undefined} style={{ flex: 'none', width: isShort(n) ? 84 : 168, borderRadius: 10, background: toneFor(n.id) }}>
              <CoverImage listing={n} className="ic-cover-img" />
              {n.meta.durationSec != null && <span className="thumb-badge mono" style={{ right: 6, bottom: 6, fontSize: 12 }}>{formatDuration(n.meta.durationSec)}</span>}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
              <span style={{ fontSize: 14, fontWeight: 600, lineHeight: 1.35 }}>{n.meta.title}</span>
              <span className="muted" style={{ fontSize: 12 }}>@{n.creatorHandle ?? n.creatorKey.slice(0, 8)}</span>
              <span style={{ fontSize: 12 }}><Price sats={n.access.priceSats} /></span>
            </div>
          </Link>
        ))}
      </aside>}
    </div>
    </MatureGate>
    </HeldGate>
  )
}
