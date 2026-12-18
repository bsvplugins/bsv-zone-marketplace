import { LookupResolver, PushDrop, Transaction, type Broadcaster, type WalletInterface } from '@bsv/sdk'
import { overlayResolver, overlayBroadcaster } from './overlay'
import {
  ANYONE_IDENTITY_KEY,
  SOCIAL_BASKET,
  SOCIAL_FEES,
  SOCIAL_LOOKUP_SERVICE,
  SOCIAL_PROTOCOL,
  SOCIAL_TOPIC,
  checkSocialOutput,
  encodeSocialFields,
  socialPaymentOutput,
  socialSplit,
  type SocialAction,
  type SocialType
} from '@bsvzone/shared'
import { env } from './env'
import { spendAnyoneToken } from './tokens'

/** A social action read back from the overlay and checked locally. */
export interface SocialItem extends SocialAction {
  id: string
  paidSats: number
  platformSats: number
  beef: number[]
  outputIndex: number
}

let platformKeyCache: string | undefined

/** The platform's identity key, for the 1% fee on social payments of 100+ sats. */
export async function getPlatformKey (): Promise<string> {
  if (platformKeyCache != null) return platformKeyCache
  if (env.platformKey !== '') return (platformKeyCache = env.platformKey)
  const res = await fetch(`${env.apiUrl}/platform`, { signal: AbortSignal.timeout(3000) })
  if (!res.ok) throw new Error('Could not load the platform key')
  platformKeyCache = ((await res.json()) as { identityKey: string }).identityKey
  return platformKeyCache
}

const resolver = (): LookupResolver => overlayResolver()
const broadcaster = (): Broadcaster => overlayBroadcaster([SOCIAL_TOPIC])

/**
 * Post a comment, like or follow on chain (spec §13.6). One transaction holds
 * the signed action token (kept in the author's wallet, so they can withdraw it)
 * and the payment to the recipient. `tipSats` raises the payment above the fee.
 */
