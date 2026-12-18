'use client'

import Link from 'next/link'
import { openOrDownload } from '@/lib/open-file'
import { useEffect, useState } from 'react'
import type { Listing } from '@bsvzone/shared'
import { parseManifest, unpackChapter } from '@bsvzone/shared'
import { formatSize } from '@/lib/format'
import { listOffline, openOffline, openOfflineBook, removeOffline } from '@/lib/lazy'
import { OpenedBook, openBookBytes, type Opened } from '@/components/BookView'
import { toggleSavedItem, useSavedItems } from '@/lib/saved-items'
import { useWallet } from '@/lib/wallet'
import { SwipeRow } from '@/components/SwipeRow'
import { usePlayer } from '@/lib/player'
import { toast } from '@/lib/toast'
import { SITE } from '@/lib/brand'

type Row = Awaited<ReturnType<typeof listOffline>>[number]

/** Offline library (spec §13.8): files kept encrypted on this device, opened with your wallet. Works without a connection. */
export default function LibraryPage () {
  const { wallet } = useWallet()
  const player = usePlayer()
  const [rows, setRows] = useState<Row[]>([])
  const [playing, setPlaying] = useState<{ url: string, listing: Listing }>()
  const [book, setBook] = useState<Opened>()
  const [error, setError] = useState<string>()
  const [online, setOnline] = useState(true)
  const later = useSavedItems()

  const load = (): void => { listOffline().then(setRows).catch(() => setRows([])) }
  useEffect(() => {
    load()
    const update = (): void => setOnline(navigator.onLine)
    update()
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    return () => { window.removeEventListener('online', update); window.removeEventListener('offline', update) }
  }, [])
  useEffect(() => () => { if (playing != null) URL.revokeObjectURL(playing.url) }, [playing])

  const closeBook = (): void => { setBook((b) => { if (b?.kind === 'pdf') URL.revokeObjectURL(b.url); return undefined }) }
  const open = async (id: string): Promise<void> => {
    setError(undefined)
    try {
      // A book saved by the chapter (spec §13.20) opens in the reader; chapters that aren't on this device show as locked.
      const saved = await openOfflineBook(wallet, id)
      if (saved != null) {
        const manifest = parseManifest(await saved.part(0))
        setBook({ kind: 'book', source: {
          id, title: saved.listing.meta.title, chapters: manifest.chapters,
          load: async (i) => unpackChapter(await saved.part(i + 1)),
          isLocked: (i) => !saved.has(i + 1),
          locked: () => <div className="card" style={{ maxWidth: 420 }}><strong>This chapter isn’t saved on this device</strong><p className="muted" style={{ margin: '8px 0 0', fontSize: 14, lineHeight: 1.55 }}>Open the book online to unlock it, then press Save my chapters offline again.</p></div>
        } })
        return
      }
      const r = await openOffline(wallet, id)
      if (r.listing.kind === 'ebook' || r.listing.kind === 'file') {
        URL.revokeObjectURL(r.url)
        // EPUB, PDF and text read here; anything else is handed to the device.
        const shown = r.listing.kind === 'ebook' ? await openBookBytes(r.listing, r.bytes) : undefined
        if (shown != null) setBook(shown); else openOrDownload(r.bytes, r.listing)
      } else if (r.listing.kind === 'audio') {
        // Audio goes to the app-wide player, so it keeps playing while you browse.
        player.play(r.listing, r.url)
      } else setPlaying(r)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  const total = rows.reduce((n, r) => n + r.bytes, 0)

  return (
    <div className="container" style={{ display: 'flex', flexDirection: 'column', gap: 20, maxWidth: 1100 }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <span className="pill" style={{ alignSelf: 'flex-start' }}>{online ? 'Online' : 'Offline'}</span>
        <h1 style={{ fontSize: 34 }}>Offline &amp; saved</h1>
        <p className="muted" style={{ margin: 0, lineHeight: 1.6 }}>
          Files you saved on this device. Paid files stay encrypted here and your wallet unlocks them when you open them, so they play without a connection if your wallet runs on this device.
          <button type="button" className="linklike" onClick={() => window.dispatchEvent(new Event('bsvzone:install'))}>Install {SITE}</button> to open it like an app.
        </p>
      </div>
      {error != null && <p className="error" role="alert">{error}</p>}
      {book != null && <OpenedBook opened={book} onClose={closeBook} />}
      {playing != null && (
        <div className="player">
          {playing.listing.kind === 'audio'
            ? <audio controls autoPlay src={playing.url} style={{ position: 'absolute', left: 20, right: 20, bottom: 20, width: 'calc(100% - 40px)' }} />
            : <video controls autoPlay src={playing.url} />}
        </div>
      )}
      <div className="list">
        {rows.length === 0 && <div className="list-row muted">Nothing saved yet. Unlock something, then press Save offline. <Link href="/vault?folder=purchases">Your purchases</Link></div>}
        {rows.map((r) => (
          <SwipeRow key={r.id} actionLabel="Remove" onAction={() => { void removeOffline(r.id).then(() => { load(); toast('Removed from this device') }) }}>
            <span className="ext">{r.listing.kind.toUpperCase()}</span>
            <div style={{ flex: 1, minWidth: 200 }}>
              <strong style={{ fontWeight: 600 }}>{r.listing.meta.title}</strong>
              <div className="muted" style={{ fontSize: 12 }}>{formatSize(r.bytes)} · {r.chapters != null ? `${r.chapters} ${r.chapters === 1 ? 'chapter' : 'chapters'}` : r.listing.encrypted ? 'encrypted' : 'free file'} · saved {new Date(r.savedAt).toLocaleDateString()}</div>
            </div>
            <button type="button" className="btn btn-gold" onClick={() => { void open(r.id) }}>{r.listing.kind === 'ebook' || r.listing.kind === 'file' ? 'Open' : 'Play'}</button>
            <button type="button" className="linklike" onClick={() => { void removeOffline(r.id).then(load) }}>Remove</button>
          </SwipeRow>
        ))}
      </div>
      {rows.length > 0 && <p className="hint">{formatSize(total)} used on this device.</p>}

      <section aria-labelledby="later-title" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h2 id="later-title" style={{ fontSize: 22 }}>Saved for later</h2>
        <div className="list">
          {later.length === 0 && <div className="list-row muted">Nothing saved. Press Save on any video, track or ebook.</div>}
          {later.map((s) => (
            <SwipeRow key={s.id} actionLabel="Remove" onAction={() => { toggleSavedItem(s); toast('Removed from saved', { label: 'Undo', run: () => { toggleSavedItem(s) } }) }}>
              <span className="ext">{s.kind.toUpperCase()}</span>
              <Link href={s.href} style={{ flex: 1, minWidth: 0, fontWeight: 600, color: 'var(--text)' }}>{s.title}</Link>
              <button type="button" className="linklike" onClick={() => { toggleSavedItem(s) }}>Remove</button>
            </SwipeRow>
          ))}
        </div>
      </section>
    </div>
  )
}
