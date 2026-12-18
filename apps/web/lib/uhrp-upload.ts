'use client'

import { AuthFetch, DEFAULT_UHRP_SERVERS, StorageUtils, isPublicNetworkAddress, type WalletInterface } from '@bsv/sdk'

/**
 * UHRP uploads that survive bad connections (spec §4.6).
 *
 * A UHRP host is paid once, in `/upload`, for a signed upload link. The SDK's
 * uploader then sends the whole file in one PUT and, if that drops, pays the
 * next host. Here the paid link is kept as a ticket: a dropped transfer is
 * retried on the same link (waiting for the connection to come back), and the
 * ticket is saved with the upload job so it survives a reload. A new payment
 * only happens when the creator asks for it.
 */

export interface UploadTicket {
  host: string
  uploadURL: string
  headers: Record<string, string>
  uhrpURL: string
  size: number
  contentType: string
  paidAt: number
}

export interface TransferProgress {
  sent: number
  total: number
  /** Bytes per second over the last few seconds. */
  rate: number
  state: 'sending' | 'waiting-for-network' | 'retrying' | 'checking'
  attempt: number
}

/** The host refused the paid link (usually expired) and doesn't hold the file. */
export class TicketExpired extends Error {
  constructor (readonly host: string) { super(`The paid upload link at ${new URL(host).hostname} has expired`) }
}

export const UHRP_HOSTS: string[] = (process.env.NEXT_PUBLIC_UHRP_HOSTS ?? '').split(',').map((h) => h.trim()).filter(Boolean)
const hosts = (): string[] => UHRP_HOSTS.length > 0 ? UHRP_HOSTS : [...DEFAULT_UHRP_SERVERS]

export const uhrpUrlFor = (bytes: Uint8Array): string => StorageUtils.getURLForFile(bytes)

const MAX_ATTEMPTS = 6
const STALL_MS = 60_000
const FORBIDDEN_HEADERS = new Set(['connection', 'host', 'content-length', 'transfer-encoding', 'te', 'trailer', 'upgrade', 'proxy-authorization', 'proxy-connection', 'keep-alive', 'expect', 'cookie'])

/** Hosts that answered a quote, cheapest first. */
export async function quoteHosts (size: number, retentionMinutes: number): Promise<Array<{ host: string, quote: number }>> {
  const quotes = await Promise.all(hosts().map(async (host) => {
    try {
      const res = await fetch(`${host}/quote`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fileSize: size, retentionPeriod: retentionMinutes }), redirect: 'error' })
      const data = await res.json() as { quote?: unknown, status?: string }
      return res.ok && data.status !== 'error' && Number.isSafeInteger(data.quote) && (data.quote as number) >= 0 ? { host, quote: data.quote as number } : undefined
    } catch { return undefined }
  }))
  return quotes.filter((q) => q != null).sort((a, b) => a.quote - b.quote)
}

/** Pay a host for an upload link (the wallet asks the creator to approve the payment). */
export async function payForUpload (wallet: WalletInterface, host: string, size: number, retentionMinutes: number, uhrpURL: string, contentType: string): Promise<UploadTicket> {
  const res = await new AuthFetch(wallet).fetch(`${host}/upload`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fileSize: size, retentionPeriod: retentionMinutes })
  })
  if (!res.ok) throw new Error(`${new URL(host).hostname} refused the upload (HTTP ${res.status})`)
  const data = await res.json() as { status?: string, uploadURL?: unknown, requiredHeaders?: unknown }
  if (data.status !== 'success' || typeof data.uploadURL !== 'string') throw new Error(`${new URL(host).hostname} did not return an upload link`)
  return { host, uploadURL: checkUploadURL(data.uploadURL), headers: checkHeaders(data.requiredHeaders), uhrpURL, size, contentType, paidAt: Date.now() }
}

/** Does this host already hold the file? (A transfer can finish after its reply was lost.) */
export async function isHosted (wallet: WalletInterface, host: string, uhrpURL: string): Promise<boolean> {
  try {
    const url = new URL('/find', host)
    url.searchParams.set('uhrpUrl', uhrpURL)
    const res = await new AuthFetch(wallet).fetch(url.toString(), { method: 'GET' })
    if (!res.ok) return false
    const data = await res.json() as { status?: string, data?: { expiryTime?: number } }
    return data.status !== 'error' && data.data != null
  } catch { return false }
}

/**
 * Send the file on a paid ticket. Network drops, stalls and server errors are
 * retried with backoff on the same link; while the browser is offline it waits
 * for the connection. A refused link (expired) becomes TicketExpired, unless
 * the host turns out to have the file already.
 */
