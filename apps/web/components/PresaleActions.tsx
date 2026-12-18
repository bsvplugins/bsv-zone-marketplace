'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import type { Listing, PresaleView } from '@bsvzone/shared'
import { PRESALE_FEE_RESERVE_SATS, PRESALE_PLEDGE_CUTOFF_SECONDS, bsvToSats, formatBsv } from '@bsvzone/shared'
import { apiAuthed, apiGet } from '@/lib/api'
import { downloadRefund, pledge, reclaim, reclaimable, type MyPledge, type PledgeStep, type RefundPackage } from '@/lib/presale'
import { Price } from '@/lib/rates'
import { useWallet } from '@/lib/wallet'

const ORDER: PledgeStep[] = ['intent', 'locking', 'signing', 'confirming']

/** The four pledge steps as a checklist, so backers can see where they are. */
function StepList ({ step }: { step: PledgeStep }) {
  const at = step === 'done' ? ORDER.length : ORDER.indexOf(step)
  return (
    <ol aria-label="Pledge progress" style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 8 }}>
      {ORDER.map((s, i) => (
        <li key={s} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13, color: i < at ? 'var(--teal-ink)' : i === at ? 'var(--text)' : 'var(--text-3, #5B6273)' }}>
          <span className={i < at ? 'step-dot done' : i === at ? 'step-dot now' : 'step-dot'}>{i < at ? '✓' : i + 1}</span>{STEPS[s].replace('…', '')}
        </li>
      ))}
    </ol>
  )
}

const STEPS: Record<PledgeStep, string> = {
  intent: 'Preparing your pledge…',
  locking: 'Approve the pledge in your wallet…',
  signing: 'Approve the two pre-signed payments (release and refund)…',
  confirming: 'Waiting for the network to see your pledge…',
  done: 'Pledged'
}

