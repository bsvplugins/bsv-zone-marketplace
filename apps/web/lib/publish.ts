import { PushDrop, Transaction, type AuthFetch, type WalletInterface } from '@bsv/sdk'
import { checkFileAllowed } from './upload-check'
import { overlayBroadcaster } from './overlay'
import type { ContentKind, EpubChapter, ListingAccess, ListingFields, ListingMeta, StoragePointer } from '@bsvzone/shared'
import {
  CONTENT_KEY_PROTOCOL,
  LISTING_BASKET,
  LISTING_PROTOCOL,
  LISTING_TOPIC,
  CHUNK_HASHES_MAX_BYTES, COVER_MAX_BYTES, FILE_TX_BYTES, MAX_FILE_BYTES, PREVIEW_MAX_BYTES, PREVIEW_MAX_CHUNKS, PREVIEW_MIME, SUBTITLES_MAX_BYTES, isVtt,
  DATA_CHUNK_BYTES,
  DEFAULT_CHUNK_BYTES,
  dataOutputScript,
  encodeListingFields,
  formatCoverPointer,
  sniffImage,
  packChapter,
  packManifest,
  segmentKey,
  splitIntoSegments,
  toBase64,
  UPLOAD_RESUME_PROTOCOL
} from '@bsvzone/shared'
import { prepareUpload, sealBytes } from './fast-crypto'
import type { SegmentPointer } from '@bsvzone/shared'
import { apiAuthed, getApiIdentityKey } from './api'
import { shareDataTxs } from './purchase'
import { fetchFeeRate, fundUpload, newFundedUpload, pointersOf, sendPieces } from './funded-upload'
import { env } from './env'
import { deleteJob, getJob, keepSavedUploads, saveJob, type UploadJob, type UploadPart } from './upload-jobs'
import { TicketExpired, isHosted, payForUpload, quoteHosts, sendWithTicket, uhrpUrlFor, type TransferProgress } from './uhrp-upload'

export interface PublishInput {
  file: File
  kind: ContentKind
  meta: Omit<ListingMeta, 'mime' | 'size'>
  access: ListingAccess
  /** Cover image (public), stored fully on-chain (spec §4.5). */
  cover?: Blob
  /** Subtitles as WebVTT text (public), stored fully on-chain (spec §13.15). Videos only. */
  subtitles?: string
  /** Free preview clip of a paid track (public), stored fully on-chain (spec §6.2). Audio only. */
  preview?: { wav: Uint8Array, seconds: number }
  /** Pay per chapter (spec §13.20): the book's chapters, as read from the EPUB. Needs access.model 'chapter'. */
  chapters?: EpubChapter[]
  /** Defaults to data outputs up to ONCHAIN_MAX_BYTES, UHRP above. */
  storageMode?: 'outputs' | 'uhrp'
  /** UHRP retention in minutes (only for UHRP storage). Default 1 year. */
  retentionMinutes?: number
}

export interface PublishProgress {
  step: 'hashing' | 'encrypting' | 'storing' | 'listing' | 'broadcasting' | 'escrowing' | 'done'
  detail?: string
  /** Live transfer figures while a UHRP upload is running. */
  transfer?: TransferProgress & { part: number, parts: number }
}

export interface PublishResult {
  listingId: string
  listingTxid: string
  storage: StoragePointer
  broadcast: unknown
}

export interface RunOptions {
  /** Let a part whose paid link expired be paid for again (the creator chose to). */
  allowRepay?: boolean
  signal?: AbortSignal
  /** Called once the job is saved on this device, with its id. */
  onSaved?: (jobId: string) => void
}

/** A part needs a new storage payment before it can continue (its paid link expired). */
export class NeedsRepayment extends Error {
  constructor (readonly jobId: string, readonly host: string) { super('The paid upload link expired before the file finished uploading') }
}

/**
 * Publish a file to BSV (spec §4):
 * hash → encrypt (paid content) → store (data outputs or UHRP) → PushDrop
 * listing token → broadcast to the overlay → register with the API → escrow key.
 *
 * Everything after hashing and encryption is a saved job (spec §4.6): each
 * step is recorded on this device as it completes, so `resumePublish` carries
 * on where a closed tab or dropped connection left off without redoing or
 * re-paying for finished steps.
 */
