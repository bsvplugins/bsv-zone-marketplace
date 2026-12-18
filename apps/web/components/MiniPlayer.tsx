'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { formatClock, haptic, usePlayer } from '@/lib/player'
import { toggleSavedItem, useIsSaved } from '@/lib/saved-items'
import { toneFor } from '@/lib/format'
import { Icon } from './Icon'
import { CoverImage } from './InfoCard'
import type { Listing } from '@bsvzone/shared'
import { SITE } from '@/lib/brand'

/** The track's cover, or a spinning-record placeholder when it has none. */
function Disc ({ size, listing }: { size: number, listing: Listing }) {
  return (
    <span className="np-art" style={{ position: 'relative', overflow: 'hidden', width: size, height: size, background: toneFor(listing.id) }} aria-hidden="true">
      <span className="np-disc"><span /></span>
      <CoverImage listing={listing} className="ic-cover-img" />
    </span>
  )
}

function PlayPause ({ playing, size = 22 }: { playing: boolean, size?: number }) {
  return playing
    ? <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 5h4v14H7zM13 5h4v14h-4z" /></svg>
    : <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 4v16l13-8z" /></svg>
}

/**
 * Now playing (design: Phone app). A bar above the tab bar (bottom of the
 * window on desktop) while audio plays anywhere in the app; tap it for the
 * full-screen player, swipe that down to shrink it again.
 */
export function MiniPlayer () {
  const p = usePlayer()
  const path = usePathname()
  if (p.now == null) return null
  const l = p.now.listing
  const pct = p.duration > 0 ? (p.time / p.duration) * 100 : 0
  return (
    <>
      <div className="mini-player" data-on-watch={path === `/watch/${encodeURIComponent(l.id)}`}>
        <button type="button" className="mini-open" onClick={() => p.setExpanded(true)} aria-label={`Open player: ${l.meta.title}`}>
          <Disc size={44} listing={l} />
          <span style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2, textAlign: 'left' }}>
            <strong className="np-title">{l.meta.title}</strong>
            <span className="np-sub">{p.now.preview === true ? 'Preview · ' : ''}@{l.creatorHandle ?? l.creatorKey.slice(0, 8)} · {formatClock(p.time)}</span>
          </span>
        </button>
        <button type="button" className="mini-btn" onClick={() => { haptic(); p.toggle() }} aria-label={p.playing ? 'Pause' : 'Play'}><PlayPause playing={p.playing} /></button>
        <button type="button" className="mini-btn mini-close" onClick={p.close} aria-label="Stop and close player"><Icon name="close" size={18} strokeWidth={2.4} /></button>
        <span className="mini-progress" aria-hidden="true"><span style={{ width: `${pct}%` }} /></span>
      </div>
      {p.expanded && <FullPlayer />}
    </>
  )
}

