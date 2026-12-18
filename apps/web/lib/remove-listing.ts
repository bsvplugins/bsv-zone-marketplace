import { PushDrop, Transaction, type AuthFetch, type WalletInterface } from '@bsv/sdk'
import { LISTING_LOOKUP_SERVICE, LISTING_PROTOCOL, LISTING_TOPIC, checkListingToken, toBase64 } from '@bsvzone/shared'
import { apiAuthed } from './api'
import { env } from './env'
import { overlayBroadcaster, overlayResolver } from './overlay'

/**
 * A creator takes their own listing off sale.
 *
 * A listing is a token on BSV that only its creator's wallet can spend, and spending it is the removal:
 * the overlay drops a spent token, so the listing disappears from every BSV Zone host. The API is told
 * with the same transaction. People who already bought keep their access.
 *
 * The steps are kept apart on purpose. Once the wallet has spent the token it cannot be spent again, so
 * telling the overlay and the API is retried here rather than left to fail with the token already gone.
 */
export async function removeListing (wallet: WalletInterface, authFetch: AuthFetch, listingId: string, note: (msg: string) => void = () => {}): Promise<void> {
  note('Finding the listing on BSV…')
  const answer = await overlayResolver().query({ service: LISTING_LOOKUP_SERVICE, query: { id: listingId } }, 8000)
  const found = answer.type === 'output-list' ? answer.outputs.find((o) => `${Transaction.fromBEEF(o.beef).id('hex')}.${o.outputIndex}` === listingId) : undefined
  if (found == null) throw new Error('This listing is no longer on BSV Zone. It may already have been removed.')
  const sourceTx = Transaction.fromBEEF(found.beef)
  const out = sourceTx.outputs[found.outputIndex]
  const check = await checkListingToken(out.lockingScript)
  if (!check.ok || check.fields.keyID == null) throw new Error('Could not read this listing’s token')
  const { publicKey: me } = await wallet.getPublicKey({ identityKey: true }, env.originator)
  if (check.fields.creatorKey !== me) throw new Error('Only the wallet that published this listing can remove it')

  note('Approve the removal in your wallet…')
  const unlocker = new PushDrop(wallet, env.originator).unlock(LISTING_PROTOCOL, check.fields.keyID, 'anyone', 'all', false, out.satoshis, out.lockingScript)
  const { signableTransaction } = await wallet.createAction({
    description: 'Remove BSV Zone listing',
    inputBEEF: found.beef,
    inputs: [{ outpoint: listingId, unlockingScriptLength: await unlocker.estimateLength(), inputDescription: 'The listing token' }],
    options: { randomizeOutputs: false }
  }, env.originator)
  if (signableTransaction == null) throw new Error('The wallet did not return a transaction to sign')
  const tx = Transaction.fromAtomicBEEF(signableTransaction.tx)
  tx.inputs[0].sourceTransaction = sourceTx
  const unlockingScript = await unlocker.sign(tx, 0)
  const signed = await wallet.signAction({ reference: signableTransaction.reference, spends: { 0: { unlockingScript: unlockingScript.toHex() } } }, env.originator)
  if (signed.tx == null) throw new Error('The wallet did not return the signed transaction')
  const spend = Array.from(signed.tx)

  // From here the token is spent. Tell the overlay (so it stops listing it) and the API (so search does too).
  note('Removing it from BSV Zone…')
  let overlayError: unknown
  for (let attempt = 0; attempt < 3; attempt++) {
    try { await Transaction.fromAtomicBEEF(spend).broadcast(overlayBroadcaster([LISTING_TOPIC])); overlayError = undefined; break } catch (e) { overlayError = e; await new Promise((r) => setTimeout(r, 1500)) }
  }
  const res = await apiAuthed<{ error?: string }>(authFetch, `/listings/${encodeURIComponent(listingId)}/remove`, { method: 'POST', body: { beef: toBase64(spend) } })
  // 404 is fine: a listing that only ever lived on the overlay has nothing to remove in the API.
  if (res.status >= 400 && res.status !== 404) throw new Error(res.data?.error ?? 'The listing token is spent, but BSV Zone could not record the removal. It will disappear once the overlay sees the spend.')
  if (overlayError != null) throw new Error('The listing token is spent and the listing is closed to new buyers, but the overlay did not confirm. It may show for a little longer.')
}
