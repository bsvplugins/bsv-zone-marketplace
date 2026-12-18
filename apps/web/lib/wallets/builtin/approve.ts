import type { SpendRequest } from '@bsvzone/shared'

/**
 * Asking before money leaves the built-in wallet (spec §3.3).
 *
 * The wallet has no window of its own, so the site shows the question
 * (components/WalletApproval). Small amounts, such as the 1-satoshi receipt
 * kept after a purchase, go through without a question, up to a limit the
 * person sets.
 */

const LIMIT_KEY = 'bsvzone.wallet.askAbove'
/** Out of the box: ask about anything over 1,000 satoshis. */
export const DEFAULT_ASK_ABOVE = 1_000
export const ASK_ABOVE_CHOICES = [0, 1_000, 10_000, 100_000] as const

export function askAbove (): number {
  try {
    const v = window.localStorage.getItem(LIMIT_KEY)
    const n = v != null ? Number(v) : NaN
    return Number.isFinite(n) && n >= 0 ? n : DEFAULT_ASK_ABOVE
  } catch {
    return DEFAULT_ASK_ABOVE
  }
}
export function setAskAbove (sats: number): void {
  try { window.localStorage.setItem(LIMIT_KEY, String(sats)) } catch { /* storage unavailable */ }
}

export interface PendingApproval { request: SpendRequest, answer: (yes: boolean) => void }

let asker: ((p: PendingApproval) => void) | undefined
/** The approval dialog registers itself here while it is on the page. */
export function setAsker (fn?: (p: PendingApproval) => void): void { asker = fn }

/**
 * Small payments skip the question, but not without end: once the ones waved
 * through in the last hour add up to this many times the limit, the next one
 * asks. Saying yes starts the count again. A fault that fired small payments
 * in a loop is stopped here instead of emptying the wallet a little at a time.
 */
export const UNASKED_ROLLING_MULTIPLE = 20
const WINDOW_MS = 60 * 60_000
let unasked: Array<{ at: number, satoshis: number }> = []

/** Decide whether a payment may go through without a question, and count it if so. */
export function passesUnasked (satoshis: number, limit: number, now = Date.now()): boolean {
  if (satoshis > limit) return false
  unasked = unasked.filter((u) => now - u.at < WINDOW_MS)
  const total = unasked.reduce((n, u) => n + u.satoshis, 0)
  if (total + satoshis > limit * UNASKED_ROLLING_MULTIPLE) return false
  unasked.push({ at: now, satoshis })
  return true
}
export function resetUnasked (): void { unasked = [] }

export async function approveSpend (request: SpendRequest): Promise<boolean> {
  if (passesUnasked(request.satoshis, askAbove())) return true
  const ask = asker
  // No dialog on the page means nobody can say yes.
  if (ask == null) return false
  const yes = await new Promise<boolean>((resolve) => { ask({ request, answer: resolve }) })
  if (yes) resetUnasked()
  return yes
}
