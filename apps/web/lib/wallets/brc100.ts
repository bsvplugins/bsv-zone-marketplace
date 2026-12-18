import { WalletClient } from '@bsv/sdk'
import { env } from '../env'
import type { ConnectedWallet, Detection, WalletAdapter } from './types'
import { SITE } from '../brand'

/** Desktop and mobile BRC-100 wallets, tried in this order. The browser extension (window.CWI) is left to the Yours adapter. */
const SUBSTRATES = ['json-api', 'secure-json-api', 'Cicada', 'react-native', 'XDM'] as const
type Substrate = typeof SUBSTRATES[number]

const PROBE_MS = 1500

async function probe (substrate: Substrate, originator: string): Promise<WalletClient | undefined> {
  try {
    // Some substrates throw on construction when their bridge is absent (e.g. react-native outside the app).
    const client = new WalletClient(substrate, originator)
    await Promise.race([
      client.getVersion({}),
      new Promise((_resolve, reject) => setTimeout(() => reject(new Error('timeout')), substrate === 'XDM' ? 4000 : PROBE_MS))
    ])
    return client
  } catch {
    return undefined
  }
}

/** First reachable desktop/mobile wallet, without any permission prompt. */
async function findWallet (originator: string): Promise<WalletClient | undefined> {
  const fast = await Promise.all(SUBSTRATES.filter((s) => s !== 'XDM').map(async (s) => await probe(s, originator)))
  return fast.find((c) => c != null) ?? await probe('XDM', originator)
}

/**
 * BRC-100 wallets: BSV Desktop (local JSON API), BSV Browser (embedded page
 * bridge), and any other wallet that implements the standard interface.
 */
export const brc100Adapter: WalletAdapter = {
  id: 'brc100',
  name: 'BRC-100 wallets',
  note: 'BSV Desktop, BSV Browser and others',
  installUrl: 'https://hub.bsvblockchain.org/brc/wallet/0100',

  async detect (): Promise<Detection> {
    if (typeof window === 'undefined') return 'not-found'
    return (await findWallet(env.originator)) != null ? 'available' : 'not-found'
  },

  async connect (originator: string): Promise<ConnectedWallet> {
    const wallet = await findWallet(originator)
    if (wallet == null) throw new Error(`No BRC-100 wallet found. Open BSV Desktop, or visit ${SITE} inside BSV Browser.`)
    await wallet.waitForAuthentication()
    const { publicKey } = await wallet.getPublicKey({ identityKey: true })
    return { adapter: 'brc100', wallet, identityKey: publicKey }
  }
}