export async function postSocial (
  wallet: WalletInterface,
  input: { type: SocialType, target: string, recipientKey: string, body?: string, replyTo?: string, tipSats?: number }
): Promise<SocialItem> {
  const { publicKey: authorKey } = await wallet.getPublicKey({ identityKey: true }, env.originator)
  const keyID = `${input.type}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  const action: SocialAction = {
    type: input.type,
    target: input.target,
    body: input.body?.trim() ?? '',
    replyTo: input.replyTo,
    authorKey,
    recipientKey: input.recipientKey,
    keyID
  }
  const token = await new PushDrop(wallet, env.originator).lock(encodeSocialFields(action), SOCIAL_PROTOCOL, keyID, 'anyone', true)
  const pay = await socialPaymentOutput(input.recipientKey, keyID)
  const totalSats = Math.max(SOCIAL_FEES[input.type], Math.floor(input.tipSats ?? 0) + SOCIAL_FEES[input.type])
  const platformKey = await getPlatformKey()
  const split = input.recipientKey === platformKey ? { creatorSats: totalSats, platformSats: 0 } : socialSplit(totalSats)
  const paySats = split.creatorSats
  const label = input.type === 'comment' ? 'Comment' : input.type === 'like' ? 'Like' : 'Follow'

  const result = await wallet.createAction({
    description: `BSV Zone ${label.toLowerCase()} (${totalSats} sats)`,
    outputs: [
      { satoshis: 1, lockingScript: token.toHex(), basket: SOCIAL_BASKET, outputDescription: `BSV Zone ${label.toLowerCase()} token`, customInstructions: JSON.stringify({ keyID }) },
      { satoshis: paySats, lockingScript: pay.lockingScript, outputDescription: `${label} payment to creator` },
      ...(split.platformSats > 0
        ? [{ satoshis: split.platformSats, lockingScript: (await socialPaymentOutput(platformKey, keyID)).lockingScript, outputDescription: 'BSV Zone platform fee (1%)' }]
        : [])
    ],
    options: { randomizeOutputs: false }
  }, env.originator)
  if (result.tx == null || result.txid == null) throw new Error('Wallet did not return the transaction')
  const tx = Transaction.fromAtomicBEEF(result.tx)
  await tx.broadcast(broadcaster())
  return { ...action, id: `${result.txid}.0`, paidSats: paySats, platformSats: split.platformSats, beef: tx.toBEEF(), outputIndex: 0 }
}

/** Read actions from ls_bsvzone_social, keeping only ones that pass the topic rules here too. */
export async function readSocial (query: { type?: SocialType, target?: string, authorKey?: string, recipientKey?: string, limit?: number }): Promise<SocialItem[]> {
  try {
    const answer = await resolver().query({ service: SOCIAL_LOOKUP_SERVICE, query }, 5000)
    if (answer.type !== 'output-list') return []
    const platformKey = await getPlatformKey()
    const items: SocialItem[] = []
    for (const out of answer.outputs) {
      try {
        const tx = Transaction.fromBEEF(out.beef)
        const check = await checkSocialOutput(tx, out.outputIndex, platformKey)
        if (check.ok) items.push({ ...check.action, id: `${tx.id('hex')}.${out.outputIndex}`, paidSats: check.paidSats, platformSats: check.platformSats, beef: out.beef, outputIndex: out.outputIndex })
      } catch {
        // skip unreadable outputs
      }
    }
    return items
  } catch {
    return []
  }
}

/**
 * Withdraw one of your own actions (unlike, unfollow, delete a comment) by
 * spending its token. The overlay drops spent tokens.
 */
export async function withdrawSocial (wallet: WalletInterface, item: SocialItem): Promise<void> {
  await spendAnyoneToken(wallet, item, SOCIAL_PROTOCOL, SOCIAL_TOPIC, `Withdraw BSV Zone ${item.type}`)
}

/** Per account, so switching wallets in one browser never mixes up what each has collected. */
const claimedKey = (identityKey: string): string => `bsvzone.social.claimed.${identityKey}`

function claimedSet (identityKey: string): Set<string> {
  try { return new Set(JSON.parse(localStorage.getItem(claimedKey(identityKey)) ?? '[]') as string[]) } catch { return new Set() }
}

/**
 * Collect comment/like/follow payments made to you into your wallet. Payments
 * sit at BRC-29 addresses only your wallet can derive; this finds them on the
 * overlay and internalizes each one. Returns sats collected this time.
 */
export async function claimSocialPayments (wallet: WalletInterface, identityKey: string): Promise<{ claimed: number, sats: number }> {
  const items = await readSocial({ recipientKey: identityKey, limit: 500 })
  const done = claimedSet(identityKey)
  let claimed = 0
  let sats = 0
  for (const item of items) {
    if (done.has(item.id)) continue
    const tx = Transaction.fromBEEF(item.beef)
    const pay = await socialPaymentOutput(identityKey, item.keyID)
    const indexes = tx.outputs.map((o, i) => (o.lockingScript.toHex() === pay.lockingScript ? i : -1)).filter((i) => i >= 0)
    if (indexes.length === 0) continue
    try {
      await wallet.internalizeAction({
        tx: tx.toAtomicBEEF(),
        outputs: indexes.map((outputIndex) => ({
          outputIndex,
          protocol: 'wallet payment' as const,
          paymentRemittance: { derivationPrefix: pay.derivationPrefix, derivationSuffix: pay.derivationSuffix, senderIdentityKey: ANYONE_IDENTITY_KEY }
        })),
        description: `BSV Zone ${item.type} payment`
      }, env.originator)
      claimed++
      sats += item.paidSats
    } catch {
      // Already in the wallet or not yet confirmable: mark as seen only on success.
      continue
    }
    done.add(item.id)
  }
  try { localStorage.setItem(claimedKey(identityKey), JSON.stringify([...done])) } catch { /* storage unavailable */ }
  return { claimed, sats }
}
