import { LockingScript, PushDrop, StorageDownloader, StorageUtils, Transaction, type AuthFetch, type WalletInterface } from '@bsv/sdk'
import type { EarningsItem, Listing, PurchaseIntent, ReceiptFields, SegmentPointer, VerifyPurchaseResponse } from '@bsvzone/shared'
import {
  CONTENT_KEY_PROTOCOL,
  LICENCE_BASKET,
  LICENCE_PROTOCOL,
  encodeLicenceFields,
  RECEIPT_BASKET,
  RECEIPT_PROTOCOL,
  decodeReceiptFields,
  encodeReceiptFields,
  fromBase64,
  CHUNK_OVERHEAD,
  readDataOutput,
  sealedSize,
  toBase64
} from '@bsvzone/shared'
import { apiAuthed } from './api'
import { env, wocNetwork } from './env'
import { openPayload } from './fast-crypto'
import { downloadInParts, pooled, rangeHosts, type FetchProgress } from './ranged-download'
import { SITE } from './brand'

export type { FetchProgress }

/** Step 1: ask the API for a purchase intent (fixed outputs: 1% platform fee + payee splits). */
export async function createIntent (authFetch: AuthFetch, listingId: string, path = '/purchases/intents', ref?: string, code?: string): Promise<PurchaseIntent> {
  const { status, data } = await apiAuthed<PurchaseIntent & { error?: string }>(authFetch, path, { method: 'POST', body: { listingId, ...(ref != null ? { ref } : {}), ...(code != null && code !== '' ? { code } : {}) } })
  if (status !== 201) throw new Error(data?.error ?? `Could not start the purchase (${status})`)
  return data
}

/** Keep a licence token in the holder's wallet basket (spec §13.5). The API record decides who may unlock. */
export async function storeLicenceToken (wallet: WalletInterface, licence: { id: string; listingId: string; serial: number }): Promise<void> {
  const script = await new PushDrop(wallet, env.originator).lock(encodeLicenceFields(licence), LICENCE_PROTOCOL, licence.id, 'self')
  await wallet.createAction({
    description: 'BSV Zone licence',
    outputs: [{ satoshis: 1, lockingScript: script.toHex(), basket: LICENCE_BASKET, outputDescription: 'BSV Zone licence token' }]
  })
}

/** Step 2: pay every intent output in one transaction from the buyer's wallet. */
export async function payIntent (wallet: WalletInterface, intent: PurchaseIntent, title: string): Promise<{ txid: string; beef: string }> {
  const action = await wallet.createAction({
    description: `${SITE}: ${title}`.slice(0, 50).padEnd(5, '.'),
    outputs: intent.outputs.map((o) => ({
      satoshis: o.satoshis,
      lockingScript: o.lockingScript,
      outputDescription: o.role === 'platform' ? 'BSV Zone platform fee' : o.role === 'referrer' ? 'Referral reward' : o.role === 'operator' ? 'Marketplace fee' : 'Creator payout'
    })),
    options: { randomizeOutputs: false }
  })
  if (action.txid == null || action.tx == null) throw new Error('Wallet did not return the payment transaction')
  return { txid: action.txid, beef: toBase64(Array.from(action.tx)) }
}

/** Step 3: the API checks the payment against the intent and releases the content key to us. */
export async function verifyPurchase (authFetch: AuthFetch, intentId: string, txid: string, beef: string): Promise<VerifyPurchaseResponse> {
  const { data } = await apiAuthed<VerifyPurchaseResponse>(authFetch, '/purchases/verify', { method: 'POST', body: { intentId, txid, beef } })
  return data
}

/** Claim a sale output (payee share or platform fee) into the recipient's wallet. */
export async function claimEarnings (wallet: WalletInterface, authFetch: AuthFetch, item: EarningsItem): Promise<void> {
  await wallet.internalizeAction({
    tx: fromBase64(item.beef),
    outputs: [{
      outputIndex: item.outputIndex,
      protocol: 'wallet payment',
      paymentRemittance: {
        derivationPrefix: item.derivationPrefix,
        derivationSuffix: item.derivationSuffix,
        senderIdentityKey: item.senderIdentityKey
      }
    }],
    description: item.role === 'platform' ? 'BSV Zone platform fee' : item.role === 'referrer' ? 'BSV Zone referral reward' : item.role === 'operator' ? 'BSV Zone marketplace fee' : 'BSV Zone sale'
  })
  await apiAuthed(authFetch, '/earnings/claimed', { method: 'POST', body: { paymentTxid: item.paymentTxid, outputIndex: item.outputIndex } })
}

