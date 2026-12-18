import type { WalletInterface } from '@bsv/sdk'

export type AdapterId = 'builtin' | 'yours' | 'brc100'

export interface ConnectedWallet {
  adapter: AdapterId
  /** BRC-100 wallet interface: payments, encryption, receipts and earnings all use this. */
  wallet: WalletInterface
  /** Wallet identity key: the BSV Zone account ID. */
  identityKey: string
}

export type Detection = 'available' | 'not-found' | 'outdated'

/**
 * One way of connecting a wallet (spec §3.1). Every adapter must return a
 * wallet that can pay several outputs in one transaction (fee + team splits).
 */
export interface WalletAdapter {
  id: AdapterId
  name: string
  note: string
  /** Where to get the wallet if it is not installed. */
  installUrl: string
  /** Quick, prompt-free check of whether this wallet is reachable. */
  detect: () => Promise<Detection>
  /** Ask the wallet to connect; may show a wallet prompt. */
  connect: (originator: string) => Promise<ConnectedWallet>
}
