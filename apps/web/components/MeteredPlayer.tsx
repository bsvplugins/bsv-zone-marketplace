'use client'

import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { formatClock, haptic, usePlayer } from '@/lib/player'
import { toneFor } from '@/lib/format'
import type { Listing, PurchaseIntent } from '@bsvzone/shared'
import { CONTENT_KEY_PROTOCOL, formatBsv, fromBase64, perMinuteSats } from '@bsvzone/shared'
import { apiAuthed } from '@/lib/api'
import { streamMime } from '@/lib/media'
import { fetchSegment, payIntent, verifyPurchase } from '@/lib/lazy'
import { Price } from '@/lib/rates'
import { useWallet } from '@/lib/wallet'
import { SubtitleTrack, SubtitlesButton, applySubtitles, useSubtitles } from './SubtitleTrack'

/** Seconds of media to keep buffered ahead of the playhead; nothing is bought further ahead than this. */
const AHEAD_SECONDS = 45

type Status =
  | { kind: 'idle' }
  | { kind: 'loading'; msg: string }
  | { kind: 'paying'; msg: string }
  | { kind: 'needs-payment'; next: number }
  | { kind: 'ended' }
  | { kind: 'error'; msg: string }

/**
 * Pay as you watch / listen (spec §13.4). Streams segments through Media Source
 * Extensions, buying the next batch only as playback reaches it. Pausing stops
 * buying; free leading segments play without a wallet.
 *
 * Audio runs `hosted`: the engine lives in the root layout (MeteredHost), so it
 * keeps streaming and paying while people browse; its controls appear on the
 * listing page through a slot (MeteredAudioSlot) and in the mini player.
 */
