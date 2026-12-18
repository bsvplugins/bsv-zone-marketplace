import { P2PKH, PrivateKey, Transaction, type WalletInterface } from '@bsv/sdk'
import { DEFAULT_FEE_SATS_PER_KB, FILE_TX_BYTES, dataOutputScript, toBase64, type OutputPointer } from '@bsvzone/shared'
import { env } from './env'
import { pooled } from './ranged-download'

/**
 * Large files on-chain (spec §4.7).
 *
 * A file of any size is written to BSV as a row of transactions, each carrying
 * two megabytes of it in one data output. Asking the wallet to sign each one
 * would mean an approval every two megabytes, so the wallet is asked once: it
 * pays the network fee for every piece into outputs of a key made for this
 * upload and kept only in the browser. The site then builds, signs and sends
 * the pieces itself, several at a time, each retried on its own.
 *
 * The upload key only ever holds the fees for this one file. Each piece spends
 * exactly its own fee, so nothing is left over to return.
 */

export interface FundedPiece {
  /** Which stored part of the listing (a file has one; pay-as-you-go and per-chapter files have many). */
  part: number
  /** Where the piece starts in that part, and how long it is. */
  offset: number
  length: number
  /** The network fee for its transaction, and so the value of the funding output that pays for it. */
  fee: number
  /** Set once the network has accepted it. */
  txid?: string
}

export interface FundedUpload {
  /** The upload key (hex). It holds nothing but this upload's fees. */
  key: string
  feePerKb: number
  pieces: FundedPiece[]
  /** The wallet's funding transaction, once signed: piece i is paid by output `vouts[i]`. */
  fundingBeef?: number[]
  fundingTxid?: string
  vouts?: number[]
}

/** Bytes of a transaction with one input from the upload key and one data output of `dataLength` bytes. */
export function pieceTxBytes (dataLength: number): number {
  const push = dataLength < 76 ? 1 : dataLength < 256 ? 2 : dataLength < 65536 ? 3 : 5
  const script = 2 + push + dataLength
  const varint = (n: number): number => n < 253 ? 1 : n < 65536 ? 3 : n < 4294967296 ? 5 : 9
  // version, input count, one input (outpoint, a signature and key of at most 108 bytes, sequence),
  // output count, one output (value, script), lock time
  return 4 + 1 + (36 + 1 + 108 + 4) + 1 + (8 + varint(script) + script) + 4
}

export const feeFor = (bytes: number, feePerKb: number): number => Math.max(1, Math.ceil(bytes * feePerKb / 1000))

/** What it will cost in network fees to store parts of these sizes, and how many transactions it takes. */
export function planPieces (partSizes: number[], feePerKb: number): { pieces: FundedPiece[], totalFee: number } {
  const pieces: FundedPiece[] = []
  partSizes.forEach((size, part) => {
    for (let offset = 0; offset < Math.max(1, size); offset += FILE_TX_BYTES) {
      const length = Math.min(FILE_TX_BYTES, size - offset)
      pieces.push({ part, offset, length, fee: feeFor(pieceTxBytes(length), feePerKb) })
    }
  })
  return { pieces, totalFee: pieces.reduce((n, p) => n + p.fee, 0) }
}

/** A rough fee for a file of `size` bytes, for showing before anything is signed. */
export const estimateFee = (size: number, feePerKb: number): number => planPieces([size], feePerKb).totalFee

/** The network's current fee rate in satoshis per 1,000 bytes, as the API reports it. */
export async function fetchFeeRate (): Promise<number> {
  try {
    const res = await fetch(`${env.apiUrl}/wallet/fee-rate`, { signal: AbortSignal.timeout(10_000) })
    const rate = res.ok ? ((await res.json()) as { satsPerKb?: unknown }).satsPerKb : undefined
    return typeof rate === 'number' && rate >= 1 && rate <= 5000 ? Math.ceil(rate) : DEFAULT_FEE_SATS_PER_KB
  } catch { return DEFAULT_FEE_SATS_PER_KB }
}

const lockFor = (key: PrivateKey): string => new P2PKH().lock(key.toPublicKey().toHash() as number[]).toHex()

/** Starts an upload: a fresh key and the plan of pieces. Nothing is signed yet. */
export function newFundedUpload (partSizes: number[], feePerKb: number): FundedUpload {
  return { key: PrivateKey.fromRandom().toHex(), feePerKb, pieces: planPieces(partSizes, feePerKb).pieces }
}

/**
 * The one wallet approval: a transaction that pays each piece's fee into its
 * own output of the upload key. Safe to call again on a resumed upload: it
 * does nothing once the funding is signed.
 */