export async function sendWithTicket (
  wallet: WalletInterface,
  ticket: UploadTicket,
  body: Blob,
  onProgress: (p: TransferProgress) => void = () => {},
  signal?: AbortSignal
): Promise<void> {
  if (body.size !== ticket.size) throw new Error('The saved upload does not match its paid size')
  for (let attempt = 1; ; attempt++) {
    if (signal?.aborted === true) throw new DOMException('Upload cancelled', 'AbortError')
    if (!navigator.onLine) {
      onProgress({ sent: 0, total: body.size, rate: 0, state: 'waiting-for-network', attempt })
      await online(signal)
    }
    const outcome = await put(ticket, body, (sent, rate) => onProgress({ sent, total: body.size, rate, state: 'sending', attempt }), signal)
    if (outcome === 'ok') return
    if (outcome === 'refused' || attempt >= MAX_ATTEMPTS) {
      onProgress({ sent: 0, total: body.size, rate: 0, state: 'checking', attempt })
      if (await isHosted(wallet, ticket.host, ticket.uhrpURL)) return
      if (outcome === 'refused') throw new TicketExpired(ticket.host)
      throw new Error(`The upload to ${new URL(ticket.host).hostname} kept failing. Your progress is saved: try again when your connection is steadier.`)
    }
    onProgress({ sent: 0, total: body.size, rate: 0, state: 'retrying', attempt })
    await sleep(Math.min(30_000, 1000 * 2 ** (attempt - 1)) * (0.8 + Math.random() * 0.4), signal)
  }
}

type Outcome = 'ok' | 'retry' | 'refused'

function put (ticket: UploadTicket, body: Blob, onSent: (sent: number, rate: number) => void, signal?: AbortSignal): Promise<Outcome> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('PUT', ticket.uploadURL)
    const headers = 'content-type' in ticket.headers ? ticket.headers : { 'content-type': ticket.contentType, ...ticket.headers }
    for (const [k, v] of Object.entries(headers)) xhr.setRequestHeader(k, v)
    const samples: Array<[number, number]> = []
    let stall: ReturnType<typeof setTimeout> | undefined
    const armStall = (): void => { clearTimeout(stall); stall = setTimeout(() => xhr.abort(), STALL_MS) }
    const finish = (o: Outcome): void => { clearTimeout(stall); signal?.removeEventListener('abort', cancel); resolve(o) }
    const cancel = (): void => { clearTimeout(stall); xhr.abort(); reject(new DOMException('Upload cancelled', 'AbortError')) }
    xhr.upload.onprogress = (e) => {
      armStall()
      const now = performance.now()
      samples.push([now, e.loaded])
      while (samples.length > 2 && now - samples[0][0] > 5000) samples.shift()
      const [t0, b0] = samples[0]
      onSent(e.loaded, now > t0 ? (e.loaded - b0) / ((now - t0) / 1000) : 0)
    }
    xhr.onload = () => {
      const s = xhr.status
      if (s >= 200 && s < 300) finish('ok')
      else if (s === 401 || s === 403 || s === 410) finish('refused')
      else if (s === 408 || s === 429 || s >= 500) finish('retry')
      else { clearTimeout(stall); reject(new Error(`The storage host rejected the file (HTTP ${s})`)) }
    }
    xhr.onerror = () => finish('retry')
    xhr.onabort = () => { if (signal?.aborted !== true) finish('retry') }
    signal?.addEventListener('abort', cancel, { once: true })
    armStall()
    xhr.send(body)
  })
}

function checkUploadURL (raw: string): string {
  let url: URL
  try { url = new URL(raw) } catch { throw new Error('The storage host returned a malformed upload link') }
  const literal = /^[\d.]+$/.test(url.hostname) || url.hostname.includes(':')
  if (url.protocol !== 'https:' || url.username !== '' || url.password !== '' || (literal && !isPublicNetworkAddress(url.hostname.replace(/^\[|\]$/g, '')))) {
    throw new Error('The storage host returned an unsafe upload link')
  }
  return url.toString()
}

function checkHeaders (raw: unknown): Record<string, string> {
  if (raw == null) return {}
  if (typeof raw !== 'object' || Array.isArray(raw)) throw new Error('The storage host returned malformed upload headers')
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const name = k.toLowerCase()
    if (FORBIDDEN_HEADERS.has(name)) continue
    if (!/^[!#$%&'*+.^_`|~0-9a-z-]+$/.test(name) || name.startsWith('proxy-') || name.startsWith('sec-')) throw new Error('The storage host asked for an unsafe upload header')
    const value = typeof v === 'number' ? String(v) : v
    if (typeof value !== 'string' || /[\r\n\0]/.test(value) || value.length > 8192) throw new Error('The storage host returned an invalid upload header')
    out[name] = value
  }
  return out
}

function online (signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const done = (): void => { window.removeEventListener('online', done); signal?.removeEventListener('abort', stop); resolve() }
    const stop = (): void => { window.removeEventListener('online', done); reject(new DOMException('Upload cancelled', 'AbortError')) }
    window.addEventListener('online', done)
    signal?.addEventListener('abort', stop, { once: true })
  })
}

function sleep (ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => { signal?.removeEventListener('abort', stop); resolve() }, ms)
    const stop = (): void => { clearTimeout(t); reject(new DOMException('Upload cancelled', 'AbortError')) }
    signal?.addEventListener('abort', stop, { once: true })
  })
}