export async function publishFile (
  wallet: WalletInterface,
  authFetch: AuthFetch,
  creatorKey: string,
  input: PublishInput,
  onProgress: (p: PublishProgress) => void = () => {},
  opts: RunOptions = {}
): Promise<PublishResult> {
  const encrypted = input.access.model !== 'free'
  const size = input.file.size
  // Every file is written to BSV itself (spec §4.7). Storage hosts are no longer used for new uploads.
  if (size > MAX_FILE_BYTES) throw new Error(`Files up to ${Math.round(MAX_FILE_BYTES / 1024 / 1024 / 1024)} GB can be published. This one is larger.`)
  const mode = input.storageMode ?? 'outputs'
  const job: UploadJob = {
    id: crypto.randomUUID(),
    creatorKey,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    kind: input.kind,
    meta: input.meta,
    mime: input.file.type || 'application/octet-stream',
    size,
    access: input.access,
    retentionMinutes: input.retentionMinutes ?? 525_600,
    encrypted,
    sha256: '',
    shape: 'single',
    parts: [],
    cover: input.cover,
    preview: input.kind === 'audio' ? input.preview?.wav : undefined,
    previewSeconds: input.kind === 'audio' ? input.preview?.seconds : undefined,
    subtitles: input.kind === 'video' ? input.subtitles : undefined,
    dataTxs: []
  }
  let contentKey: number[] | undefined

  if (input.access.model === 'chapter') {
    // Pay per chapter (spec §13.20): part 0 is the contents list, then one part per chapter.
    // The contents list and the free chapters stay in the clear; every other chapter has its own key.
    const terms = input.access.metered
    if (terms == null || input.chapters == null || terms.segmentCount !== input.chapters.length + 1) throw new Error('Pay per chapter needs the chapters of an EPUB')
    onProgress({ step: 'hashing' })
    const prepared = await prepareUpload(input.file, false, (p) => onProgress({ step: 'hashing', detail: pct(p.fraction) }))
    job.sha256 = prepared.sha256
    job.shape = 'segments'
    contentKey = Array.from(crypto.getRandomValues(new Uint8Array(32)))
    const parts = [packManifest({ title: input.meta.title, chapters: input.chapters }), ...input.chapters.map(packChapter)]
    for (let i = 0; i < parts.length; i++) {
      onProgress({ step: i < terms.freeSegments ? 'hashing' : 'encrypting', detail: i === 0 ? 'Contents list' : `Chapter ${i} of ${parts.length - 1}` })
      const data = i < terms.freeSegments ? parts[i] : await sealBytes(segmentKey(contentKey, i), parts[i])
      job.parts.push({ mode, payload: new Blob([data as BlobPart]), contentType: 'application/octet-stream' })
    }
  } else if (input.access.model === 'metered' && input.access.metered != null) {
    // Pay as you go (spec §13.4): one encrypted segment per key; free leading segments stay in the clear.
    const terms = input.access.metered
    onProgress({ step: 'hashing' })
    const prepared = await prepareUpload(input.file, false, (p) => onProgress({ step: 'hashing', detail: pct(p.fraction) }))
    job.sha256 = prepared.sha256
    job.shape = 'segments'
    contentKey = Array.from(crypto.getRandomValues(new Uint8Array(32)))
    const parts = splitIntoSegments(prepared.payload, terms.segmentCount)
    for (let i = 0; i < parts.length; i++) {
      onProgress({ step: i < terms.freeSegments ? 'hashing' : 'encrypting', detail: `Segment ${i + 1} of ${parts.length}` })
      const data = i < terms.freeSegments ? parts[i] : await sealBytes(segmentKey(contentKey, i), parts[i])
      job.parts.push({ mode, payload: new Blob([data as BlobPart]), contentType: 'application/octet-stream' })
    }
  } else {
    // Hash and (for paid content) seal in one streamed pass over the file.
    // Anything on UHRP can be read in parts (spec §6.1), so video and audio stream and big files save
    // straight to disk. Paid: sealed in chunks. Free: stored as it is, with a list of part hashes on-chain.
    // A paid file bigger than one piece is sealed in chunks, so it can be played or saved without fetching all of it.
    // A free file on-chain needs nothing extra: each piece is checked against its transaction id. (On a storage
    // host, a free file carries a list of part hashes instead.)
    const inParts = mode === 'uhrp' || size > FILE_TX_BYTES
    onProgress({ step: encrypted ? 'encrypting' : 'hashing' })
    const prepared = await prepareUpload(input.file, encrypted, (p) => onProgress({ step: p.step, detail: pct(p.fraction) }),
      inParts && encrypted ? DEFAULT_CHUNK_BYTES : undefined, mode === 'uhrp' && !encrypted ? DEFAULT_CHUNK_BYTES : undefined)
    job.sha256 = prepared.sha256
    job.chunkSize = prepared.chunkSize
    // A list too big for one data output is left out: that file is then fetched whole, as before.
    if (prepared.chunkHashes != null && prepared.chunkHashes.length <= CHUNK_HASHES_MAX_BYTES) job.chunkHashes = prepared.chunkHashes
    contentKey = prepared.key
    job.parts.push({ mode, payload: new Blob([prepared.payload as BlobPart]), contentType: encrypted ? 'application/octet-stream' : job.mime })
  }

  // Before anything is paid for or written to the blockchain: is this a file that may not be published (spec §11.6)?
  onProgress({ step: 'hashing', detail: 'Checking the file' })
  await checkFileAllowed(authFetch, input.file, job.sha256)

  // Save the job so it can be resumed. The key is wrapped by the creator's own
  // wallet first; if either step fails, publishing still goes ahead unsaved.
  let saved = false
  try {
    if (contentKey != null) {
      const { ciphertext } = await wallet.encrypt({ plaintext: contentKey, protocolID: UPLOAD_RESUME_PROTOCOL, keyID: job.id, counterparty: 'self' }, env.originator)
      job.keyCiphertext = ciphertext
    }
    await keepSavedUploads()
    await saveJob(job)
    saved = true
    opts.onSaved?.(job.id)
  } catch { /* no resume for this one */ }

  return await runJob(wallet, authFetch, job, contentKey, onProgress, opts, saved)
}

