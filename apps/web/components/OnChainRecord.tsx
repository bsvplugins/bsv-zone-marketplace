import type { Listing } from '@bsvzone/shared'
import { LISTING_TOPIC, shortKey } from '@bsvzone/shared'

export function OnChainRecord ({ listing }: { listing: Listing }) {
  const [txid] = listing.id.split('.')
  const storage = listing.storage.mode === 'uhrp'
    ? `UHRP hosted${listing.encrypted ? ', encrypted' : ''}`
    : `${listing.encrypted ? 'Encrypted d' : 'D'}ata outputs (OP_FALSE OP_RETURN)`
  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <h2 style={{ fontSize: 18 }}>On-chain record</h2>
        <span style={{ display: 'flex', gap: 14 }}>
        <a href={`/certificate/${encodeURIComponent(listing.id)}`} style={{ fontSize: 13, fontWeight: 600 }}>Proof of creation</a>
        {/^[0-9a-f]{64}$/.test(txid) && (
          <a href={`https://whatsonchain.com/tx/${txid}`} target="_blank" rel="noreferrer" style={{ fontSize: 13, fontWeight: 600 }}>View on explorer</a>
        )}
        </span>
      </div>
      <dl className="dl">
        <dt>Listing</dt><dd className="mono">{listing.id}</dd>
        <dt>SHA-256</dt><dd className="mono">{listing.sha256 !== '' ? listing.sha256 : '—'}</dd>
        <dt>Storage</dt><dd>{storage}</dd>
        <dt>Overlay topic</dt><dd className="mono">{LISTING_TOPIC}</dd>
        <dt>Access</dt><dd>{listing.encrypted ? 'Key released to the buyer’s wallet after payment' : 'Public'}</dd>
        <dt>Creator</dt><dd className="mono">{listing.creatorKey.startsWith('sample-') ? '—' : shortKey(listing.creatorKey, 8, 6)}</dd>
        <dt>Payout split</dt>
        <dd>{listing.access.payees.length === 0 ? '—' : `1% platform · ${listing.access.payees.map((p) => `${p.label ?? shortKey(p.identityKey)} ${(p.bps / 100).toFixed(p.bps % 100 === 0 ? 0 : 2)}%`).join(' · ')} of the rest`}</dd>
      </dl>
    </div>
  )
}
