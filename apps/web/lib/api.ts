import type { AuthFetch } from '@bsv/sdk'
import { env } from './env'

/** Unauthenticated GET against the BSV Zone API. */
export async function apiGet<T> (path: string): Promise<T> {
  const res = await fetch(`${env.apiUrl}${path}`)
  if (!res.ok) throw new Error(`API ${path} failed: ${res.status}`)
  return (await res.json()) as T
}

/** Requests that start a sale. On an independent marketplace's copy of the site they carry its operator ID (spec §13.22). */
const SALE_INTENTS = /^\/(purchases|meter|bundles|memberships)\/intents$|^\/offers\/[^/]+\/intents$/

/** The body with the operator ID added, when this copy of the site belongs to an operator and the request starts a sale. */
export function withOperator (path: string, method: string | undefined, body: unknown): unknown {
  if (env.operatorId === '' || method !== 'POST' || !SALE_INTENTS.test(path.split('?')[0])) return body
  return { ...(typeof body === 'object' && body != null ? body : {}), operator: env.operatorId }
}

/**
 * Authenticated call (BRC-103/104) using the connected wallet's identity.
 * The API reads the caller's identity key from the session; no cookies or passwords.
 */
export async function apiAuthed<T> (authFetch: AuthFetch, path: string, init: { method?: string; body?: unknown } = {}): Promise<{ status: number; data: T }> {
  const body = withOperator(path, init.method, init.body)
  const res = await authFetch.fetch(`${env.apiUrl}${path}`, {
    method: init.method ?? 'GET',
    headers: body != null ? { 'content-type': 'application/json' } : undefined,
    body: body != null ? JSON.stringify(body) : undefined
  })
  const text = await res.text()
  return { status: res.status, data: (text.length > 0 ? JSON.parse(text) : undefined) as T }
}

let apiIdentity: Promise<string> | undefined

/** The API identity key: the counterparty for content-key escrow (spec §4.4). */
export function getApiIdentityKey (): Promise<string> {
  apiIdentity ??= apiGet<{ identityKey: string }>('/identity').then((r) => r.identityKey)
  return apiIdentity
}