export function MeteredPlayer ({ listing, hosted = false }: { listing: Listing, hosted?: boolean }) {
  const terms = listing.access.metered
  const { wallet, authFetch, status: walletStatus } = useWallet()
  const media = useRef<HTMLVideoElement & HTMLAudioElement>(null)
  const ms = useRef<MediaSource | undefined>(undefined)
  const sb = useRef<SourceBuffer | undefined>(undefined)
  const appended = useRef(0)
  const keys = useRef(new Map<number, number[]>())
  const owned = useRef(new Set<number>())
  const busy = useRef(false)
  const [src, setSrc] = useState<string>()
  // Subtitles (spec §13.15): the viewer's choice, applied whenever the source or the switch changes.
  const subs = useSubtitles(listing)
  useEffect(() => { applySubtitles(media.current, subs.on) }, [subs.on, src])
  const [state, setState] = useState<Status>({ kind: 'idle' })
  const [autoPay, setAutoPay] = useState(false)
  const [spent, setSpent] = useState(0)
  const [ready, setReady] = useState(false)

  const total = terms?.segmentCount ?? 0
  const free = terms?.freeSegments ?? 0
  const isAudio = listing.kind === 'audio'

  const appendBytes = (bytes: Uint8Array): Promise<void> => new Promise((resolve, reject) => {
    const buf = sb.current
    if (buf == null) { reject(new Error('Player not ready')); return }
    const done = (): void => { buf.removeEventListener('updateend', done); resolve() }
    buf.addEventListener('updateend', done)
    try { buf.appendBuffer(bytes.slice().buffer) } catch (e) { buf.removeEventListener('updateend', done); reject(e) }
  })

  /** Keys arrive as one blob: 32 bytes per segment, from `from` upwards. */
  const storeKeys = useCallback(async (ciphertext: string, apiKey: string, from: number, count: number): Promise<void> => {
    if (wallet == null) return
    const { plaintext } = await wallet.decrypt({ ciphertext: fromBase64(ciphertext), protocolID: CONTENT_KEY_PROTOCOL, keyID: listing.id, counterparty: apiKey })
    for (let i = 0; i < count; i++) {
      keys.current.set(from + i, plaintext.slice(i * 32, i * 32 + 32))
      owned.current.add(from + i)
    }
  }, [wallet, listing.id])

  const buyFrom = useCallback(async (from: number): Promise<boolean> => {
    if (wallet == null || authFetch == null) return false
    setState({ kind: 'paying', msg: 'Approve the next minutes in your wallet…' })
    const { status, data } = await apiAuthed<PurchaseIntent & { error?: string }>(authFetch, '/meter/intents', { method: 'POST', body: { listingId: listing.id, from } })
    if (status !== 201) throw new Error(data?.error ?? 'Could not start the payment')
    const { txid, beef } = await payIntent(wallet, data, listing.meta.title)
    for (let attempt = 0; attempt < 40; attempt++) {
      const res = await verifyPurchase(authFetch, data.id, txid, beef)
      if (res.status === 'released' && res.keyCiphertext != null && res.apiIdentityKey != null && res.segments != null) {
        await storeKeys(res.keyCiphertext, res.apiIdentityKey, res.segments.from, res.segments.count)
        setSpent((n) => n + data.priceSats)
        return true
      }
      if (res.status === 'rejected') throw new Error(res.reason ?? 'Payment refused')
      setState({ kind: 'paying', msg: res.reason ?? 'Waiting for the network…' })
      await new Promise((r) => setTimeout(r, 3000))
    }
    throw new Error('The network has not confirmed the payment yet. Try again shortly.')
  }, [wallet, authFetch, listing, storeKeys])

  /** Load segments until enough is buffered ahead of the playhead. */
  const pump = useCallback(async () => {
    const el = media.current
    if (busy.current || el == null || sb.current == null || ms.current == null) return
    busy.current = true
    try {
      while (appended.current < total) {
        const ahead = (el.buffered.length > 0 ? el.buffered.end(el.buffered.length - 1) : 0) - el.currentTime
        if (ahead > AHEAD_SECONDS) break
        const i = appended.current
        if (i >= free && !keys.current.has(i)) {
          if (owned.current.has(i) && authFetch != null) {
            const { status, data } = await apiAuthed<{ keyCiphertext: string; apiIdentityKey: string; segments: { from: number; count: number } }>(authFetch, '/meter/keys', { method: 'POST', body: { listingId: listing.id, from: i, count: terms?.batchSegments ?? 4 } })
            if (status === 200) await storeKeys(data.keyCiphertext, data.apiIdentityKey, data.segments.from, data.segments.count)
          }
          if (!keys.current.has(i)) {
            // Only buy while the viewer is actually watching.
            if (!autoPay || el.paused) { setState({ kind: 'needs-payment', next: i }); break }
            if (!(await buyFrom(i))) { setState({ kind: 'needs-payment', next: i }); break }
          }
        }
        setState({ kind: 'loading', msg: `Loading part ${i + 1} of ${total}` })
        await appendBytes(await fetchSegment(listing, i, keys.current.get(i)))
        appended.current = i + 1
        setState({ kind: 'idle' })
      }
      if (appended.current >= total && ms.current.readyState === 'open') { ms.current.endOfStream(); setState({ kind: 'ended' }) }
    } catch (e) {
      setState({ kind: 'error', msg: e instanceof Error ? e.message : String(e) })
    } finally {
      busy.current = false
    }
  }, [total, free, autoPay, authFetch, listing, terms, buyFrom, storeKeys])

  // Set up MediaSource from the first segment's codecs.
  useEffect(() => {
    if (terms == null || listing.storage.mode !== 'segments' || listing.storage.segments.length === 0) return
    let cancelled = false
    void (async () => {
      try {
        setState({ kind: 'loading', msg: 'Preparing the player…' })
        const first = await fetchSegment(listing, 0)
        const mime = await streamMime(listing.meta.mime, first)
        if (mime == null) throw new Error('This browser cannot stream this file. Try Chrome, Edge or Safari.')
        const source = new MediaSource()
        ms.current = source
        source.addEventListener('sourceopen', () => {
          if (cancelled) return
          const buf = source.addSourceBuffer(mime)
          buf.mode = 'sequence'
          sb.current = buf
          void appendBytes(first).then(() => { appended.current = 1; setReady(true); setState({ kind: 'idle' }) })
        }, { once: true })
        setSrc(URL.createObjectURL(source))
      } catch (e) {
        setState({ kind: 'error', msg: e instanceof Error ? e.message : String(e) })
      }
    })()
    return () => { cancelled = true }
  }, [listing, terms])

  // Learn which segments this viewer already paid for.
  useEffect(() => {
    if (authFetch == null) return
    apiAuthed<number[]>(authFetch, `/meter/${encodeURIComponent(listing.id)}/owned`).then(({ status, data }) => {
      if (status === 200) for (const i of data) owned.current.add(i)
    }).catch(() => {})
  }, [authFetch, listing.id])

  // Keep the buffer topped up while playing.
  useEffect(() => {
    if (!ready) return
    const el = media.current
    if (el == null) return
    const tick = (): void => { void pump() }
    el.addEventListener('timeupdate', tick)
    el.addEventListener('play', tick)
    tick()
    return () => { el.removeEventListener('timeupdate', tick); el.removeEventListener('play', tick) }
  }, [ready, pump])

  // Hosted audio: hand the element to the app-wide player the first time it plays.
  const player = usePlayer()
  const slot = useSlot(hosted ? `metered-slot-${listing.id}` : '')
  useEffect(() => {
    if (!hosted) return
    const el = media.current
    if (el == null) return
    let detach: (() => void) | undefined
    const onPlay = (): void => { if (detach == null) detach = player.attach(listing, el) }
    el.addEventListener('play', onPlay)
    return () => { el.removeEventListener('play', onPlay); detach?.() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hosted, src, listing])

  if (terms == null) return null
  const perMin = perMinuteSats(listing.access.priceSats, terms)
  const canPay = listing.access.payees.length > 0
  const isCurrent = player.now?.listing.id === listing.id

  if (hosted) {
    return (
      <>
        <audio ref={media} src={src} preload="auto" hidden />
        {slot != null && createPortal(
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="player">
              <div className="audio-stage" style={{ background: toneFor(listing.id) }}>
                <span className="np-art" style={{ width: 'min(46%, 220px)', height: 'auto', aspectRatio: '1', background: 'transparent', border: 0 }} aria-hidden="true"><span className="np-disc"><span /></span></span>
                {src == null
                  ? <span className="pill" role="status">{listing.storage.mode === 'segments' && listing.storage.segments.length === 0 ? 'Sample listing: no file attached' : state.kind === 'error' ? state.msg : 'Preparing the player…'}</span>
                  : (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                      <button type="button" className="fp-play" onClick={() => { haptic(); const el = media.current; if (el == null) return; if (el.paused) void el.play(); else el.pause() }} aria-label={isCurrent && player.playing ? 'Pause' : 'Play'}>
                        {isCurrent && player.playing
                          ? <svg width="28" height="28" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 5h4v14H7zM13 5h4v14h-4z" /></svg>
                          : <svg width="28" height="28" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 4v16l13-8z" /></svg>}
                      </button>
                      {isCurrent && <span className="mono" style={{ fontSize: 13 }}>{formatClock(player.time)} / {formatClock(player.duration)}</span>}
                      {isCurrent && <button type="button" className="btn" onClick={() => player.setExpanded(true)}>Open player</button>}
                    </div>
                    )}
                <span className="hint" style={{ color: 'var(--text-2)' }}>Keeps playing, and paying, while you browse</span>
              </div>
            </div>
            {payCard()}
          </div>,
          slot
        )}
      </>
    )
  }

  function payCard () {
    if (terms == null) return null
    return (
      <>
      <div className="card" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 16, padding: 16 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span className="facet-legend" style={{ marginBottom: 0 }}>PAY AS YOU {isAudio ? 'LISTEN' : 'WATCH'}</span>
          <span style={{ fontSize: 15 }}><Price sats={perMin} /> <span className="muted">per minute · first {Math.round((free * terms.segmentSeconds) / 60)} min free</span></span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span className="facet-legend" style={{ marginBottom: 0 }}>SPENT THIS SESSION</span>
          <span style={{ fontSize: 15 }}><Price sats={spent} /></span>
        </div>
        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 10 }}>
          {walletStatus !== 'connected'
            ? <Link href="/connect" className="btn btn-gold">Connect wallet to keep {isAudio ? 'listening' : 'watching'}</Link>
            : (
              <label style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 14, cursor: 'pointer' }}>
                <input type="checkbox" checked={autoPay} disabled={!canPay} onChange={(e) => { setAutoPay(e.target.checked); setTimeout(() => { void pump() }, 0) }} style={{ width: 20, height: 20, accentColor: '#F0B93A' }} />
                Keep paying as I {isAudio ? 'listen' : 'watch'}
              </label>
              )}
        </div>
      </div>

      {state.kind === 'needs-payment' && walletStatus === 'connected' && (
        <div className="notice" role="status" style={{ alignItems: 'center' }}>
          <span style={{ flex: 1 }}>The free part has ended. Each {terms.batchSegments * terms.segmentSeconds / 60}-minute block costs {formatBsv(listing.access.priceSats * terms.batchSegments)}, split between the creators and the 1% platform fee.</span>
          <button type="button" className="btn btn-gold" disabled={!canPay} onClick={() => { void buyFrom(state.next).then(() => pump()).catch((e: unknown) => setState({ kind: 'error', msg: e instanceof Error ? e.message : String(e) })) }}>
            Pay for the next {terms.batchSegments * terms.segmentSeconds / 60} min
          </button>
        </div>
      )}
      {(state.kind === 'paying' || state.kind === 'loading') && <p className="hint" role="status">{state.msg}</p>}
      {state.kind === 'error' && <p className="error" role="alert">{state.msg}</p>}
      {!canPay && <p className="hint">Sample listing: payments are disabled until a creator publishes it.</p>}
      <p className="hint">You only pay for what you play. Pausing stops payments, and parts you have paid for stay unlocked on any device with this wallet.</p>
      </>
    )
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="player" style={isAudio ? { aspectRatio: 'auto', minHeight: 140, display: 'flex', alignItems: 'center', padding: 20 } : undefined}>
        {src != null && (isAudio
          ? <audio ref={media} controls src={src} style={{ width: '100%' }} />
          : <video ref={media} controls playsInline src={src}><SubtitleTrack listing={listing} on={subs.on} /></video>)}
        {src == null && <div className="lock-overlay" style={{ background: 'transparent' }}><span className="pill" role="status">{listing.storage.mode === 'segments' && listing.storage.segments.length === 0 ? 'Sample listing: no file attached' : state.kind === 'error' ? state.msg : 'Preparing the player…'}</span></div>}
      </div>

      {!isAudio && subs.available && src != null && <SubtitlesButton on={subs.on} toggle={subs.toggle} />}
      {payCard()}
    </div>
  )
}

