import { Utils } from '@bsv/sdk'
import { LISTING_VERSION, PROTOCOL_TAG, RECEIPT_TAG } from './protocol.js'
import type { ListingFields, ReceiptFields } from './types.js'

const enc = (s: string): number[] => Utils.toArray(s, 'utf8')
const dec = (b: number[]): string => Utils.toUTF8(b)
const json = (v: unknown): number[] => enc(JSON.stringify(v))

/**
 * Encode listing fields into PushDrop field byte arrays (spec §4.3):
 * [tag, version, kind, meta, storage, sha256, access, encrypted, creatorKey, keyID]
 * PushDrop appends the creator's signature as one more field.
 */
export function encodeListingFields (f: ListingFields): number[][] {
  const out = [
    enc(PROTOCOL_TAG),
    enc(String(LISTING_VERSION)),
    enc(f.kind),
    json(f.meta),
    json(f.storage),
    enc(f.sha256),
    json(f.access),
    enc(f.encrypted ? '1' : '0'),
    enc(f.creatorKey)
  ]
  if (f.keyID != null) out.push(enc(f.keyID))
  return out
}

/** Decode PushDrop fields back into listing fields. Throws if they are not a BSV Zone listing. */
export function decodeListingFields (fields: number[][]): ListingFields {
  if (fields.length < 9) throw new Error('Not a BSV Zone listing: too few fields')
  if (dec(fields[0]) !== PROTOCOL_TAG) throw new Error('Not a BSV Zone listing: wrong tag')
  const version = Number(dec(fields[1]))
  if (version !== LISTING_VERSION) throw new Error(`Unsupported BSV Zone listing version ${version}`)
  return {
    kind: dec(fields[2]) as ListingFields['kind'],
    meta: JSON.parse(dec(fields[3])),
    storage: JSON.parse(dec(fields[4])),
    sha256: dec(fields[5]),
    access: JSON.parse(dec(fields[6])),
    encrypted: dec(fields[7]) === '1',
    creatorKey: dec(fields[8]),
    // 9 data fields + keyID + signature
    keyID: fields.length >= 11 ? dec(fields[9]) : undefined
  }
}

export function encodeReceiptFields (r: ReceiptFields): number[][] {
  return [
    enc(RECEIPT_TAG),
    enc(r.listingId),
    enc(r.paymentTxid),
    enc(r.model),
    enc(String(r.expiresAt))
  ]
}

export function decodeReceiptFields (fields: number[][]): ReceiptFields {
  if (dec(fields[0]) !== RECEIPT_TAG) throw new Error('Not a BSV Zone receipt')
  return {
    listingId: dec(fields[1]),
    paymentTxid: dec(fields[2]),
    model: dec(fields[3]) as ReceiptFields['model'],
    expiresAt: Number(dec(fields[4]))
  }
}
