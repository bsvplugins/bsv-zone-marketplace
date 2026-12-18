import type { WalletInterface } from '@bsv/sdk'
import type { Listing } from '@bsvzone/shared'
import { mediaMime } from '@bsvzone/shared'
import { openPayload } from './fast-crypto'
import { env } from './env'
import { OFFLINE_PROTOCOL } from './offline-protocol'
import { storedBytes, fetchPointer, type FetchProgress } from './purchase'

/**
 * Offline library (spec §13.8). A saved item keeps the file exactly as it is
 * stored on chain (still encrypted for paid content) plus its content key
 * wrapped by the wallet (protocol [2, 'bsvzone offline'], counterparty self).
 * Opening it asks the wallet to unwrap the key and decrypts on this device;
 * nothing is sent anywhere. Without the wallet the saved bytes are unreadable.
 */
const DB = 'bsvzone-offline'
const STORE = 'items'

export interface OfflineItem {
  id: string
  listing: Listing
  /** As stored on chain: ciphertext for paid content, the file itself for free content. */
  payload: Uint8Array
  /** Content key encrypted by the wallet, for paid content. For a book saved by the chapter: its chapter keys, 32 bytes each, in `keyIndexes` order. */
  wrappedKey?: number[]
  /** A book sold by the chapter (spec §13.20): the stored parts kept on this device (part 0 is the contents list). */
  parts?: Array<{ index: number, payload: Uint8Array }>
  keyIndexes?: number[]
  savedAt: string
}

function db (): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1)
    req.onupgradeneeded = () => { req.result.createObjectStore(STORE, { keyPath: 'id' }) }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function tx<T> (mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await db()
  return await new Promise<T>((resolve, reject) => {
    const r = fn(d.transaction(STORE, mode).objectStore(STORE))
    r.onsuccess = () => resolve(r.result)
    r.onerror = () => reject(r.error)
  })
}

export async function listOffline (): Promise<Array<Omit<OfflineItem, 'payload' | 'parts'> & { bytes: number, chapters?: number }>> {
  const all = await tx<OfflineItem[]>('readonly', (s) => s.getAll() as IDBRequest<OfflineItem[]>)
  return all.map(({ payload, parts, ...rest }) => ({ ...rest, bytes: payload.byteLength + (parts ?? []).reduce((n, p) => n + p.payload.byteLength, 0), chapters: parts != null ? parts.filter((p) => p.index > 0).length : undefined }))
}

export async function isOffline (id: string): Promise<boolean> {
  return (await tx<IDBValidKey | undefined>('readonly', (s) => s.getKey(id))) != null
}

export async function removeOffline (id: string): Promise<void> {
  await tx('readwrite', (s) => s.delete(id))
}

/** Download the stored file and keep it, with the key wrapped by the wallet. */
export async function saveOffline (wallet: WalletInterface, listing: Listing, contentKey?: number[], onProgress?: FetchProgress): Promise<void> {
  if (listing.storage.mode === 'segments') throw new Error('Pay-as-you-go items cannot be saved offline yet')
  if (listing.encrypted && contentKey == null) throw new Error('Unlock it first')
  try { await navigator.storage?.persist?.() } catch { /* best effort */ }
  const payload = await fetchPointer(listing.storage, storedBytes(listing), listing.id, onProgress)
  let wrappedKey: number[] | undefined
  if (listing.encrypted && contentKey != null) {
    const { ciphertext } = await wallet.encrypt({ plaintext: contentKey, protocolID: OFFLINE_PROTOCOL, keyID: listing.id, counterparty: 'self' }, env.originator)
    wrappedKey = ciphertext
  }
  const item: OfflineItem = { id: listing.id, listing, payload, wrappedKey, savedAt: new Date().toISOString() }
  await tx('readwrite', (s) => s.put(item))
}

