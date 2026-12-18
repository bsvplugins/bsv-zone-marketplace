import {
  Hash,
  LockingScript,
  OP,
  PublicKey,
  Signature,
  Spend,
  Transaction,
  TransactionSignature,
  UnlockingScript,
  Utils,
  type WalletInterface,
  type WalletProtocol
} from '@bsv/sdk'
import { buildPayoutOutputs, derivePayoutOutput } from './payout.js'
import type { ContentKind, Payee, PayoutOutput } from './types.js'

/**
 * Pre-sales and crowdfunding (spec §13.7, milestone M16).
 *
 * Each pledge is locked in a 2-of-2 output: the backer's key and the BSV Zone
 * API's key, both BRC-42-derived for the pledge. When the backer pledges, they
 * sign two spends of it in advance:
 *
 *  - Release: pays the creator team and the 1% platform fee. The API adds
 *    its signature only if the work is published (a listing that names the
 *    campaign) before the deadline and the goal is met.
 *  - Refund: pays the backer back, with nLockTime = the deadline. The API
 *    signs it straight away and the backer keeps the finished transaction, so
 *    they can reclaim after the deadline without asking anyone.
 *
 * The network fee for whichever spend happens comes from a small reserve added
 * to the pledge.
 */
export const PRESALE_PROTOCOL: WalletProtocol = [2, 'bsvzone presale']
export const PRESALE_FEE_RESERVE_SATS = 200
export const PRESALE_REFUND_SEQUENCE = 0xfffffffe
export const PRESALE_MIN_DAYS = 1
export const PRESALE_MAX_DAYS = 180
export const PRESALE_MIN_PLEDGE_SATS = 1000
/** Pledges close this long before the deadline, so the release has time to land. */
export const PRESALE_PLEDGE_CUTOFF_SECONDS = 3600
const SCOPE = TransactionSignature.SIGHASH_ALL | TransactionSignature.SIGHASH_FORKID

/** 'releasing': the creator started the release; a background job pays out the locked pledges in batches. */
export type PresaleStatus = 'open' | 'releasing' | 'released' | 'cancelled' | 'expired'

export interface Presale {
  id: string
  creatorKey: string
  creatorHandle?: string
  title: string
  description: string
  kind: ContentKind
  category?: string
  /** Total pledged needed for the release, in satoshis. */
  goalSats: number
  /** Smallest pledge; every backer gets a licence to the finished work. */
  priceSats: number
  /** Unix seconds. Publish before this or backers can reclaim. */
  deadline: number
  payees: Payee[]
  status: PresaleStatus
  listingId?: string
  createdAt: string
}

/** 'releasing': claimed by one release run while its transaction is signed and broadcast. */
export type PledgeStatus = 'intent' | 'locked' | 'releasing' | 'released' | 'refunded'

export interface Pledge {
  id: string
  presaleId: string
  backerKey: string
  amountSats: number
  lockingScript: string
  status: PledgeStatus
  txid?: string
  vout?: number
  /** BEEF (base64) of the pledge transaction. */
  beef?: string
  /** Fully signed refund transaction (hex), valid from the deadline. */
  refundTx?: string
  /** Backer's pre-signed release signature (base64). Never sent back to clients. */
  releaseSig?: string
  releaseTxid?: string
  createdAt: string
}

/** What the API hands a backer so their wallet can lock and pre-sign a pledge. */
export interface PledgeIntent {
  pledgeId: string
  presaleId: string
  apiIdentityKey: string
  amountSats: number
  /** Pledge output value: amount + fee reserve. */
  lockSats: number
  lockingScript: string
  releaseOutputs: PayoutOutput[]
  refundOutput: PayoutOutput
  deadline: number
}

/** Presale progress shown to everyone. */
export interface PresaleView extends Presale {
  pledgedSats: number
  backers: number
}

/**
 * The two pledge keys. Either side computes both: `me` is 'api' or 'backer',
 * `other` is the other side's identity key.
 */
export async function pledgeKeys (wallet: Pick<WalletInterface, 'getPublicKey'>, pledgeId: string, me: 'api' | 'backer', other: string): Promise<{ apiPub: string, backerPub: string }> {
  const args = { protocolID: PRESALE_PROTOCOL, keyID: pledgeId, counterparty: other }
  const mine = (await wallet.getPublicKey({ ...args, forSelf: true })).publicKey
  const theirs = (await wallet.getPublicKey({ ...args, forSelf: false })).publicKey
  return me === 'api' ? { apiPub: mine, backerPub: theirs } : { apiPub: theirs, backerPub: mine }
}

/** Bare 2-of-2 multisig: API key first, backer key second. */
export function pledgeLockingScript (apiPub: string, backerPub: string): LockingScript {
  return new LockingScript([
    { op: OP.OP_2 },
    { op: 33, data: Utils.toArray(apiPub, 'hex') },
    { op: 33, data: Utils.toArray(backerPub, 'hex') },
    { op: OP.OP_2 },
    { op: OP.OP_CHECKMULTISIG }
  ])
}

