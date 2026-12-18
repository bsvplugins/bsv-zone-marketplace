import type { Metadata } from 'next'
import Link from 'next/link'
import { LegalPage } from '@/components/LegalPage'
import { connection } from 'next/server'
import { SitePageView } from '@/components/SitePageView'
import { SITE, brand } from '@/lib/brand'

export const metadata: Metadata = { title: 'Privacy', description: brand.operator ? `How ${SITE} handles your information.` : 'What BSV Zone knows about you, what is public on the blockchain, and what we never collect.', alternates: { canonical: '/privacy' } }

async function BsvZonePrivacyPage () {
  return (
    <LegalPage title="Privacy" updated="2026-12-10">
      <p>BSV Zone is built to know as little about you as possible. There’s no email sign-up, no password and no identity documents: your wallet is your account.</p>

      <h2>What we store</h2>
      <ul>
        <li><strong>Your profile:</strong> your wallet’s public identity key, the display name and handle you choose, and your signed acceptance of the Terms.</li>
        <li><strong>What you do here:</strong> your listings, purchases, licences, pledges, comments, follows and reports, linked to your identity key.</li>
        <li><strong>Notifications:</strong> if you turn them on, the push subscription your browser gives us.</li>
        <li><strong>Server logs:</strong> your IP address and the pages or API routes requested, used to keep the service running and to limit abuse.</li>
      </ul>

      <h2>What is public and permanent</h2>
      <p>Listings, covers, some files, payments, licences, comments, likes, follows and takedowns are recorded on the BSV blockchain or its overlay network. Anyone can read them, and <strong>they can’t be edited or deleted</strong>, by you or by us. Don’t put personal information in titles, descriptions, comments or files you publish.</p>

      <h2>What we never collect</h2>
      <ul>
        <li>Your private keys or seed phrase. They stay in your wallet. This includes the BSV Zone wallet: its twelve words are made and kept in your browser, and we never receive them or any copy of them, so we can’t recover a wallet for you.</li>
        <li>Your name, address or identity documents, unless you choose to send them to us.</li>
        <li>Advertising or tracking data. BSV Zone has no ads, analytics trackers or third-party cookies.</li>
      </ul>

      <h2>On your device</h2>
      <p>Your browser keeps small settings for you: your currency, saved items and searches, watch progress, which creators you follow (a cookie, so pages can show them), files you saved for offline use, and unfinished uploads. They stay on your device, and clearing your browser’s site data removes them. A BSV Zone wallet is kept the same way, so clearing site data takes the wallet off that device too: your twelve words are the only way to bring it back. If you open someone’s referral link, your browser also remembers their public key for that listing for 30 days, so they can be rewarded if you buy. Links you share from a listing that offers a reward include your own public identity key.</p>

      <h2>Others involved</h2>
      <ul>
        <li><strong>Your wallet</strong> handles your keys and payments under its own terms.</li>
        <li><strong>Storage hosts and blockchain services</strong> deliver files and confirm transactions. Your browser may connect to them directly, so they can see your IP address.</li>
        <li><strong>The BSV Zone wallet</strong> can’t reach the Bitcoin SV network from your browser, so our servers pass its requests on: looking up what your wallet address holds, and sending payments you have signed. We see your wallet address and IP address when this happens, and like any request it appears in our server logs.</li>
        <li><strong>Buying BSV with a card</strong>, where it is offered, is done by Ramp Network, not by us. When you open your wallet’s Add funds section we ask Ramp whether it serves your location, which passes your IP address to Ramp. If you choose to buy, you deal with Ramp directly: it takes your payment, checks your identity under its own terms and privacy policy, and learns your wallet address so it can send the BSV. We never see your card or your identity documents.</li>
        <li><strong>Our hosting provider</strong> runs the servers.</li>
      </ul>
      <p>We don’t sell your information. We share it only when the law requires it, or to deal with illegal content.</p>

      <h2>Cookies</h2>
      <p>We set one cookie of our own, which remembers the creators you follow so pages can show them. Everything else listed above is kept in your browser’s storage. None of it is used for advertising or analytics, and no other company sets cookies through this site, so there is nothing to opt in or out of.</p>

      <h2>If you’re in the EU or UK</h2>
      <p>Under the GDPR and UK GDPR we process the information above to provide the service you asked for (our contract with you), to keep it secure and deal with illegal content (our legitimate interests), and to meet legal duties. You have the right to see, correct, export or delete what we hold about you, to object to or restrict how we use it, and to complain to your data protection authority. We keep server logs for a short period and account records for as long as your profile exists. Records on the blockchain are outside our control and can’t be erased.</p>

      <h2>Your choices</h2>
      <p>You can ask us what we hold against your identity key, or ask us to delete your profile and the records we keep on our servers, by emailing <a href="mailto:support@bsv.zone">support@bsv.zone</a> from a message signed by your wallet or sent with proof you control it. We can’t remove anything from the blockchain.</p>

      <p>See also our <Link href="/terms">Terms</Link>.</p>
    </LegalPage>
  )
}

/** On an independent marketplace this address shows the operator's own page instead (spec §13.22). */
export default async function PrivacyPage () {
  if (brand.operator) { await connection(); return <SitePageView slug="privacy" /> }
  return <BsvZonePrivacyPage />
}
