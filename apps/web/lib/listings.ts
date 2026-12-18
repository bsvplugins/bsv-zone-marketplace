import { Transaction } from '@bsv/sdk'
import { overlayResolver } from './overlay'
import type { ContentKind, FacetCount, FacetKey, Listing, ListingStats, RecoveryKey, SearchQuery } from '@bsvzone/shared'
import { LISTING_LOOKUP_SERVICE, checkListingToken, queryToParams, recoveryOptions, searchListings, isMature } from '@bsvzone/shared'
import { withHandles } from './handles'
import { env } from './env'
import { brand } from './brand'
import { sampleListings } from './sample-data'
import { memberStatus } from './member-status'
import { ttlCache } from './ttl-cache'

/** Listings an independent marketplace hides on its own site (spec §13.22). Always empty on bsv.zone. */
async function locallyHidden (): Promise<Set<string>> {
  if (!brand.operator) return new Set()
  return await (await import('./site-store')).hiddenListings()
}

export interface ListingQuery {
  kind?: ContentKind
  creator?: string
  q?: string
  limit?: number
  /** Include 18+ listings (search, with that audience chosen). */
  mature?: boolean
}

/**
 * Browse/search listings. Reads the BSV Zone overlay (ls_bsvzone_content, spec §7.3)
 * when NEXT_PUBLIC_USE_OVERLAY=1, otherwise the built-in samples plus listings
 * registered with the API.
 */
export async function getListings (query: ListingQuery = {}): Promise<Listing[]> {
  // 18+ listings are never browsed: they are found by choosing that audience in search, or by their link (spec §11.3).
  return (await everyListing(query)).filter((l) => query.mature === true || !isMature(l))
}

async function everyListing (query: ListingQuery): Promise<Listing[]> {
  if (!env.useOverlay) return filterSamples(query, await apiListings())
  return await overlayLookup({
    q: query.q ?? '',
    kind: query.kind != null ? [query.kind] : [],
    creator: query.creator,
    ...(query.mature === true ? { audience: ['kids', 'general', 'mature'] } : {}),
    limit: query.limit ?? 100
  })
}

export async function getListing (id: string): Promise<Listing | undefined> {
  if ((await locallyHidden()).has(id)) return undefined
  if (!env.useOverlay) return sampleListings.find((l) => l.id === id) ?? (await apiListings()).find((l) => l.id === id)
  // The overlay only holds real tokens: anything that isn't <txid>.<vout> can't be one, so don't ask (it logs an error for each).
  if (!/^[0-9a-f]{64}\.\d{1,6}$/.test(id)) return undefined
  return (await overlayLookup({ id }))[0]
}

/**
 * Overlay answers shared by every page view for LISTING_CACHE_MS (default 15 s).
 * Without it each home or section page view asked the overlay again and
 * re-checked every listing's signature. A takedown or a new listing shows up
 * within that window; suspensions and sales figures are applied on every view.
 */
const LISTING_CACHE_MS = Number(process.env.LISTING_CACHE_MS ?? 15_000)
const lookups = ttlCache<Listing[]>(LISTING_CACHE_MS)

/**
 * A checked listing token never changes: the outpoint's transaction id is
 * worked out here from the bytes, so the same id always names the same token.
 * Each one is checked once, not on every page view.
 */
const CHECKED_MAX = 5_000
const checked = new Map<string, Listing | null>()

/**
 * Ask the overlay and keep only outputs that pass the same token check the
 * topic manager runs: a dishonest host cannot slip in unsigned listings or
 * listings that claim someone else as creator.
 */
async function overlayLookup (query: Record<string, unknown>): Promise<Listing[]> {
  let listings: Listing[]
  try {
    const key = JSON.stringify(query)
    listings = await lookups.get(key, async () => await askOverlay(query))
    // A listing asked for by id that isn't there yet (published a moment ago) is asked for again next time.
    if (query.id != null && listings.length === 0) lookups.forget(key)
  } catch {
    return []
  }
  try {
    // Hide listings by members moderators have suspended (spec §13.11).
    const { suspended, held, rated } = await memberStatus()
    // …and listings held by a child safety report; a moderator's audience rating replaces the creator's (spec §11.3).
    // Asked for by its own ID, a held listing still comes back, marked: its page shows only moderators the content.
    // …and, on an independent marketplace, listings its admin chose not to show (spec §13.22).
    const mine = await locallyHidden()
    const shown = listings.filter((l) => !mine.has(l.id) && !suspended.has(l.creatorKey) && (query.id != null || !held.has(l.id))).map((l) => held.has(l.id) ? { ...l, held: true } : l).map((l) => rated[l.id] != null ? { ...l, rated: rated[l.id] } : l)
    // The overlay knows the tokens, not what sold: add sales, trend, offers and ratings from the API (spec §13.3, §13.14).
    const stats = await listingStats()
    // …and the creators' chosen @handles, which the token doesn't carry either.
    const named = await withHandles(shown)
    return stats == null ? named : named.map((l) => ({ ...l, sales: stats.sales[l.id] ?? 0, trend: stats.trend[l.id] ?? 0, offers: stats.offers[l.id] ?? 0, rating: stats.ratings[l.id] }))
  } catch {
    return listings
  }
}

