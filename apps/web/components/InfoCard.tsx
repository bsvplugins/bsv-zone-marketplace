'use client'

import Link from 'next/link'
import { coverSrc } from '@/lib/cover'
import { useCallback, useState } from 'react'
import type { Listing } from '@bsvzone/shared'
import { ACCESS_LABELS, formatOf, genreOf, isShort, audienceOf, isMature } from '@bsvzone/shared'
import type { CSSProperties } from 'react'
import { accentFor, coverFor, formatDuration, formatSize } from '@/lib/format'
import { lpAttrs } from '@/lib/long-press'
import { FiatPrice, Price } from '@/lib/rates'
import { toggleSavedItem, useIsSaved } from '@/lib/saved-items'
import { sectionByKind } from '@/lib/sections'
import { toast } from '@/lib/toast'
import { Icon } from './Icon'
import { hrefFor } from './ResultsList'

const ICON: Record<Listing['kind'], string> = { video: 'video', audio: 'music', ebook: 'book', file: 'file' }

function cta (l: Listing): string {
  if (l.access.priceSats === 0) return l.kind === 'video' || l.kind === 'audio' ? 'Play free' : 'Get free'
  switch (l.access.model) {
    case 'buy': return 'Buy'
    case 'rent': return 'Rent'
    default: return 'Unlock'
  }
}

/** Section-coloured art; the blobs sit in a different spot for each item. */
function artStyle (id: string, color: string, deep: string): CSSProperties {
  let h = 0
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0
  h = Math.abs(h)
  return { background: deep, ['--ic-c' as string]: color, ['--ic-ax' as string]: `${-30 + (h % 40)}%`, ['--ic-ay' as string]: `${-45 + ((h >> 3) % 30)}%`, ['--ic-bx' as string]: `${-20 + ((h >> 6) % 35)}%`, ['--ic-s' as string]: `${55 + ((h >> 9) % 25)}%` }
}

function meta (l: Listing): string | undefined {
  if (l.kind === 'video' || l.kind === 'audio') return l.meta.durationSec != null ? formatDuration(l.meta.durationSec) : undefined
  if (l.kind === 'ebook') return l.meta.pages != null ? `${l.meta.pages} pages` : undefined
  return formatSize(l.meta.size)
}

/**
 * Store card (design: Card B). Art with the section's colour chip, title,
 * creator and on-chain badge, then a footer that says what it costs and what
 * you get, with Save and one action. The card is not one big link, so the
 * buttons stay real buttons; the art and title both open the item.
 */
