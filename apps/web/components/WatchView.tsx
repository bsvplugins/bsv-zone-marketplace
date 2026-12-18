'use client'
import dynamic from 'next/dynamic'

import { useEffect, useRef, useState } from 'react'
import { coverSrc } from '@/lib/cover'
import type { Listing } from '@bsvzone/shared'
import { mediaMime, isShort, isVerticalVideo } from '@bsvzone/shared'
import { fetchContent } from '@/lib/lazy'
import { canStream, openStream, releaseSrc } from '@/lib/stream'
import { formatDuration } from '@/lib/format'
import { Price } from '@/lib/rates'
import { Icon } from './Icon'
import { CoverImage } from './InfoCard'
import { usePreview } from './PreviewButton'
import { PayPanel } from './PayPanel'
import { saveProgress } from '@/lib/progress'
import { useMedia } from '@/lib/use-media'
import { SaveOffline } from './SaveOffline'
import { FileView } from './FileView'
import { BottomSheet } from './BottomSheet'
import { SubtitleTrack, SubtitlesButton, applySubtitles, useSubtitles } from './SubtitleTrack'
import { engaged } from '@/lib/share-link'
import { formatClock, haptic, usePlayer } from '@/lib/player'
import { toneFor } from '@/lib/format'

// Pay-as-you-go playback brings the payment code with it, so only pay-as-you-go listings load it.
// Still rendered on the server, so the page a visitor first sees is unchanged.
const MeteredPlayer = dynamic(async () => (await import('./MeteredPlayer')).MeteredPlayer)
const MeteredAudioSlot = dynamic(async () => (await import('./MeteredPlayer')).MeteredAudioSlot)

/** Video/audio player with the pay-to-unlock overlay (spec §5–6). */
export function WatchView ({ listing }: { listing: Listing }) {
  // A downloadable file is not something to play: it gets a download panel, never the video element.
  if (listing.kind === 'file') return <FileView listing={listing} />
  if (listing.access.model === 'metered') return listing.kind === 'audio' ? <MeteredAudioSlot listing={listing} /> : <MeteredPlayer listing={listing} />
  return <OneTimeView listing={listing} />
}

