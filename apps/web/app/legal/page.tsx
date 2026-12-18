import type { Metadata } from 'next'
import Link from 'next/link'
import { COPYRIGHT_NOTICE_STATEMENTS, COPYRIGHT_STRIKES_LIMIT, COUNTER_NOTICE_RESTORE_WEEKDAYS, COUNTER_NOTICE_STATEMENTS, LEGAL_CONTACT_EMAIL } from '@bsvzone/shared'
import { LegalPage } from '@/components/LegalPage'
import { connection } from 'next/server'
import { SitePageView } from '@/components/SitePageView'
import { SITE, brand } from '@/lib/brand'

export const metadata: Metadata = { title: 'Legal contacts and notices', description: brand.operator ? `Who runs ${SITE} and how to contact them.` : 'How authorities, rights holders and the public can contact BSV Zone, how reports are handled, and how creators can appeal.', alternates: { canonical: '/legal' } }

const mail = <a href={`mailto:${LEGAL_CONTACT_EMAIL}`}>{LEGAL_CONTACT_EMAIL}</a>

/** The designated copyright agent, from the server's settings (spec §11.7). */
function dmcaAgent (): { name: string, address: string, phone: string, email: string } | undefined {
  const name = process.env.DMCA_AGENT_NAME ?? ''; const address = process.env.DMCA_AGENT_ADDRESS ?? ''
  if (name === '' || address === '') return undefined
  return { name, address, phone: process.env.DMCA_AGENT_PHONE ?? '', email: process.env.DMCA_AGENT_EMAIL ?? LEGAL_CONTACT_EMAIL }
}

// Read on each request: the agent's details are a server setting, not baked into the build.
export const dynamic = 'force-dynamic'

/** One place for every legal contact and notice procedure (spec §11.5, §11.7). The wording is for legal review. */
async function BsvZoneLegalContactsPage () {
  const agent = dmcaAgent()
  return (
    <LegalPage title="Legal contacts and notices" updated="2026-12-17">
      <p>This page is the single point of contact for BSV Zone. We answer in English.</p>

      <h2>Contact</h2>
      <ul>
        <li><strong>Authorities, regulators and law enforcement:</strong> {mail}. Put “Authority request” in the subject line and say which agency you are from. We can provide a case file for a listing: the records we hold about it and its publisher, and the blockchain transactions that contain the file.</li>
        <li><strong>Users and the public:</strong> the same address, or the <Link href="/support">Support</Link> page.</li>
        <li><strong>Urgent reports</strong> (a child at risk, terrorist content, an intimate image shared without consent): use the <Link href="/report">report form</Link> and choose that reason. These reach us at once. If someone is in immediate danger, contact your local police first.</li>
      </ul>

      <h2>Reporting content</h2>
      <ul>
        <li>Anyone can report a listing with the <Link href="/report">report form</Link>. No wallet or account is needed.</li>
        <li>Signed-in members can use the Report button on the listing.</li>
        <li>A moderator reviews every report. We may hide the listing, remove it, change its audience rating, or suspend the account that published it.</li>
        <li>We publish how many reports we receive and what we did about them on the <Link href="/transparency">Transparency</Link> page.</li>
        <li>A signed-in report of child abuse material, terrorist content or an intimate image shared without consent hides the listing at once, before review.</li>
      </ul>

      <h2>Copyright</h2>
      <h3>Designated agent</h3>
      {agent != null
        ? (
          <p>BSV Zone’s designated agent to receive notices of claimed copyright infringement under the US Digital Millennium Copyright Act (17 U.S.C. §512(c)) is:<br />
            <strong>{agent.name}</strong><br />
            {agent.address.split(/\s*\|\s*|\n/).map((line) => <span key={line}>{line}<br /></span>)}
            {agent.phone !== '' && <>Phone: {agent.phone}<br /></>}
            Email: <a href={`mailto:${agent.email}`}>{agent.email}</a>
          </p>
          )
        : <p>Our designated agent’s registration with the US Copyright Office is in progress. Until it is listed here, send copyright notices through the <Link href="/report">report form</Link> or to {mail}.</p>}

      <h3>Sending a copyright notice</h3>
      <p>Use the <Link href="/report?reason=copyright">copyright notice form</Link>, or write to our agent. A notice must include:</p>
      <ul>
        <li>a physical or electronic signature of the copyright owner or a person authorised to act for them;</li>
        <li>the copyrighted work you say is infringed;</li>
        <li>the address of the listing on BSV Zone;</li>
        <li>your name, postal address, telephone number and email address;</li>
        <li>{COPYRIGHT_NOTICE_STATEMENTS[0]}</li>
        <li>{COPYRIGHT_NOTICE_STATEMENTS[1]}</li>
      </ul>
      <p>A notice that knowingly misrepresents infringement can make the sender liable for damages. We may send a copy of the notice to the person who published the listing.</p>

      <h3>Repeat infringers</h3>
      <p>An account that has {COPYRIGHT_STRIKES_LIMIT} listings removed for copyright is suspended. Each removal is shown to the creator as a strike, with the reason. A listing restored under a counter-notice is not a strike.</p>

      <h3>Counter-notice</h3>
      <p>If your listing was removed for copyright and you believe that was a mistake, you can send a counter-notice from your <Link href="/vault">Vault</Link>, or to our agent. It must include:</p>
      <ul>
        <li>your physical or electronic signature;</li>
        <li>the listing that was removed;</li>
        <li>your name, postal address, telephone number and email address;</li>
        <li>{COUNTER_NOTICE_STATEMENTS[0]}</li>
        <li>{COUNTER_NOTICE_STATEMENTS[1]}</li>
      </ul>
      <p>We send a copy to the person who sent the original notice. Unless they tell us within {COUNTER_NOTICE_RESTORE_WEEKDAYS} business days that they have started a court action to stop the infringement, we restore the listing. A counter-notice that knowingly misrepresents the facts can make the sender liable for damages.</p>

      <h2>If we act on your content</h2>
      <ul>
        <li>We tell you what we did and why. Connect your wallet and open your <Link href="/vault">Vault</Link>: any decision about your listings or account is shown at the top.</li>
        <li>You can appeal once for each decision, in the same place. A moderator who reads it replies with the outcome and the reason. For a copyright removal you can instead send a formal counter-notice, described above.</li>
        <li>You can also write to {mail}.</li>
      </ul>

      <h2>What removal means on BSV Zone</h2>
      <ul>
        <li>Files are written to the BSV blockchain by the creator who publishes them. Nobody, including BSV Zone and the creator, can erase them from the blockchain.</li>
        <li>When we remove a listing, BSV Zone stops listing, serving and selling it. For illegal content we also delete our own copies of the file.</li>
        <li>Creators are responsible for what they publish. See the <Link href="/terms">Terms</Link>.</li>
      </ul>
    </LegalPage>
  )
}

/** On an independent marketplace this address shows the operator's own page instead (spec §13.22). */
export default async function LegalContactsPage () {
  if (brand.operator) { await connection(); return <SitePageView slug="legal" /> }
  return <BsvZoneLegalContactsPage />
}
