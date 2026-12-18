import Link from 'next/link'
import { lpAttrs } from '@/lib/long-press'
import type { CSSProperties, ReactNode } from 'react'
import type { ContentKind, Listing } from '@bsvzone/shared'
import { sectionHref } from '@/lib/sections'
import { ACCESS_LABELS, formatBsv, formatOf, isShort } from '@bsvzone/shared'
import { accentFor, coverFor, formatDuration, formatSize, toneFor } from '@/lib/format'
import { Price } from '@/lib/rates'
import { listingPath } from '@/lib/site'
import { CoverImage } from './InfoCard'
import { PreviewButton, PreviewLength } from './PreviewButton'

// One rule for where a listing opens (ebooks have their own page), whichever shelf it is shown on.
const watchHref = (l: Listing): string => listingPath(l)
const bookHref = (l: Listing): string => listingPath(l)
/** A duration badge only when the listing has a duration (files published without one show none). */
const durationOf = (l: Listing): string | undefined => l.meta.durationSec != null ? formatDuration(l.meta.durationSec) : undefined
const handle = (l: Listing): string => `@${l.creatorHandle ?? l.creatorKey.slice(0, 8)}`
const searchHref = (kind: ContentKind, category?: string): string => sectionHref(kind, category)
const mono: CSSProperties = { fontFamily: 'var(--font-mono)' }

function ago (iso?: string): string {
  if (iso == null) return ''
  const d = Math.floor((Date.now() - Date.parse(iso)) / 86_400_000)
  return d <= 0 ? 'today' : d === 1 ? 'yesterday' : d < 7 ? `${d} days ago` : d < 14 ? '1 week ago' : `${Math.floor(d / 7)} weeks ago`
}

const accessLabel = (l: Listing): string =>
  l.access.priceSats === 0 ? 'Free' : l.access.model === 'buy' ? 'Own it' : l.access.model === 'ppv' ? '30-day access' : ACCESS_LABELS[l.access.model]

function SectionHeader ({ id, eyebrow, color, ink = color, title, subtitle, chips, allHref, allLabel, chipStyle }: {
  /** `color` is the section's brand colour (the dot); `ink` is a darker shade for text where the brand colour is too light to read. */
  id: string; eyebrow: string; color: string; ink?: string; title: string; subtitle: string
  chips: Array<{ label: string; href: string }>; allHref: string; allLabel: string; chipStyle?: CSSProperties
}) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: 16 }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 12, fontWeight: 700, letterSpacing: '0.08em', color: ink }}>
          <span style={{ width: 8, height: 8, borderRadius: '50%', background: color }} />{eyebrow}
        </span>
        <h2 id={id} style={{ fontSize: 32, letterSpacing: '-0.02em' }}>{title}</h2>
        <span style={{ fontSize: 15, color: 'var(--text-3)' }}>{subtitle}</span>
      </div>
      <nav aria-label={`${title} categories`} style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginLeft: 'auto' }}>
        {chips.map((c) => <Link prefetch={false} key={c.label} href={c.href} className="sub-chip" style={chipStyle}>{c.label}</Link>)}
        <Link prefetch={false} href={allHref} style={{ display: 'inline-flex', alignItems: 'center', minHeight: 36, padding: '0 6px', color: ink, textDecoration: 'none', fontSize: 14, fontWeight: 600 }}>{allLabel} →</Link>
      </nav>
    </div>
  )
}

function ReefScene ({ glows, children }: { glows: number[][]; children?: ReactNode }) {
  return (
    <>
      <div style={{ position: 'absolute', left: '-10%', right: '-10%', bottom: '-25%', height: '65%', borderRadius: '50%', background: '#10302E' }} />
      <div style={{ position: 'absolute', left: '35%', right: '-25%', bottom: '-35%', height: '65%', borderRadius: '50%', background: '#14403A' }} />
      {glows.map(([x, y, s], i) => <span key={i} style={{ position: 'absolute', left: `${x}%`, top: `${y}%`, width: s, height: s, borderRadius: '50%', background: 'var(--teal)', boxShadow: '0 0 14px var(--teal)' }} />)}
      {children}
    </>
  )
}

