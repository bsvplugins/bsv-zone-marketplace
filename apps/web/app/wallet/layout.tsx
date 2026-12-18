import type { Metadata } from 'next'
import type { ReactNode } from 'react'

/** The built-in wallet page (spec §3.3): personal, so kept out of search results. */
export const metadata: Metadata = { title: 'Wallet', robots: { index: false, follow: false } }

export default function WalletLayout ({ children }: { children: ReactNode }): ReactNode {
  return children
}
