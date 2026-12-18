import { parseCoverPointer, type Listing } from '@bsvzone/shared'
import { env } from './env'

/** Where a listing's on-chain cover image is served, or undefined if it has none (spec §4.5). */
export function coverSrc (listing: Pick<Listing, 'meta'>): string | undefined {
  const p = parseCoverPointer(listing.meta.cover)
  return p == null ? undefined : `${env.apiUrl}/covers/${p.txid}/${p.vout}`
}
