import { Hash, LockingScript, OP, SymmetricKey, Utils } from '@bsv/sdk'
import { DATA_CHUNK_BYTES } from './protocol.js'

export type Bytes = number[] | Uint8Array

const toArr = (b: Bytes): number[] => (Array.isArray(b) ? b : Array.from(b))

/** sha256 of the plaintext file, hex. Shown on every listing as the content fingerprint. */
export function sha256Hex (data: Bytes): string {
  return Utils.toHex(Hash.sha256(toArr(data)))
}

/** Encrypt file bytes with a fresh random content key (AES-GCM via SymmetricKey). */
export function encryptContent (plaintext: Bytes): { key: number[]; ciphertext: number[] } {
  const key = SymmetricKey.fromRandom()
  const ciphertext = key.encrypt(toArr(plaintext)) as number[]
  return { key: key.toArray('be', 32), ciphertext }
}

export function decryptContent (ciphertext: Bytes, key: number[]): number[] {
  return new SymmetricKey(key).decrypt(toArr(ciphertext)) as number[]
}

/** Split bytes into chunks that each fit one data output. */
export function chunkBytes (data: Bytes, size = DATA_CHUNK_BYTES): number[][] {
  const arr = toArr(data)
  const chunks: number[][] = []
  for (let i = 0; i < arr.length; i += size) chunks.push(arr.slice(i, i + size))
  return chunks
}

/** `OP_FALSE OP_RETURN <data>`: an unspendable 0-sat output that carries data. */
export function dataOutputScript (chunk: number[]): LockingScript {
  const script = new LockingScript()
  script.writeOpCode(OP.OP_FALSE)
  script.writeOpCode(OP.OP_RETURN)
  script.writeBin(chunk)
  return script
}

/**
 * Read the data back out of an `OP_FALSE OP_RETURN` output. A script built in
 * memory keeps the push as its own chunk, but the SDK parses a script read
 * from transaction bytes with everything after OP_RETURN folded into that
 * opcode's data, so both shapes are handled. Exactly one push must follow.
 */
export function readDataOutput (script: LockingScript): number[] {
  const [zero, ret, push] = script.chunks
  if (zero?.op !== OP.OP_FALSE || ret?.op !== OP.OP_RETURN) throw new Error('Not a BSV Zone data output')
  if (push?.data != null && script.chunks.length === 3) return push.data
  if (push == null && ret.data != null) {
    const inner = LockingScript.fromBinary(ret.data).chunks
    if (inner.length === 1 && inner[0].data != null) return inner[0].data
  }
  throw new Error('Not a BSV Zone data output')
}

export const toBase64 = (b: number[]): string => Utils.toBase64(b)
export const fromBase64 = (s: string): number[] => Utils.toArray(s, 'base64')
