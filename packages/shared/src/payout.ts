import { P2PKH, ProtoWallet, PublicKey, Utils, type WalletProtocol } from '@bsv/sdk'
import { PLATFORM_FEE_BPS } from './protocol.js'
import type { BundleRow, Payee, PayoutOutput } from './types.js'

/** BRC-29 payment protocol: lets recipients claim outputs with `internalizeAction` ("wallet payment"). */
export const BRC29_PROTOCOL: WalletProtocol = [2, '3241645161d8']

/** Identity key of the public "anyone" key (private key = 1). */
export const ANYONE_IDENTITY_KEY = '0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798'

const anyone = new ProtoWallet('anyone')
const b64 = (s: string): string => Utils.toBase64(Utils.toArray(s, 'utf8'))

export const PAYOUT_DERIVATION_PREFIX = b64('bsvzone')

const isIdentityKey = (k: string): boolean => /^0[23][0-9a-fA-F]{64}$/.test(k)

/** Check a payee list: valid keys, no duplicates, shares total 100%. Returns an error message or undefined. */
export function validatePayees (payees: Payee[]): string | undefined {
  if (payees.length === 0) return 'At least one payee is required'
  if (payees.length > 20) return 'At most 20 payees'
  const seen = new Set<string>()
  let total = 0
  for (const p of payees) {
    if (!isIdentityKey(p.identityKey)) return `Not an identity key: ${p.identityKey.slice(0, 12)}…`
    if (seen.has(p.identityKey)) return 'Each payee can only appear once'
    if (!Number.isInteger(p.bps) || p.bps < 1 || p.bps > 10000) return 'Each share must be between 0.01% and 100%'
    seen.add(p.identityKey)
    total += p.bps
  }
  return total === 10000 ? undefined : `Shares must total 100% (now ${(total / 100).toFixed(2)}%)`
}

export interface SplitLine {
  role: 'platform' | 'payee' | 'seller' | 'referrer' | 'operator'
  identityKey: string
  label?: string
  satoshis: number
}

/** The biggest discount a code can give. */
export const MAX_DISCOUNT_PERCENT = 90

/** Clean a discount code as typed: trimmed and upper-cased. Undefined if it isn't a possible code. */
export function normaliseDiscountCode (v: unknown): string | undefined {
  const code = typeof v === 'string' ? v.trim().toUpperCase() : ''
  return /^[A-Z0-9][A-Z0-9-]{1,22}[A-Z0-9]$/.test(code) ? code : undefined
}

/** The price after a percentage discount, rounded down to whole satoshis and never below 1. */
export function discountedPrice (priceSats: number, percentOff: number): number {
  if (!Number.isInteger(percentOff) || percentOff < 1 || percentOff > MAX_DISCOUNT_PERCENT) throw new Error(`Discount must be between 1% and ${MAX_DISCOUNT_PERCENT}%`)
  return Math.max(1, Math.floor((priceSats * (100 - percentOff)) / 100))
}

/** The most a creator can offer referrers: half the price. */
export const MAX_REFERRAL_BPS = 5000

/** A referrer and the reward the listing offers (basis points of the price). */
export interface Referral { identityKey: string, bps: number }

/** Error message for a listing's referral reward, or undefined if it's fine (missing = none). */
export function validateReferralBps (bps: unknown): string | undefined {
  if (bps == null) return undefined
  return Number.isInteger(bps) && (bps as number) >= 0 && (bps as number) <= MAX_REFERRAL_BPS ? undefined : 'Referral reward must be between 0% and 50%'
}

/**
 * Split a price into the platform fee (1%), an optional referral reward, and
 * each payee's share of the rest. The fee is rounded up to at least 1 sat and
 * never shrinks because of a referral; the reward is rounded down and comes out
 * of the payees' portion. Leftover sats from rounding go to the first payee.
 */
