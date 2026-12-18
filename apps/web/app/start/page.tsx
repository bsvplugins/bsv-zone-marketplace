import type { Metadata } from 'next'
import Link from 'next/link'
import { LegalPage } from '@/components/LegalPage'
import { env } from '@/lib/env'
import { SITE } from '@/lib/brand'

export const metadata: Metadata = { title: 'Get started', description: `New to BSV? Get a wallet, add a little BSV and make your first purchase on ${SITE} in a few minutes.`, alternates: { canonical: '/start' } }

/** First-purchase path for visitors with no wallet or no BSV. Wallet links must match lib/wallets. */
export default function StartPage () {
  const testnet = env.network !== 'mainnet'
  return (
    <LegalPage title="Get started" updated="2026-12-13">
      <p>{SITE} has no sign-up form. You pay creators straight from your own wallet, so all you need is a wallet and a small amount of BSV. It takes a few minutes.</p>

      <h2>1. Get a wallet</h2>
      <ul>
        <li><strong><Link href="/wallet">The {SITE} wallet</Link></strong> is built into this site: nothing to install. It is made in your browser in about a minute, and you write down twelve words as its backup.</li>
        <li><strong><a href="https://yours.org" target="_blank" rel="noreferrer">Yours Wallet</a></strong> is a free extension for Chrome and other Chromium browsers. Install it, create a wallet and write down the recovery phrase it shows you.</li>
        <li><strong><a href="https://metanet.bsvb.tech/" target="_blank" rel="noreferrer">Metanet Desktop</a></strong>, or any other BRC-100 wallet, works too. Start it before you connect.</li>
      </ul>
      <p>Your recovery phrase is the only way back into your wallet. Keep it offline and never share it. {SITE} never sees it and can’t recover it.</p>

      <h2>2. Add some BSV</h2>
      {testnet
        ? (
          <>
            <p><strong>{SITE} is running on the BSV test network right now.</strong> Test coins are free and have no value, so you can try everything without spending money.</p>
            <ul>
              <li>The {SITE} wallet is already on testnet. With another wallet, switch it to <strong>testnet</strong> in its settings.</li>
              <li>Copy your wallet’s receive address and ask a BSV testnet faucet for coins, or email <a href="mailto:support@bsv.zone">support@bsv.zone</a> with the address and we’ll send some.</li>
            </ul>
          </>
          )
        : (
          <>
            <p>Most things on {SITE} cost cents, so a few dollars’ worth is plenty to start.</p>
            <ul>
              <li><strong>Pay by card:</strong> with a {SITE} wallet, open <Link href="/wallet">your wallet</Link> and choose Add funds. Where it is offered, you can buy BSV by card through Ramp Network and it arrives in your wallet.</li>
              <li><strong>Buy it:</strong> buy BSV on an exchange that serves your country, then withdraw it to your wallet’s receive address. Check the address twice: blockchain payments can’t be reversed.</li>
              <li><strong>Receive it:</strong> anyone with BSV can send some to your receive address.</li>
              <li><strong>Earn it:</strong> publish something of your own and get paid in BSV.</li>
            </ul>
            <p>BSV is a digital currency whose price moves. Only put in what you plan to spend.</p>
          </>
          )}

      <h2>3. Connect and buy</h2>
      <ul>
        <li><Link href="/connect">Connect your wallet</Link>, choose a display name and sign the Terms once.</li>
        <li>Open any listing and press the buy button. Your wallet shows the exact amount and asks you to approve it.</li>
        <li>The file unlocks as soon as the payment is seen (larger purchases wait for one confirmation, usually a few minutes), and stays in <Link href="/vault?folder=purchases">your purchases</Link>.</li>
      </ul>

      <h2>Want to sell?</h2>
      <p>Connect the same way, then <Link href="/publish">publish</Link> a video, track, ebook or file and set your price. Each sale pays you directly, in the same transaction.</p>

      <p>Stuck? See <Link href="/support">Support</Link>.</p>
    </LegalPage>
  )
}
