'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import type { Licence, Listing, ResaleOffer } from '@bsvzone/shared'
import { bsvToSats, formatBsv, shortKey } from '@bsvzone/shared'
import { removeOffline } from '@/lib/lazy'
import { apiAuthed } from '@/lib/api'
import { useWallet } from '@/lib/wallet'

type Row = Licence & { listing?: Listing; offer: ResaleOffer | null; role: 'holder' | 'borrower'; canUnlock: boolean; giftsLeft: number }
type Action = { id: string; kind: 'resell' | 'gift' | 'lend' } | undefined

/** Vault › Licences (spec §13.5): resell with a royalty, gift or lend what you own. */
export function LicenceManager () {
  const { authFetch } = useWallet()
  const [rows, setRows] = useState<Row[]>([])
  const [action, setAction] = useState<Action>()
  const [price, setPrice] = useState('')
  const [toKey, setToKey] = useState('')
  const [days, setDays] = useState('14')
  const [msg, setMsg] = useState<{ ok: boolean; text: string }>()
  // "Now" for loan end times: taken once, when the list opens.
  const [loadedAt] = useState(() => Date.now() / 1000)

  const load = useCallback(async () => {
    if (authFetch == null) return
    const { status, data } = await apiAuthed<Row[]>(authFetch, '/licences')
    if (status === 200) setRows(data)
  }, [authFetch])
  // Loads the list when the page opens; state is set when the request returns.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load() }, [load])

  const call = async (path: string, method: string, body?: unknown, ok = 'Done'): Promise<boolean> => {
    if (authFetch == null) return false
    const { status, data } = await apiAuthed<{ error?: string }>(authFetch, path, { method, body })
    setMsg(status < 300 ? { ok: true, text: ok } : { ok: false, text: data?.error ?? `Failed (${status})` })
    if (status < 300) { setAction(undefined); setPrice(''); setToKey(''); await load() }
    return status < 300
  }

  if (rows.length === 0) {
    return <div className="list"><div className="list-row muted">No licences yet. Buying an item to own gives you a licence you can resell, gift or lend.</div></div>
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {msg != null && <p className={msg.ok ? 'success' : 'error'} role="status">{msg.text}</p>}
      {rows.map((l) => {
        const resale = l.listing?.access.resale
        const lent = l.lentTo != null && l.lentTo.until > loadedAt
        const href = l.listing != null ? `/${l.listing.kind === 'ebook' ? 'book' : 'watch'}/${encodeURIComponent(l.listingId)}` : '#'
        return (
          <div key={l.id} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12 }}>
              <span className="ext">#{l.serial}</span>
              <div style={{ flex: 1, minWidth: 200, display: 'flex', flexDirection: 'column', gap: 2 }}>
                <Link href={href} style={{ fontWeight: 600, color: 'var(--text)' }}>{l.listing?.meta.title ?? l.listingId}</Link>
                <span className="muted" style={{ fontSize: 12 }}>
                  {l.role === 'borrower' ? `Borrowed until ${new Date((l.lentTo?.until ?? 0) * 1000).toLocaleDateString()}` : lent ? `Lent to ${shortKey(l.lentTo?.key ?? '', 6, 4)} until ${new Date((l.lentTo?.until ?? 0) * 1000).toLocaleDateString()}` : 'You own this licence'}
                  {' · '}{l.history.map((h) => h.type).join(' → ')}
                </span>
              </div>
              {l.offer != null && <span className="pill pill-gold">For sale · {formatBsv(l.offer.priceSats)}</span>}
              {l.canUnlock && <Link href={href} className="btn">Open</Link>}
              {l.role === 'holder' && !lent && (
                <>
                  {resale?.allowed === true && (l.offer == null
                    ? <button type="button" className="btn" onClick={() => setAction({ id: l.id, kind: 'resell' })}>Resell</button>
                    : <button type="button" className="btn" onClick={() => { void call(`/licences/${encodeURIComponent(l.id)}/offers`, 'DELETE', undefined, 'Offer cancelled') }}>Cancel sale</button>)}
                  {l.giftsLeft > 0 && <button type="button" className="btn" onClick={() => setAction({ id: l.id, kind: 'gift' })} title={`${l.giftsLeft} gift${l.giftsLeft === 1 ? '' : 's'} left on this licence`}>Gift</button>}
                  {l.offer == null && <button type="button" className="btn" onClick={() => setAction({ id: l.id, kind: 'lend' })}>Lend</button>}
                </>
              )}
              {(l.role === 'borrower' || lent) && <button type="button" className="btn" onClick={() => { void call(`/licences/${encodeURIComponent(l.id)}/return`, 'POST', undefined, 'Loan ended') }}>{l.role === 'borrower' ? 'Return early' : 'End loan'}</button>}
            </div>

            {action?.id === l.id && action.kind === 'resell' && (
              <form className="notice" style={{ flexWrap: 'wrap', alignItems: 'flex-end' }} onSubmit={(e) => { e.preventDefault(); void call(`/licences/${encodeURIComponent(l.id)}/offers`, 'POST', { priceSats: bsvToSats(Number(price)) }, 'Listed for resale') }}>
                <div className="field" style={{ flex: 1, minWidth: 180 }}>
                  <label htmlFor={`p-${l.id}`}>Resale price (BSV)</label>
                  <input id={`p-${l.id}`} className="input mono" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} />
                </div>
                <span style={{ flex: 2, minWidth: 220, fontSize: 13 }}>{((resale?.royaltyBps ?? 0) / 100).toFixed(0)}% royalty goes to the creators and 1% to the platform; you receive the rest when it sells.</span>
                <button type="submit" className="btn btn-gold" disabled={!(Number(price) > 0)}>List for sale</button>
              </form>
            )}
            {action?.id === l.id && (action.kind === 'gift' || action.kind === 'lend') && (
              <form className="notice" style={{ flexWrap: 'wrap', alignItems: 'flex-end' }} onSubmit={(e) => { e.preventDefault(); void (action.kind === 'gift' ? call(`/licences/${encodeURIComponent(l.id)}/gift`, 'POST', { toKey }, 'Gift sent').then(async (done) => { if (done) await removeOffline(l.listingId).catch(() => {}) }) : call(`/licences/${encodeURIComponent(l.id)}/lend`, 'POST', { toKey, days: Number(days) }, 'Lent')) }}>
                <div className="field" style={{ flex: 2, minWidth: 240 }}>
                  <label htmlFor={`k-${l.id}`}>{action.kind === 'gift' ? 'Give to (account ID)' : 'Lend to (account ID)'}</label>
                  <input id={`k-${l.id}`} className="input mono" style={{ fontSize: 12 }} placeholder="02… or 03…" value={toKey} onChange={(e) => setToKey(e.target.value.trim())} />
                </div>
                {action.kind === 'lend' && (
                  <div className="field" style={{ width: 120 }}>
                    <label htmlFor={`d-${l.id}`}>Days</label>
                    <input id={`d-${l.id}`} className="input mono" inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value)} />
                  </div>
                )}
                <button type="submit" className="btn btn-gold" disabled={!/^0[23][0-9a-f]{64}$/i.test(toKey)}>{action.kind === 'gift' ? 'Give licence' : 'Lend licence'}</button>
                <span style={{ flexBasis: '100%', fontSize: 12 }}>{action.kind === 'gift' ? `The licence moves to them for good. ${l.giftsLeft - 1} gift${l.giftsLeft - 1 === 1 ? '' : 's'} will be left on it.` : 'They can open it until the loan ends; you cannot open it meanwhile.'}</span>
              </form>
            )}
          </div>
        )
      })}
    </div>
  )
}
