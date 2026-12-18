import type { Metadata } from 'next'
import Link from 'next/link'
import { PLATFORM_FEE_BPS } from '@bsvzone/shared'
import { LegalPage } from '@/components/LegalPage'
import { SITE } from '@/lib/brand'

export const metadata: Metadata = { title: 'Support', description: `Help with wallets, buying, publishing, reports and takedowns on ${SITE}, and how to reach us.`, alternates: { canonical: '/support' } }

const MAIL = 'support@bsv.zone'

/** Help and contact. Answers must match the Terms (app/terms) and how the product actually behaves. */
export default function SupportPage () {
  return (
    <LegalPage title="Support" updated="2026-12-09">
      <p>Most questions are answered below. For anything else, email <a href={`mailto:${MAIL}`}>{MAIL}</a> and include the page address and, for a payment, its transaction ID (TXID).</p>

      <h2>Getting started</h2>
      <ul>
        <li><strong>I’m new to BSV.</strong> Follow <Link href="/start">Get started</Link>: a wallet, a little BSV, then your first purchase.</li>
        <li><strong>Do I need an account?</strong> No. Your BSV wallet is your account. <Link href="/connect">Connect a wallet</Link> (Yours Wallet or any BRC-100 wallet) and sign the Terms once. There’s no email, password or ID check.</li>
        <li><strong>My wallet won’t connect.</strong> Check the wallet is unlocked and set to the same network as {SITE}, allow this site when the wallet asks, then reload the page. Desktop wallets must be running before you press Connect.</li>
        <li><strong>I lost my wallet or seed phrase.</strong> We never hold your keys and can’t recover them. Your purchases and listings belong to that wallet, so restore it from its backup.</li>
      </ul>

      <h2>Buying</h2>
      <ul>
        <li><strong>How do payments work?</strong> Your wallet pays the creator directly in one BSV transaction. Prices are in BSV; other currencies shown are estimates.</li>
        <li><strong>I paid but can’t open the file.</strong> Open <Link href="/vault?folder=purchases">your purchases</Link> with the same wallet you paid from and try again. If it still fails, email us the TXID.</li>
        <li><strong>Can I get a refund?</strong> Blockchain payments are final, so we can’t reverse one. If a listing isn’t what it said, contact the creator and use the Report button on the listing.</li>
      </ul>

      <h2>Publishing</h2>
      <ul>
        <li><strong>How do I publish and get paid?</strong> The <Link href="/guide">Creator guide</Link> walks through it: publishing, pricing, splits, referrals, promotion and collecting earnings.</li>
        <li><strong>What does it cost?</strong> BSV Zone takes a {PLATFORM_FEE_BPS / 100}% fee from each sale, in the same transaction that pays you. You also pay the network fee to write your file to the blockchain.</li>
        <li><strong>My upload stopped part-way.</strong> Go back to <Link href="/publish">Publish</Link> in the same browser: unfinished uploads resume from where they stopped.</li>
        <li><strong>Can I delete a listing?</strong> Records written to the blockchain are permanent and public, so a listing can’t be erased. To have one hidden on {SITE}, email us from the wallet that published it.</li>
        <li><strong>What is a referral reward?</strong> A percentage you can offer when you publish. Anyone who shares your listing with their wallet connected gets a personal link, and is paid that share of the price, in the sale transaction, when someone buys through it. It comes out of your side, not the buyer’s.</li>
        <li><strong>How do I get the verified badge?</strong> In Studio, tell us who you are and pay the one-off review fee. A moderator checks each request by hand. The fee pays for the review, so it isn’t returned if the request is declined.</li>
        <li><strong>Can I promote my listing?</strong> Yes. Open your listing with your wallet connected and press Promote. You pay a daily price in BSV for a place in the marked “Promoted” row at the top of its section. Promotions can’t be refunded.</li>
        <li><strong>How do I split a sale with others?</strong> Add each person’s identity key and percentage when you publish. Everyone is paid in the same transaction.</li>
      </ul>

      <h2>Reports and takedowns</h2>
      <ul>
        <li><strong>Report a listing</strong> with the Report button on its page, or email us its address.</li>
        <li><strong>Copyright complaints:</strong> email the work, the listing’s address, your contact details and a statement that you own the rights or act for the owner.</li>
        <li><strong>My listing was hidden or my account suspended.</strong> Email us and we’ll review it.</li>
      </ul>

      <h2>Contact</h2>
      <p>Email <a href={`mailto:${MAIL}`}>{MAIL}</a>. Never send us your seed phrase or private keys; we will never ask for them.</p>

      <p>See also our <Link href="/terms">Terms</Link> and <Link href="/privacy">Privacy notice</Link>.</p>
    </LegalPage>
  )
}