const bigGlows = [[8, 62, 5], [16, 72, 3], [24, 58, 4], [33, 70, 6], [44, 64, 3], [52, 76, 4], [61, 60, 5], [70, 70, 3], [78, 58, 4], [86, 74, 6], [92, 64, 3], [40, 80, 4]]

/* ------------------------------ Video ------------------------------ */
export function VideoShowcase ({ videos }: { videos: Listing[] }) {
  if (videos.length === 0) return null
  const featured = videos.find((v) => v.access.priceSats > 0) ?? videos[0]
  const rest = videos.filter((v) => v !== featured)
  const byNew = [...rest].sort((a, b) => Date.parse(b.createdAt ?? '0') - Date.parse(a.createdAt ?? '0'))
  const side = byNew.slice(0, 3)
  const grid = rest.filter((v) => !side.includes(v)).slice(0, 4)
  return (
    <section aria-labelledby="sec-video" className="section" style={{ gap: 20 }}>
      <SectionHeader id="sec-video" eyebrow="VIDEO" color="var(--c-video)" title="Watch" subtitle="Documentaries, tutorials and films. Unlock for 30 days or own the master."
        chips={['Documentary', 'Tutorials', 'Education', 'Travel', 'Drone & timelapse'].map((c) => ({ label: c, href: searchHref('video', c) }))}
        allHref={searchHref('video')} allLabel="All videos" />
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20 }}>
        <Link href={watchHref(featured)} className="media-dark" data-shape={isShort(featured) ? 'short-in-wide' : undefined} style={{ flex: '2 1 560px', minWidth: 0, position: 'relative', minHeight: 380, borderRadius: 20, overflow: 'hidden', background: '#0E1A2B', border: '1px solid var(--border)', color: 'var(--text)', textDecoration: 'none', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end' }}>
          <ReefScene glows={bigGlows} />
          <CoverImage listing={featured} className="ic-cover-img" eager />
          <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(180deg, #11131800 40%, #111318E6 100%)' }} />
          <span style={{ position: 'absolute', left: 24, top: 24, display: 'flex', gap: 8 }}>
            <span className="thumb-badge" style={{ position: 'static', fontWeight: 700, color: '#93C5FD' }}>FEATURED</span>
            <span className="thumb-badge mono" style={{ position: 'static', color: 'var(--text-2)' }}>{[formatOf(featured.meta.mime), durationOf(featured)].filter(Boolean).join(' · ')}</span>
          </span>
          <div style={{ position: 'relative', padding: 28, display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: 20 }}>
            <div style={{ flex: '1 1 320px', display: 'flex', flexDirection: 'column', gap: 8 }}>
              <span style={{ fontSize: 13, color: 'var(--text-3)' }}>{featured.meta.category ?? 'Video'} · {handle(featured)}</span>
              <span style={{ fontFamily: 'var(--font-display)', fontSize: 30, fontWeight: 700, lineHeight: 1.1 }}>{featured.meta.title}</span>
              {featured.meta.description != null && <span style={{ fontSize: 14, lineHeight: 1.5, color: 'var(--text-2)', maxWidth: 520 }}>{featured.meta.description}</span>}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
              {featured.access.preview?.seconds != null && <span className="btn btn-light">Watch {Math.round(featured.access.preview.seconds / 60)}-min preview</span>}
              <span className="btn btn-gold" style={{ flexDirection: 'column', gap: 0, lineHeight: 1.15 }}>
                {featured.access.priceSats === 0 ? 'Watch free' : `${featured.access.model === 'buy' ? 'Buy' : 'Unlock'} ${formatBsv(featured.access.priceSats)}`}
              </span>
            </div>
          </div>
        </Link>
        <div style={{ flex: '1 1 300px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <span className="facet-legend" style={{ marginBottom: 0 }}>NEW THIS WEEK</span>
          {side.map((v) => (
            <Link key={v.id} href={watchHref(v)} {...lpAttrs(v)} className="card" style={{ display: 'flex', gap: 12, padding: 8, borderRadius: 14, color: 'var(--text)', textDecoration: 'none' }}>
              <div className="thumb" style={{ flex: 'none', width: 132, borderRadius: 10, background: toneFor(`${v.id}x`) }}>
                <CoverImage listing={v} className="ic-cover-img" />
                {durationOf(v) != null && <span className="thumb-badge mono" style={{ right: 6, bottom: 6, fontSize: 12 }}>{durationOf(v)}</span>}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
                <span style={{ fontSize: 14, fontWeight: 600, lineHeight: 1.3 }}>{v.meta.title}</span>
                <span className="muted" style={{ fontSize: 12 }}>{handle(v)} · {ago(v.createdAt)}</span>
                <span style={{ fontSize: 12 }}><Price sats={v.access.priceSats} showFiat={false} /></span>
              </div>
            </Link>
          ))}
        </div>
      </div>
      <div className="grid-videos" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))' }}>
        {grid.map((v) => (
          <Link key={v.id} href={watchHref(v)} {...lpAttrs(v)} className="media-card">
            <div className="thumb" style={{ background: toneFor(v.id) }}>
              <CoverImage listing={v} className="ic-cover-img" />
              {durationOf(v) != null && <span className="thumb-badge mono" style={{ right: 10, bottom: 10 }}>{durationOf(v)}</span>}
              <span className="thumb-badge" style={{ left: 10, top: 10, fontSize: 12, fontWeight: 700, color: v.access.priceSats === 0 ? 'var(--teal)' : v.access.model === 'buy' ? 'var(--gold)' : '#93C5FD' }}>{accessLabel(v)}</span>
            </div>
            <div style={{ display: 'flex', gap: 12, padding: '0 4px 6px' }}>
              <span className="avatar" style={{ background: accentFor(v.creatorHandle ?? v.id) }}>{(v.creatorHandle ?? v.creatorKey).charAt(0).toUpperCase()}</span>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 3, minWidth: 0 }}>
                <span style={{ fontWeight: 600, lineHeight: 1.35 }}>{v.meta.title}</span>
                <span className="muted" style={{ fontSize: 13 }}>{handle(v)}{v.meta.category != null ? ` · ${v.meta.category}` : ''}</span>
                <span style={{ fontSize: 13 }}><Price sats={v.access.priceSats} /></span>
              </div>
            </div>
          </Link>
        ))}
      </div>
    </section>
  )
}

