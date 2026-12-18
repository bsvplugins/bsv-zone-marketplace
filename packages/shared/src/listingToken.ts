import { LockingScript, ProtoWallet, PushDrop } from '@bsv/sdk'
import { MAX_CHAPTERS } from './epub.js'
import { decodeListingFields } from './listing.js'
import { MAX_CHUNK_BYTES, MIN_CHUNK_BYTES } from './chunked.js'
import { parseCoverPointer } from './cover.js'
import { checkPreviewClip } from './previewClip.js'
import { SHORTS_CATEGORY, shortsProblem } from './shorts.js'
import { AUDIENCES } from './audience.js'
import { isSubtitleLang } from './subtitles.js'
import { validatePayees, validateReferralBps } from './payout.js'
import { LISTING_PROTOCOL } from './protocol.js'
import type { ContentKind, ListingFields } from './types.js'

const KINDS: ContentKind[] = ['video', 'audio', 'ebook', 'file']
const ACCESS = ['free', 'buy', 'rent', 'metered', 'chapter']
const isKey = (k: string): boolean => /^0[23][0-9a-f]{64}$/i.test(k)

export type TokenCheck =
  | { ok: true, fields: ListingFields, lockingPublicKey: string }
  | { ok: false, reason: string }

/**
 * Check a BSV Zone listing token (spec §7.2). Used by the overlay topic manager
 * to decide admission, and by the web app to reject anything it is handed
 * that a creator did not sign.
 *
 * A valid token:
 *  - decodes as a BSV Zone listing (tag, version, 9 fields + keyID + signature)
 *  - is locked to the key that `creatorKey` derives for LISTING_PROTOCOL/keyID
 *    with counterparty 'anyone' (so anyone can recompute it, and only the
 *    creator can spend it)
 *  - carries the creator's signature over every data field
 *  - has sane listing values: kind, sha256, access model, price, payee split
 */
export async function checkListingToken (script: LockingScript | string): Promise<TokenCheck> {
  let decoded: { lockingPublicKey: { toString: () => string }, fields: number[][] }
  try {
    decoded = PushDrop.decode(typeof script === 'string' ? LockingScript.fromHex(script) : script)
  } catch {
    return { ok: false, reason: 'Not a PushDrop token' }
  }
  const { fields } = decoded
  let listing: ListingFields
  try {
    listing = decodeListingFields(fields)
  } catch (e) {
    return { ok: false, reason: (e as Error).message }
  }
  if (fields.length !== 11 || listing.keyID == null || listing.keyID === '') {
    return { ok: false, reason: 'Listing has no keyID or signature' }
  }

  const problem = checkValues(listing)
  if (problem != null) return { ok: false, reason: problem }

  const anyone = new ProtoWallet('anyone')
  const lockingPublicKey = decoded.lockingPublicKey.toString()
  const { publicKey: expected } = await anyone.getPublicKey({
    protocolID: LISTING_PROTOCOL,
    keyID: listing.keyID,
    counterparty: listing.creatorKey
  })
  if (expected !== lockingPublicKey) return { ok: false, reason: 'Token is not locked to the creator key' }

  const data = fields.slice(0, -1).flat()
  const signature = fields[fields.length - 1]
  try {
    const { valid } = await anyone.verifySignature({
      data,
      signature,
      protocolID: LISTING_PROTOCOL,
      keyID: listing.keyID,
      counterparty: listing.creatorKey
    })
    if (!valid) return { ok: false, reason: 'Bad creator signature' }
  } catch {
    return { ok: false, reason: 'Bad creator signature' }
  }
  return { ok: true, fields: listing, lockingPublicKey }
}

/** Upper bounds on creator-supplied listing metadata. */
export const META_LIMITS = { description: 5000, tags: 30, tagLength: 40 } as const

/** Why these listing fields are not acceptable, or undefined when they are. */
export function checkListingFields (l: ListingFields): string | undefined { return checkValues(l) }

