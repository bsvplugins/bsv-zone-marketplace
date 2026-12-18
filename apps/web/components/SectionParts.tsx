import Link from 'next/link'
import type { ReactNode } from 'react'
import type { ContentKind, Listing, PresaleView } from '@bsvzone/shared'
import { formatOf, isShort } from '@bsvzone/shared'
import { accentFor, coverFor, formatDuration, formatSize, toneFor } from '@/lib/format'
import { Price } from '@/lib/rates'
import { sectionHref, type Section } from '@/lib/sections'
import { CoverImage, InfoCard } from './InfoCard'
import { Icon, Play } from './Icon'
import { PresaleProgress } from './PresaleProgress'
import { TileRail } from './TileRail'
import { hrefFor } from './ResultsList'

const handle = (l: Listing): string => l.creatorHandle ?? l.creatorKey.slice(0, 8)

export function ItemCard ({ listing }: { listing: Listing }) {
  return <InfoCard listing={listing} />
}

/** A titled, horizontally scrolling row of items with a "See all" link. */
export function Shelf ({ id, title, subtitle, href, kind, items }: { id: string, title: string, subtitle?: string, href: string, kind: ContentKind, items: Listing[] }) {
  if (items.length === 0) return null
  return (
    <section className="shelf" aria-labelledby={id}>
      <div className="shelf-head">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
          <h2 id={id} style={{ fontSize: 22 }}>{title}</h2>
          {subtitle != null && <span className="muted" style={{ fontSize: 14 }}>{subtitle}</span>}
        </div>
        <Link href={href} className="shelf-all">See all <span aria-hidden="true">→</span></Link>
      </div>
      <div className={`shelf-row shelf-${kind}`}>
        {items.map((l) => <ItemCard key={l.id} listing={l} />)}
      </div>
    </section>
  )
}

/** Category (or genre) tiles with item counts and a few genres to jump into. */
export function CategoryTiles ({ section, title, tiles }: {
  section: Section
  title: string
  tiles: Array<{ label: string, href: string, count: number, children?: Array<{ label: string, href: string }> }>
}) {
  return (
    <TileRail id={`${section.slug}-browse`} title={title}>
        {tiles.map((t, i) => (
          <div key={t.label} className="cat-tile" data-empty={t.count === 0} style={{ ['--tile' as string]: section.color, ['--tile-bg' as string]: toneFor(`${section.slug}-${t.label}-${i}`) }}>
            <Link href={t.href} className="cat-tile-main">
              <span className="cat-tile-name">{t.label}</span>
              <span className="mono muted" style={{ fontSize: 12 }}>{t.count} {t.count === 1 ? 'item' : 'items'}</span>
            </Link>
            {t.children != null && t.children.length > 0 && (
              <span className="cat-tile-subs">
                {t.children.slice(0, 4).map((c) => <Link key={c.label} href={c.href}>{c.label}</Link>)}
              </span>
            )}
          </div>
        ))}
    </TileRail>
  )
}

