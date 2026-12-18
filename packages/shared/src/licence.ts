import { Utils, type WalletProtocol } from '@bsv/sdk'

/** Field 0 of a licence token in a holder's wallet (spec §13.5). */
export const LICENCE_TAG = 'bsvzone-licence'
export const LICENCE_BASKET = 'bsvzone-licences'
export const LICENCE_PROTOCOL: WalletProtocol = [2, 'bsvzone licence']
export const DEFAULT_ROYALTY_BPS = 1000
/** Gifts allowed per licence when the creator has not chosen (spec §13.5). */
export const DEFAULT_GIFTS_PER_LICENCE = 1
export const MAX_GIFTS_PER_LICENCE = 10

export type LicenceEventType = 'mint' | 'sale' | 'gift' | 'lend' | 'return'

export interface LicenceEvent {
  type: LicenceEventType
  from?: string
  to: string
  txid?: string
  priceSats?: number
  at: string
}

/** A transferable right to a listing's content key, held by one account at a time. */
export interface Licence {
  /** `${listingId}#${serial}` */
  id: string
  listingId: string
  serial: number
  holderKey: string
  /** While lent: the borrower can unlock, the holder cannot, until `until` (unix seconds). */
  lentTo?: { key: string; until: number }
  history: LicenceEvent[]
}

export interface ResaleOffer {
  id: string
  licenceId: string
  listingId: string
  sellerKey: string
  sellerHandle?: string
  priceSats: number
  createdAt: string
  status: 'open' | 'sold' | 'cancelled'
  /** One buyer at a time: the intent holding this offer and when that hold ends (unix seconds). */
  reservedBy?: string
  reservedUntil?: number
}

const enc = (s: string): number[] => Utils.toArray(s, 'utf8')
const dec = (b: number[]): string => Utils.toUTF8(b)

/** PushDrop fields of the licence token: [tag, licenceId, listingId, serial]. */
export function encodeLicenceFields (l: Pick<Licence, 'id' | 'listingId' | 'serial'>): number[][] {
  return [enc(LICENCE_TAG), enc(l.id), enc(l.listingId), enc(String(l.serial))]
}

export function decodeLicenceFields (fields: number[][]): Pick<Licence, 'id' | 'listingId' | 'serial'> {
  if (dec(fields[0]) !== LICENCE_TAG) throw new Error('Not a BSV Zone licence')
  return { id: dec(fields[1]), listingId: dec(fields[2]), serial: Number(dec(fields[3])) }
}

/** Who may unlock the content right now: the borrower during a loan, otherwise the holder. */
export function activeUser (l: Licence, now = Math.floor(Date.now() / 1000)): string {
  return l.lentTo != null && l.lentTo.until > now ? l.lentTo.key : l.holderKey
}

/** Gifts this licence may still make under the listing's creator-set limit. */
export function giftsLeft (l: Licence, giftsPerLicence: number | undefined): number {
  const limit = Math.min(MAX_GIFTS_PER_LICENCE, Math.max(0, giftsPerLicence ?? DEFAULT_GIFTS_PER_LICENCE))
  return Math.max(0, limit - l.history.filter((e) => e.type === 'gift').length)
}
