import Link from 'next/link'
import { lpAttrs } from '@/lib/long-press'
import type { Listing } from '@bsvzone/shared'
import { ACCESS_LABELS, KIND_LABELS, formatOf, genreOf, isShort } from '@bsvzone/shared'
import { coverFor, formatDuration, formatSize, toneFor } from '@/lib/format'
import { Price } from '@/lib/rates'
import { listingPath } from '@/lib/site'
import { CoverImage, AudienceBadge } from './InfoCard'

export const hrefFor = (l: Listing): string => listingPath(l)

function ago (iso?: string): string {
  if (iso == null) return ''
  const days = Math.floor((Date.now() - Date.parse(iso)) / 86_400_000)
  return days <= 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`
}

export function Thumb ({ l }: { l: Listing }) {
  if (l.kind === 'ebook') {
    const [bg, fg] = coverFor(l.id)
    return (
      <div className="result-thumb result-thumb-ebook" style={{ position: 'relative', flex: 'none', width: 84, height: 126, borderRadius: '4px 10px 10px 4px', background: bg, color: fg, padding: 10, overflow: 'hidden', fontFamily: 'var(--font-display)', fontSize: 12, fontWeight: 700, lineHeight: 1.15 }}>{l.meta.title}<CoverImage listing={l} className="ic-cover-img" /></div>
    )
  }
  if (l.kind === 'video') {
    return (
      <div className="thumb result-thumb result-thumb-video" data-shape={isShort(l) ? 'short' : undefined} style={{ flex: 'none', width: isShort(l) ? 112 : 224, background: toneFor(l.id) }}>
        {l.meta.durationSec != null && <span className="thumb-badge mono" style={{ right: 8, bottom: 8 }}>{formatDuration(l.meta.durationSec)}</span>}
        <CoverImage listing={l} className="ic-cover-img" />
      </div>
    )
  }
  return (
    <div className="result-thumb result-thumb-square" style={{ position: 'relative', overflow: 'hidden', flex: 'none', width: 126, height: 126, borderRadius: 14, border: '1px solid var(--border)', background: toneFor(l.id), display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <span className="mono" style={{ fontSize: 18, fontWeight: 600, color: '#fff' }}>.{formatOf(l.meta.mime)}</span>
      <CoverImage listing={l} className="ic-cover-img" />
    </div>
  )
}

/** Search and section results as rows (spec §7.1). */
export function ResultsList ({ results, showKind = true }: { results: Listing[], showKind?: boolean }) {
  return (
    <div className="results-list">
              {results.map((l) => (
                <Link key={l.id} href={hrefFor(l)} className={`result-row result-${l.kind}`} {...lpAttrs(l)}>
                  <Thumb l={l} />
                  <div className="result-body" style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <span style={{ fontSize: 17, fontWeight: 600, lineHeight: 1.3 }}>{l.meta.title}</span>
                    <span className="muted" style={{ fontSize: 13 }}>@{l.creatorHandle ?? l.creatorKey.slice(0, 8)}{l.createdAt != null ? ` · ${ago(l.createdAt)}` : ''}{(l.sales ?? 0) > 0 ? ` · ${l.sales} sold` : ''}</span>
                    <span style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      <AudienceBadge listing={l} />
                      {showKind && <span className="tag">{KIND_LABELS[l.kind]}</span>}
                      {l.meta.category != null && <span className="tag">{l.meta.category}</span>}
                      {genreOf(l) != null && <span className="tag">{genreOf(l)}</span>}
                      <span className="tag mono">{formatOf(l.meta.mime)}</span>
                      <span className="tag">{l.meta.durationSec != null ? formatDuration(l.meta.durationSec) : l.meta.pages != null ? `${l.meta.pages} pages` : formatSize(l.meta.size)}</span>
                      <span className="tag" style={{ background: 'var(--teal-bg)', color: 'var(--teal-ink)' }}>{l.storage.mode === 'outputs' ? 'Fully on-chain' : 'UHRP hosted'}</span>
                      {(l.offers ?? 0) > 0
                        ? <span className="tag tag-gold">Resale copies on sale</span>
                        : l.access.resale?.allowed === true && <span className="tag tag-gold">Resellable</span>}
                    </span>
                  </div>
                  <div className="result-price" style={{ flex: 'none', display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4, minWidth: 130, fontSize: 14 }}>
                    <Price sats={l.access.priceSats} />
                    {l.access.model !== 'free' && <span style={{ fontSize: 12, color: 'var(--text-2)' }}>{ACCESS_LABELS[l.access.model]}</span>}
                  </div>
                </Link>
              ))}
            </div>
  )
}
