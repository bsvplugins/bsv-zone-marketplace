'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Listing } from '@bsvzone/shared'
import { saveProgress } from './progress'
import { releaseSrc } from './stream'
import { coverSrc } from './cover'
import { toast } from './toast'
import { SITE } from './brand'

/**
 * One audio player for the whole app (design: Phone app). It lives in the
 * root layout, so music, podcasts and audiobooks keep playing while people
 * move between pages; the mini player and the full-screen player both drive
 * it, and the lock screen / headphones control it through the Media Session API.
 */
export interface NowPlaying {
  listing: Listing
  src: string
  /** The free preview clip of a paid track, not the track itself: no resume point is kept for it. */
  preview?: boolean
}

interface PlayerApi {
  now: NowPlaying | null
  /** Pay-as-you-go audio: its streaming engine runs in the root layout (MeteredHost) so it survives navigation. */
  metered: Listing | null
  startMetered: (listing: Listing) => void
  /** The metered engine hands over its media element so the mini player, full player and lock screen drive it. */
  attach: (listing: Listing, el: HTMLMediaElement) => () => void
  playing: boolean
  time: number
  duration: number
  expanded: boolean
  /** Start a track. The player takes ownership of `src` (an object URL) and revokes it when replaced. */
  play: (listing: Listing, src: string, startAt?: number, opts?: { preview?: boolean }) => void
  toggle: () => void
  seek: (t: number) => void
  skip: (by: number) => void
  close: () => void
  setExpanded: (on: boolean) => void
}

const Ctx = createContext<PlayerApi | null>(null)

export function usePlayer (): PlayerApi {
  const api = useContext(Ctx)
  if (api == null) throw new Error('usePlayer outside PlayerProvider')
  return api
}

const hrefOf = (l: Listing): string => `/watch/${encodeURIComponent(l.id)}`