/** Carry on with a saved publish (spec §4.6). Needs the same wallet that started it. */
export async function resumePublish (
  wallet: WalletInterface,
  authFetch: AuthFetch,
  creatorKey: string,
  jobId: string,
  onProgress: (p: PublishProgress) => void = () => {},
  opts: RunOptions = {}
): Promise<PublishResult> {
  const job = await getJob(jobId)
  if (job == null) throw new Error('That saved upload is no longer on this device')
  if (job.creatorKey !== creatorKey) throw new Error('That upload was started by another account. Connect the wallet that started it.')
  let contentKey: number[] | undefined
  if (job.keyCiphertext != null) {
    const { plaintext } = await wallet.decrypt({ ciphertext: job.keyCiphertext, protocolID: UPLOAD_RESUME_PROTOCOL, keyID: job.id, counterparty: 'self' }, env.originator)
    contentKey = plaintext
  }
  return await runJob(wallet, authFetch, job, contentKey, onProgress, opts, true)
}

async function runJob (
  wallet: WalletInterface,
  authFetch: AuthFetch,
  job: UploadJob,
  contentKey: number[] | undefined,
  onProgress: (p: PublishProgress) => void,
  opts: RunOptions,
  saved: boolean
): Promise<PublishResult> {
  const save = async (): Promise<void> => { if (saved) await saveJob(job).catch(() => {}) }
  const dataTxs = new Map<string, number[]>(job.dataTxs)
  const keepTxs = (): void => { job.dataTxs = [...dataTxs.entries()] }
  const unlock = holdPage()
  try {
    // 1a. Large files, and files stored as several parts, go on-chain in two-megabyte pieces paid for with a
    // single wallet approval (spec §4.7). Small single files keep the one-transaction path below.
    const waiting = job.parts.map((part, index) => ({ part, index })).filter(({ part }) => part.mode === 'outputs' && part.pointer == null)
    if (job.funded != null || waiting.length > 1 || waiting.some(({ part }) => (part.payload?.size ?? 0) > FILE_TX_BYTES)) {
      if (waiting.some(({ part }) => part.payload == null)) throw new Error('A saved part is missing its data. Discard this upload and publish again.')
      if (job.funded == null) {
        const upload = newFundedUpload(waiting.map(({ part }) => part.payload?.size ?? 0), await fetchFeeRate())
        for (const piece of upload.pieces) piece.part = waiting[piece.part].index
        job.funded = upload
        await save()
      }
      const funded = job.funded
      onProgress({ step: 'storing', detail: 'Approve the network fee in your wallet' })
      await fundUpload(wallet, funded, `Pay BSV network fees to store ${job.meta.title}`)
      await save()
      const started = Date.now()
      let lastSave = Date.now()
      await sendPieces(funded, async (part, offset, length) => new Uint8Array(await (job.parts[part].payload as Blob).slice(offset, offset + length).arrayBuffer()), async (p) => {
        onProgress({ step: 'storing', detail: `Piece ${p.done} of ${p.pieces}`, transfer: { sent: p.sent, total: p.total, rate: p.sent / Math.max(1, (Date.now() - started) / 1000), state: 'sending', attempt: 1, part: 1, parts: 1 } })
        // The saved job holds the whole file, so it is not rewritten after every piece.
        if (Date.now() - lastSave > 20_000) { lastSave = Date.now(); await save() }
      })
      for (const { part, index } of waiting) {
        part.pointer = { mode: 'outputs', chunks: pointersOf(funded, index) }
        part.payload = undefined
      }
      await save()
    }

    // 1. Storage, part by part.
    for (let i = 0; i < job.parts.length; i++) {
      const part = job.parts[i]
      if (part.pointer != null) continue
      if (part.payload == null) throw new Error('A saved part is missing its data. Discard this upload and publish again.')
      const label = job.parts.length > 1 ? `Part ${i + 1} of ${job.parts.length}` : undefined
      onProgress({ step: 'storing', detail: label })
      if (part.mode === 'outputs') {
        part.pointer = await storeInDataOutputs(wallet, new Uint8Array(await part.payload.arrayBuffer()), dataTxs)
        keepTxs()
      } else {
        part.pointer = await storeOnUhrp(wallet, job, part, async () => await save(), (t) => onProgress({ step: 'storing', detail: label, transfer: { ...t, part: i + 1, parts: job.parts.length } }), opts)
      }
      part.payload = undefined
      part.ticket = undefined
      await save()
    }

    const pointers = job.parts.map((p) => p.pointer as SegmentPointer)
    let storage: StoragePointer
    if (job.shape === 'segments') storage = { mode: 'segments', segments: pointers }
    else storage = job.chunkSize != null ? { ...pointers[0], chunkSize: job.chunkSize } : pointers[0]

    // 2. Cover art, on-chain (spec §4.5).
    if (job.cover != null && job.coverDone !== true) {
      onProgress({ step: 'storing', detail: 'Cover art' })
      const bytes = new Uint8Array(await job.cover.arrayBuffer())
      if (sniffImage(bytes) == null || bytes.length > COVER_MAX_BYTES) throw new Error('The cover must be a JPEG, PNG or WebP under 200 KB')
      const pointer = await storeInDataOutputs(wallet, bytes, dataTxs, 'BSV Zone cover art')
      if (pointer.mode === 'outputs') job.coverPointer = formatCoverPointer(pointer.chunks[0])
      job.coverDone = true
      keepTxs()
      await save()
    }

    // 2b. Subtitles, on-chain and public like the cover (spec §13.15).
    if (job.subtitles != null && job.subtitlesDone !== true) {
      onProgress({ step: 'storing', detail: 'Subtitles' })
      const bytes = new TextEncoder().encode(job.subtitles)
      if (!isVtt(job.subtitles) || bytes.length > SUBTITLES_MAX_BYTES) throw new Error('Subtitles must be a WebVTT file under 200 KB')
      const pointer = await storeInDataOutputs(wallet, bytes, dataTxs, 'BSV Zone subtitles')
      if (pointer.mode === 'outputs') job.subtitlesPointer = formatCoverPointer(pointer.chunks[0])
      job.subtitlesDone = true
      keepTxs()
      await save()
    }

    // 2d. The free preview clip of a paid track, on-chain and public (spec §6.2).
    if (job.preview != null && job.previewSeconds != null && job.previewDone !== true) {
      onProgress({ step: 'storing', detail: 'Preview clip' })
      if (job.preview.length > PREVIEW_MAX_BYTES) throw new Error('The preview clip is too large')
      const pointer = await storeInDataOutputs(wallet, job.preview, dataTxs, 'BSV Zone preview clip')
      if (pointer.mode === 'outputs' && pointer.chunks.length <= PREVIEW_MAX_CHUNKS) job.previewChunks = pointer.chunks
      job.previewDone = true
      keepTxs()
      await save()
    }

    // 2c. Part hashes of a free file on UHRP, on-chain and public (spec §6.1).
    if (job.chunkHashes != null && job.chunkHashesDone !== true && storage.mode === 'uhrp' && !job.encrypted) {
      onProgress({ step: 'storing', detail: 'Part hashes' })
      const pointer = await storeInDataOutputs(wallet, job.chunkHashes, dataTxs, 'BSV Zone part hashes')
      if (pointer.mode === 'outputs') job.chunkHashesPointer = formatCoverPointer(pointer.chunks[0])
      job.chunkHashesDone = true
      keepTxs()
      await save()
    }

    // 3. The listing token. Saved the moment the wallet signs it, so a resume
    // re-broadcasts this same transaction rather than making a second listing.
    if (job.listing == null) {
      onProgress({ step: 'listing' })
      const fields: ListingFields = {
        kind: job.kind,
        meta: { ...job.meta, mime: job.mime, size: job.size, cover: job.coverPointer, subtitles: job.subtitlesPointer, chunkHashes: job.chunkHashesPointer, preview: job.previewChunks != null && job.previewSeconds != null ? { chunks: job.previewChunks, mime: PREVIEW_MIME, seconds: job.previewSeconds } : undefined, subtitlesLang: job.subtitlesPointer != null ? job.meta.subtitlesLang : undefined },
        storage,
        sha256: job.sha256,
        access: job.access,
        encrypted: job.encrypted,
        creatorKey: job.creatorKey,
        keyID: `${job.sha256.slice(0, 16)}-${Date.now()}`
      }
      const keyID = fields.keyID as string
      // Counterparty 'anyone' + forSelf: only the creator can spend the token, and
      // anyone (the overlay, buyers) can check it belongs to creatorKey (spec §7.2).
      const lockingScript = await new PushDrop(wallet, env.originator).lock(encodeListingFields(fields), LISTING_PROTOCOL, keyID, 'anyone', true)
      const action = await wallet.createAction({
        description: 'Publish BSV Zone listing',
        outputs: [{
          satoshis: 1,
          lockingScript: lockingScript.toHex(),
          basket: LISTING_BASKET,
          outputDescription: 'BSV Zone listing token',
          customInstructions: JSON.stringify({ keyID })
        }],
        options: { randomizeOutputs: false }
      })
      if (action.tx == null || action.txid == null) throw new Error('Wallet did not return the listing transaction')
      job.listing = { txid: action.txid, beef: Array.from(action.tx) }
      await save()
    }

    onProgress({ step: 'broadcasting' })
    const listingTxid = job.listing.txid
    const listingId = `${listingTxid}.0`
    const broadcast = await Transaction.fromAtomicBEEF(job.listing.beef).broadcast(overlayBroadcaster([LISTING_TOPIC]))

    // 4. Register with the API (a repeat by the same creator just updates it).
    if (job.registered !== true) {
      const registered = await apiAuthed<{ error?: string }>(authFetch, '/listings', { method: 'POST', body: { id: listingId, beef: toBase64(job.listing.beef) } })
      if (registered.status !== 201) throw new Error(registered.data?.error ?? 'The listing was broadcast but BSV Zone could not register it')
      job.registered = true
      await save()
    }

    // 5. Key escrow for paid content.
    if (contentKey != null && job.escrowed !== true) {
      onProgress({ step: 'escrowing' })
      const apiKey = await getApiIdentityKey()
      const { ciphertext } = await wallet.encrypt({
        plaintext: contentKey,
        protocolID: CONTENT_KEY_PROTOCOL,
        keyID: listingId,
        counterparty: apiKey
      })
      await apiAuthed(authFetch, `/listings/${listingId}/key`, { method: 'POST', body: { keyCiphertext: toBase64(ciphertext) } })
      job.escrowed = true
      await save()
    }

    if (dataTxs.size > 0) {
      // The API serves covers, previews and small files from these, and makes sure the network has them.
      // The listing is already live, so a failure here is retried and then reported, not fatal.
      let handed = false
      for (let attempt = 0; attempt < 3 && !handed; attempt++) {
        if (attempt > 0) await new Promise((resolve) => setTimeout(resolve, 1500 * attempt))
        handed = await shareDataTxs(listingId, [...dataTxs.values()]).then(() => true, (e: unknown) => { console.warn('Handing data transactions to BSV Zone failed', e); return false })
      }
    }

    await deleteJob(job.id)
    onProgress({ step: 'done' })
    return { listingId, listingTxid, storage, broadcast }
  } finally {
    unlock()
  }
}

