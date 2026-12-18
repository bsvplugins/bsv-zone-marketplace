import type { Metadata } from 'next'
import Link from 'next/link'
import { OpenReportForm } from '@/components/OpenReportForm'

export const metadata: Metadata = { title: 'Report a listing', description: 'Report illegal, harmful or infringing content on BSV Zone. No wallet or account needed.', alternates: { canonical: '/report' } }

export default function ReportPage () {
  return (
    <div className="container" style={{ display: 'flex', flexDirection: 'column', gap: 20, paddingTop: 24 }}>
      <h1 style={{ fontSize: 34 }}>Report a listing</h1>
      <p style={{ maxWidth: 720, color: 'var(--text-2)', lineHeight: 1.55 }}>Anyone can report content on BSV Zone: you do not need a wallet or an account. A moderator reviews every report. If we act on it we tell the creator why, and they can appeal. See the <Link href="/child-safety">Child Safety Policy</Link> and the <Link href="/terms">Terms</Link> for what is not allowed.</p>
      <OpenReportForm />
    </div>
  )
}
