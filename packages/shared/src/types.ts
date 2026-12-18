import type { PreviewClip } from './previewClip.js'
export type ContentKind = 'video' | 'audio' | 'ebook' | 'file'

export type AccessModel = 'free' | 'ppv' | 'buy' | 'rent' | 'chapter' | 'metered'

export type StorageMode = 'outputs' | 'uhrp'

export interface ListingMeta {
  title: string
  description?: string
  tags?: string[]
  mime: string
  /** Size of the original (plaintext) file in bytes. */
  size: number
  durationSec?: number
  /** Who it is for (spec §11.3). Listings from before ratings have none and count as general. */
  audience?: 'kids' | 'general' | 'mature'
  /** The Child Safety Policy version the creator agreed to when publishing. */
  policy?: string
  /** A video's own picture size in pixels (spec §6.4): a vertical one gets an upright player, and Shorts must be vertical. */
  width?: number
  height?: number
  pages?: number
  /** One of CATEGORIES[kind] (spec §7.1). */
  category?: string
  /** One of GENRES[kind][category]: genre, topic or type within the category (spec §7.1). */
  genre?: string
  /** What a file or pack contains, e.g. "12 presets · XMP". */
  contents?: string
  /** Software only: supported platforms and version. */
  platforms?: string[]
  version?: string
  /** Listing ID of the version this one replaces (spec §13.2). */
  replaces?: string
  /** Pre-sale this listing fulfils (spec §13.7); publishing it lets the creator release the pledges. */
  presaleId?: string
  /** On-chain cover image as `<txid>.<vout>` (spec §4.5). */
  cover?: string
  /** On-chain WebVTT subtitles as `<txid>.<vout>` (spec §13.15), and their language tag. Public, like the cover. */
  subtitles?: string
  /** On-chain list of part hashes for a free file on UHRP, as `<txid>.<vout>` (spec §6.1): lets it stream with every part checked. */
  chunkHashes?: string
  /** A free on-chain preview clip of a paid track (spec §6.2). */
  preview?: PreviewClip
  subtitlesLang?: string
}

export interface OutputPointer {
  txid: string
  vout: number
}

export type SegmentPointer =
  /** `chunkSize` set: the blob is chunk-sealed (spec §6.1) so players can stream it; absent: one sealed message. */
  | { mode: 'uhrp'; url: string; chunkSize?: number }
  /** On-chain data outputs, in order. `chunkSize` set: the bytes are chunk-sealed (spec §6.1), as on UHRP. */
  | { mode: 'outputs'; chunks: OutputPointer[]; chunkSize?: number }

export type StoragePointer =
  | SegmentPointer
  /** Pay as you go (spec §13.4): the file split into segments, each encrypted with its own key. */
  | { mode: 'segments'; segments: SegmentPointer[] }

/**
 * Someone who receives a share of each sale. Shares are basis points of the
 * creators' portion (the price minus the platform fee) and must total 10000.
 */
export interface Payee {
  /** Wallet identity key (66-char hex). Payouts go to fresh addresses derived from it. */
  identityKey: string
  /** Share in basis points: 10000 = 100%. */
  bps: number
  /** Optional display label, e.g. "Director" or "@saltwaterfilms". */
  label?: string
}

export interface ListingAccess {
  model: AccessModel
  /** Price in satoshis (0 for free). This is what the buyer pays. */
  priceSats: number
  /** For ppv / rent: how long a released key stays valid. */
  rentSeconds?: number
  /** Who gets paid. Defaults to the creator at 100%. */
  payees: Payee[]
  /** Free preview: seconds for media, pages for ebooks. */
  preview?: { seconds?: number; pages?: number }
  /** Pay as you go (model 'metered'): priceSats is the price of one segment. */
  metered?: MeteredTerms
  /** Licence resale (spec §13.5). */
  resale?: ResaleTerms
  /**
   * Referral reward (spec §13.12), in basis points of the price, paid in the sale
   * transaction to whoever's share link brought the buyer. Comes out of the
   * payees' portion; the platform fee is unchanged. Missing or 0 = no referrals.
   */
  referralBps?: number
}

export interface MeteredTerms {
  /** Length of one segment in seconds (media). */
  segmentSeconds: number
  segmentCount: number
  /** Leading segments that are free and unencrypted. */
  freeSegments: number
  /** Segments bought per payment, to keep wallet prompts rare. */
  batchSegments: number
}

export interface ResaleTerms {
  allowed: boolean
  /** Royalty to the original payees on every resale, in basis points of the resale price. */
  royaltyBps: number
  /**
   * How many times one licence may be given away, set by the creator
   * (spec §13.5). Gifts pay no royalty, so this caps sales disguised as gifts.
   * 0 = no gifts. Missing = DEFAULT_GIFTS_PER_LICENCE.
   */
  giftsPerLicence?: number
}

