import type { SiteTheme } from './site-theme'

/** An independent marketplace's own pages and settings (spec §13.22). Shared by the server store and the admin. */
export interface SitePage {
  /** The page's address: /terms, /privacy and /legal for those three, /p/<slug> for any other. */
  slug: string
  title: string
  /** Markdown (lib/markdown.ts). */
  body: string
  /** Shown in the footer of the legal pages. */
  footer: boolean
  updatedAt: string
}

export interface SiteData {
  pages: SitePage[]
  /** Listings this site chooses not to show, on top of everything BSV Zone removes. */
  hidden: string[]
  /** The site's look: logo, colours, fonts and more (lib/site-theme.ts). */
  theme?: SiteTheme
}

/** Pages that take over the site's own Terms, Privacy and Legal contacts addresses. */
export const STANDARD_PAGES: Array<{ slug: string, title: string, hint: string }> = [
  { slug: 'terms', title: 'Terms of use', hint: 'The rules for using your marketplace.' },
  { slug: 'privacy', title: 'Privacy policy', hint: 'What your site collects and why.' },
  { slug: 'legal', title: 'Legal contacts and notices', hint: 'Who runs the site, how to reach you, and how to send a legal notice.' }
]

export const MAX_PAGE_BODY = 100_000
export const MAX_HIDDEN = 10_000

export const pagePath = (slug: string): string => STANDARD_PAGES.some((p) => p.slug === slug) ? `/${slug}` : `/p/${slug}`

/** A problem with a page as submitted, or undefined. */
export function pageProblem (p: Partial<SitePage>): string | undefined {
  if (typeof p.slug !== 'string' || !/^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/.test(p.slug)) return 'The address must be 1 to 40 lower-case letters, digits or hyphens'
  if (typeof p.title !== 'string' || p.title.trim().length < 1 || p.title.length > 120) return 'Give the page a title of up to 120 characters'
  if (typeof p.body !== 'string' || p.body.length > MAX_PAGE_BODY) return `The page can be up to ${MAX_PAGE_BODY.toLocaleString('en-US')} characters`
  if (typeof p.footer !== 'boolean') return 'Say whether the page shows in the footer'
  return undefined
}

/** The exact text an admin's wallet signs for one change: who, what, when, and a digest of the body. */
export function adminMessage (method: string, path: string, at: string, bodyDigest: string): string {
  return `Site admin\n${method.toUpperCase()} ${path}\n${at}\n${bodyDigest}`
}
export const ADMIN_PROTOCOL: [2, string] = [2, 'marketplace site admin']