export function splitPrice (priceSats: number, payees: Payee[], platformKey: string, referral?: Referral): SplitLine[] {
  if (!Number.isInteger(priceSats) || priceSats <= 0) throw new Error('Price must be a positive whole number of satoshis')
  const err = validatePayees(payees)
  if (err != null) throw new Error(err)
  if (referral != null) {
    const bad = validateReferralBps(referral.bps) ?? (isIdentityKey(referral.identityKey) ? undefined : 'Referrer is not an identity key')
    if (bad != null) throw new Error(bad)
  }

  const fee = Math.max(1, Math.ceil((priceSats * PLATFORM_FEE_BPS) / 10000))
  const reward = referral != null ? Math.floor((priceSats * referral.bps) / 10000) : 0
  const creatorsPortion = priceSats - fee - reward
  const shares = payees.map((p) => Math.floor((creatorsPortion * p.bps) / 10000))
  shares[0] += creatorsPortion - shares.reduce((a, b) => a + b, 0)
  if (shares.some((s) => s < 1)) throw new Error('Price is too low for this split: every payee must receive at least 1 satoshi')

  return [
    { role: 'platform', identityKey: platformKey, label: 'BSV Zone platform fee (1%)', satoshis: fee },
    ...payees.map((p, i) => ({ role: 'payee' as const, identityKey: p.identityKey, label: p.label, satoshis: shares[i] })),
    // Last, so payee outputs keep the same positions with or without a referral.
    ...(referral != null && reward > 0 ? [{ role: 'referrer' as const, identityKey: referral.identityKey, label: `Referral reward (${referral.bps / 100}%)`, satoshis: reward }] : [])
  ]
}

/**
 * Derive a fresh P2PKH output for `identityKey`, unique to this sale.
 * The key is derived with BRC-29 from the public "anyone" key, so the buyer and
 * the API can compute it, but only the recipient's wallet can spend it. The
 * recipient claims it with internalizeAction ('wallet payment', sender = ANYONE_IDENTITY_KEY).
 */
export async function derivePayoutOutput (identityKey: string, derivationSuffix: string, derivationPrefix = PAYOUT_DERIVATION_PREFIX): Promise<{ lockingScript: string; address: string }> {
  const { publicKey } = await anyone.getPublicKey({
    protocolID: BRC29_PROTOCOL,
    keyID: `${derivationPrefix} ${derivationSuffix}`,
    counterparty: identityKey
  })
  const pub = PublicKey.fromString(publicKey)
  return { lockingScript: new P2PKH().lock(pub.toHash() as number[]).toHex(), address: pub.toAddress() }
}

/** An independent marketplace's fee on a sale it made (spec §13.22): paid by the buyer on top of the price. */
export interface OperatorCut { identityKey: string, name: string, bps: number }

/**
 * Every output a purchase needs, each paid to a fresh address derived for this intent.
 * A sale through another marketplace adds that operator's fee as the last output, on
 * top of the price, so the platform fee and every payee's share stay the same.
 */
export async function buildPayoutOutputs (intentId: string, priceSats: number, payees: Payee[], platformKey: string, referral?: Referral, operator?: OperatorCut): Promise<PayoutOutput[]> {
  return await outputsForLines(intentId, withOperatorFee(splitPrice(priceSats, payees, platformKey, referral), priceSats, operator))
}

/**
 * Add an operator's fee (spec §13.22) to any sale's lines: the last line, on top of `priceSats`, so
 * everyone else's part is unchanged. No operator, or a fee that rounds to nothing, adds nothing.
 */
export function withOperatorFee (lines: SplitLine[], priceSats: number, operator?: OperatorCut): SplitLine[] {
  if (operator == null) return lines
  if (!isIdentityKey(operator.identityKey)) throw new Error('Operator is not an identity key')
  if (!Number.isInteger(operator.bps) || operator.bps < 0 || operator.bps > 1000) throw new Error('Operator fee must be between 0% and 10%')
  const fee = Math.floor((priceSats * operator.bps) / 10000)
  return fee > 0 ? [...lines, { role: 'operator', identityKey: operator.identityKey, label: `${operator.name} fee (${operator.bps / 100}%)`, satoshis: fee }] : lines
}

/**
 * Resale of a licence (spec §13.5): 1% platform fee, the creator's royalty
 * shared between the original payees, and the rest to the seller.
 */
export function resaleSplit (priceSats: number, payees: Payee[], royaltyBps: number, sellerKey: string, platformKey: string): SplitLine[] {
  if (!Number.isInteger(priceSats) || priceSats <= 0) throw new Error('Price must be a positive whole number of satoshis')
  if (!Number.isInteger(royaltyBps) || royaltyBps < 0 || royaltyBps > 5000) throw new Error('Royalty must be between 0% and 50%')
  const fee = Math.max(1, Math.ceil((priceSats * PLATFORM_FEE_BPS) / 10000))
  const royalty = Math.floor((priceSats * royaltyBps) / 10000)
  const lines: SplitLine[] = [{ role: 'platform', identityKey: platformKey, label: 'BSV Zone platform fee (1%)', satoshis: fee }]
  if (royalty > 0) {
    const shares = payees.map((p) => Math.floor((royalty * p.bps) / 10000))
    shares[0] += royalty - shares.reduce((a, b) => a + b, 0)
    payees.forEach((p, i) => { if (shares[i] > 0) lines.push({ role: 'payee', identityKey: p.identityKey, label: `Royalty${p.label != null ? `: ${p.label}` : ''}`, satoshis: shares[i] }) })
  }
  const seller = priceSats - fee - royalty
  if (seller < 1) throw new Error('Price is too low to cover the royalty and fee')
  lines.push({ role: 'seller', identityKey: sellerKey, label: 'Seller', satoshis: seller })
  return lines
}