/** One UHRP part: pay once, then send on that paid link until it lands (spec §4.6). */
async function storeOnUhrp (
  wallet: WalletInterface,
  job: UploadJob,
  part: UploadPart,
  save: () => Promise<void>,
  onTransfer: (t: TransferProgress) => void,
  opts: RunOptions
): Promise<SegmentPointer> {
  const payload = part.payload as Blob
  if (part.ticket != null && await isHosted(wallet, part.ticket.host, part.ticket.uhrpURL)) return { mode: 'uhrp', url: part.ticket.uhrpURL }
  if (part.ticket == null || opts.allowRepay === true) {
    const uhrpURL = part.ticket?.uhrpURL ?? uhrpUrlFor(new Uint8Array(await payload.arrayBuffer()))
    const quotes = await quoteHosts(payload.size, job.retentionMinutes)
    if (quotes.length === 0) throw new Error('No storage host is answering right now. Your progress is saved: try again shortly.')
    let lastError: unknown
    for (const q of quotes) {
      try { part.ticket = await payForUpload(wallet, q.host, payload.size, job.retentionMinutes, uhrpURL, part.contentType); break } catch (e) { lastError = e }
    }
    if (part.ticket == null) throw lastError instanceof Error ? lastError : new Error('No storage host would take the upload')
    await save()
  }
  const ticket = part.ticket
  try {
    await sendWithTicket(wallet, ticket, payload, onTransfer, opts.signal)
  } catch (e) {
    if (e instanceof TicketExpired) throw new NeedsRepayment(job.id, ticket.host)
    throw e
  }
  return { mode: 'uhrp', url: ticket.uhrpURL }
}