/** The fields carried by a BSV Zone listing token (spec §4.3). */
export interface ListingFields {
  kind: ContentKind
  meta: ListingMeta
  storage: StoragePointer
  sha256: string
  access: ListingAccess
  encrypted: boolean
  /** Creator's wallet identity key (66-char hex). */
  creatorKey: string
  /**
   * BRC-42 key ID the token is locked and signed under (counterparty 'anyone'),
   * so anyone can check the token really belongs to creatorKey (spec §7).
   */
  keyID?: string
}

/** A listing as the app uses it: token fields plus where the token lives. */
export interface Listing extends ListingFields {
  /** `${txid}.${vout}` of the listing token. */
  id: string
  creatorHandle?: string
  createdAt?: string
  /** Set when the creator took the listing off sale by spending its token. Hidden from browsing and closed to new buyers; people who already bought keep their access. */
  removedAt?: string
  /** When BSV Zone deleted its own copies of this listing's file, cover and preview (spec §11.4). Set by the API. */
  purgedAt?: string
  /** Hidden while moderators review a child safety report (spec §11.3). Set by the website, never stored. */
  held?: boolean
  /** A moderator's audience rating, set by the API; it wins over the creator's own (spec §11.3). */
  rated?: 'kids' | 'general' | 'mature'
  /** Verified purchases, from the API's sales ledger (spec §13.3). */
  sales?: number
  /** Verified purchases in the last 7 days ("Trending"). */
  trend?: number
  /** Open resale offers for this listing (spec §13.5). */
  offers?: number
  /** Ratings from verified buyers (spec §13.14): average of 1–5 stars and how many rated. */
  rating?: RatingSummary
}

export interface RatingSummary { average: number, count: number }

/** Sales, trend, offers and ratings per listing ID, for clients that read listings from the overlay (GET /listings/stats). */
export interface ListingStats {
  sales: Record<string, number>
  trend: Record<string, number>
  offers: Record<string, number>
  ratings: Record<string, RatingSummary>
}

export interface ReceiptFields {
  listingId: string
  paymentTxid: string
  model: AccessModel
  /** Unix seconds; 0 = never expires. */
  expiresAt: number
}

/** One output a buyer must create for a purchase (spec §5). */
export interface PayoutOutput {
  role: 'platform' | 'payee' | 'seller' | 'referrer' | 'operator'
  identityKey: string
  label?: string
  satoshis: number
  /** P2PKH locking script (hex) for the address derived for this sale. */
  lockingScript: string
  address: string
  /** BRC-29 remittance the recipient uses to claim it with internalizeAction. */
  derivationPrefix: string
  derivationSuffix: string
}

/** A buyer's pending purchase, created before payment and bound to their identity. */
export interface PurchaseIntent {
  id: string
  listingId: string
  buyerKey: string
  priceSats: number
  outputs: PayoutOutput[]
  /** Unix seconds. */
  expiresAt: number
  status: 'open' | 'paid' | 'expired'
  /** Pay as you go: the segment range this intent buys. */
  segments?: { from: number; count: number }
  /** Series bundle this intent pays for (spec §13.16): one payment, a licence for every listing in it. */
  bundle?: { seriesId: string, listingIds: string[], rows: BundleRow[] }
  /** Membership this intent pays for (spec §13.19): 30 days of everything the creator publishes on their own. */
  membership?: { creatorKey: string }
  /** Discount code applied to this purchase (spec §13.18); `priceSats` is already the reduced price. */
  discount?: { code: string, creatorKey: string, percentOff: number }
  /** Verification review this intent pays for (spec §13.17), with what the applicant said about themselves. */
  verification?: { note: string }
  /** Promotion this intent pays for (spec §13.13): the listing is featured for this many days. */
  promotion?: { days: number }
  /** Licence resale or transfer this intent pays for (spec §13.5). */
  licenceTransfer?: { licenceId: string; sellerKey: string; offerId: string }
  /** The independent marketplace this sale came through (spec §13.22), and its fee on top of `priceSats`. */
  operator?: { id: string, feeSats: number }
}

export interface VerifyPurchaseRequest {
  intentId: string
  txid: string
  /** Atomic BEEF of the payment (base64), so payees can claim their outputs. */
  beef?: string
}

export interface VerifyPurchaseResponse {
  status: 'released' | 'pending-confirmation' | 'rejected'
  reason?: string
  /** Content key encrypted to the buyer (BRC-2), base64. */
  keyCiphertext?: string
  /** API identity key: the counterparty the buyer uses to decrypt. */
  apiIdentityKey?: string
  expiresAt?: number
  /** Pay as you go: which segments the released keys are for (keyCiphertext holds 32 bytes per segment). */
  segments?: { from: number; count: number }
  /** Set when the purchase created or transferred a licence. */
  licenceId?: string
}

