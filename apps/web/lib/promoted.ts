import type { ContentKind, Listing } from '@bsvzone/shared'
import { env } from './env'

/** Listings promoted right now in a section (spec §13.13). Never fails a page: no promotions is a normal answer. */
export async function getPromoted (kind: ContentKind): Promise<Listing[]> {
  try {
    const res = await fetch(`${env.apiUrl}/promotions/active?kind=${kind}`, { next: { revalidate: 30 } })
    return res.ok ? (await res.json()) as Listing[] : []
  } catch { return [] }
}
