import type { OpenOptions, PrepareOptions, PreparedUpload } from './crypto-core'

/** Messages between the page (fast-crypto.ts) and crypto.worker.ts. */
export type WorkerRequest =
  | { id: number, op: 'engine' }
  | { id: number, op: 'prepare', file: Blob, opts: PrepareOptions }
  | { id: number, op: 'open', key?: number[], payload: Uint8Array, opts?: OpenOptions }
  | { id: number, op: 'seal', key: number[], data: Uint8Array }
  | { id: number, op: 'hashFile', file: Blob }
  | { id: number, op: 'hashBytes', data: Uint8Array }

export type WorkerResponse =
  | { id: number, ok: true, result: unknown }
  | { id: number, ok: false, error: string }
  | { id: number, ok?: undefined, progress: number, step?: 'hashing' | 'encrypting' }

export type { PreparedUpload }

/** A request before it gets an id (Omit that keeps each member of the union apart). */
export type WorkerJob = WorkerRequest extends infer R ? R extends WorkerRequest ? Omit<R, 'id'> : never : never