/** A sale output waiting for its recipient to claim it into their wallet. */
export interface EarningsItem {
  paymentTxid: string
  listingId: string
  outputIndex: number
  satoshis: number
  role: 'platform' | 'payee' | 'seller' | 'referrer' | 'operator'
  /** Atomic BEEF of the payment transaction, base64. */
  beef: string
  derivationPrefix: string
  derivationSuffix: string
  senderIdentityKey: string
}

export type FiatCode = 'USD' | 'EUR' | 'GBP' | 'JPY' | 'AUD'

/** Value of 1 BSV in each fiat currency. */
export interface Rates {
  bsv: Record<FiatCode, number>
  updatedAt: string
  source: string
}

/** What a promoted slot costs and how many there are (spec §13.13). Set by the platform owner in Admin. */
export interface PromotionSettings {
  /** Off = no new promotions are sold; running ones finish. */
  enabled: boolean
  /** Price of one day in one slot, in satoshis. */
  pricePerDaySats: number
  /** Promoted slots in each section (videos, music, ebooks, files). */
  slotsPerSection: number
  /** Longest run one payment can buy. */
  maxDays: number
}

/** A paid promotion of a listing (spec §13.13). Its id is the payment txid. */
export interface Promotion {
  id: string
  listingId: string
  kind: ContentKind
  buyerKey: string
  days: number
  paidSats: number
  /** ISO times. A promotion bought while its section is full starts when a slot frees. */
  startsAt: string
  endsAt: string
  createdAt: string
}

/** Public view of promotion pricing and how many slots are free right now. */
export interface PromotionOffer extends PromotionSettings {
  free: Record<ContentKind, number>
}

/** A creator's ordered collection of their own listings (spec §13.16): episodes, an album, a course. */
export interface Series {
  /** URL-safe id, e.g. `reef-diaries-4k2x9a`. */
  id: string
  creatorKey: string
  title: string
  description?: string
  /** In the creator's order. */
  listingIds: string[]
  /** One price for everything in the series, less than buying each. Only for series of Buy-to-own listings. */
  bundlePriceSats?: number
  createdAt: string
  updatedAt: string
}

/** Who gets what from one listing's part of a bundle sale: the sales-ledger rows. */
export interface BundleRow { listingId: string, identityKey: string, role: 'platform' | 'payee' | 'referrer' | 'operator', satoshis: number }

/** A series with its listings resolved, as the series page shows it. */
export interface SeriesView extends Series {
  creatorHandle?: string
  listings: Listing[]
  /** What the listings cost bought one by one (paid listings only). */
  separateSats: number
  /** True when the bundle can be bought right now. */
  bundleOnSale: boolean
}

/** What a verification review costs (spec §13.17). Set by the platform owner in Admin. */
export interface VerificationSettings { enabled: boolean, feeSats: number }

/** A member's paid request to be verified (spec §13.17). Its id is the payment txid. */
export interface VerificationRequest {
  id: string
  identityKey: string
  paidSats: number
  /** Who they are and where else they can be found, in their words. */
  note: string
  status: 'pending' | 'approved' | 'declined'
  createdAt: string
  decidedAt?: string
  decidedBy?: string
  /** Shown to the applicant when declined. */
  reason?: string
}

/** A creator's discount code (spec §13.18). Codes belong to their creator: two creators can both have SUMMER. */
export interface DiscountCode {
  /** Upper-case letters, digits and hyphens, 3 to 24 characters. */
  code: string
  creatorKey: string
  /** Only for this listing; missing = any of the creator's paid listings. */
  listingId?: string
  /** 1 to 90. */
  percentOff: number
  /** ISO time after which the code stops working. */
  expiresAt?: string
  /** Most purchases the code can be used for. */
  maxUses?: number
  uses: number
  createdAt: string
}

/** How long one membership payment lasts. */
export const MEMBERSHIP_DAYS = 30

/** A creator's membership offer (spec §13.19). */
export interface MembershipPlan { enabled: boolean, priceSats: number }

/** One paid membership period (spec §13.19). Its id is the payment txid. Renewing early adds a period after the current one. */
export interface Membership {
  id: string
  creatorKey: string
  memberKey: string
  paidSats: number
  startsAt: string
  endsAt: string
  createdAt: string
}

/** Whether a listing is included in its creator's membership: sold for a set price by the creator alone. */
export function inMembership (l: Pick<Listing, 'creatorKey' | 'access' | 'encrypted'>): boolean {
  return l.access.priceSats > 0 && l.access.model !== 'metered' && l.access.payees.length === 1 && l.access.payees[0].identityKey === l.creatorKey
}
