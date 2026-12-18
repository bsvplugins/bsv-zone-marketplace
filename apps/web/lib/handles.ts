import type { Listing } from '@bsvzone/shared'
import { env } from './env'

/**
 * Creators' @handles for listings read from the overlay. A listing token carries the creator's key, not
 * their name, so without this every card showed the first characters of a key instead of the handle the
 * creator chose. One request covers a whole page of listings; answers are kept for a few minutes, and a
 * slow or failed lookup just leaves the short key showing.
 */
const TTL_MS = 5 * 60_000
const MISS_TTL_MS = 60_000
const known = new Map<string, { handle?: string, until: number }>()

export async function withHandles<T extends Pick<Listing, 'creatorKey' | 'creatorHandle'>> (listings: T[]): Promise<T[]> {
  const now = Date.now()
  const need = [...new Set(listings.filter((l) => l.creatorHandle == null).map((l) => l.creatorKey))].filter((k) => { const hit = known.get(k); return hit == null || hit.until <= now })
  if (need.length > 0) {
    try {
      const res = await fetch(`${env.apiUrl}/profiles/handles`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ keys: need.slice(0, 200) }), cache: 'no-store', signal: AbortSignal.timeout(1500) })
      if (res.ok) {
        const { handles } = await res.json() as { handles?: Record<string, string> }
        if (known.size > 20_000) known.clear()
        // A creator with no profile yet may make one soon, so "no handle" is remembered for less time.
        for (const k of need.slice(0, 200)) { const h = handles?.[k]; known.set(k, { handle: h, until: now + (h != null ? TTL_MS : MISS_TTL_MS) }) }
      }
    } catch { /* leave the short key showing */ }
  }
  return listings.map((l) => { const h = l.creatorHandle ?? known.get(l.creatorKey)?.handle; return h != null && h !== l.creatorHandle ? { ...l, creatorHandle: h } : l })
}
