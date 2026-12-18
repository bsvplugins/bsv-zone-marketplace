import type { Metadata } from 'next'
import Link from 'next/link'
import { MANDATORY_TAKEDOWN_REASONS, MAX_OPERATOR_FEE_BPS, OPERATOR_TERMS_POINTS, OPERATOR_TERMS_VERSION, PLATFORM_FEE_BPS, TAKEDOWN_REASONS, type PublicOperator, type TakedownReason } from '@bsvzone/shared'
import { LegalPage } from '@/components/LegalPage'
import { OperatorApply } from '@/components/OperatorApply'
import { apiGet } from '@/lib/api'
import { env } from '@/lib/env'
import { brand } from '@/lib/brand'
import { redirect } from 'next/navigation'

export const metadata: Metadata = { title: 'Run your own marketplace', description: 'Run your own marketplace on the shared BSV Zone catalogue, under your own name.', alternates: { canonical: '/operators' } }
// Rendered on request: the API is not reachable while the site is being built.
export const dynamic = 'force-dynamic'

/** Independent marketplaces (spec §13.22): how it works, who runs one, the operator terms and the application. */
export default async function OperatorsPage () {
  // Applying to the key service happens on bsv.zone, not on another marketplace's copy of the site.
  if (brand.operator) redirect('https://bsv.zone/operators')
  const list = await apiGet<PublicOperator[]>('/operators').catch(() => [])
  const fee = PLATFORM_FEE_BPS / 100
  return (
    <LegalPage title="Run your own marketplace" updated={OPERATOR_TERMS_VERSION}>
      <p>Every listing on BSV Zone is recorded on the BSV blockchain, so the catalogue is shared. Anyone can run their own marketplace on it, with their own design and their own name, using the open-source front end. You decide what your site shows, and you are responsible for it.</p>

      <h2>How it works</h2>
      <ul>
        <li><strong>One shared catalogue.</strong> Listings, prices and payment splits are on chain. Your site reads the same catalogue as BSV Zone.</li>
        <li><strong>Your site, your rules.</strong> You set your site&apos;s own terms, privacy policy and legal contacts, and you answer for what it shows.</li>
        <li><strong>The moderation feed.</strong> BSV Zone publishes every takedown in a signed feed at <code>{env.apiUrl}/feed/moderation</code>. The front end follows it by default. You must hide anything removed for {MANDATORY_TAKEDOWN_REASONS.map((r) => (TAKEDOWN_REASONS[r as TakedownReason] ?? r).toLowerCase()).join(', ')}, and you can remove more on your own site.</li>
        <li><strong>The key service.</strong> Paid files are encrypted. To sell them, your site asks the BSV Zone key service to release the key once the buyer has paid. That needs an approved application.</li>
        <li><strong>Fees.</strong> BSV Zone keeps its {fee}% platform fee on every sale. You can add your own fee of up to {MAX_OPERATOR_FEE_BPS / 100}%, paid by the buyer on top of the price, straight to your wallet in the same transaction. Creators are paid the same wherever their work sells.</li>
      </ul>

      <h2>Marketplaces using the key service</h2>
      {list.length === 0
        ? <p>None yet.</p>
        : <ul>{list.map((o) => <li key={o.id}><a href={o.origin} rel="noopener nofollow">{o.name}</a> <span className="muted">({new URL(o.origin).host}, fee {o.feeBps / 100}%)</span></li>)}</ul>}
      <p className="muted">These sites are run by their own operators, not by BSV Zone. Report a problem with one of them to its operator, or to us at <Link href="/report">/report</Link> if it is about a listing in the shared catalogue.</p>

      <h2>Operator terms</h2>
      <p>To use the key service you accept these terms, version {OPERATOR_TERMS_VERSION}:</p>
      <ol>{OPERATOR_TERMS_POINTS.map((t) => <li key={t}>{t}</li>)}</ol>

      <h2>Apply</h2>
      <OperatorApply />
    </LegalPage>
  )
}
