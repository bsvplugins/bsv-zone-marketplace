'use client'

import type { PresaleView } from '@bsvzone/shared'
import { Price } from '@/lib/rates'

export function timeLeft (deadline: number, now = Date.now() / 1000): string {
  const s = Math.max(0, Math.floor(deadline - now))
  if (s === 0) return 'Ended'
  const d = Math.floor(s / 86400)
  const h = Math.floor((s % 86400) / 3600)
  return d > 0 ? `${d}d ${h}h left` : `${h}h ${Math.floor((s % 3600) / 60)}m left`
}

const STATUS: Record<PresaleView['status'], string> = { open: 'Open', releasing: 'Releasing to creator', released: 'Released to creator', cancelled: 'Cancelled', expired: 'Ended' }

/** Goal bar, amount pledged, backers and time left. */
export function PresaleProgress ({ p }: { p: PresaleView }) {
  const pct = Math.min(100, Math.round((p.pledgedSats / Math.max(1, p.goalSats)) * 100))
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Pledged towards goal"
        style={{ height: 8, borderRadius: 99, background: 'var(--border)', overflow: 'hidden' }}>
        <div style={{ width: `${pct}%`, height: '100%', background: pct >= 100 ? 'var(--teal)' : 'var(--gold)' }} />
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 14px', fontSize: 13 }}>
        <span><Price sats={p.pledgedSats} showFiat={false} /> <span className="muted">of</span> <Price sats={p.goalSats} showFiat={false} /> <span className="muted">({pct}%)</span></span>
        <span className="muted">{p.backers} backer{p.backers === 1 ? '' : 's'}</span>
        <span className="muted">{p.status === 'open' ? timeLeft(p.deadline) : STATUS[p.status]}</span>
      </div>
    </div>
  )
}
