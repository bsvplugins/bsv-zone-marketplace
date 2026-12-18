'use client'

import { jsCrypto, loadWasmCrypto, type FastCrypto } from '@bsvzone/shared'
import { openWith, prepareUploadWith, sha256FileWith, type OpenOptions, type PrepareProgress, type PreparedUpload } from './crypto-core'
import type { WorkerJob, WorkerRequest, WorkerResponse } from './crypto-protocol'

export type { PrepareProgress, PreparedUpload }

/**
 * Hashing and encryption for the page. Jobs run in a Web Worker on the Rust
 * module; if a worker can't start, the same code runs here instead. Buffers
 * handed in are transferred to the worker, so callers must not reuse them
 * (pass a copy if you need to).
 */

type Pending = { resolve: (v: unknown) => void, reject: (e: Error) => void, progress?: (r: Extract<WorkerResponse, { progress: number }>) => void }
const pending = new Map<number, Pending>()
let nextId = 1
let ready: Promise<Worker | null> | undefined

class WorkerGone extends Error {}

function failAll (w: Worker): void {
  w.terminate()
  for (const [, p] of pending) p.reject(new WorkerGone())
  pending.clear()
}

function post<T> (w: Worker, job: WorkerJob, transfer: Transferable[], progress?: Pending['progress']): Promise<T> {
  const id = nextId++
  return new Promise<T>((resolve, reject) => {
    pending.set(id, { resolve: resolve as (v: unknown) => void, reject, progress })
    w.postMessage({ ...job, id } as WorkerRequest, transfer)
  })
}

/**
 * Starts the worker and pings it with a job that carries no data. Only once it
 * answers do real jobs go to it, so a worker that can't load never swallows a
 * transferred buffer.
 */
function getWorker (): Promise<Worker | null> {
  ready ??= (async () => {
    let w: Worker
    try {
      w = new Worker(new URL('./crypto.worker.ts', import.meta.url), { type: 'module' })
    } catch { return null }
    w.onmessage = (e: MessageEvent<WorkerResponse>) => {
      const msg = e.data
      const p = pending.get(msg.id)
      if (p == null) return
      if (msg.ok === undefined) { p.progress?.(msg); return }
      pending.delete(msg.id)
      if (msg.ok) p.resolve(msg.result); else p.reject(new Error(msg.error))
    }
    w.onerror = (e) => { console.info('[bsvzone] Crypto worker failed:', e.message); failAll(w); ready = Promise.resolve(null) }
    const timeout = new Promise<never>((_resolve, reject) => setTimeout(() => reject(new WorkerGone()), 15_000))
    try {
      await Promise.race([post(w, { op: 'engine' }, []), timeout])
      return w
    } catch {
      console.info('[bsvzone] Crypto worker unavailable, running on the page')
      failAll(w)
      return null
    }
  })()
  return ready
}

let pageEngine: Promise<FastCrypto> | undefined
function onPage (): Promise<FastCrypto> {
  pageEngine ??= loadWasmCrypto(fetch('/wasm/bsvzone-crypto.wasm')).catch(() => jsCrypto)
  return pageEngine
}

/** Use the worker if it's up; otherwise do the job on the page. */
async function run<T> (job: WorkerJob, transfer: Transferable[], local: (fc: FastCrypto) => Promise<T> | T, progress?: Pending['progress']): Promise<T> {
  const w = await getWorker()
  if (w == null) return await local(await onPage())
  try {
    return await post<T>(w, job, transfer, progress)
  } catch (e) {
    // The worker crashed mid-job. Without transferred data we can redo it here; with it, the bytes are gone.
    if (e instanceof WorkerGone && transfer.length === 0) return await local(await onPage())
    if (e instanceof WorkerGone) throw new Error('Encryption was interrupted. Please try again.')
    throw e
  }
}

/** Which engine the worker (or page) ended up with: for diagnostics. */
export async function cryptoEngine (): Promise<'wasm' | 'js'> {
  return await run<'wasm' | 'js'>({ op: 'engine' }, [], (fc) => fc.engine)
}

/**
 * Hashes a file and, for paid content, seals it: one streamed pass, off the
 * main thread. `chunkSize` seals in chunks so players can stream it.
 */
export async function prepareUpload (file: Blob, encrypt: boolean, onProgress: (p: PrepareProgress) => void = () => {}, chunkSize?: number, hashChunks?: number): Promise<PreparedUpload> {
  const opts = { encrypt, chunkSize, hashChunks }
  return await run<PreparedUpload>({ op: 'prepare', file, opts }, [],
    async (fc) => await prepareUploadWith(fc, file, opts, onProgress),
    (m) => onProgress({ step: m.step ?? (encrypt ? 'encrypting' : 'hashing'), fraction: m.progress }))
}

/** SymmetricKey.encrypt for an in-memory part. `data` is transferred. */
export async function sealBytes (key: number[], data: Uint8Array): Promise<Uint8Array> {
  const own = ownBuffer(data)
  return await run<Uint8Array>({ op: 'seal', key, data: own }, [own.buffer as ArrayBuffer], (fc) => fc.seal(Uint8Array.from(key), data))
}

/**
 * Decrypts a stored payload (one message, or chunks when `opts.chunkSize` is
 * set) and checks its fingerprint when `opts.sha256` is given. Throws if
 * anything was altered. `payload` is transferred.
 */
export async function openPayload (key: number[] | undefined, payload: Uint8Array, opts: OpenOptions = {}): Promise<Uint8Array> {
  const own = ownBuffer(payload)
  return await run<Uint8Array>({ op: 'open', key, payload: own, opts }, [own.buffer as ArrayBuffer], (fc) => openWith(fc, key, payload, opts))
}

/** sha256 of a file, hex, read a chunk at a time off the main thread. */
export async function sha256OfFile (file: Blob, onProgress: (fraction: number) => void = () => {}): Promise<string> {
  return await run<string>({ op: 'hashFile', file }, [], async (fc) => await sha256FileWith(fc, file, onProgress), (m) => onProgress(m.progress))
}

/**
 * Transferring detaches a whole ArrayBuffer, so a view into a bigger buffer
 * (or a shared one) is copied first; a view that owns its buffer moves as is.
 */
function ownBuffer (data: Uint8Array): Uint8Array {
  return data.byteOffset === 0 && data.byteLength === data.buffer.byteLength && data.buffer instanceof ArrayBuffer ? data : data.slice()
}