/** Outputs of the release (team split + 1% platform fee, all BRC-29) and of the refund. */
export async function pledgePayouts (pledgeId: string, amountSats: number, payees: Payee[], platformKey: string, backerKey: string): Promise<{ releaseOutputs: PayoutOutput[], refundOutput: PayoutOutput }> {
  const releaseOutputs = await buildPayoutOutputs(pledgeId, amountSats, payees, platformKey)
  const derivationSuffix = Utils.toBase64(Utils.toArray(`${pledgeId}:refund`, 'utf8'))
  const { lockingScript, address } = await derivePayoutOutput(backerKey, derivationSuffix)
  const prefix = releaseOutputs[0].derivationPrefix
  return {
    releaseOutputs,
    refundOutput: { role: 'payee', identityKey: backerKey, label: 'Pledge refund', satoshis: amountSats, lockingScript, address, derivationPrefix: prefix, derivationSuffix }
  }
}

export interface PledgeSource { txid: string, vout: number, satoshis: number, lockingScript: string }

function spendOf (src: PledgeSource, outputs: PayoutOutput[], lockTime: number, sequence: number): Transaction {
  const tx = new Transaction(1, [], [], lockTime)
  tx.addInput({ sourceTXID: src.txid, sourceOutputIndex: src.vout, sequence, unlockingScript: new UnlockingScript([]) })
  for (const o of outputs) tx.addOutput({ lockingScript: LockingScript.fromHex(o.lockingScript), satoshis: o.satoshis })
  return tx
}

/** The release spend (final immediately). */
export const releaseTx = (src: PledgeSource, outputs: PayoutOutput[]): Transaction => spendOf(src, outputs, 0, 0xffffffff)

/** The refund spend: not valid before `deadline` (nLockTime, non-final sequence). */
export const refundTx = (src: PledgeSource, refund: PayoutOutput, deadline: number): Transaction =>
  spendOf(src, [refund], deadline, PRESALE_REFUND_SEQUENCE)

function preimage (tx: Transaction, src: PledgeSource): number[] {
  return TransactionSignature.format({
    sourceTXID: src.txid,
    sourceOutputIndex: src.vout,
    sourceSatoshis: src.satoshis,
    transactionVersion: tx.version,
    otherInputs: [],
    outputs: tx.outputs,
    inputIndex: 0,
    subscript: LockingScript.fromHex(src.lockingScript),
    inputSequence: tx.inputs[0].sequence ?? 0xffffffff,
    lockTime: tx.lockTime,
    scope: SCOPE
  })
}

/** Sign the pledge input of `tx` with this wallet's pledge key. Returns the signature in checksig format. */
export async function signPledgeSpend (wallet: Pick<WalletInterface, 'createSignature'>, tx: Transaction, src: PledgeSource, pledgeId: string, counterparty: string, originator?: string): Promise<number[]> {
  const { signature } = await wallet.createSignature({
    data: Hash.sha256(preimage(tx, src)),
    protocolID: PRESALE_PROTOCOL,
    keyID: pledgeId,
    counterparty
  }, originator)
  const sig = Signature.fromDER([...signature])
  return new TransactionSignature(sig.r, sig.s, SCOPE).toChecksigFormat()
}

/** Check a checksig-format signature on the pledge input against a public key. */
export function verifyPledgeSig (pubHex: string, tx: Transaction, src: PledgeSource, checksigSig: number[]): boolean {
  try {
    if (checksigSig[checksigSig.length - 1] !== SCOPE) return false
    const sig = Signature.fromDER(checksigSig.slice(0, -1))
    return PublicKey.fromString(pubHex).verify(Hash.sha256(preimage(tx, src)), sig)
  } catch {
    return false
  }
}

/** Put both signatures in place (API first, matching the script's key order). */
export function completePledgeSpend (tx: Transaction, apiSig: number[], backerSig: number[]): Transaction {
  tx.inputs[0].unlockingScript = new UnlockingScript([
    { op: OP.OP_0 },
    { op: apiSig.length, data: apiSig },
    { op: backerSig.length, data: backerSig }
  ])
  return tx
}

/** Run the script interpreter on the completed spend. */
export function pledgeSpendValid (tx: Transaction, src: PledgeSource): boolean {
  try {
    return new Spend({
      sourceTXID: src.txid,
      sourceOutputIndex: src.vout,
      sourceSatoshis: src.satoshis,
      lockingScript: LockingScript.fromHex(src.lockingScript),
      transactionVersion: tx.version,
      otherInputs: [],
      outputs: tx.outputs,
      unlockingScript: tx.inputs[0].unlockingScript as UnlockingScript,
      inputSequence: tx.inputs[0].sequence ?? 0xffffffff,
      inputIndex: 0,
      lockTime: tx.lockTime
    }).validate()
  } catch {
    return false
  }
}

/** Why a release cannot happen yet, or undefined if it can. */
export function releaseBlocker (p: Pick<Presale, 'status' | 'deadline' | 'goalSats'>, pledgedSats: number, now = Math.floor(Date.now() / 1000)): string | undefined {
  if (p.status !== 'open') return `This pre-sale is ${p.status}`
  if (now >= p.deadline) return 'The deadline has passed; backers can reclaim their pledges'
  if (pledgedSats < p.goalSats) return 'The goal has not been reached yet'
  return undefined
}
