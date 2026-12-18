import { LockingScript, ProtoWallet, PushDrop, Utils, type WalletProtocol } from '@bsv/sdk'
import { TAKEDOWN_REASONS, type TakedownReason } from './takedownTerms.js'

/**
 * Shared takedown list (spec §13.8).
 *
 * A takedown is a PushDrop token signed by a moderator key. It names a file
 * fingerprint (sha256), a listing outpoint, or both. Every BSV Zone overlay host
 * and front-end hides matching listings, so a removal holds everywhere and
 * re-uploading the same file does not get round it. A moderator reverses a
 * takedown by spending its token.
 */
export const TAKEDOWN_TAG = 'bsvzone-takedown'
export const TAKEDOWN_VERSION = 1
export const TAKEDOWN_TOPIC = 'tm_bsvzone_takedown'
export const TAKEDOWN_LOOKUP_SERVICE = 'ls_bsvzone_takedown'
export const TAKEDOWN_BASKET = 'bsvzone-takedowns'
export const TAKEDOWN_PROTOCOL: WalletProtocol = [2, 'bsvzone takedown']

export interface Takedown {
  /** Hex sha256 of the file, or '' to target one listing only. */
  sha256: string
  /** Listing outpoint, or '' to target every listing of the file. */
  listingId: string
  reason: TakedownReason
  /** Short public note, e.g. a notice reference. No personal data. */
  note: string
  issuerKey: string
  keyID: string
}

// Empty strings are written as [0]: OP_0 reads back as [0] in PushDrop.
const enc = (s: string): number[] => s === '' ? [0] : Utils.toArray(s, 'utf8')
const dec = (b: number[]): string => b.length === 0 || (b.length === 1 && b[0] === 0) ? '' : Utils.toUTF8(b)

/** [tag, version, sha256, listingId, reason, note, issuerKey, keyID] (+ signature). */
export function encodeTakedownFields (t: Takedown): number[][] {
  return [enc(TAKEDOWN_TAG), enc(String(TAKEDOWN_VERSION)), enc(t.sha256), enc(t.listingId), enc(t.reason), enc(t.note), enc(t.issuerKey), enc(t.keyID)]
}

export function decodeTakedownFields (fields: number[][]): Takedown {
  if (fields.length !== 9 || dec(fields[0]) !== TAKEDOWN_TAG) throw new Error('Not a BSV Zone takedown')
  if (Number(dec(fields[1])) !== TAKEDOWN_VERSION) throw new Error('Unsupported takedown version')
  return { sha256: dec(fields[2]), listingId: dec(fields[3]), reason: dec(fields[4]) as TakedownReason, note: dec(fields[5]), issuerKey: dec(fields[6]), keyID: dec(fields[7]) }
}

export type TakedownCheck = { ok: true, takedown: Takedown } | { ok: false, reason: string }

/** Admit only takedowns signed by one of `moderators` and locked to that moderator's 'anyone'-derived key. */
export async function checkTakedownToken (script: LockingScript | string, moderators: string[]): Promise<TakedownCheck> {
  let decoded: { lockingPublicKey: { toString: () => string }, fields: number[][] }
  try {
    decoded = PushDrop.decode(typeof script === 'string' ? LockingScript.fromHex(script) : script)
  } catch {
    return { ok: false, reason: 'Not a PushDrop token' }
  }
  let t: Takedown
  try { t = decodeTakedownFields(decoded.fields) } catch (e) { return { ok: false, reason: (e as Error).message } }
  if (!moderators.includes(t.issuerKey)) return { ok: false, reason: 'Issuer is not a BSV Zone moderator' }
  if (t.sha256 === '' && t.listingId === '') return { ok: false, reason: 'A takedown needs a file hash or a listing' }
  if (t.sha256 !== '' && !/^[0-9a-f]{64}$/.test(t.sha256)) return { ok: false, reason: 'sha256 must be 64 lowercase hex characters' }
  if (t.listingId !== '' && !/^[0-9a-f]{64}\.\d{1,6}$/.test(t.listingId)) return { ok: false, reason: 'listingId must be an outpoint' }
  if (!(t.reason in TAKEDOWN_REASONS)) return { ok: false, reason: 'Unknown reason' }
  if (t.note.length > 280 || t.keyID === '' || t.keyID.length > 100) return { ok: false, reason: 'Bad note or keyID' }

  const anyone = new ProtoWallet('anyone')
  const { publicKey } = await anyone.getPublicKey({ protocolID: TAKEDOWN_PROTOCOL, keyID: t.keyID, counterparty: t.issuerKey })
  if (publicKey !== decoded.lockingPublicKey.toString()) return { ok: false, reason: 'Token is not locked to the issuer key' }
  try {
    const { valid } = await anyone.verifySignature({
      data: decoded.fields.slice(0, -1).flat(),
      signature: decoded.fields[decoded.fields.length - 1],
      protocolID: TAKEDOWN_PROTOCOL,
      keyID: t.keyID,
      counterparty: t.issuerKey
    })
    if (!valid) return { ok: false, reason: 'Bad issuer signature' }
  } catch {
    return { ok: false, reason: 'Bad issuer signature' }
  }
  return { ok: true, takedown: t }
}

/** Is this listing covered by any of the takedowns? */
export function isTakenDown (listing: { id: string, sha256: string }, takedowns: Array<Pick<Takedown, 'sha256' | 'listingId'>>): boolean {
  return takedowns.some((t) => (t.sha256 !== '' && t.sha256 === listing.sha256.toLowerCase()) || (t.listingId !== '' && t.listingId === listing.id))
}

/** Parse a comma-separated list of identity keys (env settings). */
export function parseKeyList (value: string | undefined): string[] {
  return (value ?? '').split(',').map((k) => k.trim()).filter((k) => /^0[23][0-9a-f]{64}$/i.test(k))
}
