import { brc100Adapter } from './brc100'
import { builtinAdapter } from './builtin'
import type { AdapterId, WalletAdapter } from './types'
import { yoursAdapter } from './yours'

export type { AdapterId, ConnectedWallet, Detection, WalletAdapter } from './types'

/** Wallets offered on the Connect screen, in display order. */
export const walletAdapters: WalletAdapter[] = [builtinAdapter, yoursAdapter, brc100Adapter]

export const getAdapter = (id: AdapterId): WalletAdapter | undefined => walletAdapters.find((a) => a.id === id)
