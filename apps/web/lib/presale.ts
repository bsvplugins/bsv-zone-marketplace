import { Transaction, Utils, type AuthFetch, type WalletInterface } from '@bsv/sdk'
import type { Payee, Pledge, PledgeIntent, PresaleView } from '@bsvzone/shared'
import {
  ANYONE_IDENTITY_KEY,
  PAYOUT_DERIVATION_PREFIX,
  fromBase64,
  refundTx,
  releaseTx,
  signPledgeSpend,
  toBase64,
  type PledgeSource
} from '@bsvzone/shared'
import { apiAuthed } from './api'
import { env } from './env'

export type MyPledge = Omit<Pledge, 'releaseSig'> & { presale?: PresaleView }

const REFUNDS_KEY = 'bsvzone.presale.refunds'

/** What a backer keeps so they can reclaim without BSV Zone: the signed refund, valid from the deadline. */
export interface RefundPackage {
  pledgeId: string
  presaleId: string
  title: string
  deadline: number
  refundTx: string
  pledgeBeef: string
}

export function savedRefunds (): RefundPackage[] {
  try { return JSON.parse(localStorage.getItem(REFUNDS_KEY) ?? '[]') as RefundPackage[] } catch { return [] }
}

function saveRefund (p: RefundPackage): void {
  try {
    const all = savedRefunds().filter((x) => x.pledgeId !== p.pledgeId)
    localStorage.setItem(REFUNDS_KEY, JSON.stringify([...all, p]))
  } catch { /* storage unavailable: the backer can still download the file */ }
}

/** Download a refund package as a JSON file (keep it safe; it only pays the backer). */
export function downloadRefund (p: RefundPackage): void {
  const blob = new Blob([JSON.stringify(p, null, 2)], { type: 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `bsvzone-refund-${p.pledgeId.slice(0, 8)}.json`
  a.click()
  URL.revokeObjectURL(a.href)
}

export async function createPresale (authFetch: AuthFetch, input: { title: string, description: string, kind: string, category?: string, goalSats: number, priceSats: number, days: number, payees?: Payee[] }): Promise<PresaleView> {
  const { status, data } = await apiAuthed<PresaleView & { error?: string }>(authFetch, '/presales', { method: 'POST', body: input })
  if (status !== 201) throw new Error(data?.error ?? 'Could not create the pre-sale')
  return data
}

export type PledgeStep = 'intent' | 'locking' | 'signing' | 'confirming' | 'done'

/**
 * Back a pre-sale (spec §13.7):
 *  1. ask the API for the pledge intent (2-of-2 script, release and refund outputs)
 *  2. lock amount + fee reserve in that script from the wallet
 *  3. pre-sign the release (to the creator team) and the refund (to you, from the deadline)
 *  4. the API checks both, counter-signs the refund and returns it; we keep it
 */
export async function pledge (wallet: WalletInterface, authFetch: AuthFetch, presale: PresaleView, amountSats: number, onStep: (s: PledgeStep) => void = () => {}): Promise<RefundPackage> {
  onStep('intent')
  const { status, data: intent } = await apiAuthed<PledgeIntent & { error?: string }>(authFetch, `/presales/${encodeURIComponent(presale.id)}/pledges`, { method: 'POST', body: { amountSats } })
  if (status !== 201) throw new Error(intent?.error ?? 'Could not start the pledge')

  onStep('locking')
  const action = await wallet.createAction({
    description: `BSV Zone pledge: ${presale.title}`.slice(0, 50).padEnd(5, '.'),
    outputs: [{ satoshis: intent.lockSats, lockingScript: intent.lockingScript, outputDescription: 'BSV Zone pre-sale pledge (2-of-2)' }],
    options: { randomizeOutputs: false }
  }, env.originator)
  if (action.txid == null || action.tx == null) throw new Error('Wallet did not return the pledge transaction')
  const tx = Transaction.fromAtomicBEEF(action.tx)
  const vout = tx.outputs.findIndex((o) => o.lockingScript.toHex() === intent.lockingScript)
  const src: PledgeSource = { txid: action.txid, vout, satoshis: intent.lockSats, lockingScript: intent.lockingScript }

  onStep('signing')
  const releaseSig = await signPledgeSpend(wallet, releaseTx(src, intent.releaseOutputs), src, intent.pledgeId, intent.apiIdentityKey, env.originator)
  const refundSig = await signPledgeSpend(wallet, refundTx(src, intent.refundOutput, intent.deadline), src, intent.pledgeId, intent.apiIdentityKey, env.originator)

  onStep('confirming')
  const beef = toBase64(Array.from(action.tx))
  const body = { txid: action.txid, beef, releaseSig: toBase64(releaseSig), refundSig: toBase64(refundSig) }
  for (let attempt = 0; attempt < 10; attempt++) {
    const r = await apiAuthed<{ status: string, refundTx?: string, error?: string, detail?: string }>(authFetch, `/presales/pledges/${intent.pledgeId}/lock`, { method: 'POST', body })
    if (r.status === 200 && r.data.refundTx != null) {
      const pkg: RefundPackage = { pledgeId: intent.pledgeId, presaleId: presale.id, title: presale.title, deadline: intent.deadline, refundTx: r.data.refundTx, pledgeBeef: beef }
      saveRefund(pkg)
      onStep('done')
      return pkg
    }
    if (r.status !== 202) throw new Error(r.data?.error ?? 'The pledge could not be confirmed')
    await new Promise((resolve) => setTimeout(resolve, 3000))
  }
  throw new Error('The network has not seen the pledge yet. It is safe: open Vault › Pledges later to finish.')
}

/** After the deadline of an unreleased pre-sale: broadcast the refund and take the sats back into the wallet. */
export async function reclaim (wallet: WalletInterface, authFetch: AuthFetch, pledgeId: string): Promise<void> {
  const r = await apiAuthed<{ status: string, refundBeef?: string, refundTx?: string, error?: string }>(authFetch, `/presales/pledges/${pledgeId}/refund`, { method: 'POST' })
  if (r.status !== 200) throw new Error(r.data?.error ?? 'Could not reclaim the pledge')
  const pkg = savedRefunds().find((p) => p.pledgeId === pledgeId)
  let tx: Transaction
  if (r.data.refundBeef != null) tx = Transaction.fromBEEF(fromBase64(r.data.refundBeef))
  else if (pkg != null) {
    tx = Transaction.fromHex(pkg.refundTx)
    tx.inputs[0].sourceTransaction = Transaction.fromAtomicBEEF(fromBase64(pkg.pledgeBeef))
  } else throw new Error('Refund already broadcast; it will show in your wallet once your wallet sees it')
  await wallet.internalizeAction({
    tx: tx.toAtomicBEEF(),
    outputs: [{
      outputIndex: 0,
      protocol: 'wallet payment',
      paymentRemittance: {
        derivationPrefix: PAYOUT_DERIVATION_PREFIX,
        derivationSuffix: Utils.toBase64(Utils.toArray(`${pledgeId}:refund`, 'utf8')),
        senderIdentityKey: ANYONE_IDENTITY_KEY
      }
    }],
    description: 'BSV Zone pledge refund'
  }, env.originator)
}

/**
 * Can a backer broadcast their refund? After the deadline, unless the creator
 * released. While a release is being paid out, wait a day past the deadline
 * first, so a backer only steps in when the release is stuck.
 */
export function reclaimable (p: Pick<PresaleView, 'status' | 'deadline'>, nowSec = Date.now() / 1000): boolean {
  if (p.status === 'released') return false
  if (p.status === 'releasing') return nowSec >= p.deadline + 86_400
  return nowSec >= p.deadline
}