/**
 * Split a series bundle price (spec §13.16). The platform takes 1% of the
 * whole price; the rest is divided between the listings in proportion to
 * their own prices, and each listing's part between its payees in their usual
 * shares. Someone paid by several listings gets one output for the total.
 * `rows` keeps the per-listing detail for the sales ledger; the platform fee
 * is recorded against the first listing.
 */
export function bundleSplit (priceSats: number, items: Array<{ listingId: string, priceSats: number, payees: Payee[], referralBps?: number }>, platformKey: string, referrerKey?: string): { lines: SplitLine[], rows: BundleRow[] } {
  if (!Number.isInteger(priceSats) || priceSats <= 0) throw new Error('Bundle price must be a positive whole number of satoshis')
  if (items.length < 2) throw new Error('A bundle needs at least two listings')
  const separate = items.reduce((n, i) => n + i.priceSats, 0)
  if (items.some((i) => !Number.isInteger(i.priceSats) || i.priceSats <= 0)) throw new Error('Every listing in a bundle must have a price')
  if (priceSats >= separate) throw new Error('A bundle must cost less than buying each listing separately')
  for (const i of items) { const err = validatePayees(i.payees) ?? validateReferralBps(i.referralBps); if (err != null) throw new Error(err) }
  if (referrerKey != null && !isIdentityKey(referrerKey)) throw new Error('Referrer is not an identity key')

  const fee = Math.max(1, Math.ceil((priceSats * PLATFORM_FEE_BPS) / 10000))
  const net = priceSats - fee
  const portions = items.map((i) => Math.floor((net * i.priceSats) / separate))
  portions[0] += net - portions.reduce((a, b) => a + b, 0)

  const rows: BundleRow[] = [{ listingId: items[0].listingId, identityKey: platformKey, role: 'platform', satoshis: fee }]
  const totals = new Map<string, { satoshis: number, label?: string }>()
  let reward = 0
  items.forEach((item, n) => {
    // Referral reward (spec §13.12): each listing's own rate, on its part of the bundle price, out of its payees' share.
    const bonus = referrerKey != null ? Math.floor((Math.floor((priceSats * item.priceSats) / separate) * (item.referralBps ?? 0)) / 10000) : 0
    if (bonus > 0) { rows.push({ listingId: item.listingId, identityKey: referrerKey as string, role: 'referrer', satoshis: bonus }); reward += bonus }
    const left = portions[n] - bonus
    const shares = item.payees.map((p) => Math.floor((left * p.bps) / 10000))
    shares[0] += left - shares.reduce((a, b) => a + b, 0)
    if (shares.some((s) => s < 1)) throw new Error('Bundle price is too low for these splits: every payee must receive at least 1 satoshi')
    item.payees.forEach((p, k) => {
      rows.push({ listingId: item.listingId, identityKey: p.identityKey, role: 'payee', satoshis: shares[k] })
      const t = totals.get(p.identityKey) ?? { satoshis: 0, label: p.label }
      t.satoshis += shares[k]
      totals.set(p.identityKey, t)
    })
  })
  return {
    lines: [
      { role: 'platform', identityKey: platformKey, label: 'BSV Zone platform fee (1%)', satoshis: fee },
      ...(reward > 0 ? [{ role: 'referrer' as const, identityKey: referrerKey as string, label: 'Referral reward', satoshis: reward }] : []),
      ...[...totals.entries()].map(([identityKey, t]) => ({ role: 'payee' as const, identityKey, label: t.label, satoshis: t.satoshis }))
    ],
    rows
  }
}

/** Turn split lines into outputs, each to a fresh address derived for this intent. */
export async function outputsForLines (intentId: string, lines: SplitLine[]): Promise<PayoutOutput[]> {
  return await Promise.all(lines.map(async (line, i) => {
    const derivationSuffix = b64(`${intentId}:${i}`)
    const { lockingScript, address } = await derivePayoutOutput(line.identityKey, derivationSuffix)
    return { ...line, lockingScript, address, derivationPrefix: PAYOUT_DERIVATION_PREFIX, derivationSuffix }
  }))
}
