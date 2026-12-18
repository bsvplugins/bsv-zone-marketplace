/**
 * Independent marketplaces (spec §13.22). Anyone can run their own front end on
 * the shared BSV Zone catalogue under their own name. Each operator is
 * responsible for their own site. To sell paid listings they use BSV Zone's
 * key service, which needs them registered and approved; BSV Zone keeps its
 * 1% platform fee on every sale and the operator may add a fee of its own on
 * top of the price, so creators are paid the same wherever their work sells.
 */

/** Bump when the operator terms change; operators then accept again. */
export const OPERATOR_TERMS_VERSION = '2026-12-18'

/** The most an operator can add on top of a listing's price: 10%. */
export const MAX_OPERATOR_FEE_BPS = 1000

/** The points an operator accepts when they apply. Have a lawyer review the full operator terms before launch. */
export const OPERATOR_TERMS_POINTS = [
  'I run my marketplace under my own name and brand. I will not call it BSV Zone or suggest that BSV Zone runs it.',
  'I am responsible for my own site: what it shows, its terms and privacy policy, its legal contacts, and the laws where it operates.',
  'I will follow the BSV Zone moderation feed and hide every listing it removes for child safety, terrorism, intimate images shared without consent, illegal content or malware, within 24 hours.',
  'I will act on notices and reports sent to my own site, and pass reports about content on the shared catalogue to BSV Zone at /report.',
  'BSV Zone keeps its 1% platform fee on every sale through its key service. Any fee I add is paid by the buyer on top of the price and is shown before they pay.',
  'BSV Zone may refuse, suspend or end my use of its key service at any time, for example if my site breaks these terms.'
] as const

export type OperatorStatus = 'pending' | 'approved' | 'suspended'

export interface Operator {
  /** Short public name for the operator, used in purchase intents: lower-case letters, digits and hyphens. */
  id: string
  /** The wallet that runs the marketplace and receives its fee. */
  identityKey: string
  name: string
  /** The site's origin, e.g. https://example.com. Browsers on this origin may call the BSV Zone API. */
  origin: string
  /** Where BSV Zone and the public can reach the operator about their site. */
  contactEmail: string
  /** The operator's own fee, in basis points, added on top of the listing price. */
  feeBps: number
  termsVersion: string
  status: OperatorStatus
  /** The owner's note, e.g. why an operator was suspended. Shown to the operator. */
  note?: string
  createdAt: string
  updatedAt: string
}

/** What the public sees about an approved operator. */
export type PublicOperator = Pick<Operator, 'id' | 'name' | 'origin' | 'feeBps'>

export interface OperatorApplication { id: string, name: string, origin: string, contactEmail: string, feeBps: number, termsVersion: string }

/** The site's origin from a URL as typed, or undefined if it isn't a plain https origin. */
export function normaliseOrigin (v: unknown): string | undefined {
  if (typeof v !== 'string') return undefined
  let u: URL
  try { u = new URL(v.trim()) } catch { return undefined }
  if (u.protocol !== 'https:' || u.username !== '' || u.password !== '') return undefined
  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(u.hostname)) return undefined
  return u.origin
}

/** Check an application. Returns an error message, or undefined if it is fine. */
export function operatorApplicationProblem (a: Partial<OperatorApplication>, reservedOrigins: string[] = []): string | undefined {
  if (typeof a.id !== 'string' || !/^[a-z0-9](?:[a-z0-9-]{1,30}[a-z0-9])$/.test(a.id)) return 'Choose a short name of 3 to 32 lower-case letters, digits or hyphens'
  if (/bsv-?zone/.test(a.id)) return 'Use a name of your own. BSV Zone is not yours to use.'
  const name = typeof a.name === 'string' ? a.name.trim() : ''
  if (name.length < 2 || name.length > 60) return 'Give your marketplace a name of 2 to 60 characters'
  if (/bsv\s*-?\s*zone/i.test(name)) return 'Use a name of your own. BSV Zone is not yours to use.'
  const origin = normaliseOrigin(a.origin)
  if (origin == null) return 'Give the https address of your site, for example https://example.com'
  if (reservedOrigins.includes(origin)) return 'That address belongs to BSV Zone'
  if (typeof a.contactEmail !== 'string' || !/^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,}$/i.test(a.contactEmail.trim())) return 'Give an email address people can reach you at'
  if (!Number.isInteger(a.feeBps) || (a.feeBps as number) < 0 || (a.feeBps as number) > MAX_OPERATOR_FEE_BPS) return `Your fee must be between 0% and ${MAX_OPERATOR_FEE_BPS / 100}%`
  if (a.termsVersion !== OPERATOR_TERMS_VERSION) return 'Accept the current operator terms'
  return undefined
}

/** The operator's fee for a price, rounded down. Zero when the operator charges nothing. */
export function operatorFeeSats (priceSats: number, feeBps: number): number {
  return Math.floor((priceSats * feeBps) / 10000)
}

/** The moderation feed (spec §13.22): everything another front end needs to hide what BSV Zone has removed. */
export const MODERATION_FEED_VERSION = 1
export const MODERATION_FEED_PROTOCOL: [2, string] = [2, 'bsvzone moderation feed']

export interface ModerationFeed {
  version: number
  generatedAt: string
  /** The BSV Zone API key that signed `signature`. */
  issuerKey: string
  /** Wallets whose takedown tokens count. Each token can be checked on chain against this list. */
  moderators: string[]
  /** Takedowns in force. Each is a moderator-signed token on chain (topic tm_bsvzone_takedown). */
  takedowns: Array<{ id: string, sha256: string, listingId: string, reason: string, note: string, issuerKey: string, keyID: string, createdAt: string }>
  /** Listings hidden while a child safety, terrorism or intimate-image report is reviewed. */
  held: string[]
  /** Members whose listings are hidden. */
  suspended: string[]
  /** Listings put back under a copyright counter-notice: copyright takedowns no longer apply to them. */
  restored: string[]
  /** Audience ratings set by moderators, by listing ID. */
  rated: Record<string, string>
  /** Reasons every operator must honour within 24 hours. */
  mandatory: string[]
}

/** The reasons an operator must act on. */
export const MANDATORY_TAKEDOWN_REASONS = ['child-safety', 'terrorism', 'intimate-image', 'illegal', 'malware']

/** The exact bytes signed: the feed without its signature, keys in a fixed order. */
export function moderationFeedMessage (feed: ModerationFeed): number[] {
  const ordered = {
    version: feed.version,
    generatedAt: feed.generatedAt,
    issuerKey: feed.issuerKey,
    moderators: feed.moderators,
    takedowns: feed.takedowns.map((t) => [t.id, t.sha256, t.listingId, t.reason, t.note, t.issuerKey, t.keyID, t.createdAt]),
    held: feed.held,
    suspended: feed.suspended,
    restored: feed.restored,
    rated: Object.entries(feed.rated).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0),
    mandatory: feed.mandatory
  }
  return [...new TextEncoder().encode(JSON.stringify(ordered))]
}
