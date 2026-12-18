'use client'

import Link from 'next/link'
import { useIsModerator } from '@/lib/moderators'
import { useRouter, useSearchParams } from 'next/navigation'
import { Suspense, useCallback, useEffect, useState } from 'react'
import { AdminAudit } from '@/components/admin/AdminAudit'
import { AdminMembers } from '@/components/admin/AdminMembers'
import { AdminModerators } from '@/components/admin/AdminModerators'
import { AdminOperators } from '@/components/admin/AdminOperators'
import { AdminOverview } from '@/components/admin/AdminOverview'
import { AdminPromotions } from '@/components/admin/AdminPromotions'
import { AdminPayments } from '@/components/admin/AdminPayments'
import { AdminVerification } from '@/components/admin/AdminVerification'
import { MemberDrawer } from '@/components/admin/MemberDrawer'
import { ModerationPanel } from '@/components/admin/ModerationPanel'
import { useAdmin } from '@/lib/admin'
import { env } from '@/lib/env'
import { brand } from '@/lib/brand'
import { SiteAdmin } from '@/components/SiteAdmin'
import { useWallet } from '@/lib/wallet'

const TABS = [['overview', 'Overview'], ['members', 'Users'], ['moderation', 'Reports & takedowns'], ['promotions', 'Promotions'], ['verification', 'Verification'], ['payments', 'Payments'], ['audit', 'Audit log'], ['moderators', 'Moderators'], ['operators', 'Marketplaces']] as const
type Tab = typeof TABS[number][0]

/** Admin area (spec §13.11): stats, members, moderation, audit log. Moderator wallets only. */
function Admin () {
  const { status, identityKey } = useWallet()
  const router = useRouter()
  const params = useSearchParams()
  const api = useAdmin()
  const tab = (TABS.some(([k]) => k === params.get('tab')) ? params.get('tab') : 'overview') as Tab
  const filter = params.get('filter') ?? 'all'
  const member = params.get('member') ?? undefined
  const [reasons, setReasons] = useState<Record<string, string>>({})
  const [refresh, setRefresh] = useState(0)
  const isMod = useIsModerator(identityKey)

  useEffect(() => { if (isMod) api<{ reasons: Record<string, string> }>('/admin/me').then((m) => setReasons(m.reasons)).catch(() => {}) }, [api, isMod])

  const go = useCallback((next: { tab?: string, filter?: string, member?: string | null }) => {
    const p = new URLSearchParams(params.toString())
    if (next.tab != null) { p.set('tab', next.tab); if (next.tab !== 'members') p.delete('filter') }
    if (next.filter != null) p.set('filter', next.filter)
    if (next.member === null) p.delete('member'); else if (next.member != null) p.set('member', next.member)
    router.replace(`/admin?${p.toString()}`, { scroll: false })
  }, [params, router])

  if (status !== 'connected' || !isMod) {
    return (
      <div className="container">
        <div className="panel" style={{ maxWidth: 560 }}>
          <h1 style={{ fontSize: 28 }}>Admin</h1>
          <p className="muted">Only BSV Zone moderator wallets can open the admin area.{status !== 'connected' && <> <Link href="/connect">Connect your wallet</Link>.</>}</p>
        </div>
      </div>
    )
  }

  return (
    <div className="container adm">
      <div className="adm-head">
        <h1 className="adm-title">Admin</h1>
        <span className="muted">{env.network === 'mainnet' ? 'Mainnet' : 'Testnet'}</span>
      </div>
      <nav className="adm-tabs" aria-label="Admin sections">
        {TABS.map(([k, label]) => <button key={k} type="button" className="adm-tab" aria-current={tab === k ? 'page' : undefined} onClick={() => go({ tab: k })}>{label}</button>)}
      </nav>
      {tab === 'overview' && <AdminOverview onOpenMember={(k) => go({ member: k })} onTab={(t, f) => go({ tab: t, filter: f })} />}
      {tab === 'members' && <AdminMembers filter={filter} onFilter={(f) => go({ filter: f })} onOpen={(k) => go({ member: k })} refresh={refresh} />}
      {tab === 'moderation' && <ModerationPanel />}
      {tab === 'promotions' && <AdminPromotions />}
      {tab === 'verification' && <AdminVerification onOpenMember={(k) => go({ member: k })} />}
      {tab === 'payments' && <AdminPayments />}
      {tab === 'audit' && <AdminAudit onOpenMember={(k) => go({ member: k })} />}
      {tab === 'moderators' && <AdminModerators onOpenMember={(k) => go({ member: k })} />}
      {tab === 'operators' && <AdminOperators onOpenMember={(k) => go({ member: k })} />}
      {member != null && <MemberDrawer identityKey={member} reasons={reasons} onClose={() => go({ member: null })} onChanged={() => setRefresh((n) => n + 1)} />}
    </div>
  )
}

export default function AdminPage () {
  // An independent marketplace manages its own pages here; BSV Zone's moderation stays on bsv.zone (spec §13.22).
  if (brand.operator) return <SiteAdmin />
  return <Suspense fallback={null}><Admin /></Suspense>
}
