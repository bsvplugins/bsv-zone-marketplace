'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { KIND_LABELS, formatBsv, formatFiat, shortKey, type ContentKind } from '@bsvzone/shared'
import { DailyBars } from './DailyBars'
import { useAdmin, type Overview } from '@/lib/admin'
import { useRates } from '@/lib/rates'
import { listingPath } from '@/lib/site'

const RANGES = [7, 30, 90, 365] as const
const KIND_COLOR: Record<ContentKind, string> = { video: 'var(--c-video)', audio: 'var(--c-music)', ebook: 'var(--c-ebook)', file: 'var(--c-file)' }

/** A BSV amount as a tile value: the number large, the unit small, so long amounts stay on one line. */
function Bsv ({ sats }: { sats: number }) {
  const [num, unit] = sats === 0 ? ['0', 'BSV'] : formatBsv(sats).split(' ')
  return <strong className="adm-tile-value">{num}{unit != null && <span className="adm-unit"> {unit}</span>}</strong>
}

function Delta ({ now, before }: { now: number, before: number }) {
  if (before === 0 && now === 0) return null
  if (before === 0) return <span className="adm-delta up">New</span>
  const pct = Math.round(((now - before) / before) * 100)
  return <span className={`adm-delta ${pct >= 0 ? 'up' : 'down'}`}>{pct >= 0 ? '▲' : '▼'} {Math.abs(pct)}%</span>
}

/** Platform stats for a time range: money, growth, catalogue and moderation load. */
export function AdminOverview ({ onOpenMember, onTab }: { onOpenMember: (key: string) => void, onTab: (tab: string, filter?: string) => void }) {
  const api = useAdmin()
  const { rates, currency } = useRates()
  const fiat = (sats: number): string | undefined => rates != null && sats > 0 ? `≈ ${formatFiat(sats, rates.bsv[currency], currency)}` : undefined
  const [days, setDays] = useState<number>(30)
  const [data, setData] = useState<Overview>()
  const [error, setError] = useState<string>()

  useEffect(() => {
    let live = true
    api<Overview>(`/admin/overview?days=${days}`).then((d) => { if (live) { setData(d); setError(undefined) } }).catch((e: Error) => { if (live) setError(e.message) })
    return () => { live = false }
  }, [api, days])

  if (error != null) return <p className="error" role="alert">{error}</p>
  if (data == null) return <p className="muted" role="status">Loading stats…</p>
  const { totals, period, previous } = data
  const kinds = (Object.keys(totals.byKind) as ContentKind[])
  const kindMax = Math.max(1, ...kinds.map((k) => totals.byKind[k]))

  return (
    <div className="adm-stack">
      <div className="adm-range" role="radiogroup" aria-label="Time range">
        {RANGES.map((r) => <button key={r} type="button" role="radio" aria-checked={days === r} className={`quick${days === r ? ' on' : ''}`} onClick={() => setDays(r)}>{r === 365 ? '12 months' : `${r} days`}</button>)}
      </div>

      <div className="adm-tiles">
        <div className="adm-tile"><span className="adm-tile-label">Sales volume</span><Bsv sats={period.volumeSats} /><span className="adm-tile-sub">{fiat(period.volumeSats)} <Delta now={period.volumeSats} before={previous.volumeSats} /></span></div>
        <div className="adm-tile"><span className="adm-tile-label">Platform fees (1%)</span><Bsv sats={period.feeSats} /><span className="adm-tile-sub">{fiat(period.feeSats)} <Delta now={period.feeSats} before={previous.feeSats} /> vs previous {days} days</span></div>
        <div className="adm-tile"><span className="adm-tile-label">Purchases</span><strong className="adm-tile-value">{period.purchases.toLocaleString()}</strong><span className="adm-tile-sub"><Delta now={period.purchases} before={previous.purchases} /></span></div>
        <div className="adm-tile"><span className="adm-tile-label">New members</span><strong className="adm-tile-value">{period.newMembers.toLocaleString()}</strong><span className="adm-tile-sub"><Delta now={period.newMembers} before={previous.newMembers} /> {totals.members.toLocaleString()} total</span></div>
        <div className="adm-tile"><span className="adm-tile-label">New listings</span><strong className="adm-tile-value">{period.newListings.toLocaleString()}</strong><span className="adm-tile-sub"><Delta now={period.newListings} before={previous.newListings} /> {totals.liveListings.toLocaleString()} live</span></div>
        <button type="button" className="adm-tile adm-tile-action" onClick={() => onTab('moderation')} data-alert={totals.openReports > 0}>
          <span className="adm-tile-label">Open reports</span><strong className="adm-tile-value">{totals.openReports}</strong><span className="adm-tile-sub">{period.reports} in this period · Review →</span>
        </button>
      </div>

      <div className="adm-grid2">
        <section className="panel adm-card"><DailyBars title="Sales volume" points={data.series.map((d) => ({ day: d.day, value: d.volumeSats }))} format={(v) => v === 0 ? '0' : formatBsv(Math.round(v))} /></section>
        <section className="panel adm-card"><DailyBars title="New members" points={data.series.map((d) => ({ day: d.day, value: d.newMembers }))} format={(v) => String(Math.round(v))} /></section>
      </div>

      <div className="adm-grid3">
        <section className="panel adm-card">
          <h3 className="adm-h3">Live catalogue</h3>
          <div className="adm-kinds">
            {kinds.map((k) => (
              <div key={k} className="adm-kind">
                <span className="adm-kind-label"><span className="hf-dot" style={{ background: KIND_COLOR[k] }} />{KIND_LABELS[k]}</span>
                <span className="adm-kind-bar"><span style={{ width: `${(totals.byKind[k] / kindMax) * 100}%`, background: KIND_COLOR[k] }} /></span>
                <span className="mono adm-kind-n">{totals.byKind[k]}</span>
              </div>
            ))}
          </div>
          <p className="muted adm-foot">{totals.creators} creators · {totals.listings - totals.liveListings} hidden by takedowns or suspensions</p>
        </section>
        <section className="panel adm-card">
          <h3 className="adm-h3">Top creators</h3>
          {data.topCreators.length === 0 && <p className="muted">No sales in this period.</p>}
          <ol className="adm-rank">
            {data.topCreators.map((c) => (
              <li key={c.identityKey}><button type="button" className="adm-rank-row" onClick={() => onOpenMember(c.identityKey)}><span className="adm-rank-name">{c.displayName ?? shortKey(c.identityKey, 6, 4)}{c.handle != null && <span className="muted"> @{c.handle}</span>}</span><span className="mono">{formatBsv(c.earnedSats)}</span></button></li>
            ))}
          </ol>
        </section>
        <section className="panel adm-card">
          <h3 className="adm-h3">Top listings</h3>
          {data.topListings.length === 0 && <p className="muted">No sales in this period.</p>}
          <ol className="adm-rank">
            {data.topListings.map((l) => (
              <li key={l.id}><Link className="adm-rank-row" href={listingPath({ id: l.id, kind: l.kind ?? 'video' })}><span className="adm-rank-name">{l.title}</span><span className="mono">{l.purchases} sold</span></Link></li>
            ))}
          </ol>
        </section>
      </div>

      <div className="adm-chips">
        <button type="button" className="pill" onClick={() => onTab('members', 'suspended')}>{totals.suspended} suspended</button>
        <button type="button" className="pill" onClick={() => onTab('members', 'verified')}>{totals.verified} verified</button>
        <button type="button" className="pill" onClick={() => onTab('moderation')}>{totals.takedowns} active takedowns</button>
      </div>
    </div>
  )
}