export async function fundUpload (wallet: WalletInterface, upload: FundedUpload, description: string): Promise<void> {
  if (upload.fundingBeef != null) return
  const script = lockFor(PrivateKey.fromHex(upload.key))
  const action = await wallet.createAction({
    description,
    outputs: upload.pieces.map((p, i) => ({ lockingScript: script, satoshis: p.fee, outputDescription: `Network fee for piece ${i + 1} of ${upload.pieces.length}` })),
    options: { randomizeOutputs: false }
  })
  if (action.tx == null || action.txid == null) throw new Error('Your wallet did not return the funding transaction. Try another wallet.')
  const funding = Transaction.fromAtomicBEEF(action.tx)
  // The wallet was asked to keep the order, but is not trusted to: each piece takes an unused output that pays it enough.
  const free = funding.outputs.map((o, vout) => ({ vout, sats: o.satoshis ?? 0, ours: o.lockingScript.toHex() === script })).filter((o) => o.ours)
  const vouts: number[] = []
  for (const piece of upload.pieces) {
    const exact = free.findIndex((o) => o.sats === piece.fee)
    const at = exact >= 0 ? exact : free.findIndex((o) => o.sats > piece.fee)
    if (at < 0) throw new Error('The funding transaction does not pay for every piece of the file. Nothing was stored; try again.')
    vouts.push(free[at].vout)
    free.splice(at, 1)
  }
  upload.fundingBeef = Array.from(action.tx)
  upload.fundingTxid = action.txid
  upload.vouts = vouts
  // Send it ourselves as well: the pieces cannot be sent until the network has their funding.
  await relay(upload.fundingBeef, action.txid)
}

/**
 * Hands a signed transaction to the network through the API, trying again on any failure. A refusal can be
 * passing (the network has not seen the funding transaction yet), and sending the same signed transaction
 * again is harmless, so even a refusal is retried before it is treated as final.
 */
async function relay (beef: number[], txid: string): Promise<void> {
  let lastError: Error | undefined
  for (let attempt = 0; attempt < 6; attempt++) {
    if (attempt > 0) await new Promise((resolve) => setTimeout(resolve, RETRY_MS * attempt))
    try {
      const res = await fetch(`${env.apiUrl}/wallet/broadcast`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ beef: toBase64(beef), txid }), signal: AbortSignal.timeout(180_000) })
      if (res.ok) return
      const why = ((await res.json().catch(() => ({}))) as { error?: string }).error ?? `HTTP ${res.status}`
      lastError = new Error(res.status === 422 ? `The network did not accept part of the file (${why}). Your progress is saved: try again.` : `BSV Zone could not send part of the file (${why}). Your progress is saved: try again.`)
    } catch {
      lastError = new Error('BSV Zone could not be reached. Your progress is saved: try again.')
    }
  }
  throw lastError ?? new Error('The upload could not be sent')
}
/** Pause before a retry, multiplied by the attempt number. Tests shorten it. */
let RETRY_MS = 1500
export function setRetryMs (ms: number): void { RETRY_MS = ms }

export interface SendProgress { sent: number, total: number, pieces: number, done: number }

/**
 * Builds, signs and sends every piece that is not on the network yet, three at
 * a time. `read(part, offset, length)` supplies the bytes; `onPiece` is called
 * after each piece lands, so the caller can save its progress.
 */
export async function sendPieces (
  upload: FundedUpload,
  read: (part: number, offset: number, length: number) => Promise<Uint8Array>,
  onPiece: (p: SendProgress) => Promise<void> | void = () => {}
): Promise<void> {
  if (upload.fundingBeef == null || upload.vouts == null) throw new Error('The upload has not been paid for yet')
  const key = PrivateKey.fromHex(upload.key)
  const funding = Transaction.fromAtomicBEEF(upload.fundingBeef)
  const total = upload.pieces.reduce((n, p) => n + p.length, 0)
  let sent = upload.pieces.reduce((n, p) => n + (p.txid != null ? p.length : 0), 0)
  let done = upload.pieces.filter((p) => p.txid != null).length
  const todo = upload.pieces.map((piece, i) => ({ piece, i })).filter(({ piece }) => piece.txid == null)
  // After a failure no new piece is started, but the ones in flight are left to finish and be recorded,
  // so a retry never repeats work that got through.
  let failure: unknown
  await pooled(todo, 3, async ({ piece, i }) => {
    if (failure != null) return
    try {
    const data = await read(piece.part, piece.offset, piece.length)
    if (data.length !== piece.length) throw new Error('A saved part of the file has changed. Discard this upload and publish again.')
    const tx = new Transaction()
    tx.addInput({ sourceTransaction: funding, sourceOutputIndex: (upload.vouts as number[])[i], unlockingScriptTemplate: new P2PKH().unlock(key) })
    tx.addOutput({ lockingScript: dataOutputScript(Array.from(data)), satoshis: 0 })
    await tx.sign()
    const txid = tx.id('hex')
    await relay(tx.toAtomicBEEF(), txid)
    piece.txid = txid
    sent += piece.length; done++
    await onPiece({ sent, total, pieces: upload.pieces.length, done })
    } catch (e) { failure ??= e }
  })
  if (failure != null) throw failure instanceof Error ? failure : new Error('The upload could not be sent')
}

/** The storage pointer of one part: its pieces' data outputs, in order. */
export function pointersOf (upload: FundedUpload, part: number): OutputPointer[] {
  return upload.pieces.filter((p) => p.part === part).map((p) => {
    if (p.txid == null) throw new Error('A piece of the file is not on the network yet')
    return { txid: p.txid, vout: 0 }
  })
}