function OneTimeView ({ listing }: { listing: Listing }) {
  // Phones and small tablets: the full checkout doesn't fit over a 16:9 player,
  // so the overlay shows the price and an Unlock button, and checkout sits below.
  const compact = useMedia('(max-width: 767px)')
  const href = `/watch/${encodeURIComponent(listing.id)}`
  const lastSaved = useRef(0)
  const track = (e: React.SyntheticEvent<HTMLMediaElement>): void => {
    const el = e.currentTarget
    if (Math.abs(el.currentTime - lastSaved.current) < 5) return
    lastSaved.current = el.currentTime
    saveProgress({ id: listing.id, title: listing.meta.title, kind: listing.kind, href, at: el.currentTime, duration: el.duration || listing.meta.durationSec || 0 })
  }
  const resume = (e: React.SyntheticEvent<HTMLMediaElement>): void => {
    const t = Number(new URLSearchParams(window.location.search).get('t'))
    if (t > 0 && t < (e.currentTarget.duration || Infinity)) e.currentTarget.currentTime = t
  }
  const free = listing.access.priceSats === 0
  const [key, setKey] = useState<number[]>()
  const [src, setSrc] = useState<string>()
  const [error, setError] = useState<string>()
  const unlocked = free || key != null
  const player = usePlayer()
  // Once a track is handed to the app-wide player, it owns the object URL.
  const handed = useRef(false)
  // A preview clip of this track in the player is not the track itself.
  const isCurrent = player.now?.listing.id === listing.id && player.now.preview !== true
  const preview = usePreview(listing)
  const [sheet, setSheet] = useState(false)
  // Subtitles (spec §13.15): off until the viewer turns them on; the choice follows them between videos.
  const videoEl = useRef<HTMLVideoElement>(null)
  const subs = useSubtitles(listing)
  useEffect(() => { applySubtitles(videoEl.current, subs.on) }, [subs.on, src])

  useEffect(() => {
    if (!unlocked || listing.sha256 === '') return
    let url: string | undefined
    let cancelled = false
    const load = async (): Promise<void> => {
      // Chunk-sealed files stream: playback starts in seconds and seeking skips ahead (spec §6.1).
      // Anything else, or a browser or storage host that can't stream, is downloaded whole.
      const streamed = canStream(listing) ? await openStream(listing, key) : null
      if (streamed != null) { url = streamed } else {
        const bytes = await fetchContent(listing, key)
        url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: mediaMime(listing.meta.mime) }))
      }
      if (cancelled) { releaseSrc(url); return }
      setSrc(url)
    }
    load().catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
    return () => { cancelled = true; if (url != null && !handed.current) releaseSrc(url) }
  }, [unlocked, key, listing])

  return (
    <>
    <div className="player" data-shape={listing.kind === 'video' && (isShort(listing) || isVerticalVideo(listing)) ? 'short' : undefined}>
      {src != null && listing.kind !== 'audio' && <video ref={videoEl} controls playsInline src={src} poster={coverSrc(listing)} onTimeUpdate={track} onLoadedMetadata={resume}><SubtitleTrack listing={listing} on={subs.on} /></video>}
      {src != null && listing.kind === 'audio' && (
        <div className="audio-stage" style={{ background: toneFor(listing.id) }}>
          <span className="np-art" style={{ position: 'relative', overflow: 'hidden', width: 'min(46%, 220px)', height: 'auto', aspectRatio: '1', background: 'transparent', border: 0 }} aria-hidden="true"><span className="np-disc"><span /></span><CoverImage listing={listing} className="ic-cover-img" /></span>
          {isCurrent
            ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <button type="button" className="fp-play" onClick={() => { haptic(); player.toggle() }} aria-label={player.playing ? 'Pause' : 'Play'}>
                  {player.playing
                    ? <svg width="28" height="28" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 5h4v14H7zM13 5h4v14h-4z" /></svg>
                    : <svg width="28" height="28" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 4v16l13-8z" /></svg>}
                </button>
                <span className="mono" style={{ fontSize: 13 }}>{formatClock(player.time)} / {formatClock(player.duration)}</span>
                <button type="button" className="btn" onClick={() => player.setExpanded(true)}>Open player</button>
              </div>
              )
            : (
              <button type="button" className="btn btn-gold btn-lg" onClick={() => {
                handed.current = true
                haptic()
                const t = Number(new URLSearchParams(window.location.search).get('t'))
                player.play(listing, src, t > 0 ? t : 0)
              }}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 4v16l13-8z" /></svg>Play
              </button>
              )}
          <span className="hint" style={{ color: 'var(--text-2)' }}>Keeps playing while you browse</span>
        </div>
      )}
      {!unlocked && listing.kind === 'audio' && <CoverImage listing={listing} className="ic-cover-img lock-cover" />}
      {!unlocked && compact && (
        <div className="lock-overlay">
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, textAlign: 'center' }}>
            <span style={{ width: 44, height: 44, borderRadius: 12, background: '#2A2410', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="lock" size={20} color="#F0B93A" />
            </span>
            <span style={{ fontFamily: 'var(--font-display)', fontSize: 18, fontWeight: 700 }}>Unlock for <Price sats={listing.access.priceSats} showFiat={false} /></span>
            <button type="button" className="btn btn-gold" onClick={() => setSheet(true)}>Unlock</button>
            {preview.has && <button type="button" className="btn" onClick={preview.toggle}>{preview.playing ? 'Pause preview' : 'Play free preview'}</button>}
          </div>
        </div>
      )}
      {!unlocked && !compact && (
        <div className="lock-overlay">
          <div className="lock-card">
            <span style={{ width: 52, height: 52, borderRadius: 14, background: '#2A2410', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="lock" size={24} color="#F0B93A" />
            </span>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 700 }}>Unlock this {listing.kind === 'audio' ? 'track' : 'video'}</span>
              <span style={{ fontSize: 14, lineHeight: 1.5, color: 'var(--text-3)' }}>
                {listing.access.preview?.seconds != null ? `The first ${Math.round(listing.access.preview.seconds / 60)} minutes are free. ` : ''}
                {listing.access.model === 'buy' ? 'Buy once and keep it' : `Pay once to watch the full ${formatDuration(listing.meta.durationSec)}`} for <Price sats={listing.access.priceSats} />.
              </span>
            </div>
            {preview.has && (
              <button type="button" className="btn" style={{ alignSelf: 'stretch', justifyContent: 'center' }} onClick={preview.toggle}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">{preview.playing ? <path d="M7 5h4v14H7zM13 5h4v14h-4z" /> : <path d="M8 4v16l13-8z" />}</svg>
                {preview.playing ? 'Pause preview' : `Play free ${Math.round(listing.meta.preview?.seconds ?? 30)}-second preview`}
              </button>
            )}
            <PayPanel listing={listing} onUnlocked={(k) => { setKey(k); engaged() }} />
          </div>
        </div>
      )}
      {unlocked && src == null && (
        <div className="lock-overlay" style={{ background: 'transparent' }}>
          <span className="pill" role="status">{error ?? (listing.sha256 === '' ? 'Sample listing: no file attached' : 'Loading from the chain…')}</span>
        </div>
      )}
    </div>
    {!unlocked && compact && (
      <>
        <BottomSheet open={sheet} onClose={() => setSheet(false)} label={`Unlock ${listing.meta.title}`}>
          <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
            <span style={{ flex: 'none', width: 88, aspectRatio: listing.kind === 'audio' ? '1' : '16 / 9', borderRadius: 10, background: toneFor(listing.id), border: '1px solid var(--border)' }} />
            <span style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 3 }}>
              <strong style={{ fontSize: 16, lineHeight: 1.3 }}>{listing.meta.title}</strong>
              <span className="muted" style={{ fontSize: 13 }}>{formatDuration(listing.meta.durationSec)} · @{listing.creatorHandle ?? listing.creatorKey.slice(0, 8)}</span>
            </span>
          </div>
          <div className="sheet-price">
            <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <span className="muted" style={{ fontSize: 12 }}>{listing.access.model === 'buy' ? 'Own it' : 'Unlock'}</span>
              <strong style={{ fontFamily: 'var(--font-display)', fontSize: 26, lineHeight: 1 }}><Price sats={listing.access.priceSats} /></strong>
            </span>
          </div>
          <span style={{ fontSize: 14, lineHeight: 1.5, color: 'var(--text-3)' }}>
            {listing.access.preview?.seconds != null ? `The first ${Math.round(listing.access.preview.seconds / 60)} minutes are free. ` : ''}
            {listing.access.model === 'buy' ? 'Buy once and keep it.' : `Pay once to watch the full ${formatDuration(listing.meta.durationSec)}.`} One wallet approval pays the whole creator team.
          </span>
          <PayPanel listing={listing} onUnlocked={(k) => { haptic(20); setKey(k); setSheet(false); engaged() }} />
        </BottomSheet>
      </>
    )}
    {unlocked && src != null && <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'flex-end', alignItems: 'center', gap: 8 }}>{subs.available && listing.kind !== 'audio' && <SubtitlesButton on={subs.on} toggle={subs.toggle} />}<SaveOffline listing={listing} contentKey={key} /></div>}
    </>
  )
}
