'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { openOrDownload } from '@/lib/open-file'
import type { BookManifest, Listing, PurchaseIntent } from '@bsvzone/shared'
import { CONTENT_KEY_PROTOCOL, inMembership, isEpub, parseManifest, readEpub, unpackChapter } from '@bsvzone/shared'
import { apiAuthed } from '@/lib/api'
import { env } from '@/lib/env'
import { saveOfflineBook } from '@/lib/lazy'
import { captureReferral, referralFor } from '@/lib/referral'
import { fetchContent, fetchSegment, payIntent, verifyPurchase } from '@/lib/lazy'
import { Price } from '@/lib/rates'
import { textChapter } from '@/lib/reader'
import { useWallet } from '@/lib/wallet'
import { BookReader, type ReaderSource } from './BookReader'
import { Icon } from './Icon'
import { PayPanel } from './PayPanel'
import { SaveOffline } from './SaveOffline'

/** Buy / read panel for ebooks, with the in-app reader (spec §13.20). */
export function BookView ({ listing }: { listing: Listing }) {
  if (listing.access.model === 'chapter' && listing.storage.mode === 'segments') return <ChapterBook listing={listing} />
  return <WholeBook listing={listing} />
}

export type Opened = { kind: 'book', source: ReaderSource } | { kind: 'pdf', url: string, title: string }

const mimeOf = (listing: Pick<Listing, 'meta'>): string => listing.meta.mime.toLowerCase().split(';')[0].trim()
/** Formats the in-app reader shows: EPUB, PDF and plain text. Anything else downloads. */
export const readableHere = (listing: Pick<Listing, 'meta'>): boolean => { const m = mimeOf(listing); return isEpub(m) || m === 'application/pdf' || m === 'text/plain' }

/** A decrypted ebook as something the reader can show, or undefined when the format has to be downloaded instead. */
export async function openBookBytes (listing: Pick<Listing, 'id' | 'meta'>, bytes: Uint8Array): Promise<Opened | undefined> {
  const mime = mimeOf(listing)
  if (mime === 'application/pdf') return { kind: 'pdf', title: listing.meta.title, url: URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/pdf' })) }
  if (mime === 'text/plain') {
    const chapter = textChapter(listing.meta.title, new TextDecoder().decode(bytes))
    return { kind: 'book', source: { id: listing.id, title: listing.meta.title, chapters: [{ title: listing.meta.title }], load: async () => chapter } }
  }
  if (!isEpub(mime)) return undefined
  const book = await readEpub(bytes)
  return { kind: 'book', source: { id: listing.id, title: listing.meta.title, chapters: book.chapters.map((c) => ({ title: c.title })), load: async (i) => book.chapters[i] } }
}

/** Shows an opened book or PDF, full window. */
export function OpenedBook ({ opened, onClose }: { opened: Opened, onClose: () => void }) {
  return opened.kind === 'book' ? <BookReader source={opened.source} onClose={onClose} /> : <PdfReader url={opened.url} title={opened.title} onClose={onClose} />
}

/** A book sold or given as one file: unlock it, then read EPUB, PDF and text here; other formats download. */
function WholeBook ({ listing }: { listing: Listing }) {
  const free = listing.access.priceSats === 0
  const [key, setKey] = useState<number[]>()
  const [busy, setBusy] = useState<'read' | 'download'>()
  const [error, setError] = useState<string>()
  const [opened, setOpened] = useState<Opened>()
  const unlocked = free || key != null
  const mime = mimeOf(listing)
  const readable = readableHere(listing)

  const close = useCallback(() => { setOpened((o) => { if (o?.kind === 'pdf') URL.revokeObjectURL(o.url); return undefined }) }, [])

  const open = async (how: 'read' | 'download'): Promise<void> => {
    setBusy(how)
    setError(undefined)
    try {
      const bytes = await fetchContent(listing, key)
      const shown = how === 'read' ? await openBookBytes(listing, bytes) : undefined
      if (shown != null) setOpened(shown); else openOrDownload(bytes, listing)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(undefined)
    }
  }

  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14, maxWidth: 760 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 }}>
        <span style={{ fontWeight: 700 }}>{listing.access.model === 'buy' ? 'Buy to own' : listing.access.model === 'rent' ? 'Rent' : 'Free'}</span>
        <span style={{ fontSize: 20 }}><Price sats={listing.access.priceSats} /></span>
      </div>
      {unlocked
        ? (
          <>
            <button type="button" className="btn btn-gold btn-lg" onClick={() => { void open('read') }} disabled={busy != null || listing.sha256 === ''}>
              {listing.sha256 === '' ? 'Sample listing: no file attached' : busy === 'read' ? 'Loading from the chain…' : readable ? 'Read now' : 'Download'}
            </button>
            {readable && listing.sha256 !== '' && <button type="button" className="btn" onClick={() => { void open('download') }} disabled={busy != null}>{busy === 'download' ? 'Loading from the chain…' : mime === 'application/pdf' || mime === 'text/plain' ? 'Open in a new tab' : 'Download the file'}</button>}
            <SaveOffline listing={listing} contentKey={key} />
            {error != null && <p className="error" role="alert">{error}</p>}
          </>
          )
        : <PayPanel listing={listing} onUnlocked={(k) => setKey(k)} />}
      <p className="hint">{readable ? 'Reads here in the app. ' : ''}Your receipt is stored in your wallet, so you can read on any device where you connect the same wallet.</p>
      {opened != null && <OpenedBook opened={opened} onClose={close} />}
    </div>
  )
}

