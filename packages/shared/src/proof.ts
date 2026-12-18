import type { Listing } from './types.js'

/**
 * Version history (spec §13.2): oldest first, ending with the newest version.
 * Follows `meta.replaces` back to the original, then forward to later versions.
 */
export function lineage (listings: Listing[], id: string): Listing[] {
  const byId = new Map(listings.map((l) => [l.id, l]))
  const start = byId.get(id)
  if (start == null) return []
  const chain: Listing[] = [start]
  const seen = new Set([start.id])
  let cur = start
  while (cur.meta.replaces != null && byId.has(cur.meta.replaces) && !seen.has(cur.meta.replaces)) {
    cur = byId.get(cur.meta.replaces) as Listing
    seen.add(cur.id)
    chain.unshift(cur)
  }
  // One pass to index successors, so lineage is linear in the number of listings.
  const next0 = new Map<string, Listing>()
  for (const l of listings) if (l.meta.replaces != null && !next0.has(l.meta.replaces)) next0.set(l.meta.replaces, l)
  cur = start
  for (;;) {
    const cand = next0.get(cur.id)
    const next = cand != null && !seen.has(cand.id) ? cand : undefined
    if (next == null) break
    seen.add(next.id)
    chain.push(next)
    cur = next
  }
  return chain
}

/** Listings whose content fingerprint matches (the same file can be listed more than once). */
export function findBySha256 (listings: Listing[], sha256: string): Listing[] {
  const h = sha256.trim().toLowerCase()
  if (!/^[0-9a-f]{64}$/.test(h)) return []
  return listings.filter((l) => l.sha256.toLowerCase() === h)
}

/** The TXID part of a listing ID ("txid.vout"), if it is one. */
export function listingTxid (id: string): string | undefined {
  const t = id.split('.')[0]
  return /^[0-9a-f]{64}$/i.test(t) ? t : undefined
}