/** While publishing: warn before leaving the page, and keep a phone's screen awake. */
function holdPage (): () => void {
  const warn = (e: BeforeUnloadEvent): void => { e.preventDefault() }
  window.addEventListener('beforeunload', warn)
  let lock: { release: () => Promise<void> } | undefined
  const nav = navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }
  nav.wakeLock?.request('screen').then((l) => { lock = l }).catch(() => {})
  return () => { window.removeEventListener('beforeunload', warn); void lock?.release().catch(() => {}) }
}

const pct = (f: number): string => `${Math.round(f * 100)}%`

/** Write ciphertext/plaintext as OP_FALSE OP_RETURN outputs in one transaction. */
/** `keep` collects the raw transaction, for the API's cache once the listing exists. */
async function storeInDataOutputs (wallet: WalletInterface, payload: Uint8Array, keep: Map<string, number[]>, description = 'Store BSV Zone file data'): Promise<SegmentPointer> {
  // Slice the bytes per output rather than copying the whole payload into one number array.
  const chunks: number[][] = []
  for (let i = 0; i < payload.length; i += DATA_CHUNK_BYTES) chunks.push(Array.from(payload.subarray(i, i + DATA_CHUNK_BYTES)))
  const action = await wallet.createAction({
    description,
    outputs: chunks.map((chunk, i) => ({
      satoshis: 0,
      lockingScript: dataOutputScript(chunk).toHex(),
      outputDescription: `BSV Zone data ${i + 1} of ${chunks.length}`
    })),
    options: { randomizeOutputs: false }
  })
  if (action.txid == null) throw new Error('Wallet did not return the data transaction id')
  const txid = action.txid
  // The wallet must hand the signed transaction back: without it nobody but the wallet can put the data on chain.
  if (action.tx == null) throw new Error('Your wallet did not return the data transaction, so it cannot be confirmed on chain. Try another wallet.')
  // Keep the raw transaction so the API can serve it to buyers (spec §11.2).
  keep.set(txid, Transaction.fromAtomicBEEF(action.tx).toBinary())
  // Send it ourselves as well. A wallet is asked to broadcast what it signs, but a wallet that fails quietly
  // would leave the data off the chain with nothing to show for it. Sending a transaction twice is harmless;
  // a refusal stops the publish here, before a listing points at data that does not exist.
  // If BSV Zone simply cannot be reached, carry on: the API sends it again when the transaction is handed in.
  const sent = await fetch(`${env.apiUrl}/wallet/broadcast`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ beef: toBase64(Array.from(action.tx)), txid }),
    signal: AbortSignal.timeout(120_000)
  }).catch(() => undefined)
  if (sent?.status === 422) {
    const why = ((await sent.json().catch(() => ({}))) as { error?: string }).error ?? 'refused'
    throw new Error(`The network did not accept the data transaction (${why}). Nothing was listed. Check your wallet balance and try again.`)
  }
  return { mode: 'outputs', chunks: chunks.map((_, vout) => ({ txid, vout })) }
}
