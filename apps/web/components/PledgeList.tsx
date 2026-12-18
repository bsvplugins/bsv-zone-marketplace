'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import { apiAuthed } from '@/lib/api'
import { downloadRefund, reclaim, reclaimable, savedRefunds, type MyPledge } from '@/lib/presale'
import { Price } from '@/lib/rates'
import { useWallet } from '@/lib/wallet'
import { timeLeft } from './PresaleProgress'

const LABEL: Record<MyPledge['status'], string> = { intent: 'Not finished', locked: 'Locked', releasing: 'Being released', released: 'Released to creator', refunded: 'Refunded' }

/** Vault › Pledges (spec §13.7): what you backed, refund files, and reclaim after a missed deadline. */
export function PledgeList () {
  const { wallet, authFetch } = useWallet()
  const [rows, setRows] = useState<MyPledge[]>([])
  const [busy, setBusy] = useState<string>()
  const [msg, setMsg] = useState<{ ok: boolean, text: string }>()

  const load = useCallback(async () => {
    if (authFetch == null) return
    const r = await apiAuthed<MyPledge[]>(authFetch, '/presales/pledges/mine')
    setRows(r.status === 200 ? r.data : [])
  }, [authFetch])

  // Loads when the page opens; state is set when the request returns.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load() }, [load])

  const doReclaim = async (id: string): Promise<void> => {
    if (wallet == null || authFetch == null) return
    setBusy(id)
    try {
      await reclaim(wallet, authFetch, id)
      setMsg({ ok: true, text: 'Refund sent back to your wallet.' })
      await load()
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : String(e) })
    } finally {
      setBusy(undefined)
    }
  }

  const files = savedRefunds()
  if (rows.length === 0) return <div className="list"><div className="list-row muted">No pledges yet. <Link href="/presales">Browse pre-sales</Link></div></div>

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {msg != null && <p className={msg.ok ? 'success' : 'error'} role="status">{msg.text}</p>}
      <div className="list">
        {rows.map((p) => {
          const pre = p.presale
          const canReclaim = p.status === 'locked' && pre != null && reclaimable(pre)
          const file = files.find((f) => f.pledgeId === p.id)
          return (
            <div key={p.id} className="list-row" style={{ flexWrap: 'wrap' }}>
              <span className="ext">{LABEL[p.status].split(' ')[0].toUpperCase()}</span>
              <div style={{ flex: 1, minWidth: 200 }}>
                <Link href={`/presales/${p.presaleId}`} style={{ fontWeight: 600, color: 'var(--text)' }}>{pre?.title ?? p.presaleId}</Link>
                <div className="muted" style={{ fontSize: 12 }}>
                  {LABEL[p.status]}{pre != null && p.status === 'locked' ? ` · ${pre.status === 'open' ? timeLeft(pre.deadline) : pre.status}` : ''}
                  {p.status === 'released' && ' · your licence is in Vault › Licences'}
                </div>
              </div>
              <Price sats={p.amountSats} />
              {file != null && p.status === 'locked' && <button type="button" className="btn" onClick={() => downloadRefund(file)}>Refund file</button>}
              {canReclaim && <button type="button" className="btn btn-gold" disabled={busy != null} onClick={() => { void doReclaim(p.id) }}>{busy === p.id ? 'Reclaiming…' : 'Reclaim'}</button>}
            </div>
          )
        })}
      </div>
    </div>
  )
}
