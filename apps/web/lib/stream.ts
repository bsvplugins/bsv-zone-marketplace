'use client'

import { FILE_TX_BYTES, mediaMime, parseChunkHashes, parseCoverPointer, readDataOutput, type Listing, type OutputPointer } from '@bsvzone/shared'
import { env } from './env'

/**
 * Streaming playback and downloads (spec §6.1). The service worker
 * (public/sw.js) serves /stream/<id>, fetching and decrypting only the chunks
 * that are asked for: a player starts in seconds and can seek without the
 * whole file, and a download is written to disk as it arrives and never held
 * in memory. Paid files must be chunk-sealed: each chunk proves itself. Free
 * files are stored as they are, so they need their on-chain list of part
 * hashes (meta.chunkHashes): every part is checked against it before use.
 *
 * This page is the source of truth for its sessions: if the browser restarts
 * the service worker mid-film, the worker asks for the session again.
 */

interface StreamSession {
  id: string
  /** Storage hosts that hold the stored bytes (a file on UHRP). Empty for a file on-chain. */
  urls: string[]
  /** A file on-chain (spec §4.7): one data output per transaction, fetched from the API or an explorer and checked against its txid. */
  chain?: { api: string, explorer: string, txids: string[], pieceBytes: number }
  size: number
  chunkSize: number
  mime: string
  /** Paid file: the content key. */
  key?: number[]
  /** Free file: the sha256 of each part, 32 bytes each, from the on-chain list. */
  hashes?: Uint8Array
}

const sessions = new Map<string, StreamSession>()
let listening = false

function listen (): void {
  if (listening || !('serviceWorker' in navigator)) return
  listening = true
  navigator.serviceWorker.addEventListener('message', (e: MessageEvent<{ type?: string, id?: string }>) => {
    if (e.data?.type !== 'bsvzone-stream-need' || typeof e.data.id !== 'string') return
    e.ports[0]?.postMessage(sessions.get(e.data.id) ?? null)
  })
}

/** True if the file behind this listing can be read in parts here: on UHRP, chunk-sealed if paid or with part hashes if free, and a service worker in control of the page. */
function rangeable (listing: Listing): boolean {
  const s = listing.storage
  const how = s.mode === 'uhrp'
    ? (listing.encrypted ? s.chunkSize != null : parseCoverPointer(listing.meta.chunkHashes) != null)
    : s.mode === 'outputs' && inPieces(s.chunks) && (!listing.encrypted || s.chunkSize != null)
  return how && (listing.meta.size ?? 0) > 0 && typeof navigator !== 'undefined' && navigator.serviceWorker?.controller != null
}

/** True for a file written on-chain in pieces (spec §4.7): several transactions, each with its piece as the first output. */
const inPieces = (chunks: OutputPointer[]): boolean => chunks.length > 1 && chunks.every((c) => c.vout === 0) && new Set(chunks.map((c) => c.txid)).size === chunks.length

/** True if this video or track can stream here. */
export function canStream (listing: Listing): boolean {
  return (listing.kind === 'video' || listing.kind === 'audio') && rangeable(listing)
}

/** True if this listing's file can be saved straight to disk here, whatever its kind. */
export function canStreamDownload (listing: Listing): boolean {
  return rangeable(listing)
}

/**
 * Starts a stream and returns the URL to give the player, or null if this
 * listing, browser or storage host can't stream: then download it whole.
 * `contentKey` is needed for a paid file and left out for a free one.
 */
