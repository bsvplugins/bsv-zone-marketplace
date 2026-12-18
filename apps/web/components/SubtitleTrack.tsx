'use client'

import { useEffect, useState } from 'react'
import { parseCoverPointer, type Listing } from '@bsvzone/shared'
import { env } from '@/lib/env'

const PREF = 'bsvzone.subtitles'
const EVENT = 'bsvzone:subtitles'
const LANG_NAMES: Record<string, string> = { en: 'English', es: 'Spanish', fr: 'French', de: 'German', pt: 'Portuguese', it: 'Italian', nl: 'Dutch', ja: 'Japanese', ko: 'Korean', zh: 'Chinese', hi: 'Hindi', ar: 'Arabic', ru: 'Russian', id: 'Indonesian', tr: 'Turkish' }

export const subtitlesOn = (): boolean => { try { return localStorage.getItem(PREF) === 'on' } catch { return false } }
const setPref = (on: boolean): void => { try { localStorage.setItem(PREF, on ? 'on' : 'off') } catch { /* keep the choice for this page only */ } window.dispatchEvent(new Event(EVENT)) }

/**
 * Loads a listing's subtitles (spec §13.15) for the video it is placed inside
 * and returns the <track>. Off until the viewer turns them on; the choice is
 * remembered on this device. The file is fetched as text and handed to the
 * player as a blob, so no extra media source needs allowing.
 */
export function SubtitleTrack ({ listing, on }: { listing: Pick<Listing, 'meta'>, on: boolean }) {
  const [url, setUrl] = useState<string>()
  const pointer = parseCoverPointer(listing.meta.subtitles)
  const src = pointer != null ? `${env.apiUrl}/subtitles/${pointer.txid}/${pointer.vout}` : undefined
  useEffect(() => {
    if (src == null) return
    let made: string | undefined
    let cancelled = false
    fetch(src).then(async (r) => r.ok ? await r.text() : undefined).then((text) => {
      if (cancelled || text == null || !text.startsWith('WEBVTT')) return
      made = URL.createObjectURL(new Blob([text], { type: 'text/vtt' }))
      setUrl(made)
    }).catch(() => {})
    return () => { cancelled = true; if (made != null) URL.revokeObjectURL(made) }
  }, [src])
  if (url == null) return null
  const lang = listing.meta.subtitlesLang ?? 'en'
  return <track kind="subtitles" src={url} srcLang={lang} label={LANG_NAMES[lang.split('-')[0]] ?? lang} default={on} />
}

/** The viewer's subtitles switch for a listing that has them, and its current state. */
export function useSubtitles (listing: Pick<Listing, 'meta'>): { available: boolean, on: boolean, toggle: () => void } {
  const available = parseCoverPointer(listing.meta.subtitles) != null
  const [on, setOn] = useState(false)
  useEffect(() => {
    const sync = (): void => setOn(subtitlesOn())
    sync()
    window.addEventListener(EVENT, sync)
    return () => window.removeEventListener(EVENT, sync)
  }, [])
  return { available, on: available && on, toggle: () => setPref(!on) }
}

/** Applies the switch to a video element whose track is already loaded (the `default` attribute only counts at load). */
export function applySubtitles (video: HTMLVideoElement | null, on: boolean): void {
  if (video == null) return
  for (const t of Array.from(video.textTracks)) if (t.kind === 'subtitles') t.mode = on ? 'showing' : 'disabled'
}

export function SubtitlesButton ({ on, toggle }: { on: boolean, toggle: () => void }) {
  return (
    <button type="button" className={on ? 'btn btn-light subtitles-btn' : 'btn subtitles-btn'} aria-pressed={on} onClick={toggle}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="3" /><path d="M7 15h4M13 15h4M7 11h2M11 11h6" /></svg>
      Subtitles {on ? 'on' : 'off'}
    </button>
  )
}
