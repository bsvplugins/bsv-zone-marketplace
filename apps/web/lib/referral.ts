'use client'

/**
 * Referral links (spec §13.12): a share link carries ?ref=<the sharer's public
 * identity key>. When someone opens it we remember the referrer for that listing
 * on this device, and the purchase passes it to the API, which adds the
 * creator's referral reward to the sale. The API decides whether it counts.
 */
const KEY = 'bsvzone.referrals'
const TTL_MS = 30 * 86_400_000
const MAX_ENTRIES = 200
const isKey = (k: unknown): k is string => typeof k === 'string' && /^0[23][0-9a-f]{64}$/.test(k)

type Book = Record<string, { ref: string, at: number }>
const load = (): Book => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Book } catch { return {} } }

/** Remember the referrer in the page address (?ref=…), if there is one, for this listing. First referrer wins until it expires. */
export function captureReferral (listingId: string): void {
  let ref: string | null = null
  try { ref = new URLSearchParams(window.location.search).get('ref') } catch { return }
  if (!isKey(ref)) return
  const now = Date.now()
  const book = Object.fromEntries(Object.entries(load()).filter(([, v]) => now - v.at < TTL_MS).slice(-MAX_ENTRIES))
  if (book[listingId] == null) book[listingId] = { ref, at: now }
  try { localStorage.setItem(KEY, JSON.stringify(book)) } catch { /* private browsing: the referral just isn't remembered */ }
}

/** The referrer remembered for this listing, if any and not expired. */
export function referralFor (listingId: string): string | undefined {
  const entry = load()[listingId]
  return entry != null && isKey(entry.ref) && Date.now() - entry.at < TTL_MS ? entry.ref : undefined
}

/** A link to `href` that credits `identityKey` as the referrer. */
export function withReferral (href: string, identityKey: string | undefined): string {
  if (!isKey(identityKey)) return href
  return `${href}${href.includes('?') ? '&' : '?'}ref=${identityKey}`
}