/** Decrypt the released content key with our wallet (counterparty = API identity key). */
export async function unlockContentKey (wallet: WalletInterface, listingId: string, released: VerifyPurchaseResponse): Promise<number[]> {
  if (released.keyCiphertext == null || released.apiIdentityKey == null) throw new Error('No key was released')
  const { plaintext } = await wallet.decrypt({
    ciphertext: fromBase64(released.keyCiphertext),
    protocolID: CONTENT_KEY_PROTOCOL,
    keyID: listingId,
    counterparty: released.apiIdentityKey
  })
  return plaintext
}

/** Keep a 1-sat receipt token in the buyer's wallet basket (spec §5.4). */
export async function storeReceipt (wallet: WalletInterface, receipt: ReceiptFields): Promise<void> {
  const script = await new PushDrop(wallet, env.originator).lock(encodeReceiptFields(receipt), RECEIPT_PROTOCOL, receipt.listingId, 'self')
  await wallet.createAction({
    description: 'BSV Zone purchase receipt',
    outputs: [{ satoshis: 1, lockingScript: script.toHex(), basket: RECEIPT_BASKET, outputDescription: 'BSV Zone receipt' }]
  })
}

/** The buyer's library, rebuilt from their own wallet. */
export async function listReceipts (wallet: WalletInterface): Promise<ReceiptFields[]> {
  const { outputs } = await wallet.listOutputs({ basket: RECEIPT_BASKET, include: 'locking scripts', limit: 1000 })
  const receipts: ReceiptFields[] = []
  for (const o of outputs) {
    if (o.lockingScript == null) continue
    try {
      receipts.push(decodeReceiptFields(PushDrop.decode(LockingScript.fromHex(o.lockingScript)).fields))
    } catch { /* not a BSV Zone receipt */ }
  }
  return receipts
}

/** StorageDownloader's own default cap (not exported by the SDK). */
const SDK_DEFAULT_MAX_DOWNLOAD = 256 * 1024 * 1024

/**
 * A raw transaction by txid: from the BSV Zone API's cache first, an explorer
 * otherwise. Either way the bytes must hash to the txid, so neither source has
 * to be trusted (spec §11.2).
 */
export async function fetchRawTx (txid: string): Promise<{ tx: Transaction, from: 'api' | 'explorer' }> {
  try {
    const res = await fetch(`${env.apiUrl}/txs/${txid}`, { signal: AbortSignal.timeout(15_000) })
    if (res.ok) {
      const tx = Transaction.fromBinary(Array.from(new Uint8Array(await res.arrayBuffer())))
      if (tx.id('hex') === txid) return { tx, from: 'api' }
    }
  } catch { /* fall through to the explorer */ }
  const res = await fetch(`https://api.whatsonchain.com/v1/bsv/${wocNetwork}/tx/${txid}/hex`)
  if (!res.ok) throw new Error(`Could not fetch ${txid}: ${res.status}`)
  const tx = Transaction.fromHex((await res.text()).trim())
  if (tx.id('hex') !== txid) throw new Error(`The explorer returned the wrong transaction for ${txid}`)
  return { tx, from: 'explorer' }
}

/**
 * Hands the raw transactions behind a listing's on-chain data to the API, which
 * serves them to buyers and makes sure the network has them. Throws if the
 * API did not take one, so the caller can try again.
 */
export async function shareDataTxs (listingId: string, raws: number[][]): Promise<void> {
  // One at a time: a preview clip or a small file is megabytes on its own.
  for (const raw of raws) {
    const res = await fetch(`${env.apiUrl}/listings/${encodeURIComponent(listingId)}/data-txs`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ txs: [toBase64(raw)] })
    })
    if (!res.ok) throw new Error(`BSV Zone did not take a data transaction (${res.status})`)
  }
}

/** Files this small are fetched in one request: splitting them gains nothing. */
const SINGLE_REQUEST_BYTES = 8 << 20

/**
 * A UHRP blob fetched in parts (see ranged-download.ts). The finished blob
 * must hash to the UHRP address. Returns null when no host serves byte
 * ranges: the caller then downloads it in one request.
 */