/** Section hero: title, tagline, stats, calls to action and a featured item. */
export function SectionHero ({ section, title, eyebrow, tagline, stats, featured, crumbs, children }: {
  section: Section
  title: string
  eyebrow: string
  tagline: string
  stats: Array<{ label: string, value: string }>
  featured?: Listing
  crumbs?: Array<{ label: string, href?: string }>
  children?: ReactNode
}) {
  return (
    <section className="section-hero" style={{ ['--accent' as string]: section.color, ['--accent-ink' as string]: section.ink, ['--accent-deep' as string]: section.deep }} aria-labelledby={`${section.slug}-title`}>
      <div className="section-hero-text">
        {crumbs != null && (
          <nav aria-label="Breadcrumb" className="muted" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, fontSize: 13 }}>
            {crumbs.map((c, i) => (
              <span key={c.label} style={{ display: 'inline-flex', gap: 8 }}>
                {c.href != null ? <Link href={c.href} style={{ color: 'inherit' }}>{c.label}</Link> : <span aria-current="page">{c.label}</span>}
                {i < crumbs.length - 1 && <span aria-hidden="true">/</span>}
              </span>
            ))}
          </nav>
        )}
        <span className="section-eyebrow"><Icon name={section.icon} size={16} color={section.ink} />{eyebrow}</span>
        <h1 id={`${section.slug}-title`} className="section-title">{title}</h1>
        <p className="section-tagline">{tagline}</p>
        <dl className="section-stats">
          {stats.map((s) => <div key={s.label}><dt>{s.label}</dt><dd>{s.value}</dd></div>)}
        </dl>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>{children}</div>
      </div>
      {featured != null && (
        <Link href={hrefFor(featured)} className="section-featured" aria-label={`Featured: ${featured.meta.title}`}>
          <FeaturedArt listing={featured} />
          <span style={{ display: 'flex', flexDirection: 'column', gap: 4, padding: '14px 16px 16px' }}>
            <span className="section-eyebrow" style={{ fontSize: 11 }}>FEATURED{featured.meta.category != null ? ` · ${featured.meta.category.toUpperCase()}` : ''}</span>
            <span style={{ fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: 17, lineHeight: 1.3 }}>{featured.meta.title}</span>
            <span className="muted" style={{ fontSize: 13, display: 'flex', alignItems: 'center', gap: 8 }}>
              <span className="avatar" style={{ width: 22, height: 22, fontSize: 11, background: accentFor(handle(featured)) }}>{handle(featured).charAt(0).toUpperCase()}</span>
              @{handle(featured)} · <Price sats={featured.access.priceSats} showFiat={false} />
            </span>
          </span>
        </Link>
      )}
    </section>
  )
}

