import type { Metadata } from 'next'
import Link from 'next/link'
import { ADULTS_ONLY_RULE, AUDIENCE_HELP, AUDIENCE_LABELS, OFFERED_AUDIENCES, CHILD_SAFETY_POLICY_VERSION } from '@bsvzone/shared'
import { LegalPage } from '@/components/LegalPage'

export const metadata: Metadata = { title: 'Child Safety Policy', description: 'What may not be published on BSV Zone to keep children safe, how audience ratings work, and how to report a problem.', alternates: { canonical: '/child-safety' } }

/** The Child Safety Policy every creator agrees to on each publish (spec §11.3). Changing this text means a new CHILD_SAFETY_POLICY_VERSION. */
export default function ChildSafetyPage () {
  return (
    <LegalPage title="Child Safety Policy" updated={CHILD_SAFETY_POLICY_VERSION}>
      <p>BSV Zone does not allow content that harms or endangers children. This policy applies to every file, cover, title, description, tag and comment, and to links inside them. You agree to it each time you publish. A child is anyone under 18.</p>
      <p><strong>Files written to the BSV blockchain are permanent.</strong> We can hide a listing and stop serving it, but nobody can erase it. Check before you publish.</p>

      <h2>1. Sexualisation and abuse: zero tolerance</h2>
      <ul>
        <li>No sexual content involving a child, real or depicted, including drawings, animation and AI-generated material.</li>
        <li>No content that sexualises a child, such as sexual comments about them or footage chosen or edited to sexualise them.</li>
        <li>No content showing or promoting the physical, sexual or emotional abuse or neglect of a child.</li>
        <li>No content that grooms a child, asks a child for images or contact, or directs viewers to such material elsewhere.</li>
      </ul>
      <p>We remove this content, suspend the account that published it across the whole site, and report it to the relevant authorities with the records we hold.</p>

      <h2>2. Dangerous and misleading content</h2>
      <ul>
        <li>No content that encourages children to do things that could seriously hurt them, such as dangerous stunts, dares or challenges, or the use of alcohol, drugs or weapons.</li>
        <li>No content that looks made for children or families (cartoons, toys, nursery songs, family characters) but contains adult humour, graphic violence, sexual themes or other shocking material.</li>
      </ul>

      <h2>3. Harassment and privacy</h2>
      <ul>
        <li>No bullying, humiliating or threatening a child, and no content made to shame them.</li>
        <li>No publishing a child’s private details, such as their full name with their school, home address, phone number or location.</li>
        <li>No pranks or staged situations meant to cause a child severe distress.</li>
        <li>If a child appears in your content, you need the consent of their parent or guardian.</li>
      </ul>

      <h2>Audience ratings</h2>
      <p>Every new listing must say who it is for. The rating must be accurate.</p>
      <ul>
        {OFFERED_AUDIENCES.map((a) => <li key={a}><strong>{AUDIENCE_LABELS[a]}:</strong> {AUDIENCE_HELP[a]}</li>)}
      </ul>
      <p><strong>There is no adults-only section on BSV Zone.</strong> {ADULTS_ONLY_RULE} We cannot check a viewer’s age, so this content is removed when we find it.</p>
      <p>Listings published before ratings were introduced count as General. Moderators can change any rating.</p>

      <h2>Reporting</h2>
      <ul>
        <li>Use the <strong>Report</strong> button on any listing and choose “Child safety”, “Adults-only content” or “Wrong audience rating”.</li>
        <li>A child safety report hides the listing at once, for everyone, until a moderator has reviewed it.</li>
        <li>No wallet? Use the <Link href="/report">report form</Link>, which anyone can use.</li>
        <li>You can also write to <a href="mailto:support@bsv.zone">support@bsv.zone</a>.</li>
        <li>If a child is in immediate danger, contact your local police first.</li>
      </ul>

      <h2>What happens when this policy is broken</h2>
      <ul>
        <li>A wrong rating: we correct the rating, or remove the listing.</li>
        <li>A breach of sections 2 or 3: we remove the listing. Repeated or serious breaches end in suspension.</li>
        <li>A breach of section 1, or any severe case: immediate removal, suspension of the account and a report to the authorities.</li>
        <li>Making reports you know to be false is itself a breach of the <Link href="/terms">Terms</Link>.</li>
      </ul>
    </LegalPage>
  )
}
