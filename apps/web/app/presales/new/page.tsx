'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useMemo, useState } from 'react'
import type { ContentKind, Payee } from '@bsvzone/shared'
import { CATEGORIES, KIND_LABELS, PLATFORM_FEE_BPS, PRESALE_MAX_DAYS, PRESALE_MIN_PLEDGE_SATS, bsvToSats, formatBsv, validatePayees } from '@bsvzone/shared'
import { Icon } from '@/components/Icon'
import { StickyActionBar } from '@/components/StickyActionBar'
import { TeamSplitEditor, type SplitRow } from '@/components/TeamSplitEditor'
import { createPresale } from '@/lib/presale'
import { Price } from '@/lib/rates'
import { useWallet } from '@/lib/wallet'
import { SITE } from '@/lib/brand'

/** Start a pre-sale (spec §13.7, design: Start a pre-sale). */
export default function NewPresalePage () {
  const router = useRouter()
  const { status, authFetch, identityKey } = useWallet()
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [kind, setKind] = useState<ContentKind>('video')
  const [category, setCategory] = useState(CATEGORIES.video[0])
  const [price, setPrice] = useState('0.002')
  const [goal, setGoal] = useState('0.05')
  const [days, setDays] = useState(30)
  // The creator starts as the only payee at 100%, until they edit the split.
  const [edited, setRows] = useState<SplitRow[]>()
  const rows = useMemo<SplitRow[]>(() => edited ?? (identityKey != null ? [{ identityKey, pct: '100', label: 'Me' }] : []), [edited, identityKey])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()


  const priceSats = bsvToSats(Number(price) || 0)
  const goalSats = bsvToSats(Number(goal) || 0)
  const payees: Payee[] = rows.map((r) => ({ identityKey: r.identityKey.trim(), bps: Math.round(Number(r.pct) * 100), label: r.label.trim() || undefined }))
  const payeeError = validatePayees(payees)
  const [openedAt] = useState(() => Date.now())
  const deadline = new Date(openedAt + days * 86_400_000)
  const pledgesNeeded = priceSats > 0 ? Math.ceil(goalSats / priceSats) : 0

  // What the team receives if exactly the goal is pledged and released.
  const payout = useMemo(() => {
    if (payeeError != null || goalSats <= 0) return undefined
    const fee = Math.max(1, Math.ceil((goalSats * PLATFORM_FEE_BPS) / 10000))
    const rest = goalSats - fee
    const shares = payees.map((p) => Math.floor((rest * p.bps) / 10000))
    shares[0] += rest - shares.reduce((a, b) => a + b, 0)
    return { fee, lines: payees.map((p, i) => ({ label: p.label ?? `${p.identityKey.slice(0, 8)}…`, pct: p.bps / 100, sats: shares[i] })) }
  }, [payeeError, goalSats, payees])

  if (status !== 'connected') {
    return (
      <div className="container">
        <div className="panel" style={{ maxWidth: 560, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <h1 style={{ fontSize: 28 }}>Start a pre-sale</h1>
          <p className="muted" style={{ margin: 0 }}>Connect your wallet and create your profile first.</p>
          <Link href="/connect" className="btn btn-gold" style={{ alignSelf: 'flex-start' }}>Connect wallet</Link>
        </div>
      </div>
    )
  }

  const invalid = title.trim() === '' || priceSats < PRESALE_MIN_PLEDGE_SATS || goalSats < priceSats || payeeError != null
  const submit = async (): Promise<void> => {
    if (authFetch == null) return
    setBusy(true)
    setError(undefined)
    try {
      const p = await createPresale(authFetch, { title, description, kind, category, goalSats, priceSats, days, payees })
      router.push(`/presales/${p.id}`)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="container has-action-bar" style={{ maxWidth: 1240, display: 'flex', flexDirection: 'column', gap: 16 }}>
      <StickyActionBar detail={<>Goal <Price sats={goalSats} showFiat={false} /> <span className="muted">· {days} days</span></>}>
        <button type="button" className="btn btn-gold" disabled={busy || invalid} onClick={() => { void submit() }}>{busy ? 'Creating…' : 'Create pre-sale'}</button>
      </StickyActionBar>
      <nav aria-label="Breadcrumb" className="muted" style={{ fontSize: 13, display: 'flex', gap: 8 }}>
        <Link href="/presales" style={{ color: 'inherit' }}>← Pre-sales</Link><span>/</span><span style={{ color: 'var(--text-2)' }}>Start a pre-sale</span>
      </nav>
      <div className="row-wrap" style={{ gap: 32, alignItems: 'flex-start' }}>
        <form style={{ flex: '999 1 560px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 20 }} onSubmit={(e) => { e.preventDefault(); void submit() }}>
          <h1 style={{ fontSize: 32 }}>Start a pre-sale</h1>

          <section className="panel section" style={{ gap: 14 }}>
            <h2 className="facet-legend" style={{ margin: 0 }}>WHAT YOU’LL MAKE</h2>
            <div className="field"><label htmlFor="t">Title</label><input id="t" className="input" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} required /></div>
            <div className="field"><label htmlFor="d">Description</label><textarea id="d" className="textarea" rows={4} maxLength={4000} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What backers get, when, and in what format" /></div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
              <div className="field">
                <label htmlFor="k">Type</label>
                <select id="k" className="input" value={kind} onChange={(e) => { const k = e.target.value as ContentKind; setKind(k); setCategory(CATEGORIES[k][0]) }}>
                  {(Object.keys(KIND_LABELS) as ContentKind[]).map((k) => <option key={k} value={k}>{KIND_LABELS[k]}</option>)}
                </select>
              </div>
              <div className="field">
                <label htmlFor="c">Category</label>
                <select id="c" className="input" value={category} onChange={(e) => setCategory(e.target.value)}>
                  {CATEGORIES[kind].map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
            </div>
          </section>

          <section className="panel section" style={{ gap: 14 }}>
            <h2 className="facet-legend" style={{ margin: 0 }}>GOAL &amp; DEADLINE</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
              <div className="field">
                <label htmlFor="p">Pledge price (BSV)</label>
                <input id="p" className="input mono" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} />
                <span className="hint"><Price sats={priceSats} /> · at least {PRESALE_MIN_PLEDGE_SATS.toLocaleString('en-US')} sats; backers may give more</span>
              </div>
              <div className="field">
                <label htmlFor="g">Goal (BSV)</label>
                <input id="g" className="input mono" inputMode="decimal" value={goal} onChange={(e) => setGoal(e.target.value)} />
                <span className="hint"><Price sats={goalSats} />{pledgesNeeded > 0 ? ` · ${pledgesNeeded} pledges at the price` : ''}</span>
              </div>
              <div className="field">
                <label htmlFor="days">Days to deliver: {days}</label>
                <input id="days" type="range" min={1} max={PRESALE_MAX_DAYS} value={days} onChange={(e) => setDays(Number(e.target.value))} style={{ accentColor: 'var(--gold)', marginTop: 10 }} />
                <span className="hint">Deadline {deadline.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}</span>
              </div>
            </div>
          </section>

          <section className="panel">
            <TeamSplitEditor rows={rows} setRows={setRows} error={rows.length > 0 ? payeeError : undefined}
              note="When the pledges are released, each one pays this split directly to fresh addresses for every team member. They collect it from Library › Earnings." />
          </section>

          <div className="notice">
            <Icon name="warn" size={18} color="#F0B93A" />
            <span>You receive the pledges only if you publish the finished work on {SITE}, linked to this pre-sale, before the deadline and the goal is met. If you miss the deadline, backers take their pledges back. The deadline can’t be extended.</span>
          </div>
          {error != null && <p className="error" role="alert">{error}</p>}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            <button type="submit" className="btn btn-gold btn-lg" disabled={busy || invalid}>{busy ? 'Creating…' : 'Create pre-sale'}</button>
            <Link href="/presales" className="btn btn-lg">Cancel</Link>
          </div>
        </form>

        <aside aria-label="Preview" style={{ flex: '1 1 340px', maxWidth: 420, display: 'flex', flexDirection: 'column', gap: 16, position: 'sticky', top: 96 }}>
          <span className="facet-legend">PREVIEW</span>
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="thumb" style={{ position: 'relative', borderRadius: 12, aspectRatio: '16 / 8', background: '#16302B' }}>
              <span className="thumb-badge" style={{ left: 10, top: 10, right: 'auto', bottom: 'auto' }}>{KIND_LABELS[kind]} · {category}</span>
            </div>
            <strong style={{ fontSize: 17, lineHeight: 1.3 }}>{title.trim() === '' ? 'Your pre-sale title' : title}</strong>
            <span className="muted" style={{ fontSize: 13 }}>Pledge from <Price sats={priceSats} showFiat={false} /></span>
            <div style={{ height: 8, borderRadius: 99, background: 'var(--border)' }} />
            <span style={{ display: 'flex', fontSize: 13 }} className="muted"><span>0 of {formatBsv(goalSats)}</span><span style={{ marginLeft: 'auto' }}>{days} days left</span></span>
          </div>
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13 }}>
            <strong style={{ fontSize: 14 }}>If the goal is met and you deliver</strong>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}><span className="muted">Pledged (at goal)</span><Price sats={goalSats} showFiat={false} /></div>
            {payout != null
              ? (
                <>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}><span className="muted">BSV Zone fee (1%)</span><span className="mono">{formatBsv(payout.fee)}</span></div>
                  {payout.lines.map((l, i) => <div key={i} style={{ display: 'flex', justifyContent: 'space-between' }}><span className="muted">{l.label} ({l.pct}%)</span><span className="mono">{formatBsv(l.sats)}</span></div>)}
                </>
                )
              : <span className="hint">Fix the team split to see the payout.</span>}
            <span className="hint" style={{ paddingTop: 6, borderTop: '1px solid var(--border)' }}>Every backer also gets a licence to the finished work, which they can resell with your royalty.</span>
          </div>
        </aside>
      </div>
    </div>
  )
}
