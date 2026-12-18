import type { Listing } from '@bsvzone/shared'
import { SATS_PER_BSV } from '@bsvzone/shared'
import { coverSrc } from './cover'
import { SITE_NAME, DEFAULT_DESCRIPTION, absolute, listingPath } from './site'

/**
 * schema.org structured data (spec §13.10), so search and answer engines can
 * read what a page is: the site and its search box on the home page, and each
 * listing as a video, audio, book or product with its creator and price.
 */
export function JsonLd ({ data }: { data: Record<string, unknown> }) {
  // A data block, not a script: "<" is escaped so listing text can never close the tag.
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }} />
}

export function siteJsonLd (): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'Organization', '@id': absolute('/#org'), name: SITE_NAME, url: absolute('/'), logo: absolute('/app-icons/pwa/icon-512.png') },
      {
        '@type': 'WebSite',
        '@id': absolute('/#site'),
        name: SITE_NAME,
        url: absolute('/'),
        description: DEFAULT_DESCRIPTION,
        publisher: { '@id': absolute('/#org') },
        potentialAction: { '@type': 'SearchAction', target: { '@type': 'EntryPoint', urlTemplate: `${absolute('/search')}?q={search_term_string}` }, 'query-input': 'required name=search_term_string' }
      }
    ]
  }
}

const TYPE = { video: 'VideoObject', audio: 'AudioObject', ebook: 'Book', file: 'DigitalDocument' } as const

const iso8601 = (sec: number): string => `PT${Math.floor(sec / 3600)}H${Math.floor((sec % 3600) / 60)}M${Math.floor(sec % 60)}S`

export function listingJsonLd (l: Listing, creatorName?: string): Record<string, unknown> {
  const url = absolute(listingPath(l))
  const cover = coverSrc(l)
  const name = creatorName ?? (l.creatorHandle != null ? `@${l.creatorHandle}` : undefined)
  const price = ((l.access.model === 'metered' || l.access.model === 'chapter') && l.access.metered != null ? l.access.priceSats * l.access.metered.segmentCount : l.access.priceSats) / SATS_PER_BSV
  return {
    '@context': 'https://schema.org',
    '@type': TYPE[l.kind] ?? 'CreativeWork',
    '@id': url,
    url,
    name: l.meta.title,
    ...(l.meta.description != null && l.meta.description !== '' ? { description: l.meta.description.slice(0, 500) } : {}),
    ...(cover != null ? { image: cover, thumbnailUrl: cover } : {}),
    ...(l.createdAt != null ? { datePublished: l.createdAt, uploadDate: l.createdAt } : {}),
    ...(l.meta.durationSec != null ? { duration: iso8601(l.meta.durationSec) } : {}),
    ...(l.meta.pages != null ? { numberOfPages: l.meta.pages } : {}),
    ...(l.meta.genre != null ? { genre: l.meta.genre } : {}),
    ...(l.meta.tags != null && l.meta.tags.length > 0 ? { keywords: l.meta.tags.join(', ') } : {}),
    encodingFormat: l.meta.mime,
    isAccessibleForFree: l.access.model === 'free',
    ...(name != null ? { creator: { '@type': 'Person', name, url: absolute(`/creator/${l.creatorKey}`) } } : {}),
    offers: { '@type': 'Offer', url, price: l.access.model === 'free' ? 0 : Number(price.toFixed(8)), priceCurrency: 'BSV', availability: 'https://schema.org/InStock' }
  }
}