function FullPlayer () {
  const p = usePlayer()
  const l = p.now?.listing
  const panel = useRef<HTMLDivElement>(null)
  const [drag, setDrag] = useState(0)
  const start = useRef<number | null>(null)
  const saved = useIsSaved(l?.id)
  const [toast, setToast] = useState('')
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => { if (e.key === 'Escape') p.setExpanded(false) }
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    panel.current?.querySelector<HTMLElement>('button')?.focus()
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev }
  }, [p])
  if (l == null) return null
  const href = `/watch/${encodeURIComponent(l.id)}`
  const share = async (): Promise<void> => {
    const url = `${window.location.origin}${href}`
    try {
      if (navigator.share != null) await navigator.share({ title: l.meta.title, url })
      else { await navigator.clipboard.writeText(url); setToast('Link copied') }
    } catch { /* cancelled */ }
  }
  const onDown = (e: React.PointerEvent): void => { start.current = e.clientY; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId) }
  const onMove = (e: React.PointerEvent): void => { if (start.current != null) setDrag(Math.max(0, e.clientY - start.current)) }
  const onUp = (): void => { if (start.current == null) return; start.current = null; if (drag > 120) p.setExpanded(false); setDrag(0) }

  return (
    <div ref={panel} role="dialog" aria-modal="true" aria-label="Now playing" className="full-player"
      style={{ transform: drag > 0 ? `translateY(${drag}px)` : undefined, transition: drag > 0 ? 'none' : undefined }}>
      <div className="fp-top" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
        <span className="fp-grab" aria-hidden="true" />
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', alignSelf: 'stretch' }}>
          <button type="button" className="mini-btn" onClick={() => p.setExpanded(false)} aria-label="Minimise player">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
          </button>
          <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
            <span className="fp-eyebrow">{p.now?.preview === true ? 'FREE PREVIEW' : `PLAYING FROM ${(l.meta.category ?? SITE).toUpperCase()}`}</span>
            {l.meta.genre != null && <strong style={{ fontSize: 14 }}>{l.meta.genre}</strong>}
          </span>
          <span style={{ width: 44 }} />
        </div>
      </div>

      <Disc size={300} listing={l} />

      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
          <h2 style={{ margin: 0, fontSize: 24, lineHeight: 1.15 }}>{l.meta.title}</h2>
          <Link href={`/creator/${l.creatorKey}`} onClick={() => p.setExpanded(false)} style={{ color: 'var(--text-3)', textDecoration: 'none' }}>@{l.creatorHandle ?? l.creatorKey.slice(0, 8)}</Link>
        </div>
        <button type="button" className="mini-btn" aria-pressed={saved} aria-label="Save for later" style={{ color: saved ? 'var(--gold-ink)' : undefined }}
          onClick={() => { haptic(); toggleSavedItem({ id: l.id, title: l.meta.title, kind: l.kind, href }) }}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill={saved ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M12 21s-7-4.6-9.3-9A5.4 5.4 0 0 1 12 6a5.4 5.4 0 0 1 9.3 6c-2.3 4.4-9.3 9-9.3 9z" /></svg>
        </button>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <label htmlFor="fp-scrub" className="sr-only">Position</label>
        <input id="fp-scrub" type="range" min={0} max={Math.max(1, Math.round(p.duration))} value={Math.round(p.time)} onChange={(e) => p.seek(Number(e.target.value))} className="fp-scrub" />
        <div className="mono" style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--text-3)' }}>
          <span>{formatClock(p.time)}</span><span>-{formatClock(Math.max(0, p.duration - p.time))}</span>
        </div>
      </div>

      <div className="fp-controls">
        <button type="button" className="fp-ctl" onClick={() => p.skip(-15)} aria-label="Back 15 seconds"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /></svg></button>
        <button type="button" className="fp-play" onClick={() => { haptic(); p.toggle() }} aria-label={p.playing ? 'Pause' : 'Play'}><PlayPause playing={p.playing} size={30} /></button>
        <button type="button" className="fp-ctl" onClick={() => p.skip(15)} aria-label="Forward 15 seconds"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M21 12a9 9 0 1 1-3-6.7L21 8" /><path d="M21 3v5h-5" /></svg></button>
      </div>

      {p.now?.preview === true && <Link href={href} onClick={() => p.setExpanded(false)} className="btn btn-gold" style={{ alignSelf: 'center' }}>Get the full track</Link>}

      <div className="fp-actions">
        <Link href={`${href}#tip`} onClick={() => p.setExpanded(false)} className="fp-action" style={{ color: 'var(--gold-ink)' }}><Icon name="coin" size={22} />Tip</Link>
        <button type="button" className="fp-action" onClick={() => { void share() }}><Icon name="share" size={22} />Share</button>
        <Link href={href} onClick={() => p.setExpanded(false)} className="fp-action"><Icon name="chevron" size={22} />Details</Link>
      </div>

      {toast !== '' && <div role="status" className="toast" onAnimationEnd={() => setToast('')}>{toast}</div>}
    </div>
  )
}
