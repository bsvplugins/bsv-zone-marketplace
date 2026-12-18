import type { WalletInterface } from '@bsv/sdk'
import { ADMIN_PROTOCOL, adminMessage } from './site-pages'

const hex = (b: ArrayBuffer): string => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('')

/**
 * Send a change to this site's own server, signed by the connected wallet (spec §13.22). The server
 * checks the signature against OPERATOR_ADMIN_KEYS (lib/site-store.ts checkAdmin).
 */
export async function signedSiteRequest<T = unknown> (wallet: WalletInterface, identityKey: string, method: 'PUT' | 'DELETE', path: string, body?: unknown): Promise<T> {
  const text = body != null ? JSON.stringify(body) : ''
  const at = new Date().toISOString()
  const digest = hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))
  const { signature } = await wallet.createSignature({ data: [...new TextEncoder().encode(adminMessage(method, path, at, digest))], protocolID: ADMIN_PROTOCOL, keyID: '1', counterparty: 'anyone' })
  const res = await fetch(path, { method, headers: { 'content-type': 'application/json', 'x-admin-key': identityKey, 'x-admin-time': at, 'x-admin-signature': btoa(String.fromCharCode(...signature)) }, body: text !== '' ? text : undefined })
  const data = await res.json().catch(() => ({})) as T & { error?: string }
  if (!res.ok) throw new Error(data.error ?? `Failed (${res.status})`)
  return data
}

/** A file as base64, for uploading. */
export async function fileBase64 (file: File): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}