/* ------------------------------ Audio ------------------------------ */
const waveH = [14, 22, 30, 18, 36, 26, 40, 20, 32, 44, 24, 38, 16, 28, 42, 22, 34, 18, 30, 40, 26, 14, 36, 24, 44, 20, 32, 16, 38, 28, 22, 34, 18, 40, 26, 30, 14, 36, 22, 42, 18, 28, 34, 20, 38, 24, 16, 30]
const SPOKEN = ['Podcasts', 'Audiobooks']

export function AudioShowcase ({ audio }: { audio: Listing[] }) {
  const music = audio.filter((a) => !SPOKEN.includes(a.meta.category ?? ''))
  const spoken = audio.filter((a) => SPOKEN.includes(a.meta.category ?? ''))
  if (audio.length === 0) return null
  const featured = music.find((a) => a.access.priceSats > 0) ?? audio[0]
  const art = (l: Listing): [string, string] => coverFor(l.id)
  return (
    <section id="audio" aria-labelledby="sec-audio" className="section" style={{ gap: 20, padding: 32, borderRadius: 24, background: '#FFF1E8', border: '1px solid #FFD4B8' }}>
      <SectionHeader id="sec-audio" eyebrow="MUSIC & AUDIO" color="var(--c-music)" ink="#A8440F" title="Listen" subtitle="Tracks, sample packs, podcasts and audiobooks. Play a free preview where the creator offers one."
        chips={['Music', 'Sample packs', 'Podcasts', 'Audiobooks', 'Field recordings'].map((c) => ({ label: c, href: searchHref('audio', c) }))}
        allHref={searchHref('audio')} allLabel="All audio" chipStyle={{ background: 'var(--gold-bg)', borderColor: 'var(--gold-border)', color: 'var(--gold-ink)' }} />
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20 }}>
        <div style={{ flex: '1 1 340px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 16, padding: 20, borderRadius: 20, background: 'var(--bg)', border: '1px solid #2B2614' }}>
          <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
            <div aria-hidden="true" style={{ position: 'relative', flex: 'none', width: 128, height: 128, borderRadius: 16, background: 'var(--gold-bg)', overflow: 'hidden' }}>
              <span style={{ position: 'absolute', inset: '12%', borderRadius: '50%', border: '12px solid var(--gold)' }} />
              <span style={{ position: 'absolute', inset: '32%', borderRadius: '50%', border: '7px solid var(--gold-border)' }} />
              <span style={{ position: 'absolute', inset: '45%', borderRadius: '50%', background: 'var(--gold)' }} />
              <CoverImage listing={featured} className="ic-cover-img" />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
              <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.06em', color: 'var(--gold-ink)' }}>FEATURED TRACK</span>
              <span style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 700, lineHeight: 1.15 }}>{featured.meta.title}</span>
              <span className="muted" style={{ fontSize: 13 }}>{[handle(featured), featured.meta.category, formatOf(featured.meta.mime)].filter(Boolean).join(' · ')}</span>
            </div>
          </div>
          <div aria-hidden="true" style={{ display: 'flex', alignItems: 'center', gap: 2, height: 48 }}>
            {waveH.map((h, i) => <span key={i} style={{ flex: 1, height: h, borderRadius: 2, background: i < 9 ? 'var(--gold)' : 'var(--gold-border)' }} />)}
          </div>
          <div className="mono muted" style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}><PreviewLength listing={featured} />{durationOf(featured) != null && <span>Full {durationOf(featured)}</span>}</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12 }}>
            <PreviewButton listing={featured} href={watchHref(featured)} size={56} iconSize={20} fill="#111318" style={{ background: 'var(--gold)', border: 0 }} />
            <span style={{ marginLeft: 'auto', fontSize: 14 }}><Price sats={featured.access.priceSats} /></span>
            <Link href={watchHref(featured)} className="btn btn-gold">Buy track</Link>
          </div>
        </div>

        <ol style={{ flex: '2 1 480px', minWidth: 0, margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', borderRadius: 20, background: 'var(--bg)', border: '1px solid #2B2614', overflow: 'hidden' }}>
          {music.slice(0, 6).map((t, i) => (
            <li key={t.id} style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '12px 16px', borderBottom: '1px solid var(--border-soft)' }}>
              <span className="mono muted" style={{ width: 22, fontSize: 13, textAlign: 'right' }}>{i + 1}</span>
              <PreviewButton listing={t} href={watchHref(t)} size={40} iconSize={14} fill="#9A6B00" style={{ border: '1px solid var(--gold-border)', background: 'var(--gold-bg)' }} />
              <Link href={watchHref(t)} style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2, color: 'var(--text)', textDecoration: 'none' }}>
                <span style={{ fontWeight: 600 }}>{t.meta.title}</span>
                <span className="muted" style={{ fontSize: 13 }}>{handle(t)}</span>
              </Link>
              {t.meta.category != null && <span className="tag" style={{ background: 'var(--gold-bg)', color: 'var(--gold-ink)' }}>{t.meta.category}</span>}
              <span className="mono muted" style={{ width: 56, fontSize: 13, textAlign: 'right' }}>{formatDuration(t.meta.durationSec)}</span>
              <span style={{ minWidth: 150, textAlign: 'right', fontSize: 13 }}><Price sats={t.access.priceSats} /></span>
            </li>
          ))}
        </ol>
      </div>
      {spoken.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <span className="facet-legend" style={{ marginBottom: 0 }}>PODCASTS &amp; AUDIOBOOKS</span>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 16 }}>
            {spoken.map((p) => {
              const [bg, fg] = art(p)
              return (
                <Link key={p.id} href={watchHref(p)} {...lpAttrs(p)} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 10, borderRadius: 16, background: 'var(--bg)', border: '1px solid #2B2614', color: 'var(--text)', textDecoration: 'none' }}>
                  <span style={{ flex: 'none', width: 56, height: 56, borderRadius: 12, background: bg, color: fg, fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative', overflow: 'hidden' }}>{p.meta.title.charAt(0)}<CoverImage listing={p} className="ic-cover-img" /></span>
                  <span style={{ display: 'flex', flexDirection: 'column', gap: 3, minWidth: 0 }}>
                    <span style={{ fontSize: 14, fontWeight: 600, lineHeight: 1.3 }}>{p.meta.title}</span>
                    <span className="muted" style={{ fontSize: 12 }}>{[p.meta.category, durationOf(p), p.access.priceSats === 0 ? 'Free' : formatBsv(p.access.priceSats)].filter(Boolean).join(' · ')}</span>
                  </span>
                </Link>
              )
            })}
          </div>
        </div>
      )}
    </section>
  )
}

