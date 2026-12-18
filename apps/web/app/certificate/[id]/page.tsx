import Link from 'next/link'
import { notFound } from 'next/navigation'
import type { Listing } from '@bsvzone/shared'
import { KIND_LABELS, LISTING_TOPIC, formatOf, lineage, listingTxid } from '@bsvzone/shared'
import { BrandLockup } from '@/components/Icon'
import { PrintButton } from '@/components/PrintButton'
import { formatSize } from '@/lib/format'
import { getListing, getListings } from '@/lib/listings'

/** Proof-of-creation certificate (spec §13.2): printable record of what was published, by whom and when. */
export default async function CertificatePage ({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const listing = await getListing(decodeURIComponent(id))
  if (listing == null) notFound()
  const versions = lineage(await getListings({ limit: 500 }), listing.id)
  const txid = listingTxid(listing.id)
  const row = (label: string, value: React.ReactNode, mono = false): React.ReactNode => (
    <div style={{ display: 'grid', gridTemplateColumns: '180px minmax(0, 1fr)', gap: 16, padding: '12px 0', borderBottom: '1px solid var(--border)' }}>
      <span className="muted" style={{ fontSize: 13 }}>{label}</span>
      <span className={mono ? 'mono' : undefined} style={{ fontSize: mono ? 13 : 15, wordBreak: 'break-all' }}>{value}</span>
    </div>
  )

  return (
    <div className="container" style={{ maxWidth: 900, display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div className="no-print" style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'space-between', alignItems: 'center' }}>
        <Link href={`/${listing.kind === 'ebook' ? 'book' : 'watch'}/${encodeURIComponent(listing.id)}`} className="muted" style={{ fontSize: 14 }}>← Back to listing</Link>
        <div style={{ display: 'flex', gap: 10 }}><Link href="/verify" className="btn">Verify a file</Link><PrintButton /></div>
      </div>

      <article className="certificate" style={{ padding: 40, borderRadius: 20, background: 'var(--surface)', border: '1px solid var(--border-strong)', display: 'flex', flexDirection: 'column', gap: 24 }}>
        <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
          <BrandLockup height={32} />
          <span className="pill pill-teal">Recorded on Bitcoin SV</span>
        </header>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span className="facet-legend" style={{ marginBottom: 0 }}>PROOF OF CREATION</span>
          <h1 style={{ fontSize: 34, lineHeight: 1.1 }}>{listing.meta.title}</h1>
          <span className="muted">{KIND_LABELS[listing.kind]}{listing.meta.category != null ? ` · ${listing.meta.category}` : ''} · {formatOf(listing.meta.mime)} · {formatSize(listing.meta.size)}</span>
        </div>
        <div>
          {row('Creator', listing.creatorHandle != null ? `@${listing.creatorHandle}` : 'No handle set (identified by the account ID below)')}
          {row('Creator account ID', listing.creatorKey, true)}
          {row('Published', listing.createdAt != null ? new Date(listing.createdAt).toUTCString() : 'Time of the listing transaction (see explorer)')}
          {row('Content fingerprint (SHA-256), as declared by the creator', listing.sha256 !== '' ? listing.sha256 : 'Not recorded', true)}
          {row('Listing ID', listing.id, true)}
          {row('Listing transaction', txid != null ? <a href={`https://whatsonchain.com/tx/${txid}`}>{txid}</a> : '—', true)}
          {row('Overlay topic', LISTING_TOPIC, true)}
          {row('Storage', listing.storage.mode === 'outputs' ? 'Bitcoin SV data outputs' : 'UHRP (hash-addressed hosting), hash on-chain')}
        </div>
        {versions.length > 1 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <span className="facet-legend" style={{ marginBottom: 0 }}>VERSION HISTORY</span>
            <ol style={{ margin: 0, paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 6 }}>
              {versions.map((v: Listing, i: number) => (
                <li key={v.id} style={{ fontSize: 14 }}>
                  <strong>Version {i + 1}</strong>{v.id === listing.id ? ' (this certificate)' : ''} · <span className="mono" style={{ fontSize: 12 }}>{v.id}</span>{v.createdAt != null ? ` · ${new Date(v.createdAt).toLocaleDateString()}` : ''}
                </li>
              ))}
            </ol>
          </div>
        )}
        <p style={{ margin: 0, fontSize: 13, lineHeight: 1.6, color: 'var(--text-3)' }}>
          This certificate restates what is recorded on the Bitcoin SV blockchain. Anyone can check it independently: look up the listing transaction on a block explorer, and compare a copy of the file at bsv.zone/verify. It records who published the file and when. It is not a legal determination of copyright ownership.
        </p>
      </article>
    </div>
  )
}
