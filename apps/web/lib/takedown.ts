import { PushDrop, Transaction, type AuthFetch, type WalletInterface } from '@bsv/sdk'
import { moderatorList } from './moderators'
import { overlayResolver, overlayBroadcaster } from './overlay'
import {
  TAKEDOWN_BASKET,
  TAKEDOWN_LOOKUP_SERVICE,
  TAKEDOWN_PROTOCOL,
  TAKEDOWN_TOPIC,
  checkTakedownToken,
  encodeTakedownFields,
  toBase64,
  type Takedown,
  type TakedownReason
} from '@bsvzone/shared'
import { apiAuthed } from './api'
import { env } from './env'
import { spendAnyoneToken } from './tokens'

export interface TakedownItem extends Takedown { id: string, beef: number[], outputIndex: number }

/** The shared takedown list from the overlay, checked against the moderator keys. */
export async function readTakedowns (): Promise<TakedownItem[]> {
  try {
    const answer = await overlayResolver().query({ service: TAKEDOWN_LOOKUP_SERVICE, query: {} }, 5000)
    if (answer.type !== 'output-list') return []
    const out: TakedownItem[] = []
    const moderators = await moderatorList()
    for (const o of answer.outputs) {
      const tx = Transaction.fromBEEF(o.beef)
      const check = await checkTakedownToken(tx.outputs[o.outputIndex].lockingScript, moderators)
      if (check.ok) out.push({ ...check.takedown, id: `${tx.id('hex')}.${o.outputIndex}`, beef: o.beef, outputIndex: o.outputIndex })
    }
    return out
  } catch {
    return []
  }
}

/** Publish a takedown from a moderator wallet, then register it with the API. */
export async function publishTakedown (wallet: WalletInterface, authFetch: AuthFetch, input: { sha256: string, listingId: string, reason: TakedownReason, note: string }): Promise<string> {
  const { publicKey: issuerKey } = await wallet.getPublicKey({ identityKey: true }, env.originator)
  const keyID = `takedown-${Date.now()}`
  const t: Takedown = { sha256: input.sha256.toLowerCase(), listingId: input.listingId, reason: input.reason, note: input.note.trim().slice(0, 280), issuerKey, keyID }
  const script = await new PushDrop(wallet, env.originator).lock(encodeTakedownFields(t), TAKEDOWN_PROTOCOL, keyID, 'anyone', true)
  const action = await wallet.createAction({
    description: 'BSV Zone takedown',
    outputs: [{ satoshis: 1, lockingScript: script.toHex(), basket: TAKEDOWN_BASKET, outputDescription: 'BSV Zone takedown', customInstructions: JSON.stringify({ keyID }) }],
    options: { randomizeOutputs: false }
  }, env.originator)
  if (action.tx == null || action.txid == null) throw new Error('Wallet did not return the transaction')
  const tx = Transaction.fromAtomicBEEF(action.tx)
  await tx.broadcast(overlayBroadcaster([TAKEDOWN_TOPIC]))
  const r = await apiAuthed<{ error?: string }>(authFetch, '/moderation/takedowns', { method: 'POST', body: { beef: toBase64(tx.toBEEF()), outputIndex: 0 } })
  if (r.status !== 201) throw new Error(r.data?.error ?? 'Published on chain, but the API did not accept it')
  return `${action.txid}.0`
}

/** Reverse a takedown: spend its token and tell the API. */
export async function reverseTakedown (wallet: WalletInterface, authFetch: AuthFetch, item: TakedownItem): Promise<void> {
  const spend = await spendAnyoneToken(wallet, item, TAKEDOWN_PROTOCOL, TAKEDOWN_TOPIC, 'Reverse BSV Zone takedown')
  if (spend == null) throw new Error('The wallet did not return the spending transaction')
  await apiAuthed(authFetch, `/moderation/takedowns/${encodeURIComponent(item.id)}`, { method: 'DELETE', body: { beef: toBase64(spend) } })
}