/** PDFs use the browser's own viewer, full window. Phones that can't show one inline get a button instead. */
function PdfReader ({ url, title, onClose }: { url: string, title: string, onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = overflow }
  }, [onClose])
  return createPortal(
    <div className="reader" role="dialog" aria-modal="true" aria-label={`Reading ${title}`}>
      <header className="reader-bar">
        <button type="button" className="btn btn-icon" onClick={onClose} aria-label="Close the reader"><Icon name="close" size={18} /></button>
        <strong className="reader-title">{title}</strong>
        <a className="btn" href={url} target="_blank" rel="noopener">Open in a new tab</a>
      </header>
      <div className="reader-body"><iframe className="reader-frame" title={title} src={url} /></div>
    </div>,
    document.body
  )
}

type Pay = { kind: 'idle' } | { kind: 'working', msg: string } | { kind: 'error', msg: string }
type KeyAnswer = { keyCiphertext: string, apiIdentityKey: string, segments: { from: number, count: number }, error?: string }

/** Tell an open chapter book that what the reader owns has changed (for example after buying a pre-owned copy). */
export const OWNED_CHANGED = 'bsvzone:owned'

/**
 * A book sold by the chapter (spec §13.20). The contents list and the free
 * chapters open for anyone; each other chapter is bought when the reader
 * reaches it, or the rest of the book in one payment. Members of the creator
 * and holders of the book's licence read every chapter.
 */
