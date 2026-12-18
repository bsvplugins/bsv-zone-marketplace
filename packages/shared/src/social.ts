import { LockingScript, ProtoWallet, PushDrop, Utils, type Transaction, type WalletProtocol } from '@bsv/sdk'
import { derivePayoutOutput } from './payout.js'
import { COMMENT_MAX_CHARS, SOCIAL_FEES, TIP_NOTE_MAX_CHARS, socialSplit, type SocialType } from './socialTerms.js'

/**
 * On-chain social (spec §13.6, milestone M15).
 *
 * A comment, like or follow is a PushDrop token signed by its author, in a
 * transaction that also pays the recipient (the listing's creator, or the
 * person followed) at least SOCIAL_FEES[type] satoshis. Spam costs money,
 * creators earn from engagement, and the graph is open data on the overlay.
 *
 * Unlike / unfollow / delete = the author spends their token.
 */
export const SOCIAL_TAG = 'bsvzone-social'
export const SOCIAL_VERSION = 1
export const SOCIAL_TOPIC = 'tm_bsvzone_social'
export const SOCIAL_LOOKUP_SERVICE = 'ls_bsvzone_social'
export const SOCIAL_BASKET = 'bsvzone-social'
export const SOCIAL_PROTOCOL: WalletProtocol = [2, 'bsvzone social']

/** Payout derivation prefix for social payments (separate from sales). */
export const SOCIAL_DERIVATION_PREFIX = Utils.toBase64(Utils.toArray('bsvzone-social', 'utf8'))

export interface SocialAction {
  type: SocialType
  /** Listing outpoint (`txid.vout`) for comment/like; identity key for follow. */
  target: string
  /** Comment text; '' for like/follow. */
  body: string
  /** Optional: the comment this one replies to (`txid.vout`). */
  replyTo?: string
  authorKey: string
  /** Who gets paid: the listing's creator, or the person followed. */
  recipientKey: string
  keyID: string
}

// Script pushes an empty field as OP_0, which PushDrop reads back as [0];
// so empty strings are written as [0] explicitly to keep signatures stable.
const enc = (s: string): number[] => s === '' ? [0] : Utils.toArray(s, 'utf8')
const dec = (b: number[]): string => b.length === 0 || (b.length === 1 && b[0] === 0) ? '' : Utils.toUTF8(b)
const isKey = (k: string): boolean => /^0[23][0-9a-f]{64}$/i.test(k)
const isOutpoint = (s: string): boolean => /^[0-9a-f]{64}\.\d{1,6}$/i.test(s)

/** [tag, version, type, target, body, replyTo, authorKey, recipientKey, keyID] (+ signature added by PushDrop). */
export function encodeSocialFields (a: SocialAction): number[][] {
  return [enc(SOCIAL_TAG), enc(String(SOCIAL_VERSION)), enc(a.type), enc(a.target), enc(a.body), enc(a.replyTo ?? ''), enc(a.authorKey), enc(a.recipientKey), enc(a.keyID)]
}

export function decodeSocialFields (fields: number[][]): SocialAction {
  if (fields.length !== 10) throw new Error('Not a BSV Zone social action: wrong field count')
  if (dec(fields[0]) !== SOCIAL_TAG) throw new Error('Not a BSV Zone social action')
  if (Number(dec(fields[1])) !== SOCIAL_VERSION) throw new Error('Unsupported social action version')
  const replyTo = dec(fields[5])
  return {
    type: dec(fields[2]) as SocialType,
    target: dec(fields[3]),
    body: dec(fields[4]),
    replyTo: replyTo === '' ? undefined : replyTo,
    authorKey: dec(fields[6]),
    recipientKey: dec(fields[7]),
    keyID: dec(fields[8])
  }
}

/** Where the social payment for an action goes: a BRC-29 address only the recipient can spend. */
export async function socialPaymentOutput (recipientKey: string, keyID: string): Promise<{ lockingScript: string, derivationPrefix: string, derivationSuffix: string }> {
  const derivationSuffix = Utils.toBase64(Utils.toArray(keyID, 'utf8'))
  const { lockingScript } = await derivePayoutOutput(recipientKey, derivationSuffix, SOCIAL_DERIVATION_PREFIX)
  return { lockingScript, derivationPrefix: SOCIAL_DERIVATION_PREFIX, derivationSuffix }
}

