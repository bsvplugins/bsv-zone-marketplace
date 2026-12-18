import {
  CHUNK_OVERHEAD, GCM_IV_BYTES, buildChunkHashes, chunkCount, chunkKey, chunkPlainLength, openChunked, sealedChunkRange, sealedSize, toHex,
  type FastCrypto
} from '@bsvzone/shared'

/**
 * The crypto jobs behind publishing and unlocking, written once against a
 * FastCrypto engine. crypto.worker.ts runs them off the main thread; the
 * page runs them itself only if a worker can't start.
 */

export interface PrepareOptions {
  /** Seal paid content. */
  encrypt: boolean
  /** Seal in chunks of this many plaintext bytes so players can stream it (spec §6.1). */
  chunkSize?: number
  /** For a file stored as it is: also hash it in parts of this many bytes, so it can stream with every part checked (spec §6.1). */
  hashChunks?: number
}

export interface PreparedUpload {
  /** sha256 of the plaintext, hex: the listing's fingerprint. */
  sha256: string
  /** What gets stored: the plaintext, one sealed message, or back-to-back sealed chunks. */
  payload: Uint8Array
  /** The 32-byte content key, when encrypted. */
  key?: number[]
  /** Set when the payload is chunk-sealed. */
  chunkSize?: number
  /** Packed part hashes, when `hashChunks` was asked for. */
  chunkHashes?: Uint8Array
}

export interface PrepareProgress {
  step: 'hashing' | 'encrypting'
  /** 0–1 through the file. */
  fraction: number
}

const randomBytes = (n: number): Uint8Array => crypto.getRandomValues(new Uint8Array(n))

/**
 * Hashes a file and, if asked, seals it, reading it a chunk at a time. The
 * only full-size buffer is the payload itself.
 */
export async function prepareUploadWith (fc: FastCrypto, file: Blob, opts: PrepareOptions, onProgress: (p: PrepareProgress) => void): Promise<PreparedUpload> {
  const size = file.size
  const step = opts.encrypt ? 'encrypting' : 'hashing'
  const report = (done: number): void => onProgress({ step, fraction: size === 0 ? 1 : done / size })

  if (!opts.encrypt) {
    const payload = new Uint8Array(size)
    const hash = fc.sha256Stream()
    let off = 0
    await readChunks(file, (value) => { hash.update(value); payload.set(value, off); off += value.length; report(off) })
    const chunkHashes = opts.hashChunks != null ? buildChunkHashes(fc, payload, opts.hashChunks) : undefined
    return { sha256: toHex(hash.finish()), payload, chunkHashes }
  }

  const key = randomBytes(32)
  if (opts.chunkSize != null) return await sealChunkedStream(fc, file, key, opts.chunkSize, report)

  if (fc.gcmStream == null) {
    // JS engine: no streaming GCM, so read it all and seal in one go.
    const bytes = new Uint8Array(await file.arrayBuffer())
    report(size / 2)
    const sha256 = toHex(fc.sha256(bytes))
    const payload = fc.seal(key, bytes)
    report(size)
    return { sha256, payload, key: Array.from(key) }
  }

  const iv = randomBytes(GCM_IV_BYTES)
  const payload = new Uint8Array(sealedSize(size, size + 1)) // one "chunk": IV ‖ body ‖ tag
  payload.set(iv, 0)
  const hash = fc.sha256Stream()
  const gcm = fc.gcmStream(key, iv, 'encrypt')
  let off = GCM_IV_BYTES
  try {
    await readChunks(file, (value) => {
      hash.update(value)
      payload.set(value, off)
      gcm.update(payload.subarray(off, off + value.length))
      off += value.length
      report(off - GCM_IV_BYTES)
    })
  } catch (e) { gcm.abort(); throw e }
  if (off - GCM_IV_BYTES !== size) { gcm.abort(); throw new Error('The file changed while it was being read') }
  payload.set(gcm.finishEncrypt(), off)
  return { sha256: toHex(hash.finish()), payload, key: Array.from(key) }
}

/** Streams a file into back-to-back sealed chunks, sealing each as soon as it fills. */
async function sealChunkedStream (fc: FastCrypto, file: Blob, key: Uint8Array, chunkSize: number, report: (done: number) => void): Promise<PreparedUpload> {
  const size = file.size
  const payload = new Uint8Array(sealedSize(size, chunkSize))
  const hash = fc.sha256Stream()
  let pos = 0 // plaintext bytes read
  let sealed = 0 // chunks sealed so far

  const sealChunk = (i: number): void => {
    const { start } = sealedChunkRange(i, size, chunkSize)
    const len = chunkPlainLength(i, size, chunkSize)
    const body = payload.subarray(start + GCM_IV_BYTES, start + GCM_IV_BYTES + len)
    // seal() makes its own IV; copy the result over the slot that held the plaintext.
    payload.set(fc.seal(chunkKey(fc, key, i), body), start)
  }

  await readChunks(file, (value) => {
    hash.update(value)
    let v = 0
    while (v < value.length) {
      const i = Math.floor(pos / chunkSize)
      const within = pos - i * chunkSize
      const n = Math.min(value.length - v, chunkSize - within)
      payload.set(value.subarray(v, v + n), sealedChunkRange(i, size, chunkSize).start + GCM_IV_BYTES + within)
      pos += n; v += n
      if (pos % chunkSize === 0 || pos === size) { sealChunk(i); sealed = i + 1 }
    }
    report(pos)
  })
  if (pos !== size) throw new Error('The file changed while it was being read')
  if (sealed < chunkCount(size, chunkSize)) sealChunk(sealed) // empty file: one empty chunk
  return { sha256: toHex(hash.finish()), payload, key: Array.from(key), chunkSize }
}

async function readChunks (file: Blob, each: (value: Uint8Array) => void): Promise<void> {
  const reader = file.stream().getReader()
  for (;;) {
    const { done, value } = await reader.read()
    if (done) return
    each(value)
  }
}

export interface OpenOptions {
  /** The blob is chunk-sealed with this chunk size. */
  chunkSize?: number
  /** Expected sha256 of the plaintext, hex; checked if given. */
  sha256?: string
}

/** Decrypts a stored payload and, if given, checks its fingerprint. */
export function openWith (fc: FastCrypto, key: number[] | undefined, payload: Uint8Array, opts: OpenOptions = {}): Uint8Array {
  let plain = payload
  if (key != null) {
    const k = Uint8Array.from(key)
    plain = opts.chunkSize != null ? openChunked(fc, k, payload, opts.chunkSize) : fc.open(k, payload)
  }
  if (opts.sha256 != null && opts.sha256 !== '' && toHex(fc.sha256(plain)) !== opts.sha256) {
    throw new Error('Integrity check failed: the file does not match its on-chain fingerprint')
  }
  return plain
}

export async function sha256FileWith (fc: FastCrypto, file: Blob, onProgress: (fraction: number) => void): Promise<string> {
  const hash = fc.sha256Stream()
  let read = 0
  await readChunks(file, (value) => { hash.update(value); read += value.length; onProgress(file.size === 0 ? 1 : read / file.size) })
  return toHex(hash.finish())
}

export { CHUNK_OVERHEAD }
