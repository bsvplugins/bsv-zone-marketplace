import type { Metadata } from 'next'
import Link from 'next/link'
import { COPYRIGHT_STRIKES_LIMIT, MINIMUM_AGE, PLATFORM_FEE_BPS, TERMS_STATEMENT, TERMS_VERSION } from '@bsvzone/shared'
import { LegalPage } from '@/components/LegalPage'
import { connection } from 'next/server'
import { SitePageView } from '@/components/SitePageView'
import { SITE, brand } from '@/lib/brand'

export const metadata: Metadata = { title: 'Terms', description: brand.operator ? `The terms for using ${SITE}.` : 'The terms for publishing, buying and sharing files on BSV Zone.', alternates: { canonical: '/terms' } }

/** The Terms users accept with a wallet signature (spec §3.2). Change the text only together with TERMS_VERSION. */
async function BsvZoneTermsPage () {
  return (
    <LegalPage title="Terms" updated={TERMS_VERSION}>
      <p>BSV Zone is a place to publish, sell, buy and share digital files (video, audio, ebooks and other files) using the Bitcoin SV (BSV) blockchain. These Terms are the agreement between you and BSV Zone (“we”, “us”). By connecting a wallet and signing the statement below, you accept them.</p>
      <blockquote>{TERMS_STATEMENT}</blockquote>

      <h2>1. Your account is your wallet</h2>
      <ul>
        <li>You use BSV Zone with your own BSV wallet. Your wallet’s identity key is your account. We never see your private keys or seed phrase, and we can’t recover them for you.</li>
        <li>You must be {MINIMUM_AGE} or over, and legally able to enter into this agreement where you live, to create a profile, publish, sell or buy. BSV Zone is not for children to use on their own.</li>
        <li>You’re responsible for everything done with your wallet on BSV Zone, and for keeping it secure.</li>
      </ul>

      <h2>2. What you publish</h2>
      <ul>
        <li>You keep ownership of what you publish. You confirm that you own it or have the rights to publish and sell it, and that it’s lawful where you live and where you offer it.</li>
        <li>You give us permission to list, index, display, deliver and promote your listing on BSV Zone, including its title, description and cover.</li>
        <li>Listings, covers and some files are written to the public BSV blockchain. <strong>Blockchain records are permanent and public.</strong> We can hide a listing on BSV Zone, but nobody can erase what’s on the chain.</li>
      </ul>

      <h2>3. What isn’t allowed</h2>
      <p>You must not publish, sell or share:</p>
      <ul>
        <li>anything illegal, including child sexual abuse material or content that sexualises minors;</li>
        <li>content you don’t have the rights to, including pirated films, music, books or software;</li>
        <li>malware, or files meant to harm devices, steal data or defraud people;</li>
        <li>private information about other people without their permission;</li>
        <li>anything that breaks the <Link href="/child-safety">Child Safety Policy</Link>, which is part of these Terms;</li>
        <li>content suitable only for adults, including pornography and graphic violence: BSV Zone has no adults-only section;</li>
        <li>terrorist or violent extremist content, or intimate images of a person shared without their consent;</li>
        <li>scams, impersonation, or misleading listings.</li>
      </ul>
      <p>Every listing must carry an accurate audience rating.</p>
      <p>You also must not attack, overload or try to get around the security or payment rules of BSV Zone.</p>

      <h2>4. Payments and fees</h2>
      <ul>
        <li>Prices are set in BSV. Amounts shown in other currencies are estimates.</li>
        <li>When you buy, your wallet pays the creator (and anyone they share the sale with) directly, in one transaction. BSV Zone takes a {PLATFORM_FEE_BPS / 100}% platform fee from each sale in that same transaction.</li>
        <li>We don’t hold your money. <strong>Blockchain payments are final</strong>: we can’t reverse or refund a payment. If something is wrong with a purchase, contact the creator, and tell us with the Report button.</li>
        <li>You’re responsible for any taxes on what you earn or buy.</li>
      </ul>

      <h2>5. What you get when you buy</h2>
      <ul>
        <li>A purchase gives you the access the listing describes: a set viewing period, a rental, pay-as-you-go access, or a licence you keep. It doesn’t give you copyright in the work.</li>
        <li>Where a listing allows it, licences can be resold, gifted or lent on BSV Zone, on the terms the creator set.</li>
        <li>Pre-sale pledges are released to the creator only if the pre-sale reaches its goal; otherwise they’re returned as the pre-sale page describes.</li>
      </ul>

      <h2>6. Reports, takedowns and suspension</h2>
      <ul>
        <li>Anyone can report a listing with the Report button, or by emailing <a href="mailto:support@bsv.zone">support@bsv.zone</a>. For a copyright complaint, include the work, the listing’s address, your contact details and a statement that you own the rights or act for the owner.</li>
        <li>Moderators may hide listings, stop new sales, and suspend accounts that break these Terms. For illegal content or malware we may also stop releasing keys to earlier buyers. Takedowns are recorded publicly.</li>
        <li>Anyone can also report a listing, without a wallet, using the <Link href="/report">report form</Link>. A report of child abuse material, terrorist content or an intimate image shared without consent may hide the listing at once, before review.</li>
        <li>For illegal content we also delete our own copies of the file. We cannot delete, and you cannot delete, what you have written to the blockchain: you are responsible for it.</li>
        <li>An account that has {COPYRIGHT_STRIKES_LIMIT} listings removed for copyright is suspended.</li>
        <li>We tell you in your Vault what we did and why, and you can appeal there. See <Link href="/legal">Legal contacts and notices</Link>.</li>
      </ul>

      <h2>7. No guarantees</h2>
      <p>BSV Zone is provided as it is. We don’t check or endorse listings, and we don’t promise the service will always be available or free of errors. Files are stored on the BSV blockchain and on independent storage hosts that we don’t control. To the extent the law allows, we aren’t liable for losses arising from your use of BSV Zone, including lost funds, lost files, or content published by others. Nothing in these Terms removes rights you have under consumer law that can’t be excluded.</p>

      <h2>8. Changes</h2>
      <p>If we change these Terms, we’ll update this page and its date, and ask you to sign the new version before you publish or buy again.</p>

      <p>See also our <Link href="/privacy">Privacy notice</Link>.</p>
    </LegalPage>
  )
}

/** On an independent marketplace this address shows the operator's own page instead (spec §13.22). */
export default async function TermsPage () {
  if (brand.operator) { await connection(); return <SitePageView slug="terms" /> }
  return <BsvZoneTermsPage />
}
