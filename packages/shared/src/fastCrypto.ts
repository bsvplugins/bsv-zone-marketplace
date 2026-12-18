import { Hash, Random } from '@bsv/sdk'
import { AESGCM, AESGCMDecrypt } from '@bsv/sdk/primitives/AESGCM'

/**
 * Hashing and AES-256-GCM for files, behind one interface with two engines:
 * the Rust module compiled to WebAssembly (crates/bsvzone-crypto), and a
 * pure-JS fallback on @bsv/sdk for when WebAssembly can't load.
 *
 * Sealed messages use @bsv/sdk's SymmetricKey layout, so either engine reads
 * what the other wrote: 32-byte IV ‖ ciphertext ‖ 16-byte tag.
 */

export const GCM_IV_BYTES = 32
export const GCM_TAG_BYTES = 16

export interface HashStream {
  update: (data: Uint8Array) => void
  /** The 32-byte digest. The stream can't be used afterwards. */
  finish: () => Uint8Array
}

export interface GcmStream {
  /** Encrypts or decrypts `data` in place. */
  update: (data: Uint8Array) => void
  /** Encrypting: returns the tag to append. */
  finishEncrypt: () => Uint8Array
  /** Decrypting: true only if `tag` authenticates everything passed through. Don't trust the plaintext before this. */
  finishDecrypt: (tag: Uint8Array) => boolean
  /** Frees an unfinished stream (cancelled upload). */
  abort: () => void
}

export interface FastCrypto {
  readonly engine: 'wasm' | 'js'
  sha256: (data: Uint8Array) => Uint8Array
  sha256Stream: () => HashStream
  /** Streaming GCM; null when the engine can't stream (the JS fallback). */
  gcmStream: ((key: Uint8Array, iv: Uint8Array, mode: 'encrypt' | 'decrypt') => GcmStream) | null
  /** SymmetricKey.encrypt with a fresh random IV: IV ‖ ciphertext ‖ tag. */
  seal: (key: Uint8Array, plaintext: Uint8Array) => Uint8Array
  /** SymmetricKey.decrypt; throws if the message was altered or the key is wrong. */
  open: (key: Uint8Array, sealed: Uint8Array) => Uint8Array
}

export const toHex = (b: Uint8Array): string => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')

function randomIv (): Uint8Array {
  const c = (globalThis as { crypto?: Crypto }).crypto
  if (c?.getRandomValues != null) return c.getRandomValues(new Uint8Array(GCM_IV_BYTES))
  return Uint8Array.from(Random(GCM_IV_BYTES))
}

function split (sealed: Uint8Array): { iv: Uint8Array, body: Uint8Array, tag: Uint8Array } {
  if (sealed.length < GCM_IV_BYTES + GCM_TAG_BYTES) throw new Error('Decryption failed: message too short')
  return {
    iv: sealed.subarray(0, GCM_IV_BYTES),
    body: sealed.subarray(GCM_IV_BYTES, sealed.length - GCM_TAG_BYTES),
    tag: sealed.subarray(sealed.length - GCM_TAG_BYTES)
  }
}

/** Pure-JS engine on @bsv/sdk: correct everywhere, slow on big files, and no streaming GCM. */
export const jsCrypto: FastCrypto = {
  engine: 'js',
  sha256: (data) => Uint8Array.from(Hash.sha256(Array.from(data))),
  sha256Stream: () => {
    const h = new Hash.SHA256()
    return {
      update: (data) => { h.update(Array.from(data)) },
      finish: () => Uint8Array.from(h.digest())
    }
  },
  gcmStream: null,
  seal: (key, plaintext) => {
    const iv = randomIv()
    const { result, authenticationTag } = AESGCM(plaintext, iv, key)
    const out = new Uint8Array(GCM_IV_BYTES + result.length + GCM_TAG_BYTES)
    out.set(iv, 0)
    out.set(result, GCM_IV_BYTES)
    out.set(authenticationTag, GCM_IV_BYTES + result.length)
    return out
  },
  open: (key, sealed) => {
    const { iv, body, tag } = split(sealed)
    const plain = AESGCMDecrypt(body, iv, tag, key)
    if (plain == null) throw new Error('Decryption failed: the file was altered or the key is wrong')
    return plain
  }
}

interface Exports {
  memory: WebAssembly.Memory
  mx_alloc: (len: number) => number
  mx_free: (ptr: number, len: number) => void
  mx_sha256_new: () => number
  mx_sha256_update: (h: number, ptr: number, len: number) => void
  mx_sha256_finish: (h: number, out: number) => void
  mx_sha256_drop: (h: number) => void
  mx_gcm_new: (key: number, iv: number, ivLen: number, decrypt: number) => number
  mx_gcm_update: (g: number, ptr: number, len: number) => void
  mx_gcm_finish: (g: number, tag: number) => number
  mx_gcm_drop: (g: number) => void
}

/** Bytes moved into WebAssembly memory per call; keeps the module's memory small whatever the file size. */
const SLICE = 1 << 20