/* ------------------------------ Ebooks ------------------------------ */
export function BookShowcase ({ books }: { books: Listing[] }) {
  if (books.length === 0) return null
  const shelf = books.slice(0, 6)
  return (
    <section aria-labelledby="sec-books" className="section" style={{ gap: 20 }}>
      <SectionHeader id="sec-books" eyebrow="EBOOKS" color="var(--c-ebook)" title="Read" subtitle="PDF and EPUB. Read the first pages free, then buy, rent or pay by the chapter."
        chips={['Fiction', 'Non-fiction', 'Business', 'Technology', 'Guides & manuals'].map((c) => ({ label: c, href: searchHref('ebook', c) }))}
        allHref={searchHref('ebook')} allLabel="All ebooks" />
      <div style={{ padding: '28px 28px 0', borderRadius: 24, background: 'var(--surface)', border: '1px solid var(--border)' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: '28px 24px', alignItems: 'end' }}>
          {shelf.map((b) => {
            const [bg, fg] = coverFor(b.id)
            return (
              <Link key={b.id} href={bookHref(b)} {...lpAttrs(b)} style={{ position: 'relative', display: 'block', textDecoration: 'none' }}>
                <div style={{ position: 'relative', overflow: 'hidden', aspectRatio: '2 / 3', borderRadius: '4px 10px 10px 4px', padding: 14, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', background: bg, color: fg, boxShadow: 'inset 7px 0 0 #00000038, inset 8px 0 0 #FFFFFF14, 6px 6px 14px #00000080' }}>
                  <span style={{ fontSize: 12, letterSpacing: '0.1em', opacity: 0.85 }}>{(b.creatorHandle ?? '').toUpperCase()}</span>
                  <span style={{ fontFamily: 'var(--font-display)', fontSize: 18, fontWeight: 700, lineHeight: 1.1 }}>{b.meta.title}</span>
                  <CoverImage listing={b} className="ic-cover-img" />
                </div>
                {b.access.preview?.pages != null && b.access.priceSats > 0 && (
                  <span style={{ position: 'absolute', left: 8, bottom: 8, padding: '3px 7px', borderRadius: 6, background: '#111318D9', fontSize: 12, fontWeight: 700, color: '#F9A8D4' }}>Free sample</span>
                )}
              </Link>
            )
          })}
        </div>
        <div aria-hidden="true" style={{ height: 14, margin: '0 -28px', background: '#2B2218', boxShadow: '0 10px 18px #00000080, inset 0 2px 0 #3D3022' }} />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 24, padding: '18px 0 24px' }}>
          {shelf.map((b) => (
            <Link key={b.id} href={bookHref(b)} {...lpAttrs(b)} style={{ display: 'flex', flexDirection: 'column', gap: 4, color: 'var(--text)', textDecoration: 'none' }}>
              <span style={{ fontSize: 14, fontWeight: 600, lineHeight: 1.3 }}>{b.meta.title}</span>
              <span className="muted" style={{ fontSize: 12 }}>{handle(b)}{b.meta.pages != null ? ` · ${b.meta.pages} pp` : ''}</span>
              <span className="tag mono" style={{ alignSelf: 'flex-start', fontSize: 12 }}>{formatOf(b.meta.mime)}</span>
              <span style={{ fontSize: 13 }}><Price sats={b.access.priceSats} /></span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  )
}

/* ------------------------------ Files ------------------------------ */
function FilePreview ({ l }: { l: Listing }) {
  switch (l.meta.category) {
    case 'Presets':
      return (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8, width: '70%' }}>
          {['#1E3A5F', '#2A6F8F', '#5EB8C9', '#123A4A', '#3E8FA8', '#A9E4EA'].map((c) => <span key={c} style={{ aspectRatio: '1', borderRadius: 8, background: c }} />)}
        </div>
      )
    case '3D models':
      return (
        <svg width="120" height="96" viewBox="0 0 120 96" aria-hidden="true"><g fill="none" stroke="#5EEAD4" strokeWidth="1.2"><ellipse cx="60" cy="60" rx="40" ry="16" /><ellipse cx="60" cy="56" rx="40" ry="16" strokeOpacity="0.5" /><path d="M48 42 60 18 72 42M48 42h24M54 30h12" /><path d="M20 60v-4M100 60v-4" /></g></svg>
      )
    case 'Templates':
      return (
        <div style={{ display: 'flex', gap: 8, width: '74%', height: '70%' }}>
          <div style={{ flex: 1, borderRadius: 6, background: 'var(--text)', padding: 8, display: 'flex', flexDirection: 'column', gap: 5 }}><span style={{ height: '40%', borderRadius: 4, background: 'var(--gold)' }} /><span style={{ height: 8, width: '80%', background: 'var(--bg)' }} /><span style={{ height: 5, width: '60%', background: 'var(--muted)' }} /></div>
          <div style={{ flex: 1, borderRadius: 6, background: '#3B1F2B', padding: 8, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', gap: 5 }}><span style={{ height: 8, width: '70%', background: '#F9D7E0' }} /><span style={{ height: 5, width: '50%', background: '#F9D7E0', opacity: 0.6 }} /></div>
        </div>
      )
    case 'Spreadsheets':
      return (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 3, width: '72%' }}>
          {Array.from({ length: 16 }, (_, i) => <span key={i} style={{ height: 14, borderRadius: 2, background: i < 4 ? 'var(--teal)' : i % 4 === 0 ? 'var(--teal-border)' : '#16302B' }} />)}
        </div>
      )
    default:
      return <span className="mono" style={{ fontSize: 32, fontWeight: 600, color: 'var(--text-2)' }}>.{formatOf(l.meta.mime)}</span>
  }
}

export function FileShowcase ({ files }: { files: Listing[] }) {
  if (files.length === 0) return null
  return (
    <section id="files" aria-labelledby="sec-files" className="section" style={{ gap: 20 }}>
      <SectionHeader id="sec-files" eyebrow="FILES" color="var(--c-file)" ink="#267049" title="Download" subtitle="Templates, 3D models, presets and spreadsheets. Every file’s fingerprint is recorded on-chain."
        chips={['Templates', '3D models', 'Presets', 'Spreadsheets', 'Fonts'].map((c) => ({ label: c, href: searchHref('file', c) }))}
        allHref={searchHref('file')} allLabel="All files" />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))', gap: 18 }}>
        {files.slice(0, 8).map((f) => (
          <Link key={f.id} href={bookHref(f)} {...lpAttrs(f)} style={{ display: 'flex', flexDirection: 'column', borderRadius: 18, background: 'var(--surface)', border: '1px solid var(--border)', overflow: 'hidden', color: 'var(--text)', textDecoration: 'none' }}>
            <div aria-hidden="true" style={{ position: 'relative', height: 150, display: 'flex', alignItems: 'center', justifyContent: 'center', background: toneFor(`${f.id}f`), borderBottom: '1px solid var(--border)' }}>
              <FilePreview l={f} />
              <CoverImage listing={f} className="ic-cover-img" />
              <span className="thumb-badge mono" style={{ left: 12, top: 12, fontWeight: 600 }}>.{formatOf(f.meta.mime)}</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: '14px 16px 16px', flex: 1 }}>
              <span style={{ fontWeight: 600, lineHeight: 1.3 }}>{f.meta.title}</span>
              <span className="muted" style={{ fontSize: 13 }}>{handle(f)}{f.meta.contents != null ? ` · ${f.meta.contents}` : ''}</span>
              <span className="teal" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" aria-hidden="true"><path d="m5 12 5 5 9-10" /></svg>Fingerprint on-chain · {formatSize(f.meta.size)}
              </span>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingTop: 10, marginTop: 'auto', borderTop: '1px solid var(--border)' }}>
                <span style={{ fontSize: 13 }}><Price sats={f.access.priceSats} /></span>
                <span className="btn" style={{ minHeight: 38, background: 'var(--teal-bg)', borderColor: 'var(--teal-border)', color: 'var(--teal-ink)' }}>Get file</span>
              </div>
            </div>
          </Link>
        ))}
      </div>
    </section>
  )
}

