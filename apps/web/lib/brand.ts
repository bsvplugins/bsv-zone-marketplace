import { env } from './env'

const pick = (v: string | undefined, fallback: string): string => { const t = (v ?? '').trim(); return t !== '' ? t : fallback }

/**
 * Who runs this copy of the site (spec §13.22). bsv.zone leaves these unset.
 * An independent marketplace sets its own name, tagline, contact and logo, and
 * nothing on its site then claims to be BSV Zone. Words about the shared
 * services it uses (the BSV Zone Terms for the catalogue, the 1% platform fee,
 * BSV Zone moderators, the overlay) still name BSV Zone, because they are BSV Zone's.
 */
export const brand = {
  /** True on an independent marketplace's copy of the site. */
  operator: true,
  name: pick(process.env.NEXT_PUBLIC_SITE_NAME, 'My Marketplace'),
  tagline: pick(process.env.NEXT_PUBLIC_SITE_TAGLINE, 'Watch, read, listen. Own it on-chain.'),
  supportEmail: pick(process.env.NEXT_PUBLIC_SUPPORT_EMAIL, 'support@example.com'),
  /** Logo image (path or https URL). Empty: BSV Zone's mark on bsv.zone, a lettered tile on an operator's site. */
  logoUrl: pick(process.env.NEXT_PUBLIC_LOGO_URL, ''),
  /** Where visitors can get this site's source code, as the AGPL asks of a modified copy run for the public. */
  sourceUrl: pick(process.env.NEXT_PUBLIC_SOURCE_URL, 'https://github.com/bsvplugins/bsv-zone-marketplace')
}

/** The site's own name, for everything that is about this site. */
export const SITE = brand.name
/** The shared catalogue, key service and moderation. Always BSV Zone. */
export const PLATFORM = 'BSV Zone'
