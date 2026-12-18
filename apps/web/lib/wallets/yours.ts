import { WalletClient } from '@bsv/sdk'
import type { ConnectedWallet, Detection, WalletAdapter } from './types'
import { SITE } from '../brand'

/**
 * Yours Wallet (Chrome extension). Current versions inject a BRC-100 wallet as
 * `window.CWI`, so the SDK's 'window.CWI' substrate talks to it directly.
 * Older versions only exposed the deprecated `window.yours` provider.
 */
export const yoursAdapter: WalletAdapter = {
  id: 'yours',
  name: 'Yours Wallet',
  note: 'Chrome extension',
  installUrl: 'https://yours.org',

  async detect (): Promise<Detection> {
    if (typeof window === 'undefined') return 'not-found'
    const w = window as unknown as { CWI?: unknown; yours?: unknown }
    if (w.CWI != null) return 'available'
    if (w.yours != null) return 'outdated'
    return 'not-found'
  },

  async connect (originator: string): Promise<ConnectedWallet> {
    if ((await this.detect()) === 'outdated') {
      throw new Error(`This version of Yours Wallet is out of date. Update it to connect to ${SITE}.`)
    }
    const wallet = new WalletClient('window.CWI', originator)
    await wallet.waitForAuthentication()
    const { publicKey } = await wallet.getPublicKey({ identityKey: true })
    return { adapter: 'yours', wallet, identityKey: publicKey }
  }
}