export function InfoCard ({ listing }: { listing: Listing }) {
  const section = sectionByKind(listing.kind)
  const href = hrefFor(listing)
  const handle = listing.creatorHandle ?? listing.creatorKey.slice(0, 8)
  const chip = listing.meta.category ?? genreOf(listing) ?? section.short
  const free = listing.access.priceSats === 0
  const m = meta(listing)
  const saved = useIsSaved(listing.id)

  const save = (): void => {
    const item = { id: listing.id, title: listing.meta.title, kind: listing.kind, href }
    const on = toggleSavedItem(item)
    toast(on ? 'Saved for later' : 'Removed from saved', { label: 'Undo', run: () => { toggleSavedItem(item) } })
  }

  return (
    <article className="info-card" data-kind={listing.kind} data-shape={isShort(listing) ? 'short' : undefined} {...lpAttrs(listing)}>
      <Link href={href} className="ic-art" tabIndex={-1} aria-hidden="true" style={artStyle(listing.id, section.color, section.deep)}>
        {listing.kind !== 'ebook' && <><span className="ic-blob ic-blob-a" /><span className="ic-blob ic-blob-b" /></>}
        <Art listing={listing} />
        <CoverImage listing={listing} className="ic-cover-img" />
        <span className="ic-chip"><span className="ic-dot" style={{ background: section.color }} />{chip}</span>
        {m != null && <span className="ic-meta">{m}</span>}
        <AudienceBadge listing={listing} className="ic-audience" />
      </Link>
      <div className="ic-body">
        <Link href={href} className="ic-title">{listing.meta.title}</Link>
        <span className="ic-by">
          <span className="ic-avatar" style={{ background: accentFor(handle) }} aria-hidden="true">{handle.charAt(0).toUpperCase()}</span>
          <span className="ic-handle">@{handle}</span>
          <span className="ic-chain"><Icon name="check" size={12} strokeWidth={3} />On-chain</span>
          {(listing.rating?.count ?? 0) > 0 && <span className="ic-rating" title={`Rated ${listing.rating?.average.toFixed(1)} by ${listing.rating?.count} ${listing.rating?.count === 1 ? 'buyer' : 'buyers'}`}><svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2.5l2.9 6.1 6.6.9-4.8 4.6 1.2 6.6L12 17.6l-5.9 3.1 1.2-6.6L2.5 9.5l6.6-.9z" /></svg>{listing.rating?.average.toFixed(1)}</span>}
        </span>
        <div className="ic-foot">
          <span className="ic-price">
            <span className="ic-amount"><Price sats={listing.access.priceSats} showFiat={false} /></span>
            {!free && <span className="ic-access">{ACCESS_LABELS[listing.access.model]}<FiatPrice sats={listing.access.priceSats} prefix=" · " /></span>}
          </span>
          <button type="button" className="ic-save" aria-pressed={saved} aria-label={saved ? `Remove ${listing.meta.title} from saved` : `Save ${listing.meta.title} for later`} onClick={save}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill={saved ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" /></svg>
          </button>
          <Link href={href} className="ic-cta" aria-label={`${cta(listing)}: ${listing.meta.title}`}>{cta(listing)}</Link>
        </div>
      </div>
    </article>
  )
}

function Art ({ listing }: { listing: Listing }) {
  if (listing.kind === 'ebook') {
    const [bg, fg] = coverFor(listing.id)
    return (
      <span className="ic-cover" style={{ background: bg, color: fg }}>
        <span className="ic-cover-title">{listing.meta.title}</span>
        <span className="ic-cover-rule" style={{ background: fg }} />
        <span className="ic-cover-by">{listing.creatorHandle ?? listing.creatorKey.slice(0, 8)}</span>
      </span>
    )
  }
  if (listing.kind === 'file') return <span className="ic-ext">.{formatOf(listing.meta.mime).toLowerCase()}</span>
  return <span className="ic-icon"><Icon name={ICON[listing.kind]} size={38} color="#fff" strokeWidth={1.6} /></span>
}

/** The listing's on-chain cover, layered over the generated art; if it fails to load the generated art shows through. */
/** "Kids" or "18+" on a listing that has that rating; nothing for General (spec §11.3). */
export function AudienceBadge ({ listing, className }: { listing: Pick<Listing, 'meta' | 'rated'>, className?: string }) {
  const a = audienceOf(listing)
  if (a === 'general') return null
  return <span className={`audience-badge audience-${a}${className != null ? ` ${className}` : ''}`} title={a === 'kids' ? 'Made for kids' : 'For adults only: 18+'}>{a === 'kids' ? 'Kids' : '18+'}</span>
}

export function CoverImage ({ listing, className, eager = false }: { listing: Pick<Listing, 'meta' | 'rated'>, className: string, eager?: boolean }) {
  const src = coverSrc(listing)
  const [failed, setFailed] = useState(false)
  // An image that failed before the page became interactive never fires onError here, and would sit as a
  // broken-image icon. Check once on mount as well.
  const seen = useCallback((img: HTMLImageElement | null) => { if (img != null && img.complete && img.naturalWidth === 0) setFailed(true) }, [])
  if (src == null || failed) return null
  // `eager` is for a cover that is the main picture on its page; the rest wait until they scroll into view.
  // 18+ covers are blurred wherever they appear (spec §11.3); the listing's own page shows them after the age check.
  return <img ref={seen} className={isMature(listing) ? `${className} cover-mature` : className} src={src} alt="" loading={eager ? 'eager' : 'lazy'} fetchPriority={eager ? 'high' : 'auto'} decoding="async" onError={() => setFailed(true)} />
}
