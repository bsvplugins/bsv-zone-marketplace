import { Md5, Sha1 } from '@bsvzone/shared'
import { apiAuthed } from './api'
import type { AuthFetch } from '@bsv/sdk'

/** Shown when a file is on the blocklist. Nothing has been written to the blockchain at this point. */
export const BLOCKED_FILE_MESSAGE = 'This file matches one that is not allowed on BSV Zone. It was not published, and nothing was written to the blockchain.'

/** MD5 and SHA-1 of a file, read a few megabytes at a time so the page stays responsive. */
export async function listHashes (file: Blob, onProgress: (fraction: number) => void = () => {}): Promise<{ md5: string, sha1: string }> {
  const md5 = new Md5(); const sha1 = new Sha1()
  const STEP = 4 * 1024 * 1024
  for (let at = 0; at < file.size; at += STEP) {
    const piece = new Uint8Array(await file.slice(at, at + STEP).arrayBuffer())
    md5.update(piece); sha1.update(piece)
    onProgress(Math.min(1, (at + STEP) / file.size))
  }
  return { md5: md5.hex(), sha1: sha1.hex() }
}

/**
 * Ask BSV Zone whether this file may be published (spec §11.6), before anything is paid for or written to the
 * blockchain. Throws for a file on the blocklist. If the check itself cannot be made, publishing stops too: a file
 * on the blockchain cannot be taken back.
 */
export async function checkFileAllowed (authFetch: AuthFetch, file: Blob, sha256: string, onProgress: (fraction: number) => void = () => {}): Promise<void> {
  const { md5, sha1 } = await listHashes(file, onProgress)
  const r = await apiAuthed<{ blocked?: boolean, error?: string }>(authFetch, '/uploads/check', { method: 'POST', body: { sha256, sha1, md5 } })
  if (r.status !== 200) throw new Error(r.data?.error ?? 'Could not check this file with BSV Zone. Nothing was published; try again in a moment.')
  if (r.data?.blocked === true) throw new Error(BLOCKED_FILE_MESSAGE)
}
