'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { formatBsv } from '@bsvzone/shared'
import { apiAuthed } from '@/lib/api'
import { Price } from '@/lib/rates'
import { useWallet } from '@/lib/wallet'
import { DiscountManager } from '@/components/DiscountManager'
import { MembershipSettings } from '@/components/MembershipSettings'
import { SeriesManager } from '@/components/SeriesManager'
import { VerificationCard } from '@/components/VerificationCard'

interface Stats {
  totals: { sales: number; earnedSats: number; payeeSats: number; platformSats: number; unclaimedSats: number; published: number; last30Sats: number }
  series: Array<{ date: string; sales: number; sats: number }>
  listings: Array<{ listingId: string; title: string; kind?: string; sales: number; sats: number; isCreator: boolean }>
}

function StatCard ({ label, children, note }: { label: string; children: React.ReactNode; note?: string }) {
  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <span className="muted" style={{ fontSize: 13 }}>{label}</span>
      <span style={{ fontSize: 22 }}>{children}</span>
      {note != null && <span className="hint">{note}</span>}
    </div>
  )
}

/** Creator analytics (spec §13.3): every number comes from verified on-chain sales. */
export default function StudioPage () {
  const { status, authFetch } = useWallet()
  const [stats, setStats] = useState<Stats>()
  const [error, setError] = useState<string>()

  useEffect(() => {
    if (authFetch == null) return
    apiAuthed<Stats>(authFetch, '/studio/stats')
      .then(({ status: code, data }) => { if (code === 200) setStats(data); else setError('Could not load your stats.') })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
  }, [authFetch])

  if (status !== 'connected') {
    return (
      <div className="container">
        <div className="panel" style={{ maxWidth: 560, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <h1 style={{ fontSize: 28 }}>Studio</h1>
          <p className="muted" style={{ margin: 0, lineHeight: 1.6 }}>Sales and earnings for everything you published or share in. Connect your wallet to see them.</p>
          <Link href="/connect" className="btn btn-gold" style={{ alignSelf: 'flex-start' }}>Connect wallet</Link>
        </div>
      </div>
    )
  }

  const max = Math.max(1, ...(stats?.series.map((d) => d.sats) ?? [1]))

  return (
    <div className="container" style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: 12 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span className="pill pill-gold" style={{ alignSelf: 'flex-start' }}>From verified on-chain sales</span>
          <h1 style={{ fontSize: 36, letterSpacing: '-0.02em' }}>Studio</h1>
        </div>
        <div style={{ display: 'flex', gap: 10, marginLeft: 'auto' }}>
          <Link href="/vault?folder=earnings" className="btn btn-gold">Collect earnings</Link>
          <Link href="/publish" className="btn">Publish</Link>
        </div>
      </div>
      <SeriesManager />
      <DiscountManager />
      <MembershipSettings />
      <VerificationCard />
      {error != null && <p className="error" role="alert">{error}</p>}
      {stats == null && error == null && <p className="hint" role="status">Loading your stats…</p>}

      {stats != null && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 14 }}>
            <StatCard label="Earned, all time"><Price sats={stats.totals.earnedSats} /></StatCard>
            <StatCard label="Last 30 days"><Price sats={stats.totals.last30Sats} /></StatCard>
            <StatCard label="Ready to collect" note="Claim it into your wallet from the vault."><Price sats={stats.totals.unclaimedSats} /></StatCard>
            <StatCard label="Sales"><span className="mono">{stats.totals.sales.toLocaleString()}</span></StatCard>
            <StatCard label="Listings published"><span className="mono">{stats.totals.published}</span></StatCard>
            {stats.totals.platformSats > 0 && <StatCard label="Platform fees (1%)" note="You are the platform owner."><Price sats={stats.totals.platformSats} /></StatCard>}
          </div>

          <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <h2 style={{ fontSize: 18 }}>Earnings, last 30 days</h2>
              <span className="muted" style={{ fontSize: 13 }}>{formatBsv(stats.totals.last30Sats)}</span>
            </div>
            <div role="img" aria-label={`Daily earnings for the last 30 days, total ${formatBsv(stats.totals.last30Sats)}`} style={{ display: 'flex', alignItems: 'flex-end', gap: 4, height: 160, paddingTop: 8 }}>
              {stats.series.map((d) => (
                <div key={d.date} title={`${d.date}: ${formatBsv(d.sats)} · ${d.sales} sales`} style={{ flex: 1, height: `${Math.max(2, (d.sats / max) * 100)}%`, borderRadius: '4px 4px 0 0', background: d.sats > 0 ? 'var(--gold)' : 'var(--border)' }} />
              ))}
            </div>
            <div className="mono muted" style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
              <span>{stats.series[0]?.date}</span><span>{stats.series[stats.series.length - 1]?.date}</span>
            </div>
          </section>

          <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <h2 style={{ fontSize: 18 }}>By listing</h2>
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th scope="col">LISTING</th><th scope="col">YOUR ROLE</th><th scope="col">SALES</th><th scope="col">YOUR SHARE</th></tr></thead>
                <tbody>
                  {stats.listings.length === 0 && <tr><td colSpan={4} className="muted">No sales yet. They appear here as soon as a payment is confirmed on-chain.</td></tr>}
                  {stats.listings.map((l) => (
                    <tr key={l.listingId}>
                      <td><Link href={`/${l.kind === 'ebook' ? 'book' : 'watch'}/${encodeURIComponent(l.listingId)}`} style={{ fontWeight: 600, color: 'var(--text)' }}>{l.title}</Link></td>
                      <td>{l.isCreator ? 'Creator' : 'Team member'}</td>
                      <td className="mono">{l.sales}</td>
                      <td><Price sats={l.sats} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  )
}