export async function openStream (listing: Listing, contentKey?: number[]): Promise<string | null> {
  if (!rangeable(listing) || listing.storage.mode === 'segments') return null
  if (listing.encrypted && contentKey == null) return null
  if (listing.storage.mode === 'outputs') {
    // On-chain: a paid file is chunk-sealed; a free file is read one piece at a time.
    const worker = navigator.serviceWorker.controller
    if (worker == null) return null
    return await register({
      id: crypto.randomUUID(),
      urls: [],
      chain: { api: env.apiUrl, explorer: `https://api.whatsonchain.com/v1/bsv/${env.network === 'mainnet' ? 'main' : 'test'}`, txids: listing.storage.chunks.map((c) => c.txid), pieceBytes: FILE_TX_BYTES },
      size: listing.meta.size ?? 0,
      chunkSize: listing.storage.chunkSize ?? FILE_TX_BYTES,
      mime: mediaMime(listing.meta.mime),
      key: listing.encrypted ? contentKey : undefined
    }, worker)
  }
  const controller = navigator.serviceWorker.controller
  if (controller == null) return null

  // A free file: its part hashes, from the transaction the listing names. The bytes must hash to that txid.
  let parts: { chunkSize: number, hashes: Uint8Array } | undefined
  if (!listing.encrypted) {
    const at = parseCoverPointer(listing.meta.chunkHashes)
    if (at == null) return null
    try {
      const { fetchRawTx } = await import('./purchase')
      const output = (await fetchRawTx(at.txid)).tx.outputs[at.vout]
      parts = output == null ? undefined : parseChunkHashes(readDataOutput(output.lockingScript), listing.meta.size ?? 0)
    } catch { parts = undefined }
    if (parts == null) return null
  }
  const chunkSize = parts?.chunkSize ?? listing.storage.chunkSize
  if (chunkSize == null) return null

  // Hosts that hold the blob, keeping only those that honour byte ranges.
  // Loaded when a stream opens: the audio player imports this file on every page, and must not bring the BSV library with it.
  const { StorageDownloader } = await import('@bsv/sdk')
  const all = await new StorageDownloader({ networkPreset: env.network }).resolve(listing.storage.url).catch(() => [] as string[])
  const urls: string[] = []
  for (const url of all) {
    try {
      const res = await fetch(url, { headers: { Range: 'bytes=0-0' }, credentials: 'omit' })
      await res.body?.cancel()
      if (res.status === 206) urls.push(url)
    } catch { /* unreachable host: skip it */ }
  }
  if (urls.length === 0) return null

  return await register({
    id: crypto.randomUUID(),
    urls,
    size: listing.meta.size ?? 0,
    chunkSize,
    mime: mediaMime(listing.meta.mime),
    key: listing.encrypted ? contentKey : undefined,
    hashes: parts?.hashes
  }, controller)
}

/** Hands a session to the worker and returns the URL to play or save it from, or null if the worker did not take it. */
async function register (session: StreamSession, controller: ServiceWorker): Promise<string | null> {
  listen()
  sessions.set(session.id, session)
  const acked = await new Promise<boolean>((resolve) => {
    const ch = new MessageChannel()
    const timer = setTimeout(() => resolve(false), 3000)
    ch.port1.onmessage = () => { clearTimeout(timer); resolve(true) }
    controller.postMessage({ type: 'bsvzone-stream-open', session }, [ch.port2])
  })
  if (!acked) { sessions.delete(session.id); return null }
  return `/stream/${session.id}`
}

/**
 * Saves a listing's file straight to disk through the browser's own download
 * manager, decrypting as it goes. Returns false if it can't be done here: then
 * fetch the file whole and save that. The session stays open for the download.
 */
export async function streamDownload (listing: Listing, name: string, contentKey?: number[]): Promise<boolean> {
  const src = await openStream(listing, contentKey)
  if (src == null) return false
  // A hidden frame, not a link: the page never leaves, whatever the answer. The worker's
  // Content-Disposition header turns the frame's navigation into a download.
  const frame = document.createElement('iframe')
  frame.hidden = true
  frame.src = `${src}?dl=${encodeURIComponent(name)}`
  document.body.appendChild(frame)
  return true
}

/** Ends a stream: the worker forgets the key. */
export function closeStream (src: string): void {
  const id = /^\/stream\/([A-Za-z0-9-]+)$/.exec(src)?.[1]
  if (id == null) return
  sessions.delete(id)
  navigator.serviceWorker?.controller?.postMessage({ type: 'bsvzone-stream-close', id })
}

/** Lets go of a player source: closes a stream, or frees an object URL. */
export function releaseSrc (src: string): void {
  if (src === '') return
  if (src.startsWith('/stream/')) closeStream(src)
  else if (src.startsWith('blob:')) URL.revokeObjectURL(src)
}