function checkValues (l: ListingFields): string | undefined {
  if (!KINDS.includes(l.kind)) return `Unknown kind ${String(l.kind)}`
  if (!isKey(l.creatorKey)) return 'creatorKey is not an identity key'
  if (!/^[0-9a-f]{64}$/i.test(l.sha256)) return 'sha256 is not a 64-char hex hash'
  if (l.meta == null || typeof l.meta.title !== 'string' || l.meta.title.trim() === '') return 'Listing has no title'
  if (l.meta.title.length > 200) return 'Title is too long'
  // Bounded metadata keeps every search cheap and every index row small (security audit finding 9).
  if (l.meta.description != null && (typeof l.meta.description !== 'string' || l.meta.description.length > META_LIMITS.description)) return 'Description is too long'
  if (l.meta.tags != null && (!Array.isArray(l.meta.tags) || l.meta.tags.length > META_LIMITS.tags || l.meta.tags.some((t) => typeof t !== 'string' || t.length > META_LIMITS.tagLength))) return 'Too many tags, or a tag is too long'
  if (typeof l.meta.mime !== 'string' || !/^[a-z0-9.+-]+\/[a-z0-9.+-]+$/i.test(l.meta.mime) || l.meta.mime.length > 100) return 'Not a valid file type'
  for (const k of ['category', 'genre', 'contents', 'version', 'replaces', 'presaleId', 'cover'] as const) {
    const v = l.meta[k]
    if (v != null && (typeof v !== 'string' || v.length > 300)) return `${k} is too long`
  }
  if (l.meta.cover != null && parseCoverPointer(l.meta.cover) == null) return 'Cover must be an on-chain image pointer (txid.vout)'
  if (l.meta.audience != null && !AUDIENCES.includes(l.meta.audience)) return 'Unknown audience rating'
  if (l.meta.policy != null && (typeof l.meta.policy !== 'string' || l.meta.policy.length > 20)) return 'policy is too long'
  if (l.meta.audience === 'mature' && l.meta.preview != null) return '18+ listings cannot carry a free preview'
  for (const side of [l.meta.width, l.meta.height]) {
    if (side != null && (!Number.isSafeInteger(side) || side < 1 || side > 16384)) return 'A video size must be a whole number of pixels'
  }
  if ((l.meta.width == null) !== (l.meta.height == null)) return 'A video size needs both a width and a height'
  if (l.meta.category === SHORTS_CATEGORY && l.kind === 'video') {
    const bad = shortsProblem(l.meta.width, l.meta.height, l.meta.durationSec)
    if (bad != null) return bad
  }
  if (l.meta.preview != null) {
    if (l.kind !== 'audio') return 'Preview clips are for audio listings'
    const bad = checkPreviewClip(l.meta.preview)
    if (bad != null) return bad
  }
  if (l.meta.chunkHashes != null && (typeof l.meta.chunkHashes !== 'string' || parseCoverPointer(l.meta.chunkHashes) == null)) return 'Part hashes must be an on-chain pointer (txid.vout)'
  if (l.meta.chunkHashes != null && (l.encrypted || l.storage?.mode !== 'uhrp')) return 'Part hashes are for free files on UHRP'
  if (l.meta.subtitles != null && (typeof l.meta.subtitles !== 'string' || parseCoverPointer(l.meta.subtitles) == null)) return 'Subtitles must be an on-chain pointer (txid.vout)'
  if (l.meta.subtitlesLang != null && !isSubtitleLang(l.meta.subtitlesLang)) return 'Subtitle language must be a language tag such as en'
  const a = l.access
  if (a == null || !ACCESS.includes(a.model)) return 'Unknown access model'
  if (!Number.isInteger(a.priceSats) || a.priceSats < 0) return 'Price must be whole satoshis'
  if (a.model !== 'free' && a.priceSats < 1 && a.model !== 'metered') return 'Paid listings need a price'
  if (a.model !== 'free') {
    const bad = validatePayees(a.payees ?? [])
    if (bad != null) return bad
  }
  if (a.model === 'chapter') {
    // Pay per chapter (spec §13.20): an ebook stored as a free contents list plus one part per chapter.
    const t = a.metered
    if (l.kind !== 'ebook') return 'Pay per chapter is for ebooks'
    if (a.priceSats < 1) return 'Paid listings need a price'
    if (t == null || !Number.isInteger(t.segmentCount) || t.segmentCount < 2 || t.segmentCount > MAX_CHAPTERS + 1 || !Number.isInteger(t.freeSegments) || t.freeSegments < 1 || t.freeSegments > t.segmentCount) return 'Pay per chapter needs a chapter list'
    if (l.storage?.mode !== 'segments' || l.storage.segments.length !== t.segmentCount) return 'Pay per chapter needs one stored part per chapter'
  }
  const badReferral = validateReferralBps(a.referralBps)
  if (badReferral != null) return badReferral
  if (a.model !== 'free' && !l.encrypted) return 'Paid content must be encrypted'
  if (l.storage == null) return 'Listing has no storage pointer'
  if ((l.storage.mode === 'uhrp' || l.storage.mode === 'outputs') && l.storage.chunkSize != null) {
    const c = l.storage.chunkSize
    if (!Number.isInteger(c) || c < MIN_CHUNK_BYTES || c > MAX_CHUNK_BYTES) return 'Chunk size out of range'
    if (!l.encrypted) return 'Only encrypted files are chunk-sealed'
  }
  return undefined
}
