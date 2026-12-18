import { LISTING_LOOKUP_SERVICE, type ContentKind } from '@bsvzone/shared'
import { getListing } from './listings'
import { env } from './env'
import { overlayResolver } from './overlay'
import { sampleListings } from './sample-data'

/**
 * Whether a listing or series exists, for the proxy to answer unknown
 * addresses with a real 404 (pages stream, so they can't set the status
 * themselves). `undefined` means "couldn't tell": on a slow or failed lookup
 * the page is served as usual, so an outage never turns real pages into 404s.
 */
const seen = new Map<string, { exists: boolean, until: number }>()
const TTL_MS = 30_000

async function remember (key: string, look: () => Promise<boolean | undefined>): Promise<boolean | undefined> {
  const hit = seen.get(key)
  if (hit != null && hit.until > Date.now()) return hit.exists
  const exists = await look().catch(() => undefined)
  if (exists != null) {
    if (seen.size > 5000) seen.clear()
    seen.set(key, { exists, until: Date.now() + TTL_MS })
  }
  return exists
}

const fromApi = async (path: string): Promise<boolean | undefined> => {
  const res = await fetch(`${env.apiUrl}${path}`, { cache: 'no-store', signal: AbortSignal.timeout(1500) })
  return res.ok ? true : res.status === 404 ? false : undefined
}

export async function listingExists (id: string): Promise<boolean | undefined> {
  return await remember(`l:${id}`, async () => {
    if (!env.useOverlay) return sampleListings.some((l) => l.id === id) ? true : await fromApi(`/listings/${encodeURIComponent(id)}`)
    // The overlay only holds real tokens: anything that isn't <txid>.<vout> can't be one.
    if (!/^[0-9a-f]{64}\.\d{1,6}$/.test(id)) return false
    const answer = await overlayResolver().query({ service: LISTING_LOOKUP_SERVICE, query: { id } }, 1500)
    return answer.type === 'output-list' ? answer.outputs.length > 0 : undefined
  })
}

export async function seriesExists (id: string): Promise<boolean | undefined> {
  return await remember(`s:${id}`, async () => await fromApi(`/series/${encodeURIComponent(id)}`))
}

/**
 * A listing's kind, for the proxy to send a /watch link to an ebook (or a /book link to a video) to the
 * right page with a real redirect. `undefined` means "couldn't tell in time": the page then decides.
 */
const kinds = new Map<string, { kind: ContentKind, until: number }>()
export async function listingKind (id: string): Promise<ContentKind | undefined> {
  const hit = kinds.get(id)
  if (hit != null && hit.until > Date.now()) return hit.kind
  const listing = await Promise.race([
    getListing(id).catch(() => undefined),
    new Promise<undefined>((resolve) => setTimeout(() => resolve(undefined), 1500))
  ])
  if (listing == null) return undefined
  if (kinds.size > 5000) kinds.clear()
  // A listing's kind never changes, but the entry is kept short so a takedown is not remembered for long.
  kinds.set(id, { kind: listing.kind, until: Date.now() + 5 * 60_000 })
  return listing.kind
}
