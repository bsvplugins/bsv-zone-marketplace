import type { MetadataRoute } from 'next'
import { indexable, siteUrl } from '@/lib/site'

/** Private and wallet-only pages: useless in search results, and some hold personal state. */
const PRIVATE = ['/vault', '/library', '/saved', '/publish', '/studio', '/moderation', '/admin', '/connect', '/wallet', '/presales/new', '/share-target', '/pwa-splash/', '/stream/', '/f/']

/** robots.txt: open on the live mainnet site, closed everywhere else so test builds and testnet content stay out of search. */
export default function robots (): MetadataRoute.Robots {
  const site = siteUrl()
  if (site == null || !indexable()) return { rules: [{ userAgent: '*', disallow: '/' }] }
  return {
    rules: [{ userAgent: '*', allow: '/', disallow: PRIVATE }],
    sitemap: new URL('/sitemap.xml', site).toString(),
    host: site.host
  }
}
