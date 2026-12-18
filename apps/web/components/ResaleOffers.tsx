import type { Listing, ResaleOffer } from '@bsvzone/shared'
import { shortKey } from '@bsvzone/shared'
import { env } from '@/lib/env'
import { Price } from '@/lib/rates'
import { ResaleBuy } from './ResaleBuy'

async function offersFor (listingId: string): Promise<ResaleOffer[]> {
  try {
    const res = await fetch(`${env.apiUrl}/listings/${encodeURIComponent(listingId)}/offers`, { cache: 'no-store', signal: AbortSignal.timeout(1500) })
    return res.ok ? ((await res.json()) as ResaleOffer[]) : []
  } catch {
    return []
  }
}

/** Resale copies of a listing (spec §13.5): every sale pays the creators a royalty. */
export async function ResaleOffers ({ listing }: { listing: Listing }) {
  if (listing.access.resale?.allowed !== true) return null
  const offers = await offersFor(listing.id)
  const royalty = (listing.access.resale.royaltyBps / 100).toFixed(listing.access.resale.royaltyBps % 100 === 0 ? 0 : 1)
  return (
    <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 }}>
        <h2 style={{ fontSize: 18 }}>Pre-owned copies</h2>
        <span className="muted" style={{ fontSize: 13 }}>{royalty}% of every resale goes to the creators</span>
      </div>
      {offers.length === 0
        ? <p className="muted" style={{ margin: 0, fontSize: 14 }}>No one is reselling a copy right now. Owners can resell, gift or lend their licence from their vault.</p>
        : offers.map((o) => (
          <div key={o.id} className="list-row" style={{ padding: '10px 0', flexWrap: 'wrap' }}>
            <span style={{ flex: 1, minWidth: 160, display: 'flex', flexDirection: 'column', gap: 2 }}>
              <strong style={{ fontWeight: 600 }}>Licence {o.licenceId.split('#')[1] != null ? `#${o.licenceId.split('#')[1]}` : ''}</strong>
              <span className="muted" style={{ fontSize: 12 }}>Sold by {o.sellerHandle != null ? `@${o.sellerHandle}` : shortKey(o.sellerKey, 6, 4)}</span>
            </span>
            <span style={{ fontSize: 14 }}><Price sats={o.priceSats} /></span>
            <ResaleBuy listing={listing} offerId={o.id} priceSats={o.priceSats} />
          </div>
        ))}
    </section>
  )
}
