import type { WalletProtocol } from '@bsv/sdk'

/** Wallet protocol that wraps content keys of files saved for offline use (spec §13.8). */
export const OFFLINE_PROTOCOL: WalletProtocol = [2, 'bsvzone offline']