export function checkSocialValues (a: SocialAction): string | undefined {
  if (!(a.type in SOCIAL_FEES)) return 'Unknown social action'
  if (!isKey(a.authorKey) || !isKey(a.recipientKey)) return 'Bad identity key'
  if (a.keyID === '' || a.keyID.length > 100) return 'Bad keyID'
  if (a.type === 'follow') {
    if (!isKey(a.target) || a.target !== a.recipientKey) return 'A follow pays the person followed'
    if (a.target === a.authorKey) return 'You cannot follow yourself'
    if (a.body !== '') return 'Follows have no body'
  } else {
    if (!isOutpoint(a.target)) return 'Target must be a listing outpoint'
    if (a.type === 'like' && a.body !== '') return 'Likes have no body'
    if (a.type === 'comment' && (a.body.trim() === '' || a.body.length > COMMENT_MAX_CHARS)) return `Comments must be 1–${COMMENT_MAX_CHARS} characters`
    if (a.type === 'tip' && a.body.length > TIP_NOTE_MAX_CHARS) return `Tip notes are at most ${TIP_NOTE_MAX_CHARS} characters`
  }
  if (a.replyTo != null && (a.type !== 'comment' || !isOutpoint(a.replyTo))) return 'Only comments can reply, to a comment outpoint'
  return undefined
}

export type SocialCheck =
  /** paidSats = to the recipient; platformSats = platform fee in the same tx. */
  | { ok: true, action: SocialAction, paidSats: number, platformSats: number }
  | { ok: false, reason: string }

/**
 * Check one output of a transaction as a social action: author-signed, locked
 * to the author's 'anyone'-derived key, sane values, and the same transaction
 * pays the recipient at least the fee for its type. Payments of
 * SOCIAL_FEE_THRESHOLD_SATS or more must also pay the platform its 1%, at
 * the platform's own BRC-29 address for this action.
 */
export async function checkSocialOutput (tx: Transaction, outputIndex: number, platformKey: string): Promise<SocialCheck> {
  const out = tx.outputs[outputIndex]
  if (out == null) return { ok: false, reason: 'No such output' }
  let decoded: { lockingPublicKey: { toString: () => string }, fields: number[][] }
  try {
    decoded = PushDrop.decode(out.lockingScript as LockingScript)
  } catch {
    return { ok: false, reason: 'Not a PushDrop token' }
  }
  let action: SocialAction
  try {
    action = decodeSocialFields(decoded.fields)
  } catch (e) {
    return { ok: false, reason: (e as Error).message }
  }
  const bad = checkSocialValues(action)
  if (bad != null) return { ok: false, reason: bad }

  const anyone = new ProtoWallet('anyone')
  const { publicKey } = await anyone.getPublicKey({ protocolID: SOCIAL_PROTOCOL, keyID: action.keyID, counterparty: action.authorKey })
  if (publicKey !== decoded.lockingPublicKey.toString()) return { ok: false, reason: 'Token is not locked to the author key' }
  try {
    const { valid } = await anyone.verifySignature({
      data: decoded.fields.slice(0, -1).flat(),
      signature: decoded.fields[decoded.fields.length - 1],
      protocolID: SOCIAL_PROTOCOL,
      keyID: action.keyID,
      counterparty: action.authorKey
    })
    if (!valid) return { ok: false, reason: 'Bad author signature' }
  } catch {
    return { ok: false, reason: 'Bad author signature' }
  }

  const sumTo = (script: string): number => tx.outputs
    .filter((o) => o.lockingScript.toHex() === script)
    .reduce((sum, o) => sum + (o.satoshis ?? 0), 0)
  const paidSats = sumTo((await socialPaymentOutput(action.recipientKey, action.keyID)).lockingScript)
  const platformSats = action.recipientKey === platformKey
    ? 0
    : sumTo((await socialPaymentOutput(platformKey, action.keyID)).lockingScript)
  const total = paidSats + platformSats
  if (total < SOCIAL_FEES[action.type] || paidSats < 1) return { ok: false, reason: `Needs at least ${SOCIAL_FEES[action.type]} sats to the recipient` }
  if (platformSats < socialSplit(total).platformSats) return { ok: false, reason: 'Payments of 100 sats or more must include the 1% platform fee' }
  return { ok: true, action, paidSats, platformSats }
}