/** Pledge panel for backers; release / cancel panel for the creator. */
export function PresaleActions ({ presale }: { presale: PresaleView }) {
  const { status, wallet, authFetch, identityKey } = useWallet()
  const [amount, setAmount] = useState(formatBsv(presale.priceSats, { unit: false }))
  const [step, setStep] = useState<PledgeStep>()
  const [refund, setRefund] = useState<RefundPackage>()
  const [error, setError] = useState<string>()
  const [mine, setMine] = useState<Listing[]>([])
  const [listingId, setListingId] = useState('')
  const [msg, setMsg] = useState<string>()
  const [mineHere, setMineHere] = useState<MyPledge[]>([])

  const isCreator = identityKey === presale.creatorKey
  // "Now" is taken once, when the page opens; the API checks the deadline again on every pledge.
  const [openedAt] = useState(() => Date.now() / 1000)
  const open = presale.status === 'open' && openedAt < presale.deadline - PRESALE_PLEDGE_CUTOFF_SECONDS
  const amountSats = bsvToSats(Number(amount) || 0)

  useEffect(() => {
    if (!isCreator) return
    apiGet<Listing[]>(`/listings?creator=${presale.creatorKey}`)
      .then((all) => setMine(all.filter((l) => l.meta.presaleId === presale.id)))
      .catch(() => setMine([]))
  }, [isCreator, presale.creatorKey, presale.id])

  useEffect(() => {
    if (authFetch == null || isCreator) return
    apiAuthed<MyPledge[]>(authFetch, '/presales/pledges/mine').then((r) => setMineHere(r.status === 200 ? r.data.filter((x) => x.presaleId === presale.id) : [])).catch(() => {})
  }, [authFetch, isCreator, presale.id, refund])

  if (status !== 'connected') return <Link href="/connect" className="btn btn-gold">Connect wallet to pledge</Link>

  if (isCreator) {
    const release = async (): Promise<void> => {
      if (authFetch == null) return
      setError(undefined)
      const r = await apiAuthed<{ pledges?: number, error?: string }>(authFetch, `/presales/${presale.id}/release`, { method: 'POST', body: { listingId } })
      if (r.status === 202) setMsg(`Release started for ${r.data.pledges ?? 0} pledge(s). They are paid out in batches over the next few minutes; collect them in Vault › Earnings. Backers get their licence as each one lands.`)
      else setError(r.data?.error ?? 'Could not release')
    }
    const cancel = async (): Promise<void> => {
      if (authFetch == null || !window.confirm('Cancel this pre-sale? Backers reclaim their pledges at the deadline. This cannot be undone.')) return
      const r = await apiAuthed<{ error?: string }>(authFetch, `/presales/${presale.id}/cancel`, { method: 'POST' })
      if (r.status === 200) setMsg('Cancelled. Backers can reclaim at the deadline.')
      else setError(r.data?.error ?? 'Could not cancel')
    }
    if (presale.status === 'releasing') return <p className="muted" style={{ margin: 0 }}>Releasing: pledges are being paid out in batches. Collect them in Vault › Earnings.</p>
    if (presale.status !== 'open') return <p className="muted" style={{ margin: 0 }}>This pre-sale is {presale.status}.</p>
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <strong style={{ fontSize: 15 }}>Release the pledges</strong>
        <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13 }}>
          <li style={{ display: 'flex', gap: 10, color: presale.pledgedSats >= presale.goalSats ? 'var(--teal-ink)' : 'var(--text-3)' }}><span aria-hidden="true">{presale.pledgedSats >= presale.goalSats ? '✓' : '○'}</span>Goal reached ({Math.min(100, Math.round((presale.pledgedSats / Math.max(1, presale.goalSats)) * 100))}%)</li>
          <li style={{ display: 'flex', gap: 10, color: mine.length > 0 ? 'var(--teal-ink)' : 'var(--text-3)' }}><span aria-hidden="true">{mine.length > 0 ? '✓' : '○'}</span>Finished work published as Buy to own and linked to this pre-sale</li>
          <li style={{ display: 'flex', gap: 10, color: 'var(--teal-ink)' }}><span aria-hidden="true">✓</span>Before the deadline ({new Date(presale.deadline * 1000).toLocaleDateString()})</li>
        </ul>
        <Link href={`/publish?presale=${presale.id}`} className="btn">Publish the finished work</Link>
        <div className="field">
          <label htmlFor="rel">Finished work</label>
          <select id="rel" className="input" value={listingId} onChange={(e) => setListingId(e.target.value)}>
            <option value="">{mine.length === 0 ? 'Nothing published for this pre-sale yet' : 'Choose…'}</option>
            {mine.map((l) => <option key={l.id} value={l.id}>{l.meta.title}</option>)}
          </select>
        </div>
        <button type="button" className="btn btn-gold" disabled={listingId === '' || presale.pledgedSats < presale.goalSats} onClick={() => { void release() }}>
          {presale.pledgedSats < presale.goalSats ? 'Goal not reached yet' : 'Release pledges'}
        </button>
        <span className="hint">On release, each pledge pays your team split, BSV Zone keeps 1%, and every backer gets a licence. Collect your share in Library › Earnings.</span>
        <button type="button" className="linklike" style={{ alignSelf: 'flex-start' }} onClick={() => { void cancel() }}>Cancel pre-sale</button>
        {msg != null && <p className="success" role="status">{msg}</p>}
        {error != null && <p className="error" role="alert">{error}</p>}
      </div>
    )
  }

  if (refund != null) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <p className="success" role="status" style={{ margin: 0 }}>You backed this pre-sale.</p>
        <span style={{ fontSize: 13, lineHeight: 1.6 }}>
          Your signed refund is saved in this browser. Download a copy too: if the work is not released by {new Date(refund.deadline * 1000).toLocaleString()}, it pays you back, and any BSV broadcaster can send it.
        </span>
        <button type="button" className="btn" onClick={() => downloadRefund(refund)}>Download refund file</button>
        <Link href="/vault?folder=pledges" className="btn">See my pledges</Link>
      </div>
    )
  }

  const locked = mineHere.filter((x) => x.status === 'locked')
  const canReclaim = locked.length > 0 && reclaimable(presale)
  if (canReclaim) {
    const doReclaim = async (): Promise<void> => {
      if (wallet == null || authFetch == null) return
      setError(undefined)
      try { for (const x of locked) await reclaim(wallet, authFetch, x.id); setMsg('Refund sent back to your wallet.'); setMineHere([]) } catch (e) { setError(e instanceof Error ? e.message : String(e)) }
    }
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <span style={{ fontSize: 14, lineHeight: 1.6 }}>The deadline passed without a release. Your pledge can come back to your wallet now.</span>
        <button type="button" className="btn btn-gold" onClick={() => { void doReclaim() }}>Reclaim my pledge</button>
        <span className="hint">Or broadcast the refund file you downloaded through any BSV broadcaster.</span>
        {msg != null && <p className="success" role="status">{msg}</p>}
        {error != null && <p className="error" role="alert">{error}</p>}
      </div>
    )
  }
  if (locked.length > 0 && refund == null) {
    return <p className="success" role="status" style={{ margin: 0 }}>You backed this pre-sale. <Link href="/vault?folder=pledges">See my pledges</Link></p>
  }
  if (!open) return <p className="muted" style={{ margin: 0 }}>{presale.status === 'released' ? 'Released. Backers have their licence in Library › Licences.' : 'This pre-sale is closed to new pledges.'}</p>

  const back = async (): Promise<void> => {
    if (wallet == null || authFetch == null) return
    setError(undefined)
    try {
      setRefund(await pledge(wallet, authFetch, presale, amountSats, setStep))
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setStep(undefined)
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', gap: 8 }}>
        {[1, 2, 5].map((m) => {
          const v = formatBsv(presale.priceSats * m, { unit: false })
          return <button key={m} type="button" className={amount === v ? 'quick on' : 'quick'} style={{ flex: 1 }} aria-pressed={amount === v} onClick={() => setAmount(v)}>{v}</button>
        })}
      </div>
      <div className="field">
        <label htmlFor="amt">Your pledge (BSV)</label>
        <input id="amt" className="input mono" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
        <span className="hint"><Price sats={amountSats} /> + {PRESALE_FEE_RESERVE_SATS} sats network reserve</span>
      </div>
      <button type="button" className="btn btn-gold" disabled={step != null || amountSats < presale.priceSats} onClick={() => { void back() }}>
        {step != null ? STEPS[step] : amountSats < presale.priceSats ? `Pledge at least ${formatBsv(presale.priceSats)}` : 'Back this pre-sale'}
      </button>
      {step != null && <StepList step={step} />}
      {error != null && <p className="error" role="alert">{error}</p>}
    </div>
  )
}