/* ------------------------------ Software ------------------------------ */
const appColors = ['#C4B5FD', '#F0B93A', '#5EEAD4', '#FCA5A5', '#93C5FD', '#FDBA74']

export function SoftwareShowcase ({ apps }: { apps: Listing[] }) {
  if (apps.length === 0) return null
  return (
    <section aria-labelledby="sec-software" className="section" style={{ gap: 20, padding: 32, borderRadius: 24, background: '#E7F6EF', border: '1px solid #B5E4CC' }}>
      <SectionHeader id="sec-software" eyebrow="SOFTWARE" color="var(--c-file-deep)" ink="#267049" title="Install" subtitle="Apps, plugins and tools from independent developers. Check every download against its on-chain hash."
        chips={['Windows', 'macOS', 'Linux', 'Web', 'Plugin'].map((p) => ({ label: p, href: `/search?kind=file&category=Software&q=${encodeURIComponent(p)}` }))}
        allHref={searchHref('file', 'Software')} allLabel="All software" chipStyle={{ background: '#FFFFFF', borderColor: '#B5E4CC', color: 'var(--text-2)' }} />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 420px), 1fr))', gap: 16 }}>
        {apps.map((a, i) => (
          <Link key={a.id} href={bookHref(a)} {...lpAttrs(a)} style={{ display: 'flex', gap: 16, padding: 18, borderRadius: 18, background: 'var(--bg)', border: '1px solid #262140', color: 'var(--text)', textDecoration: 'none' }}>
            <span aria-hidden="true" style={{ flex: 'none', width: 64, height: 64, borderRadius: 16, background: appColors[i % appColors.length], color: 'var(--on-accent)', ...mono, fontSize: 26, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 10px 24px #00000066' }}>{a.meta.title.charAt(0)}</span>
            <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 10 }}>
                <span style={{ fontSize: 16, fontWeight: 700 }}>{a.meta.title}</span>
                {a.meta.version != null && <span className="mono muted" style={{ fontSize: 12 }}>v{a.meta.version}</span>}
              </div>
              {a.meta.description != null && <span style={{ fontSize: 13, lineHeight: 1.45, color: 'var(--text-3)' }}>{a.meta.description}</span>}
              <span style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {(a.meta.platforms ?? []).map((p) => <span key={p} className="tag" style={{ background: 'var(--surface-2)', color: 'var(--text-2)', fontWeight: 600, fontSize: 12 }}>{p}</span>)}
                <span className="tag" style={{ background: 'var(--teal-bg)', color: 'var(--teal-ink)', fontWeight: 600, fontSize: 12 }}>sha256 on-chain</span>
              </span>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12, paddingTop: 6 }}>
                <span className="muted" style={{ fontSize: 12 }}>{handle(a)} · {formatSize(a.meta.size)}</span>
                <span style={{ marginLeft: 'auto', fontSize: 13 }}><Price sats={a.access.priceSats} /></span>
                <span className="btn" style={{ minHeight: 38, background: 'var(--c-file)', borderColor: 'var(--c-file)', color: '#111318', fontWeight: 700 }}>{a.access.priceSats === 0 ? 'Download' : 'Get app'}</span>
              </div>
            </div>
          </Link>
        ))}
      </div>
    </section>
  )
}

