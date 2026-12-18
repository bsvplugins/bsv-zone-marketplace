import type { WalletInterface } from '@bsv/sdk'
import { MessageBoxClient } from '@bsv/message-box-client'
import { SHARE_MESSAGE_BOX, fromBase64, toBase64 } from '@bsvzone/shared'
import { env } from './env'

export interface ShareMessage {
  listingId: string
  title: string
  /** base64 content key; the message body is encrypted to the recipient. */
  key?: string
}

function client (wallet: WalletInterface): MessageBoxClient {
  return new MessageBoxClient({ walletClient: wallet, networkPreset: env.network, originator: env.originator })
}

/** Share link with the content key in the URL fragment, which never reaches a server (spec §8). */
export function shareLink (origin: string, listingId: string, key?: number[]): string {
  const base = `${origin}/f/${encodeURIComponent(listingId)}`
  if (key == null) return base
  return `${base}#${toBase64(key).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`
}

export function keyFromFragment (fragment: string): number[] {
  const b64 = fragment.replace(/^#/, '').replace(/-/g, '+').replace(/_/g, '/')
  return fromBase64(b64 + '='.repeat((4 - (b64.length % 4)) % 4))
}

/** Send a file privately to another identity key via MessageBox. */
export async function sendShare (wallet: WalletInterface, recipientIdentityKey: string, msg: ShareMessage): Promise<void> {
  await client(wallet).sendMessage({ recipient: recipientIdentityKey, messageBox: SHARE_MESSAGE_BOX, body: msg as unknown as object })
}

/** "Shared with me": incoming shares, decrypted by the client. */
export async function listShares (wallet: WalletInterface): Promise<Array<{ messageId: string; sender: string; share: ShareMessage }>> {
  const messages = await client(wallet).listMessages({ messageBox: SHARE_MESSAGE_BOX })
  return messages.map((m) => ({
    messageId: m.messageId,
    sender: m.sender,
    share: (typeof m.body === 'string' ? JSON.parse(m.body) : m.body) as ShareMessage
  }))
}
