'use client'

import type { ContentKind, ListingAccess, ListingMeta, SegmentPointer } from '@bsvzone/shared'
import type { FundedUpload } from './funded-upload'
import type { UploadTicket } from './uhrp-upload'

/**
 * Unfinished publishes, saved on this device in IndexedDB so a closed tab or
 * a crash doesn't lose the hashing, encryption or storage payments already
 * done (spec §4.6). Nothing here leaves the device. The content key is kept
 * only as ciphertext from the creator's own wallet, so the saved job is
 * useless without that wallet.
 */

export interface UploadPart {
  mode: 'uhrp' | 'outputs'
  /** Bytes still to store; dropped once the part is done. */
  payload?: Blob
  contentType: string
  ticket?: UploadTicket
  pointer?: SegmentPointer
}

export interface UploadJob {
  id: string
  creatorKey: string
  createdAt: number
  updatedAt: number
  kind: ContentKind
  meta: Omit<ListingMeta, 'mime' | 'size'>
  mime: string
  size: number
  access: ListingAccess
  retentionMinutes: number
  encrypted: boolean
  sha256: string
  /** 'single': one part is the whole file. 'segments': metered parts in order (spec §13.4). */
  shape: 'single' | 'segments'
  chunkSize?: number
  /** Content key encrypted to the creator's own wallet (UPLOAD_RESUME_PROTOCOL, keyID = job id). */
  keyCiphertext?: number[]
  parts: UploadPart[]
  cover?: Blob
  coverPointer?: string
  coverDone?: boolean
  /** WebVTT subtitle text (public), its on-chain pointer once stored (spec §13.15). */
  subtitles?: string
  subtitlesPointer?: string
  subtitlesDone?: boolean
  /** Packed part hashes of a free file on UHRP, and their on-chain pointer once stored (spec §6.1). */
  chunkHashes?: Uint8Array
  chunkHashesPointer?: string
  chunkHashesDone?: boolean
  /** A large file being written on-chain in pieces, paid for with one wallet approval (spec §4.7). */
  funded?: FundedUpload
  /** Free preview clip of a paid track (spec §6.2): the WAV bytes, its length, and its on-chain outputs once stored. */
  preview?: Uint8Array
  previewSeconds?: number
  previewChunks?: Array<{ txid: string, vout: number }>
  previewDone?: boolean
  /** Raw data transactions to hand to the API once the listing exists (spec §11.2). */
  dataTxs: Array<[string, number[]]>
  listing?: { txid: string, beef: number[] }
  registered?: boolean
  escrowed?: boolean
}

const DB = 'bsvzone-uploads'
const STORE = 'jobs'

function open (): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') { reject(new Error('No IndexedDB')); return }
    const req = indexedDB.open(DB, 1)
    req.onupgradeneeded = () => { req.result.createObjectStore(STORE, { keyPath: 'id' }) }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error ?? new Error('Could not open saved uploads'))
  })
}

async function tx<T> (mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open()
  try {
    return await new Promise<T>((resolve, reject) => {
      const t = db.transaction(STORE, mode)
      const req = run(t.objectStore(STORE))
      t.oncomplete = () => resolve(req.result)
      t.onerror = () => reject(t.error ?? new Error('Saved uploads: write failed'))
      t.onabort = () => reject(t.error ?? new Error('Saved uploads: write failed (out of space?)'))
    })
  } finally { db.close() }
}

export async function saveJob (job: UploadJob): Promise<void> {
  job.updatedAt = Date.now()
  await tx('readwrite', (s) => s.put(job))
}

export async function getJob (id: string): Promise<UploadJob | undefined> {
  return await tx<UploadJob | undefined>('readonly', (s) => s.get(id))
}

/** Unfinished publishes for this creator, newest first. */
export async function listJobs (creatorKey: string): Promise<UploadJob[]> {
  try {
    const all = await tx<UploadJob[]>('readonly', (s) => s.getAll())
    return all.filter((j) => j.creatorKey === creatorKey).sort((a, b) => b.updatedAt - a.updatedAt)
  } catch { return [] }
}

export async function deleteJob (id: string): Promise<void> {
  await tx('readwrite', (s) => s.delete(id)).catch(() => {})
}

/** Ask the browser not to evict saved uploads under storage pressure. */
export async function keepSavedUploads (): Promise<void> {
  try { await navigator.storage?.persist?.() } catch { /* best effort */ }
}

/** How far a job has got, for the resume banner. */
export function jobProgress (job: UploadJob): { done: number, total: number, paidWaiting: boolean } {
  const total = job.parts.length
  const done = job.parts.filter((p) => p.pointer != null).length
  return { done, total, paidWaiting: job.parts.some((p) => p.pointer == null && p.ticket != null) }
}