/** Where a hosted player's controls should render: the element with this id, whenever it is on the page. */
function useSlot (id: string): HTMLElement | null {
  const [el, setEl] = useState<HTMLElement | null>(null)
  useEffect(() => {
    if (id === '') return
    const find = (): void => setEl(document.getElementById(id))
    find()
    const obs = new MutationObserver(find)
    obs.observe(document.body, { childList: true, subtree: true })
    return () => obs.disconnect()
  }, [id])
  return el
}

/** Listing page: where the hosted engine shows its controls. Starts the engine for this listing. */
export function MeteredAudioSlot ({ listing }: { listing: Listing }) {
  const { metered, startMetered } = usePlayer()
  useEffect(() => { if (metered == null) startMetered(listing) }, [metered, listing, startMetered])
  if (metered != null && metered.id !== listing.id) {
    return (
      <div className="player">
        <div className="audio-stage" style={{ background: toneFor(listing.id) }}>
          <span className="np-art" style={{ width: 'min(46%, 220px)', height: 'auto', aspectRatio: '1', background: 'transparent', border: 0 }} aria-hidden="true"><span className="np-disc"><span /></span></span>
          <button type="button" className="btn btn-gold btn-lg" onClick={() => startMetered(listing)}>Listen to this instead</button>
          <span className="hint" style={{ color: 'var(--text-2)' }}>“{metered.meta.title}” is playing</span>
        </div>
      </div>
    )
  }
  return <div id={`metered-slot-${listing.id}`} />
}