function FeaturedArt ({ listing }: { listing: Listing }) {
  if (listing.kind === 'ebook') {
    const [bg, fg] = coverFor(listing.id)
    return (
      <span className="featured-art" style={{ background: 'var(--surface-2, #161A22)', alignItems: 'center', justifyContent: 'center' }}>
        <span className="book-cover" style={{ position: 'relative', overflow: 'hidden', background: bg, color: fg, width: 120, height: 170, boxShadow: '0 18px 40px rgba(0,0,0,.45)' }}>
          <span style={{ fontFamily: 'var(--font-display)', fontSize: 15, fontWeight: 700, lineHeight: 1.1 }}>{listing.meta.title}</span>
          <CoverImage listing={listing} className="ic-cover-img" />
        </span>
      </span>
    )
  }
  if (listing.kind === 'audio') {
    return (
      <span className="featured-art" style={{ background: toneFor(listing.id), alignItems: 'center', justifyContent: 'center' }}>
        <span className="audio-disc" style={{ width: 132, height: 132 }} aria-hidden="true"><span /></span>
        <CoverImage listing={listing} className="ic-cover-img" />
        <span className="audio-play" style={{ opacity: 1 }} aria-hidden="true"><Play size={20} color="#111318" /></span>
      </span>
    )
  }
  if (listing.kind === 'file') {
    return (
      <span className="featured-art" style={{ background: toneFor(listing.id), alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 8 }}>
        <span className="ext" style={{ fontSize: 22, padding: '10px 16px' }}>.{formatOf(listing.meta.mime).toLowerCase()}</span>
        <span className="mono muted" style={{ fontSize: 12 }}>{formatSize(listing.meta.size)}</span>
        <CoverImage listing={listing} className="ic-cover-img" />
      </span>
    )
  }
  if (isShort(listing)) {
    // A Short stays upright inside the wide frame, like a phone standing on a shelf.
    return (
      <span className="featured-art" style={{ background: 'var(--surface-2, #161A22)', alignItems: 'center', justifyContent: 'center' }}>
        <span className="thumb" data-shape="short" style={{ height: '86%', width: 'auto', borderRadius: 12, background: toneFor(listing.id), display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 18px 40px rgba(0,0,0,.45)' }}>
          <CoverImage listing={listing} className="ic-cover-img" />
          <span className="audio-play" style={{ opacity: 1, position: 'static', width: 44, height: 44 }} aria-hidden="true"><Play size={16} color="#111318" /></span>
          {listing.meta.durationSec != null && <span className="thumb-badge mono" style={{ right: 6, bottom: 6, fontSize: 12 }}>{formatDuration(listing.meta.durationSec)}</span>}
        </span>
      </span>
    )
  }
  return (
    <span className="featured-art" style={{ background: toneFor(listing.id), alignItems: 'center', justifyContent: 'center' }}>
      <span className="audio-play" style={{ opacity: 1, position: 'static', width: 54, height: 54 }} aria-hidden="true"><Play size={20} color="#111318" /></span>
      <CoverImage listing={listing} className="ic-cover-img" />
      {listing.meta.durationSec != null && <span className="thumb-badge mono" style={{ right: 10, bottom: 10 }}>{formatDuration(listing.meta.durationSec)}</span>}
    </span>
  )
}

/** Pre-sales of this type that are still open. */
export function PresaleShelf ({ section, presales }: { section: Section, presales: PresaleView[] }) {
  if (presales.length === 0) return null
  return (
    <section className="shelf" aria-labelledby={`${section.slug}-presales`}>
      <div className="shelf-head">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <h2 id={`${section.slug}-presales`} style={{ fontSize: 22 }}>Back it before it’s finished</h2>
          <span className="muted" style={{ fontSize: 14 }}>Pre-sales in {section.label.toLowerCase()}: your pledge is escrowed on chain and refunded if it isn’t released.</span>
        </div>
        <Link href="/presales" className="shelf-all">All pre-sales <span aria-hidden="true">→</span></Link>
      </div>
      <div className="shelf-row shelf-file">
        {presales.map((p) => (
          <Link key={p.id} href={`/presales/${encodeURIComponent(p.id)}`} className="card file-tile">
            <span className="tag tag-gold" style={{ alignSelf: 'flex-start' }}>Pre-sale{p.category != null ? ` · ${p.category}` : ''}</span>
            <span style={{ fontWeight: 600, lineHeight: 1.35 }}>{p.title}</span>
            <PresaleProgress p={p} />
          </Link>
        ))}
      </div>
    </section>
  )
}

/** Creators with the most sales in this section. */
export function TopCreators ({ section, listings }: { section: Section, listings: Listing[] }) {
  const by = new Map<string, { key: string, handle: string, items: number, sales: number }>()
  for (const l of listings) {
    const c = by.get(l.creatorKey) ?? { key: l.creatorKey, handle: handle(l), items: 0, sales: 0 }
    c.items++; c.sales += l.sales ?? 0
    by.set(l.creatorKey, c)
  }
  const top = [...by.values()].sort((a, b) => b.sales - a.sales || b.items - a.items).slice(0, 8)
  if (top.length < 2) return null
  return (
    <section className="shelf" aria-labelledby={`${section.slug}-creators`}>
      <div className="shelf-head"><h2 id={`${section.slug}-creators`} style={{ fontSize: 22 }}>Creators to follow</h2></div>
      <div className="creator-strip">
        {top.map((c) => (
          <Link key={c.key} href={`/creator/${c.key}`} className="creator-chip">
            <span className="avatar" style={{ width: 44, height: 44, fontSize: 18, background: accentFor(c.handle) }}>{c.handle.charAt(0).toUpperCase()}</span>
            <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
              <strong style={{ fontSize: 14, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>@{c.handle}</strong>
              <span className="muted" style={{ fontSize: 12 }}>{c.items} {c.items === 1 ? 'item' : 'items'}{c.sales > 0 ? ` · ${c.sales} sold` : ''}</span>
            </span>
          </Link>
        ))}
      </div>
    </section>
  )
}

/** Tabs to every section, with the mixed home first. */
export function SectionTabs ({ current }: { current?: ContentKind }) {
  const tabs: Array<{ label: string, href: string, kind?: ContentKind }> = [
    { label: 'All', href: '/' },
    { label: 'Videos', href: sectionHref('video'), kind: 'video' },
    { label: 'Music & audio', href: sectionHref('audio'), kind: 'audio' },
    { label: 'Ebooks', href: sectionHref('ebook'), kind: 'ebook' },
    { label: 'Files & software', href: sectionHref('file'), kind: 'file' }
  ]
  return (
    <nav aria-label="Sections" className="scroll-x" style={{ display: 'flex', gap: 4 }}>
      {tabs.map((t) => <Link key={t.label} href={t.href} className="cat-tab" aria-current={t.kind === current ? 'page' : undefined}>{t.label}</Link>)}
    </nav>
  )
}
