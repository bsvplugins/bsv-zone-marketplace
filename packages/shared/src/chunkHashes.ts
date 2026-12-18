import { MAX_CHUNK_BYTES, MIN_CHUNK_BYTES, chunkCount } from './chunked.js'
import type { FastCrypto } from './fastCrypto.js'

/**
 * Part hashes (spec §6.1): a free file on UHRP is stored as it is, so nothing
 * in the file itself proves that one part of it is genuine. Its publisher
 * hashes it in fixed-size parts and stores the list on-chain in one data
 * output; the listing's `meta.chunkHashes` names it as `<txid>.<vout>`. A
 * player can then fetch any part and check it before playing it, without the
 * rest of the file. Paid files don't need this: each sealed chunk
 * authenticates itself.
 *
 * Layout: "BZH1" ‖ uint32be(part size) ‖ sha256 of each part, in order.
 */

const MAGIC = [0x42, 0x5a, 0x48, 0x31]
const HEADER = 8
/** Largest list the publisher will store: one data output. Covers a 6 GB file at 1 MiB parts. */
export const CHUNK_HASHES_MAX_BYTES = 200 * 1024

export interface ChunkHashes {
  chunkSize: number
  /** 32 bytes per part, back to back. */
  hashes: Uint8Array
}

/** Hashes `plain` in parts of `chunkSize` bytes and packs the list. */
export function buildChunkHashes (fc: Pick<FastCrypto, 'sha256'>, plain: Uint8Array, chunkSize: number): Uint8Array {
  const n = chunkCount(plain.length, chunkSize)
  const out = new Uint8Array(HEADER + n * 32)
  out.set(MAGIC, 0)
  new DataView(out.buffer).setUint32(4, chunkSize, false)
  for (let i = 0; i < n; i++) out.set(fc.sha256(plain.subarray(i * chunkSize, Math.min(plain.length, (i + 1) * chunkSize))), HEADER + i * 32)
  return out
}

/** Reads a packed list for a file of `size` bytes, or undefined if it is not a valid list for that size. */
export function parseChunkHashes (bytes: ArrayLike<number>, size: number): ChunkHashes | undefined {
  if (bytes.length < HEADER + 32 || MAGIC.some((b, i) => bytes[i] !== b)) return undefined
  const all = bytes instanceof Uint8Array ? bytes : Uint8Array.from(bytes)
  const chunkSize = new DataView(all.buffer, all.byteOffset, all.byteLength).getUint32(4, false)
  if (chunkSize < MIN_CHUNK_BYTES || chunkSize > MAX_CHUNK_BYTES) return undefined
  if (all.length !== HEADER + chunkCount(size, chunkSize) * 32) return undefined
  return { chunkSize, hashes: all.slice(HEADER) }
}
