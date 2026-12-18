import type { Metadata } from 'next'
import type { Listing } from '@bsvzone/shared'
import { KIND_LABELS, isMature } from '@bsvzone/shared'
import { coverSrc } from './cover'
import { env } from './env'
import { SITE } from './brand'

export const SITE_NAME = SITE
export const DEFAULT_DESCRIPTION = 'Videos, music, ebooks and files on Bitcoin SV. Publish, sell and share, and pay creators directly in satoshis.'

/**
 * The live site's origin (https://bsv.zone in production), or undefined on
 * local and test builds. Search engines are only invited in when it's set.
 */
export function siteUrl (): URL | undefined {
  const host = env.originator
  if (host === '' || host.startsWith('localhost') || host.startsWith('127.') || host.endsWith('.invalid') || host.endsWith('.example.com')) return undefined
  try { return new URL(`https://${host}`) } catch { return undefined }
}

/**
 * Whether search engines should index this deployment: only the live site on
 * mainnet. Testnet content is test content, and would vanish at launch.
 * NEXT_PUBLIC_ALLOW_INDEXING overrides it: 1 opens a public testnet you do want
 * indexed; 0 keeps a mainnet site closed, for a private trial before launch.
 */
export const indexable = (): boolean => {
  if (siteUrl() == null) return false
  const set = process.env.NEXT_PUBLIC_ALLOW_INDEXING
  if (set === '0') return false
  return env.network === 'mainnet' || set === '1'
}

/** Absolute URL on the live site (falls back to a relative path off it). */
export const absolute = (path: string): string => { const base = siteUrl(); return base == null ? path : new URL(path, base).toString() }

/** Where a listing's page lives: ebooks open in the reader page, everything else in the player. */
export const listingPath = (l: Pick<Listing, 'id' | 'kind'>): string => `${l.kind === 'ebook' ? '/book' : '/watch'}/${encodeURIComponent(l.id)}`

const clip = (s: string, n: number): string => {
  const t = s.replace(/\s+/g, ' ').trim()
  return t.length <= n ? t : `${t.slice(0, n - 1).replace(/\s+\S*$/, '')}…`
}

const ACCESS_LINE: Record<string, string> = {
  free: 'Free to watch',
  ppv: 'Pay per view',
  buy: 'Buy to own',
  rent: 'Rent',
  metered: 'Pay as you go'
}

/** Title, description, canonical URL and share card for a listing page. */
export function listingMetadata (l: Listing, creatorName?: string): Metadata {
  const kind = KIND_LABELS[l.kind] ?? 'File'
  const by = creatorName != null ? ` by ${creatorName}` : ''
  const description = clip(l.meta.description != null && l.meta.description.trim() !== ''
    ? l.meta.description
    : `${kind}${by} on ${SITE_NAME}. ${ACCESS_LINE[l.access.model] ?? ''}${l.access.model === 'free' ? '' : ' in BSV'}, paid directly to the creator on Bitcoin SV.`, 160)
  const cover = coverSrc(l)
  const images = cover != null ? [{ url: cover, alt: l.meta.title }] : undefined
  const path = listingPath(l)
  return {
    title: l.meta.title,
    description,
    alternates: { canonical: path },
    // 18+ listings stay out of search engines (spec §11.3).
    ...(isMature(l) || l.held === true ? { robots: { index: false, follow: false } } : {}),
    keywords: [...(l.meta.tags ?? []), l.meta.category, l.meta.genre, kind].filter((k): k is string => k != null && k !== ''),
    openGraph: {
      type: l.kind === 'video' ? 'video.other' : l.kind === 'audio' ? 'music.song' : l.kind === 'ebook' ? 'book' : 'website',
      url: path,
      title: l.meta.title,
      description,
      siteName: SITE_NAME,
      ...(images != null ? { images } : {})
    },
    twitter: { card: cover != null ? 'summary_large_image' : 'summary_large_image', title: l.meta.title, description, ...(cover != null ? { images: [cover] } : {}) }
  }
}

/** Metadata for a page that should never be indexed (wallet-only, private or utility pages). */
export const privatePage = (title: string): Metadata => ({ title, robots: { index: false, follow: false } })