/** Decrypt a saved item on this device. Returns an object URL; revoke it when done. */
export async function openOffline (wallet: WalletInterface | undefined, id: string): Promise<{ url: string, listing: Listing, bytes: Uint8Array }> {
  const item = await tx<OfflineItem | undefined>('readonly', (s) => s.get(id) as IDBRequest<OfflineItem | undefined>)
  if (item == null) throw new Error('Not in your offline library')
  if (item.parts != null) throw new Error('This book is saved by the chapter: open it with the reader')
  let key: number[] | undefined
  if (item.listing.encrypted) {
    if (wallet == null) throw new Error('Connect your wallet to open this file')
    if (item.wrappedKey == null) throw new Error('Saved without a key')
    key = (await wallet.decrypt({ ciphertext: item.wrappedKey, protocolID: OFFLINE_PROTOCOL, keyID: id, counterparty: 'self' }, env.originator)).plaintext
  }
  const chunkSize = item.listing.storage.mode !== 'segments' ? item.listing.storage.chunkSize : undefined
  const plain = await openPayload(key, item.payload, { chunkSize, sha256: item.listing.sha256 })
  // Media gets a media-only type; documents are opened through openOrDownload, never as a raw creator-typed blob.
  return { url: URL.createObjectURL(new Blob([plain as BlobPart], { type: mediaMime(item.listing.meta.mime) })), listing: item.listing, bytes: plain }
}

/**
 * Keep the chapters of a book sold by the chapter (spec §13.20): the contents
 * list, the free chapters and the paid chapters in `keys`, each exactly as
 * stored on chain. The chapter keys are wrapped together by the wallet.
 * Saving again replaces the copy, so newly bought chapters can be added.
 */
export async function saveOfflineBook (wallet: WalletInterface, listing: Listing, parts: number[], keys: Map<number, number[]>): Promise<number> {
  if (listing.storage.mode !== 'segments') throw new Error('Not a book sold by the chapter')
  try { await navigator.storage?.persist?.() } catch { /* best effort */ }
  const free = listing.access.metered?.freeSegments ?? 1
  const wanted = [...new Set(parts)].filter((i) => i < free || keys.has(i)).sort((a, b) => a - b)
  const saved: Array<{ index: number, payload: Uint8Array }> = []
  for (const index of wanted) saved.push({ index, payload: await fetchPointer(listing.storage.segments[index], 0, listing.id) })
  const keyIndexes = wanted.filter((i) => i >= free)
  let wrappedKey: number[] | undefined
  if (keyIndexes.length > 0) {
    const { ciphertext } = await wallet.encrypt({ plaintext: keyIndexes.flatMap((i) => keys.get(i) as number[]), protocolID: OFFLINE_PROTOCOL, keyID: listing.id, counterparty: 'self' }, env.originator)
    wrappedKey = ciphertext
  }
  const item: OfflineItem = { id: listing.id, listing, payload: new Uint8Array(0), wrappedKey, parts: saved, keyIndexes, savedAt: new Date().toISOString() }
  await tx('readwrite', (s) => s.put(item))
  return saved.filter((p) => p.index > 0).length
}

/** Open a saved chapter book: which parts are here, and a reader for each (decrypted on this device, on demand). */
export async function openOfflineBook (wallet: WalletInterface | undefined, id: string): Promise<{ listing: Listing, has: (index: number) => boolean, part: (index: number) => Promise<Uint8Array> } | undefined> {
  const item = await tx<OfflineItem | undefined>('readonly', (s) => s.get(id) as IDBRequest<OfflineItem | undefined>)
  if (item == null) throw new Error('Not in your offline library')
  if (item.parts == null) return undefined
  const byIndex = new Map(item.parts.map((p) => [p.index, p.payload]))
  const free = item.listing.access.metered?.freeSegments ?? 1
  let keys: Map<number, number[]> | undefined
  return {
    listing: item.listing,
    has: (index) => byIndex.has(index),
    part: async (index) => {
      const payload = byIndex.get(index)
      if (payload == null) throw new Error('This chapter isn’t saved on this device')
      if (index < free) return payload
      if (keys == null) {
        if (wallet == null) throw new Error('Connect your wallet to open the chapters you bought')
        if (item.wrappedKey == null) throw new Error('Saved without a key')
        const plain = (await wallet.decrypt({ ciphertext: item.wrappedKey, protocolID: OFFLINE_PROTOCOL, keyID: id, counterparty: 'self' }, env.originator)).plaintext
        keys = new Map((item.keyIndexes ?? []).map((i, n) => [i, plain.slice(n * 32, n * 32 + 32)]))
      }
      const key = keys.get(index)
      if (key == null) throw new Error('This chapter isn’t saved on this device')
      return await openPayload(key, payload)
    }
  }
}
