import { GCM_IV_BYTES, GCM_TAG_BYTES, type FastCrypto } from './fastCrypto.js'

/**
 * Chunked sealing (spec §6.1): a paid video or track split into fixed-size
 * plaintext chunks, each sealed on its own, so a player can fetch and decrypt
 * any byte range without the rest of the file.
 *
 * Chunk i is SymmetricKey-sealed (32-byte IV ‖ ciphertext ‖ 16-byte tag) under
 * sha256(contentKey ‖ uint32be(i)), the same derivation pay-as-you-go segments
 * use. Binding the key to the index means a storage host can't reorder,
 * duplicate or swap chunks without failing authentication; the known file size
 * catches truncation. Sealed chunks are stored back to back as one blob.
 */

export const CHUNK_OVERHEAD = GCM_IV_BYTES + GCM_TAG_BYTES
/** Default plaintext chunk: 1 MiB, a few seconds of HD video. */
export const DEFAULT_CHUNK_BYTES = 1 << 20
export const MIN_CHUNK_BYTES = 64 * 1024
export const MAX_CHUNK_BYTES = 16 << 20

/** Chunks a file of `size` bytes is sealed into (an empty file still has one, empty, chunk). */
export function chunkCount (size: number, chunkSize: number): number {
  return Math.max(1, Math.ceil(size / chunkSize))
}

export function sealedSize (size: number, chunkSize: number): number {
  return size + chunkCount(size, chunkSize) * CHUNK_OVERHEAD
}

/** Plaintext bytes in chunk `i`. */
export function chunkPlainLength (i: number, size: number, chunkSize: number): number {
  return Math.max(0, Math.min(chunkSize, size - i * chunkSize))
}

/** Where sealed chunk `i` sits in the blob: [start, end). */
export function sealedChunkRange (i: number, size: number, chunkSize: number): { start: number, end: number } {
  const start = i * (chunkSize + CHUNK_OVERHEAD)
  return { start, end: start + chunkPlainLength(i, size, chunkSize) + CHUNK_OVERHEAD }
}

/** sha256(contentKey ‖ uint32be(index)): the key for chunk or segment `index`. */
export function chunkKey (fc: Pick<FastCrypto, 'sha256'>, contentKey: Uint8Array, index: number): Uint8Array {
  const input = new Uint8Array(contentKey.length + 4)
  input.set(contentKey, 0)
  new DataView(input.buffer).setUint32(contentKey.length, index >>> 0, false)
  return fc.sha256(input)
}

/** Seals a whole buffer in chunks (tests and small files; uploads stream instead). */
export function sealChunked (fc: FastCrypto, contentKey: Uint8Array, plaintext: Uint8Array, chunkSize = DEFAULT_CHUNK_BYTES): Uint8Array {
  const out = new Uint8Array(sealedSize(plaintext.length, chunkSize))
  for (let i = 0; i < chunkCount(plaintext.length, chunkSize); i++) {
    const part = plaintext.subarray(i * chunkSize, i * chunkSize + chunkPlainLength(i, plaintext.length, chunkSize))
    out.set(fc.seal(chunkKey(fc, contentKey, i), part), sealedChunkRange(i, plaintext.length, chunkSize).start)
  }
  return out
}

/** Plaintext size of a chunk-sealed blob, or undefined if its length can't be a valid one. */
export function plainSizeOf (sealedLength: number, chunkSize: number): number | undefined {
  const full = chunkSize + CHUNK_OVERHEAD
  const whole = Math.floor(sealedLength / full)
  const rest = sealedLength - whole * full
  if (rest === 0) return whole === 0 ? undefined : whole * chunkSize
  if (rest < CHUNK_OVERHEAD) return undefined
  return whole * chunkSize + rest - CHUNK_OVERHEAD
}

/** Opens a whole chunk-sealed blob; throws if any chunk was altered, moved or cut off. */
export function openChunked (fc: FastCrypto, contentKey: Uint8Array, sealed: Uint8Array, chunkSize: number): Uint8Array {
  const size = plainSizeOf(sealed.length, chunkSize)
  if (size == null) throw new Error('Decryption failed: the file is truncated or not chunk-sealed')
  const out = new Uint8Array(size)
  for (let i = 0; i < chunkCount(size, chunkSize); i++) {
    const { start, end } = sealedChunkRange(i, size, chunkSize)
    out.set(fc.open(chunkKey(fc, contentKey, i), sealed.subarray(start, end)), i * chunkSize)
  }
  return out
}