export function PlayerProvider ({ children }: { children: ReactNode }) {
  const audio = useRef<HTMLAudioElement>(null)
  const [now, setNow] = useState<NowPlaying | null>(null)
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [expanded, setExpanded] = useState(false)
  const lastSaved = useRef(0)
  const startAt = useRef(0)
  const [metered, setMetered] = useState<Listing | null>(null)
  const external = useRef<HTMLMediaElement | null>(null)
  /** The element in charge: the metered engine's, or the built-in one. */
  const active = (): HTMLMediaElement | null => external.current ?? audio.current

  const play = useCallback((listing: Listing, src: string, at = 0, opts: { preview?: boolean } = {}): void => {
    if (external.current != null) { external.current.pause(); external.current = null; setMetered(null) }
    setNow((prev) => {
      if (prev != null && prev.src !== src) releaseSrc(prev.src)
      return { listing, src, preview: opts.preview === true }
    })
    startAt.current = at
    setTime(at)
    // Play inside the user's tap so mobile browsers allow sound.
    const el = audio.current
    if (el != null) {
      el.src = src
      void el.play().catch(() => setPlaying(false))
    }
  }, [])

  const toggle = useCallback((): void => {
    const el = active()
    if (el == null) return
    if (el.paused) void el.play().catch(() => {}); else el.pause()
  }, [])

  const seek = useCallback((t: number): void => {
    const el = active()
    if (el == null) return
    el.currentTime = Math.max(0, Math.min(el.duration || t, t))
    setTime(el.currentTime)
  }, [])

  const skip = useCallback((by: number): void => {
    const el = active()
    if (el != null) seek(el.currentTime + by)
  }, [seek])

  const close = useCallback((): void => {
    const el = audio.current
    if (el != null) { el.pause(); el.removeAttribute('src'); el.load() }
    if (external.current != null) { external.current.pause(); external.current = null }
    setMetered(null)
    setNow((prev) => { if (prev != null) releaseSrc(prev.src); return null })
    setPlaying(false)
    setExpanded(false)
  }, [])

  const startMetered = useCallback((listing: Listing): void => {
    setMetered((m) => (m?.id === listing.id ? m : listing))
  }, [])

  const attach = useCallback((listing: Listing, el: HTMLMediaElement): (() => void) => {
    const own = audio.current
    if (own != null && !own.paused) own.pause()
    external.current = el
    setNow((prev) => { if (prev != null) releaseSrc(prev.src); return { listing, src: '' } })
    const onPlay = (): void => setPlaying(true)
    const onPause = (): void => setPlaying(false)
    const onTimeUpdate = (): void => { setTime(el.currentTime); if (Number.isFinite(el.duration)) setDuration(el.duration) }
    const onMeta = (): void => setDuration(Number.isFinite(el.duration) ? el.duration : (listing.meta.durationSec ?? 0))
    el.addEventListener('play', onPlay); el.addEventListener('pause', onPause); el.addEventListener('ended', onPause)
    el.addEventListener('timeupdate', onTimeUpdate); el.addEventListener('loadedmetadata', onMeta)
    setDuration(listing.meta.durationSec ?? 0)
    return () => {
      el.removeEventListener('play', onPlay); el.removeEventListener('pause', onPause); el.removeEventListener('ended', onPause)
      el.removeEventListener('timeupdate', onTimeUpdate); el.removeEventListener('loadedmetadata', onMeta)
      if (external.current === el) external.current = null
    }
  }, [])

  // Lock screen, headphones and car controls.
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return
    const ms = navigator.mediaSession
    if (now == null) { ms.metadata = null; return }
    ms.metadata = new MediaMetadata({
      title: now.preview === true ? `Preview: ${now.listing.meta.title}` : now.listing.meta.title,
      artist: `@${now.listing.creatorHandle ?? now.listing.creatorKey.slice(0, 8)}`,
      album: SITE,
      artwork: [{ src: coverSrc(now.listing) ?? '/app-icons/pwa/icon-512.png', sizes: '512x512' }]
    })
    const handlers: Array<[MediaSessionAction, MediaSessionActionHandler]> = [
      ['play', () => { void active()?.play() }],
      ['pause', () => active()?.pause()],
      ['seekbackward', (d) => skip(-(d.seekOffset ?? 15))],
      ['seekforward', (d) => skip(d.seekOffset ?? 15)],
      ['seekto', (d) => { if (d.seekTime != null) seek(d.seekTime) }],
      ['stop', () => close()]
    ]
    for (const [a, h] of handlers) { try { ms.setActionHandler(a, h) } catch { /* not supported */ } }
    return () => { for (const [a] of handlers) { try { ms.setActionHandler(a, null) } catch { /* ignore */ } } }
  }, [now, skip, seek, close])

  const onTime = (): void => {
    const el = audio.current
    if (el == null || now == null) return
    setTime(el.currentTime)
    if ('mediaSession' in navigator && el.duration > 0) {
      try { navigator.mediaSession.setPositionState({ duration: el.duration, position: el.currentTime, playbackRate: el.playbackRate }) } catch { /* ignore */ }
    }
    if (now.preview !== true && Math.abs(el.currentTime - lastSaved.current) >= 5) {
      lastSaved.current = el.currentTime
      saveProgress({ id: now.listing.id, title: now.listing.meta.title, kind: now.listing.kind, href: hrefOf(now.listing), at: el.currentTime, duration: el.duration || now.listing.meta.durationSec || 0 })
    }
  }

  const api = useMemo<PlayerApi>(() => ({ now, metered, startMetered, attach, playing, time, duration, expanded, play, toggle, seek, skip, close, setExpanded }), [now, metered, startMetered, attach, playing, time, duration, expanded, play, toggle, seek, skip, close])

  return (
    <Ctx.Provider value={api}>
      {children}
      <audio ref={audio} preload="metadata" hidden
        onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)}
        onTimeUpdate={onTime}
        // A source that will not load (a preview the server cannot serve, a dropped connection) says so and closes,
        // rather than sitting silent at 0:00.
        onError={() => { if (now == null) return; toast(now.preview === true ? 'This preview is not available right now.' : 'This track could not be played. Try again.'); close() }}
        onLoadedMetadata={(e) => { setDuration(e.currentTarget.duration || 0); if (startAt.current > 0) { e.currentTarget.currentTime = startAt.current; startAt.current = 0 } }} />
    </Ctx.Provider>
  )
}

export function formatClock (s: number): string {
  if (!Number.isFinite(s) || s < 0) s = 0
  const h = Math.floor(s / 3600); const m = Math.floor((s % 3600) / 60); const r = Math.floor(s % 60)
  const mm = h > 0 ? String(m).padStart(2, '0') : String(m)
  return `${h > 0 ? `${h}:` : ''}${mm}:${String(r).padStart(2, '0')}`
}

/** A short buzz on phones that support it (likes, saves, payments). */
export function haptic (ms = 10): void {
  try { if ('vibrate' in navigator) navigator.vibrate(ms) } catch { /* ignore */ }
}
