import { PushDrop, Transaction, type WalletInterface, type WalletProtocol } from '@bsv/sdk'
import { overlayBroadcaster } from './overlay'
import { env } from './env'

/**
 * Spend a PushDrop token this wallet owns (locked with counterparty 'anyone',
 * forSelf) and tell the overlay topic, which drops the spent output. Used to
 * withdraw social actions and reverse takedowns.
 */
export async function spendAnyoneToken (
  wallet: WalletInterface,
  token: { beef: number[], outputIndex: number, keyID: string },
  protocolID: WalletProtocol,
  topic: string,
  description: string
): Promise<number[] | undefined> {
  const sourceTx = Transaction.fromBEEF(token.beef)
  const outpoint = `${sourceTx.id('hex')}.${token.outputIndex}`
  const unlocker = new PushDrop(wallet, env.originator).unlock(protocolID, token.keyID, 'anyone', 'all', false, sourceTx.outputs[token.outputIndex].satoshis, sourceTx.outputs[token.outputIndex].lockingScript)
  const { signableTransaction } = await wallet.createAction({
    description,
    inputBEEF: token.beef,
    inputs: [{ outpoint, unlockingScriptLength: await unlocker.estimateLength(), inputDescription: description }],
    options: { randomizeOutputs: false }
  }, env.originator)
  if (signableTransaction == null) throw new Error('Wallet did not return a transaction to sign')
  const tx = Transaction.fromAtomicBEEF(signableTransaction.tx)
  tx.inputs[0].sourceTransaction = sourceTx
  const unlockingScript = await unlocker.sign(tx, 0)
  const signed = await wallet.signAction({ reference: signableTransaction.reference, spends: { 0: { unlockingScript: unlockingScript.toHex() } } }, env.originator)
  if (signed.tx != null) await Transaction.fromAtomicBEEF(signed.tx).broadcast(overlayBroadcaster([topic]))
  return signed.tx != null ? Array.from(signed.tx) : undefined
}