function ChapterBook ({ listing }: { listing: Listing }) {
  const terms = listing.access.metered
  const free = terms?.freeSegments ?? 1
  const { wallet, authFetch, status } = useWallet()
  const [manifest, setManifest] = useState<BookManifest>()
  const [error, setError] = useState<string>()
  const [owned, setOwned] = useState<Set<number>>(new Set())
  const [memberUntil, setMemberUntil] = useState<string>()
  const [reading, setReading] = useState(false)
  const [pay, setPay] = useState<Pay>({ kind: 'idle' })
  const [codeText, setCodeText] = useState('')
  const [codeError, setCodeError] = useState<string>()
  const [discount, setDiscount] = useState<{ code: string, percentOff: number, priceSats: number }>()
  const [offline, setOffline] = useState<{ busy: boolean, note?: string, error?: string }>({ busy: false })
  // Chapter keys for this visit; a plain map that lives as long as the panel.
  const [keys] = useState(() => new Map<number, number[]>())

  useEffect(() => {
    fetchSegment(listing, 0).then((b) => setManifest(parseManifest(b))).catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
  }, [listing])
  useEffect(() => { captureReferral(listing.id) }, [listing.id])
  const refreshOwned = useCallback(() => {
    if (authFetch == null) return
    apiAuthed<number[]>(authFetch, `/meter/${encodeURIComponent(listing.id)}/owned`).then((r) => { if (r.status === 200) setOwned(new Set(r.data)) }).catch(() => {})
  }, [authFetch, listing.id])
  useEffect(() => {
    refreshOwned()
    window.addEventListener(OWNED_CHANGED, refreshOwned)
    return () => window.removeEventListener(OWNED_CHANGED, refreshOwned)
  }, [refreshOwned])
  // Members of this creator (spec §13.19) read every chapter while their membership runs.
  useEffect(() => {
    if (authFetch == null || !inMembership(listing)) return
    apiAuthed<Array<{ creatorKey: string, until: string }>>(authFetch, '/memberships/mine').then(({ status: code, data }) => {
      if (code === 200) setMemberUntil(data.find((m) => m.creatorKey === listing.creatorKey)?.until)
    }).catch(() => {})
  }, [authFetch, listing])

  /** Keys arrive as one blob: 32 bytes per part, from `from` upwards. */
  const storeKeys = useCallback(async (ciphertext: string, apiKey: string, from: number, count: number): Promise<void> => {
    if (wallet == null) return
    // Base64 decoding comes from the BSV library, which a connected wallet has already loaded.
    const { fromBase64 } = await import('@bsvzone/shared')
    const { plaintext } = await wallet.decrypt({ ciphertext: fromBase64(ciphertext), protocolID: CONTENT_KEY_PROTOCOL, keyID: listing.id, counterparty: apiKey })
    for (let i = 0; i < count; i++) keys.set(from + i, plaintext.slice(i * 32, i * 32 + 32))
  }, [wallet, listing.id, keys])

  // Chapter i of the book is stored part i + 1; part 0 is the contents list.
  const chapters = useMemo(() => manifest?.chapters ?? [], [manifest])
  const isLocked = useCallback((i: number) => i + 1 >= free && !owned.has(i + 1) && memberUntil == null, [free, owned, memberUntil])
  const lockedCount = chapters.filter((_, i) => isLocked(i)).length
  /** How many chapters in a row, from this one, are still locked. */
  const runFrom = useCallback((i: number): number => { let n = 0; while (i + n < chapters.length && isLocked(i + n)) n++; return n }, [chapters.length, isLocked])

  /** Make sure this part's key is in hand: from a chapter the reader owns, or through their membership. */
  const keyFor = useCallback(async (part: number): Promise<number[] | undefined> => {
    if (part < free || keys.has(part)) return keys.get(part)
    if (authFetch == null) throw new Error('Connect your wallet to open the chapters you bought.')
    const viaMembership = !owned.has(part) && memberUntil != null
    const { status: code, data } = viaMembership
      ? await apiAuthed<KeyAnswer>(authFetch, '/memberships/key', { method: 'POST', body: { listingId: listing.id } })
      : await apiAuthed<KeyAnswer>(authFetch, '/meter/keys', { method: 'POST', body: { listingId: listing.id, from: part, count: 1 } })
    if (code !== 200) throw new Error(data?.error ?? 'This chapter could not be unlocked.')
    await storeKeys(data.keyCiphertext, data.apiIdentityKey, data.segments.from, data.segments.count)
    return keys.get(part)
  }, [authFetch, free, keys, listing.id, memberUntil, owned, storeKeys])

  const load = useCallback(async (i: number) => unpackChapter(await fetchSegment(listing, i + 1, await keyFor(i + 1))), [listing, keyFor])

  const applyCode = async (): Promise<void> => {
    setCodeError(undefined)
    try {
      const res = await fetch(`${env.apiUrl}/discounts/check`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ listingId: listing.id, code: codeText }) })
      const data = await res.json() as { code?: string, percentOff?: number, priceSats?: number, error?: string }
      if (!res.ok || data.code == null || data.percentOff == null || data.priceSats == null) { setDiscount(undefined); setCodeError(data.error ?? 'That code isn’t valid for this book'); return }
      setDiscount({ code: data.code, percentOff: data.percentOff, priceSats: data.priceSats })
    } catch { setCodeError('Could not check that code. Try again.') }
  }

  const buy = useCallback(async (i: number, count: number, opened: () => void): Promise<void> => {
    if (wallet == null || authFetch == null) return
    try {
      setPay({ kind: 'working', msg: 'Preparing…' })
      const { status: code, data } = await apiAuthed<PurchaseIntent & { error?: string }>(authFetch, '/meter/intents', { method: 'POST', body: { listingId: listing.id, from: i + 1, count, ref: referralFor(listing.id), code: discount?.code } })
      if (code !== 201) throw new Error(data?.error ?? 'Could not start the payment')
      setPay({ kind: 'working', msg: 'Approve the payment in your wallet…' })
      const { txid, beef } = await payIntent(wallet, data, listing.meta.title)
      for (let attempt = 0; attempt < 40; attempt++) {
        const res = await verifyPurchase(authFetch, data.id, txid, beef)
        if (res.status === 'released' && res.keyCiphertext != null && res.apiIdentityKey != null && res.segments != null) {
          const { from, count: got } = res.segments
          await storeKeys(res.keyCiphertext, res.apiIdentityKey, from, got)
          setOwned((o) => new Set([...o, ...Array.from({ length: got }, (_, n) => from + n)]))
          setPay({ kind: 'idle' })
          opened()
          return
        }
        if (res.status === 'rejected') throw new Error(res.reason ?? 'Payment refused')
        setPay({ kind: 'working', msg: res.reason ?? 'Waiting for the network…' })
        await new Promise((resolve) => setTimeout(resolve, 3000))
      }
      throw new Error('The network has not confirmed the payment yet. Close the reader and open the chapter again shortly: you won’t be charged twice.')
    } catch (e) { setPay({ kind: 'error', msg: e instanceof Error ? e.message : String(e) }) }
  }, [wallet, authFetch, listing, storeKeys, discount])

  /** Keep the free chapters and the ones bought on this device. Chapters read only through a membership aren't kept. */
  const saveOffline = async (): Promise<void> => {
    if (wallet == null) return
    setOffline({ busy: true })
    try {
      const mine = [...owned].filter((part) => part >= free && part <= chapters.length)
      for (const part of mine) if (!keys.has(part)) await keyFor(part)
      const kept = await saveOfflineBook(wallet, listing, [...Array.from({ length: Math.min(free, chapters.length + 1) }, (_, n) => n), ...mine], new Map(mine.map((part) => [part, keys.get(part) as number[]])))
      setOffline({ busy: false, note: `${kept} ${kept === 1 ? 'chapter' : 'chapters'} saved on this device. Open them from Offline & saved.` })
    } catch (e) { setOffline({ busy: false, error: e instanceof Error ? e.message : String(e) }) }
  }

  const fullPrice = listing.access.priceSats
  const price = discount?.priceSats ?? fullPrice
  const source = useMemo<ReaderSource | undefined>(() => manifest == null ? undefined : {
    id: listing.id,
    title: listing.meta.title,
    chapters,
    load,
    isLocked,
    locked: (i, opened) => {
      const rest = runFrom(i)
      return (
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12, maxWidth: 460 }}>
          <strong style={{ fontSize: 18 }}>{chapters[i]?.title}</strong>
          <span className="muted" style={{ fontSize: 14, lineHeight: 1.55 }}>This chapter is <Price sats={price} />{discount != null ? ` with ${discount.code} (${discount.percentOff}% off)` : ''}. You keep every chapter you buy, on any device where you connect the same wallet.</span>
          {status !== 'connected' || wallet == null
            ? <Link href="/connect" className="btn btn-gold btn-lg">Connect wallet to keep reading</Link>
            : (
              <>
                <button type="button" className="btn btn-gold btn-lg" disabled={pay.kind === 'working'} onClick={() => { void buy(i, 1, opened) }}>{pay.kind === 'working' ? pay.msg : 'Unlock this chapter'}</button>
                {rest > 1 && <button type="button" className="btn" disabled={pay.kind === 'working'} onClick={() => { void buy(i, rest, opened) }}>Unlock the next {rest} chapters · <Price sats={price * rest} /></button>}
                <details>
                  <summary className="hint" style={{ cursor: 'pointer' }}>Have a discount code?</summary>
                  <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                    <input className="input mono" aria-label="Discount code" value={codeText} onChange={(e) => setCodeText(e.target.value.toUpperCase())} style={{ flex: 1, minWidth: 0 }} />
                    <button type="button" className="btn" disabled={codeText.trim() === ''} onClick={() => { void applyCode() }}>Apply</button>
                  </div>
                  {codeError != null && <p className="error" role="alert" style={{ margin: '8px 0 0' }}>{codeError}</p>}
                </details>
              </>
              )}
          {pay.kind === 'error' && <p className="error" role="alert" style={{ margin: 0 }}>{pay.msg}</p>}
        </div>
      )
    }
    // applyCode only reads state already listed here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [manifest, listing, chapters, load, isLocked, runFrom, price, discount, codeText, codeError, status, wallet, pay, buy])

  const freeChapters = Math.min(Math.max(free - 1, 0), chapters.length)
  const mineCount = chapters.filter((_, i) => i + 1 >= free && owned.has(i + 1)).length
  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14, maxWidth: 760 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 }}>
        <span style={{ fontWeight: 700 }}>Pay per chapter</span>
        <span style={{ fontSize: 20 }}><Price sats={fullPrice} /> <span className="muted" style={{ fontSize: 14 }}>a chapter</span></span>
      </div>
      <button type="button" className="btn btn-gold btn-lg" onClick={() => setReading(true)} disabled={source == null}>
        {error != null ? 'This book could not be opened' : source == null ? 'Loading from the chain…' : memberUntil != null && lockedCount === 0 ? 'Read with your membership' : freeChapters > 0 ? 'Start reading free' : 'Open the book'}
      </button>
      {error != null && <p className="error" role="alert">{error}</p>}
      {manifest != null && (
        <p className="hint">
          {chapters.length} {chapters.length === 1 ? 'chapter' : 'chapters'}{freeChapters > 0 ? `, the first ${freeChapters === 1 ? 'one' : freeChapters} free` : ''}.
          {memberUntil != null
            ? ` Every chapter is included in your membership until ${new Date(memberUntil).toLocaleDateString()}.`
            : lockedCount > 0 ? <> The whole book is <Price sats={fullPrice * (chapters.length - freeChapters)} /> if you read every chapter{lockedCount < chapters.length - freeChapters ? `; you have ${lockedCount} left to unlock` : ''}.</> : ' You have every chapter.'}
        </p>
      )}
      {manifest != null && wallet != null && (freeChapters > 0 || mineCount > 0) && (
        <>
          <button type="button" className="btn" disabled={offline.busy} onClick={() => { void saveOffline() }}>{offline.busy ? 'Saving…' : mineCount > 0 ? 'Save my chapters offline' : 'Save the free chapters offline'}</button>
          {offline.note != null && <p className="success" role="status" style={{ margin: 0 }}>{offline.note}</p>}
          {offline.error != null && <p className="error" role="alert" style={{ margin: 0 }}>{offline.error}</p>}
        </>
      )}
      <p className="hint">Reads here in the app. You only pay for the chapters you open{listing.access.resale?.allowed === true ? '. Own every chapter and the book is yours to resell, gift or lend from your vault' : ''}.</p>
      {reading && source != null && <BookReader source={source} onClose={() => setReading(false)} />}
    </div>
  )
}
