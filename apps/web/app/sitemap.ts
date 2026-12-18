import type { MetadataRoute } from 'next'
import { listSeries } from '@/lib/series'
import { CATEGORIES, type ContentKind, type Listing, type PresaleView } from '@bsvzone/shared'
import { coverSrc } from '@/lib/cover'
import { env } from '@/lib/env'
import { getListings } from '@/lib/listings'
import { sampleListings } from '@/lib/sample-data'
import { SECTIONS, sectionHref } from '@/lib/sections'
import { absolute, indexable, listingPath } from '@/lib/site'

/** Rebuilt at most hourly; new listings show up in search engines on their next crawl. */
export const revalidate = 3600

const KINDS: ContentKind[] = ['video', 'audio', 'ebook', 'file']
const PER_KIND = 10_000

async function presales (): Promise<PresaleView[]> {
  try {
    const res = await fetch(`${env.apiUrl}/presales`, { next: { revalidate: 3600 }, signal: AbortSignal.timeout(5000) })
    return res.ok ? (await res.json() as PresaleView[]) : []
  } catch { return [] }
}

/**
 * sitemap.xml (spec §13.10): the public pages search engines should know about.
 * Every listing (taken-down ones are already left out by the overlay and API),
 * creators, open pre-sales, sections and their categories. Off the live site
 * it's empty, matching robots.txt.
 */
export default async function sitemap (): Promise<MetadataRoute.Sitemap> {
  if (!indexable()) return []
  const now = new Date()
  const [byKind, open] = await Promise.all([
    Promise.all(KINDS.map(async (kind) => await getListings({ kind, limit: PER_KIND }).catch(() => [] as Listing[]))),
    presales()
  ])
  // Built-in demo listings (shown when the overlay is off) are never real pages to index.
  const demo = new Set(sampleListings.map((l) => l.id))
  const listings = [...new Map(byKind.flat().filter((l) => !demo.has(l.id)).map((l) => [l.id, l])).values()]

  const pages: MetadataRoute.Sitemap = [
    { url: absolute('/'), lastModified: now, changeFrequency: 'daily', priority: 1 },
    { url: absolute('/presales'), lastModified: now, changeFrequency: 'daily', priority: 0.6 },
    { url: absolute('/verify'), changeFrequency: 'yearly', priority: 0.3 },
    { url: absolute('/terms'), changeFrequency: 'yearly', priority: 0.2 },
    { url: absolute('/privacy'), changeFrequency: 'yearly', priority: 0.2 },
    { url: absolute('/support'), changeFrequency: 'yearly', priority: 0.3 },
    { url: absolute('/start'), changeFrequency: 'monthly', priority: 0.5 },
    { url: absolute('/guide'), changeFrequency: 'monthly', priority: 0.5 }
  ]
  for (const s of SECTIONS) {
    pages.push({ url: absolute(sectionHref(s.kind)), lastModified: now, changeFrequency: 'daily', priority: 0.9 })
    for (const c of CATEGORIES[s.kind]) pages.push({ url: absolute(sectionHref(s.kind, c)), changeFrequency: 'daily', priority: 0.7 })
  }

  for (const x of await listSeries()) pages.push({ url: absolute(`/series/${x.id}`), lastModified: new Date(x.updatedAt), changeFrequency: 'weekly', priority: 0.6 })

  for (const l of listings) {
    const cover = coverSrc(l)
    pages.push({
      url: absolute(listingPath(l)),
      ...(l.createdAt != null ? { lastModified: new Date(l.createdAt) } : {}),
      changeFrequency: 'weekly',
      priority: 0.8,
      ...(cover != null ? { images: [cover] } : {})
    })
  }

  // Creators with at least one live listing.
  const latest = new Map<string, string | undefined>()
  for (const l of listings) {
    const prev = latest.get(l.creatorKey)
    if (prev == null || (l.createdAt != null && l.createdAt > prev)) latest.set(l.creatorKey, l.createdAt)
  }
  for (const [key, at] of latest) pages.push({ url: absolute(`/creator/${key}`), ...(at != null ? { lastModified: new Date(at) } : {}), changeFrequency: 'weekly', priority: 0.6 })

  for (const p of open) {
    if (p.status !== 'open') continue
    pages.push({ url: absolute(`/presales/${encodeURIComponent(p.id)}`), lastModified: new Date(p.createdAt), changeFrequency: 'daily', priority: 0.6 })
  }
  return pages
}
