import type { Metadata } from 'next'
import Link from 'next/link'
import { MAX_REFERRAL_BPS, MAX_FILE_BYTES, PLATFORM_FEE_BPS } from '@bsvzone/shared'
import { LegalPage } from '@/components/LegalPage'
import { SITE } from '@/lib/brand'

export const metadata: Metadata = { title: 'Creator guide', description: `How to publish, price, share and get paid on ${SITE}: access models, team splits, resale royalties, referrals and promotion.`, alternates: { canonical: '/guide' } }

/** How publishing and getting paid work. Every claim here must match the publish form and the Terms. */
export default function GuidePage () {
  const fee = PLATFORM_FEE_BPS / 100
  return (
    <LegalPage title="Creator guide" updated="2026-12-09">
      <p>Publish a video, a track, an ebook or any file, set your price, and get paid straight to your wallet on every sale. BSV Zone takes {fee}%. There’s no approval queue and no payout schedule.</p>

      <h2>1. Before you publish</h2>
      <ul>
        <li><Link href="/connect">Connect your wallet</Link>, choose a display name and handle, and sign the Terms once. New to BSV? Start with <Link href="/start">Get started</Link>.</li>
        <li>Only publish work you own or have the rights to. What you write to the blockchain is public and permanent: a listing can be hidden on {SITE}, but never erased.</li>
        <li>Have a cover image ready. Listings with a cover are the ones people open.</li>
      </ul>

      <h2>2. Publish</h2>
      <ul>
        <li>Go to <Link href="/publish">Publish</Link>, choose your file, and add a title, description, category and tags. These are how people find it.</li>
        <li>Every file you publish is written to the BSV blockchain itself, up to {Math.round(MAX_FILE_BYTES / 1024 / 1024 / 1024)} GB. The network charges a one-off fee by size, shown before you sign; BSV Zone takes none of it. (Some earlier listings keep their file with a storage host, fingerprinted on-chain.)</li>
        <li>Paid files are encrypted in your browser before they leave it. Buyers get the key only after their payment is verified.</li>
        <li>For videos you can add a subtitle file (.vtt or .srt). Viewers choose whether to show them. Subtitles are public, like your cover.</li>
        <li>Your wallet asks you to approve the network fee for writing the file and the listing. If an upload is interrupted, come back to Publish in the same browser and it resumes.</li>
      </ul>

      <h2>3. Choose how people pay</h2>
      <ul>
        <li><strong>Free:</strong> anyone can open it. Good for trailers and samples.</li>
        <li><strong>Buy to own:</strong> one payment, kept for good, with a licence the buyer holds in their wallet.</li>
        <li><strong>Pay per view or Rent:</strong> one payment unlocks it for a set time.</li>
        <li><strong>Pay per chapter</strong> (EPUB ebooks): the book is split by its own contents list. Readers start free, then pay for each chapter they open, or the rest of the book at once. They read it here in the app.</li>
        <li><strong>Pay as you go</strong> (video and audio): people pay per minute they actually play, starting free. Sub-cent payments like this are what BSV is built for.</li>
      </ul>
      <p>Prices are set in BSV; buyers also see an estimate in their own currency.</p>

      <h2>4. Share the money</h2>
      <ul>
        <li><strong>Team split:</strong> add each collaborator’s identity key and percentage. Every sale pays everyone at once, in the same transaction. Nobody has to forward anything.</li>
        <li><strong>Resale royalty:</strong> on Buy to own, you can let buyers resell, gift or lend their copy, and take a royalty of up to 50% on every resale.</li>
        <li><strong>Referral reward:</strong> offer up to {MAX_REFERRAL_BPS / 100}% to anyone whose share link brings a buyer. Fans get a personal link from the Share button, and they’re paid in the sale itself. It comes out of your side, not the buyer’s.</li>
      </ul>

      <h2>5. Get it seen</h2>
      <ul>
        <li><strong>Share and embed:</strong> every listing has a Share button and an Embed button. Paste the embed code into your own site or blog to show the listing with a buy button.</li>
        <li><strong>Series and bundles:</strong> in <Link href="/studio">Studio</Link>, group episodes, an album or a course into a series page. If every part is Buy to own, set a bundle price for the lot.</li>
        <li><strong>Discount codes:</strong> in Studio, make a code for a launch or a sale and share it with your audience. Buyers enter it when they buy.</li>
        <li><strong>Membership:</strong> in Studio, set one price for 30 days of everything you sell on your own. Fans join from your creator page and pay again when they want to stay; nothing renews by itself.</li>
        <li><strong>Pre-sales:</strong> raise the money first. Backers pledge, and the pledges are released to you only if you reach your goal.</li>
        <li><strong>Promote:</strong> open your listing and press Promote to pay a daily price for a place in the “Promoted” row at the top of its section.</li>
        <li><strong>Ratings:</strong> buyers can rate what they bought. Good ratings show on your listing and help it rank under Top rated.</li>
      </ul>

      <h2>6. Collect your earnings</h2>
      <ul>
        <li>Each sale pays your share to a fresh address only your wallet can spend. Open <Link href="/vault?folder=earnings">Earnings</Link> in your vault and collect them into your wallet.</li>
        <li><Link href="/studio">Studio</Link> shows your sales, earnings and best sellers.</li>
        <li>Blockchain payments are final, so there are no chargebacks. You’re responsible for any tax on what you earn.</li>
      </ul>

      <h2>7. Rules</h2>
      <p>No illegal content, no pirated work, no malware, no scams. Listings can be reported, hidden by moderators and, for illegal content, stopped from unlocking. The full rules are in the <Link href="/terms">Terms</Link>.</p>

      <p>Questions? See <Link href="/support">Support</Link>.</p>
    </LegalPage>
  )
}