async function fetchUhrpInParts (url: string, bytes: number, onProgress?: FetchProgress): Promise<Uint8Array | null> {
  if (bytes <= SINGLE_REQUEST_BYTES) return null
  const all = await new StorageDownloader({ networkPreset: env.network }).resolve(url).catch(() => [] as string[])
  const hosts = await rangeHosts(all, bytes)
  if (hosts.length === 0) return null
  const out = await downloadInParts(hosts, bytes, { onProgress })
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', out as BufferSource))
  const want = StorageUtils.getHashFromURL(url)
  if (want.length !== hash.length || want.some((b, i) => b !== hash[i])) throw new Error('The downloaded file does not match its address: try again')
  return out
}

/** Download the bytes behind one storage pointer (UHRP or data outputs). */
export async function fetchPointer (pointer: SegmentPointer, expectedBytes = 0, listingId?: string, onProgress?: FetchProgress): Promise<Uint8Array> {
  if (pointer.mode === 'uhrp') {
    const parts = expectedBytes > 0 ? await fetchUhrpInParts(pointer.url, expectedBytes, onProgress).catch((e: unknown) => { console.warn('Download in parts failed; fetching in one request', e); return null }) : null
    if (parts != null) return parts
    // The SDK refuses anything over 256 MB unless told otherwise; allow the listing's real size.
    const maxDownloadBytes = Math.max(SDK_DEFAULT_MAX_DOWNLOAD, expectedBytes + (1 << 20))
    const { data } = await new StorageDownloader({ networkPreset: env.network, maxDownloadBytes }).download(pointer.url)
    onProgress?.(1)
    return data instanceof Uint8Array ? data : Uint8Array.from(data)
  }
  // On-chain data: one request per transaction, several at once. Each must hash to its txid.
  const txids = [...new Set(pointer.chunks.map((c) => c.txid))]
  const handIn: number[][] = []
  let arrived = 0
  const txs = new Map<string, Transaction>()
  await pooled(txids, 6, async (txid) => {
    const got = await fetchRawTx(txid)
    if (got.from === 'explorer' && listingId != null) handIn.push(got.tx.toBinary())
    txs.set(txid, got.tx)
    onProgress?.(++arrived / txids.length)
  })
  const parts = pointer.chunks.map(({ txid, vout }) => {
    const output = txs.get(txid)?.outputs[vout]
    if (output == null) throw new Error(`Transaction ${txid} has no output ${vout}`)
    return readDataOutput(output.lockingScript)
  })
  // Fetched from an explorer? Give the API a copy so the next buyer needn't (spec §11.2).
  if (handIn.length > 0 && listingId != null) void shareDataTxs(listingId, handIn).catch(() => {})
  // Join once at the end; growing an array chunk by chunk copies everything each time.
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let off = 0
  for (const p of parts) { out.set(p, off); off += p.length }
  return out
}

/** How many bytes a listing's stored blob should be, for the download size cap. */
export function storedBytes (listing: Listing): number {
  const size = listing.meta.size ?? 0
  if (!listing.encrypted) return size
  return listing.storage.mode !== 'segments' && listing.storage.chunkSize != null ? sealedSize(size, listing.storage.chunkSize) : size + CHUNK_OVERHEAD
}

/** Download a listing's bytes, decrypt if needed and check the sha256 (spec §6). */
export async function fetchContent (listing: Listing, contentKey?: number[], onProgress?: FetchProgress): Promise<Uint8Array> {
  if (listing.storage.mode === 'segments') throw new Error('This listing plays segment by segment: use the pay-as-you-go player')
  if (listing.encrypted && contentKey == null) throw new Error('This file is encrypted: unlock it first')
  const payload = await fetchPointer(listing.storage, storedBytes(listing), listing.id, onProgress)
  const chunkSize = listing.storage.chunkSize
  // Decrypt (one message or chunks) and check the on-chain fingerprint, off the main thread.
  return await openPayload(listing.encrypted ? contentKey : undefined, payload, { chunkSize, sha256: listing.sha256 })
}

/** One pay-as-you-go segment: free segments are stored in the clear, the rest need their segment key. */
export async function fetchSegment (listing: Listing, index: number, key?: number[]): Promise<Uint8Array> {
  if (listing.storage.mode !== 'segments') throw new Error('Not a segmented listing')
  const pointer = listing.storage.segments[index]
  if (pointer == null) throw new Error(`No segment ${index}`)
  const bytes = await fetchPointer(pointer, 0, listing.id)
  const free = index < (listing.access.metered?.freeSegments ?? 0)
  if (free) return bytes
  if (key == null) throw new Error(`Segment ${index + 1} is not unlocked yet`)
  return await openPayload(key, bytes)
}