async function askOverlay (query: Record<string, unknown>): Promise<Listing[]> {
  const resolver = overlayResolver()
  const answer = await resolver.query({ service: LISTING_LOOKUP_SERVICE, query }, 5000)
  if (answer.type !== 'output-list') return []
  const listings: Listing[] = []
  for (const out of answer.outputs) {
    try {
      const tx = Transaction.fromBEEF(out.beef)
      const id = `${tx.id('hex')}.${out.outputIndex}`
      let listing = checked.get(id)
      if (listing === undefined) {
        const check = await checkListingToken(tx.outputs[out.outputIndex].lockingScript)
        listing = check.ok ? { id, ...check.fields } : null
        if (checked.size >= CHECKED_MAX) checked.delete(checked.keys().next().value as string)
        checked.set(id, listing)
      }
      if (listing != null) listings.push(listing)
    } catch {
      // Unreadable output: skip it.
    }
  }
  return listings
}

/** Sales, trend, offers and ratings by listing ID. Undefined if the API is down: listings still show, just unsorted by popularity. */
async function listingStats (): Promise<ListingStats | undefined> {
  try {
    const res = await fetch(`${env.apiUrl}/listings/stats`, { next: { revalidate: 15 }, signal: AbortSignal.timeout(1500) })
    return res.ok ? ((await res.json()) as ListingStats) : undefined
  } catch {
    return undefined
  }
}

/**
 * Listings registered with the BSV Zone API (published through this app), so
 * they appear before the overlay is live. Fails quietly if the API is down.
 */
async function apiListings (): Promise<Listing[]> {
  try {
    const res = await fetch(`${env.apiUrl}/listings?limit=500`, { cache: 'no-store', signal: AbortSignal.timeout(1500) })
    return res.ok ? ((await res.json()) as Listing[]) : []
  } catch {
    return []
  }
}

function filterSamples (q: ListingQuery, extra: Listing[] = []): Listing[] {
  const text = q.q?.toLowerCase()
  return [...extra, ...sampleListings]
    .filter((l) => (q.kind == null || l.kind === q.kind) &&
      (q.creator == null || l.creatorKey === q.creator) &&
      (text == null || l.meta.title.toLowerCase().includes(text)))
    .slice(0, q.limit ?? 100)
}

export const SEARCH_PAGE_SIZE = 48
export interface CataloguePage {
  results: Listing[]
  total: number
  facets: Record<FacetKey, FacetCount[]>
  /** When nothing matched: which single filter to drop, and what that would find. */
  recover: Array<{ key: RecoveryKey, value: string, count: number }>
  page: number
  pages: number
}

/**
 * One page of search results with facets (spec §7.1). On the live site the
 * search runs in the API's database over the whole catalogue. If the API can't
 * be reached, or in local development with sample listings, it falls back to
 * searching the listings the page already has.
 */
export async function searchCatalogue (query: SearchQuery, page: number, local: () => Promise<Listing[]>): Promise<CataloguePage> {
  const at = Math.max(1, Math.floor(page) || 1)
  const shape = (results: Listing[], total: number, facets: Record<FacetKey, FacetCount[]>, recover: CataloguePage['recover']): CataloguePage =>
    ({ results, total, facets, recover, page: at, pages: Math.max(1, Math.ceil(total / SEARCH_PAGE_SIZE)) })
  if (env.useOverlay) {
    try {
      const params = queryToParams(query)
      params.set('limit', String(SEARCH_PAGE_SIZE)); params.set('offset', String((at - 1) * SEARCH_PAGE_SIZE)); params.set('recover', '1')
      if ((query.followingKeys ?? []).length > 0) params.set('following', (query.followingKeys as string[]).slice(0, 500).join('.'))
      const res = await fetch(`${env.apiUrl}/search?${params.toString()}`, { next: { revalidate: 10 }, signal: AbortSignal.timeout(4000) })
      if (res.ok) {
        const body = await res.json() as { results: Listing[], total: number, facets: Record<FacetKey, FacetCount[]>, recover?: CataloguePage['recover'] }
        const mine = await locallyHidden()
        const kept = body.results.filter((l) => !mine.has(l.id))
        return shape(await withHandles(kept), body.total - (body.results.length - kept.length), body.facets, body.recover ?? [])
      }
    } catch { /* fall through to the listings in hand */ }
  }
  const listings = await local()
  const { results, total, facets } = searchListings(listings, query)
  return shape(results.slice((at - 1) * SEARCH_PAGE_SIZE, at * SEARCH_PAGE_SIZE), total, facets, total === 0 ? recoveryOptions(listings, query) : [])
}
