import { ZoneWallet } from '@bsvzone/shared'
import { env } from '../env'
import { approveSpend } from './builtin/approve'
import { apiChain } from './builtin/chain'
import { backedUpCached, deviceStore, hasWallet, loadBackedUp, readPhrase, matchNetwork, walletChanged } from './builtin/device'
import type { ConnectedWallet, Detection, WalletAdapter } from './types'
import { SITE } from '../brand'

let current: ZoneWallet | undefined
/** The built-in wallet, while it is the connected one. */
export const builtinWallet = (): ZoneWallet | undefined => current
export function closeBuiltin (): void { current = undefined }

const REFRESH_MS = 60_000
let timer: ReturnType<typeof setInterval> | undefined

/**
 * The BSV Zone wallet: made in this browser from twelve words, for people who
 * arrive without a BSV wallet (spec §3.3). Keys stay on this device.
 */
export const builtinAdapter: WalletAdapter = {
  id: 'builtin',
  name: `${SITE} wallet`,
  note: 'Built in, nothing to install',
  installUrl: '/wallet',

  async detect (): Promise<Detection> {
    if (typeof window === 'undefined' || typeof indexedDB === 'undefined') return 'not-found'
    return (await hasWallet()) ? 'available' : 'not-found'
  },

  async connect (): Promise<ConnectedWallet> {
    const phrase = await readPhrase()
    await loadBackedUp()
    // Never show testnet coins as a mainnet balance (or the reverse) after the site changes network.
    await matchNetwork(env.network)
    const wallet = new ZoneWallet({
      phrase,
      network: env.network,
      store: deviceStore,
      chain: apiChain,
      approve: approveSpend,
      // One payment at a time across every open tab of this browser.
      exclusive: async (work) => (typeof navigator !== 'undefined' && navigator.locks != null ? await navigator.locks.request('bsvzone-wallet', work) : await work()),
      receiveBlocked: () => (backedUpCached() ? undefined : 'Back up your wallet first: write down your twelve words on the Wallet page. Then you can receive money.'),
      onChange: walletChanged
    })
    current = wallet
    // Learn of deposits now and while the page stays open.
    void wallet.sync().catch(() => {})
    if (timer != null) clearInterval(timer)
    timer = setInterval(() => {
      if (current !== wallet) { if (timer != null) clearInterval(timer); return }
      if (document.visibilityState === 'visible') void wallet.sync().catch(() => {})
    }, REFRESH_MS)
    return { adapter: 'builtin', wallet: wallet.asWallet(), identityKey: wallet.identityKey }
  }
}
