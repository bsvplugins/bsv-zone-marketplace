import type { Metadata } from 'next'
import Link from 'next/link'
import { TAKEDOWN_REASONS, type TakedownReason } from '@bsvzone/shared'
import { LegalPage } from '@/components/LegalPage'
import { apiGet } from '@/lib/api'

export const metadata: Metadata = { title: 'Transparency', description: 'How many reports BSV Zone has received and what moderators did about them.', alternates: { canonical: '/transparency' } }
// Rendered on request, never at build time: the API is not reachable while the site is being built.
export const dynamic = 'force-dynamic'

interface Figures {
  generatedAt: string
  reports: { total: number, signedIn: number, openForm: number, open: number, actioned: number, dismissed: number, byReason: Record<string, number> }
  actions: { takedownsInForce: number, takedownsByReason: Record<string, number>, hiddenPendingReview: number, filesDeleted: number, accountsSuspended: number, accountsReinstated: number, ratingsChanged: number, uploadsBlocked: number }
  appeals: { total: number, open: number, upheld: number, rejected: number }
  blocklist: number
}
const label = (r: string): string => TAKEDOWN_REASONS[r as TakedownReason] ?? r

function Rows ({ caption, rows }: { caption: string, rows: Array<[string, number]> }) {
  return (
    <div className="table-wrap">
      <table className="table">
        <caption className="sr-only">{caption}</caption>
        <tbody>{rows.map(([k, v]) => <tr key={k}><th scope="row" style={{ textAlign: 'left', fontWeight: 500 }}>{k}</th><td className="mono" style={{ textAlign: 'right' }}>{v.toLocaleString('en-AU')}</td></tr>)}</tbody>
      </table>
    </div>
  )
}

/** Public moderation figures (spec §11.6): counts only, since the site opened. */
export default async function TransparencyPage () {
  const f = await apiGet<Figures>('/transparency').catch(() => undefined)
  return (
    <LegalPage title="Transparency" updated={(f?.generatedAt ?? new Date().toISOString()).slice(0, 10)}>
      <p>These are the reports BSV Zone has received and what our moderators did about them, counted since the site opened. The figures update every ten minutes and name nobody. For how reporting and appeals work, see <Link href="/legal">Legal contacts and notices</Link>.</p>
      {f == null
        ? <p role="status">The figures are not available right now. Please try again shortly.</p>
        : (
          <>
            <h2>Reports received</h2>
            <Rows caption="Reports received" rows={[['All reports', f.reports.total], ['From signed-in members', f.reports.signedIn], ['From the open report form', f.reports.openForm], ['Waiting for review', f.reports.open], ['Acted on', f.reports.actioned], ['Dismissed', f.reports.dismissed]]} />
            {Object.keys(f.reports.byReason).length > 0 && <><h2>Reports by reason</h2><Rows caption="Reports by reason" rows={Object.entries(f.reports.byReason).sort((a, b) => b[1] - a[1]).map(([r, n]) => [label(r), n])} /></>}
            <h2>What we did</h2>
            <Rows caption="Moderation actions" rows={[['Takedowns in force', f.actions.takedownsInForce], ['Listings hidden while a report is reviewed', f.actions.hiddenPendingReview], ['Listings whose files we deleted from our servers', f.actions.filesDeleted], ['Audience ratings changed', f.actions.ratingsChanged], ['Accounts suspended', f.actions.accountsSuspended], ['Accounts reinstated', f.actions.accountsReinstated], ['Uploads refused as known illegal files', f.actions.uploadsBlocked]]} />
            {Object.keys(f.actions.takedownsByReason).length > 0 && <><h2>Takedowns in force, by reason</h2><Rows caption="Takedowns by reason" rows={Object.entries(f.actions.takedownsByReason).sort((a, b) => b[1] - a[1]).map(([r, n]) => [label(r), n])} /></>}
            <h2>Appeals</h2>
            <Rows caption="Appeals" rows={[['Appeals received', f.appeals.total], ['Waiting for a decision', f.appeals.open], ['Upheld (the decision was reversed)', f.appeals.upheld], ['Rejected', f.appeals.rejected]]} />
            <h2>Prevention</h2>
            <Rows caption="Prevention" rows={[['File hashes on our blocklist of known illegal files', f.blocklist]]} />
          </>
          )}
    </LegalPage>
  )
}