/** Wraps an instantiated bsvzone-crypto module. */
export function wasmCrypto (instance: WebAssembly.Instance): FastCrypto {
  const x = instance.exports as unknown as Exports
  // One scratch buffer for every call; JS is single-threaded so calls never overlap.
  const scratch = x.mx_alloc(SLICE)
  // Always take a fresh view: memory.buffer is replaced whenever the module's memory grows.
  const mem = (): Uint8Array => new Uint8Array(x.memory.buffer)

  const withSmall = <T>(bytes: Uint8Array[], fn: (ptrs: number[]) => T): T => {
    const total = bytes.reduce((n, b) => n + b.length, 0)
    const base = x.mx_alloc(total)
    const ptrs: number[] = []
    let off = base
    for (const b of bytes) { mem().set(b, off); ptrs.push(off); off += b.length }
    try { return fn(ptrs) } finally { x.mx_free(base, total) }
  }

  /** Runs `fn` over `data` a slice at a time through the scratch buffer, copying results back when `inPlace`. */
  const pump = (data: Uint8Array, inPlace: boolean, fn: (ptr: number, len: number) => void): void => {
    for (let off = 0; off < data.length; off += SLICE) {
      const part = data.subarray(off, Math.min(data.length, off + SLICE))
      mem().set(part, scratch)
      fn(scratch, part.length)
      if (inPlace) part.set(mem().subarray(scratch, scratch + part.length))
    }
  }

  const sha256Stream = (): HashStream => {
    let h = x.mx_sha256_new()
    return {
      update: (data) => { pump(data, false, (p, n) => x.mx_sha256_update(h, p, n)) },
      finish: () => {
        x.mx_sha256_finish(h, scratch)
        h = 0
        return mem().slice(scratch, scratch + 32)
      }
    }
  }

  const gcmStream = (key: Uint8Array, iv: Uint8Array, mode: 'encrypt' | 'decrypt'): GcmStream => {
    if (key.length !== 32) throw new Error('AES-256-GCM needs a 32-byte key')
    let g = withSmall([key, iv], ([k, v]) => x.mx_gcm_new(k, v, iv.length, mode === 'decrypt' ? 1 : 0))
    if (g === 0) throw new Error('Could not start AES-GCM (empty IV?)')
    const done = (): number => { const h = g; g = 0; if (h === 0) throw new Error('This stream is finished'); return h }
    return {
      update: (data) => { pump(data, true, (p, n) => x.mx_gcm_update(g, p, n)) },
      finishEncrypt: () => {
        x.mx_gcm_finish(done(), scratch)
        return mem().slice(scratch, scratch + GCM_TAG_BYTES)
      },
      finishDecrypt: (tag) => {
        if (tag.length !== GCM_TAG_BYTES) { x.mx_gcm_drop(done()); return false }
        mem().set(tag, scratch)
        return x.mx_gcm_finish(done(), scratch) === 1
      },
      abort: () => { if (g !== 0) x.mx_gcm_drop(done()) }
    }
  }

  return {
    engine: 'wasm',
    sha256: (data) => { const s = sha256Stream(); s.update(data); return s.finish() },
    sha256Stream,
    gcmStream,
    seal: (key, plaintext) => {
      const iv = randomIv()
      const out = new Uint8Array(GCM_IV_BYTES + plaintext.length + GCM_TAG_BYTES)
      out.set(iv, 0)
      out.set(plaintext, GCM_IV_BYTES)
      const s = gcmStream(key, iv, 'encrypt')
      s.update(out.subarray(GCM_IV_BYTES, GCM_IV_BYTES + plaintext.length))
      out.set(s.finishEncrypt(), GCM_IV_BYTES + plaintext.length)
      return out
    },
    open: (key, sealed) => {
      const { iv, body, tag } = split(sealed)
      const plain = body.slice()
      const s = gcmStream(key, iv, 'decrypt')
      s.update(plain)
      if (!s.finishDecrypt(tag)) throw new Error('Decryption failed: the file was altered or the key is wrong')
      return plain
    }
  }
}

/** Compiles and wraps the module from its bytes (Node, tests) or a fetch Response (browsers). */
export async function loadWasmCrypto (source: BufferSource | Response | Promise<Response>): Promise<FastCrypto> {
  const resolved = source instanceof Promise ? await source : source
  let instance: WebAssembly.Instance
  if (typeof Response !== 'undefined' && resolved instanceof Response) {
    if (!resolved.ok) throw new Error(`Could not load the crypto module: HTTP ${resolved.status}`)
    instance = WebAssembly.instantiateStreaming != null && resolved.headers.get('content-type')?.includes('application/wasm') === true
      ? (await WebAssembly.instantiateStreaming(resolved, {})).instance
      : (await WebAssembly.instantiate(await resolved.arrayBuffer(), {})).instance
  } else {
    instance = (await WebAssembly.instantiate(resolved as BufferSource, {})).instance
  }
  return wasmCrypto(instance)
}
