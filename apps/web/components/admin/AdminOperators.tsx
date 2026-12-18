'use client'

import { useCallback, useEffect, useState } from 'react'
import { shortKey, type Operator } from '@bsvzone/shared'
import { useAdmin } from '@/lib/admin'
import { isOwnerKey } from '@/lib/moderators'
import { useWallet } from '@/lib/wallet'

const BADGE: Record<Operator['status'], string> = { pending: 'Waiting for review', approved: 'Approved', suspended: 'Suspended' }

/**
 * Independent marketplaces that applied to use the key service (spec §13.22).
 * Moderators can see them; only the owner approves or suspends.
 */
export function AdminOperators ({ onOpenMember }: { onOpenMember: (key: string) => void }) {
  const api = useAdmin()
  const { identityKey } = useWallet()
  const owner = isOwnerKey(identityKey)
  const [list, setList] = useState<Operator[]>()
  const [error, setError] = useState<string>()
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [msg, setMsg] = useState<{ ok: boolean, text: string }>()
  const [busy, setBusy] = useState(false)
  const load = useCallback(async () => { try { setList(await api<Operator[]>('/admin/operators')) } catch (e) { setError((e as Error).message) } }, [api])
  // Loads when the tab opens; state is set when the request returns.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load() }, [load])

  const decide = async (o: Operator, status: Operator['status'], done: string): Promise<void> => {
    setBusy(true); setMsg(undefined)
    try { await api(`/admin/operators/${o.id}/status`, { method: 'POST', body: { status, note: notes[o.id] ?? '' } }); setMsg({ ok: true, text: done }); await load() } catch (e) { setMsg({ ok: false, text: (e as Error).message }) } finally { setBusy(false) }
  }

  if (error != null) return <p className="error" role="alert">{error}</p>
  return (
    <div className="adm-stack">
      {msg != null && <p className={msg.ok ? 'success' : 'error'} role="status">{msg.text}</p>}
      <div className="list">
        {list == null && <div className="list-row muted">Loading…</div>}
        {list?.length === 0 && <div className="list-row muted">No applications yet.</div>}
        {list?.map((o) => (
          <div key={o.id} className="list-row" style={{ flexWrap: 'wrap', gap: 10, alignItems: 'flex-start' }}>
            <div style={{ flex: 1, minWidth: 240 }}>
              <strong>{o.name}</strong> <span className={`adm-badge${o.status === 'approved' ? ' verified' : ''}`}>{BADGE[o.status]}</span>
              <div className="muted"><a href={o.origin} rel="noopener nofollow" target="_blank">{o.origin}</a> · ID <span className="mono">{o.id}</span> · fee {o.feeBps / 100}% · <a href={`mailto:${o.contactEmail}`}>{o.contactEmail}</a></div>
              <button type="button" className="adm-list-link mono muted" style={{ background: 'none', border: 0, padding: 0, color: 'inherit', font: 'inherit', cursor: 'pointer' }} onClick={() => onOpenMember(o.identityKey)}>Wallet {shortKey(o.identityKey, 8, 6)}</button>
              <div className="muted">Terms {o.termsVersion} · updated {o.updatedAt.slice(0, 10)}{o.note != null && <> · Note: {o.note}</>}</div>
            </div>
            {owner && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 220 }}>
                <input className="input" style={{ fontSize: 13 }} placeholder="Note to the operator (needed to suspend)" value={notes[o.id] ?? ''} onChange={(e) => setNotes({ ...notes, [o.id]: e.target.value })} aria-label={`Note to ${o.name}`} />
                <div style={{ display: 'flex', gap: 6 }}>
                  {o.status !== 'approved' && <button type="button" className="btn btn-gold" disabled={busy} onClick={() => { void decide(o, 'approved', `${o.name} approved`) }}>Approve</button>}
                  {o.status !== 'suspended' && <button type="button" className="btn" disabled={busy} onClick={() => { void decide(o, 'suspended', `${o.name} suspended`) }}>Suspend</button>}
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
      <p className="muted adm-help">Approved marketplaces can sell paid listings through the key service: BSV Zone keeps its 1% fee and the operator adds its own fee on top. Before approving, check the site exists, uses its own name, and has its own terms and contacts. Suspending one stops its sales at once; buyers keep what they already bought. {owner ? '' : 'Only the platform owner can approve or suspend.'}</p>
    </div>
  )
}
