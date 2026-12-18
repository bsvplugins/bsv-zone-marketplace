'use client'

import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import { KIND_LABELS, formatBsv, shortKey } from '@bsvzone/shared'
import { Icon } from '../Icon'
import { AUDIT_LABELS, useAdmin, type MemberDetail } from '@/lib/admin'
import { listingPath } from '@/lib/site'

/** One member: standing, numbers, listings, reports and history, with suspend / reinstate / verify. */
export function MemberDrawer ({ identityKey, reasons, onClose, onChanged }: { identityKey: string, reasons: Record<string, string>, onClose: () => void, onChanged: () => void }) {
  const api = useAdmin()
  const [m, setM] = useState<MemberDetail>()
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [mode, setMode] = useState<'suspend' | 'reinstate'>()
  const [reason, setReason] = useState('')
  const [note, setNote] = useState('')
  const panel = useRef<HTMLDivElement>(null)

  const load = useCallback(async () => {
    setError(undefined)
    try { setM(await api<MemberDetail>(`/admin/members/${identityKey}`)) } catch (e) { setError((e as Error).message) }
  }, [api, identityKey])
  // Loads when the page opens; state is set when the request returns.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load() }, [load])
  useEffect(() => {
    panel.current?.focus()
    const esc = (e: KeyboardEvent): void => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onClose])

  const act = async (path: string, body?: unknown): Promise<void> => {
    setBusy(true); setError(undefined)
    try { await api(`/admin/members/${identityKey}/${path}`, { method: 'POST', body: body ?? {} }); setMode(undefined); setReason(''); setNote(''); await load(); onChanged() } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }

  const name = m?.profile?.displayName ?? shortKey(identityKey, 8, 6)
  const st = m?.status
  return (
    <div className="drawer-backdrop" onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div ref={panel} tabIndex={-1} className="drawer adm-drawer" role="dialog" aria-modal="true" aria-label={`Member ${name}`}>
        <div className="adm-drawer-head">
          <div style={{ minWidth: 0 }}>
            <h2 className="adm-drawer-title">{name}{st?.verified === true && <span className="adm-badge verified" title="Verified">Verified</span>}{st?.suspended === true && <span className="adm-badge suspended">Suspended</span>}{m?.moderator === true && <span className="adm-badge">Moderator</span>}</h2>
            <div className="muted adm-drawer-sub">{m?.profile?.handle != null ? `@${m.profile.handle} · ` : ''}<span className="mono">{shortKey(identityKey, 10, 8)}</span> <button type="button" className="linklike" onClick={() => { void navigator.clipboard?.writeText(identityKey) }}>Copy key</button></div>
          </div>
          <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}><Icon name="close" size={16} /></button>
        </div>

        {error != null && <p className="error" role="alert">{error}</p>}
        {m == null && error == null && <p className="muted" role="status">Loading…</p>}
        {m != null && (
          <>
            {st?.suspended === true && (
              <div className="notice adm-suspended-note">
                <span><strong>Suspended</strong> {st.suspendedAt != null ? `on ${new Date(st.suspendedAt).toLocaleDateString()}` : ''}: {reasons[st.suspendReason ?? ''] ?? st.suspendReason}{st.suspendNote != null && st.suspendNote !== '' ? `. ${st.suspendNote}` : ''}. Their listings are hidden and new sales, publishing and posting are blocked. Buyers keep what they already own.</span>
              </div>
            )}

            <div className="adm-mini">
              <div><span className="adm-tile-label">Joined</span><strong>{m.profile?.joinedAt != null && m.profile.joinedAt !== '' ? new Date(m.profile.joinedAt).toLocaleDateString() : '—'}</strong></div>
              <div><span className="adm-tile-label">Listings</span><strong>{m.listings.length}</strong></div>
              <div><span className="adm-tile-label">Sales of theirs</span><strong>{m.earnings.purchases}</strong></div>
              <div><span className="adm-tile-label">Earned</span><strong className="mono">{formatBsv(m.earnings.volumeSats)}</strong></div>
              <div><span className="adm-tile-label">Purchases made</span><strong>{m.purchasesMade}</strong></div>
              <div><span className="adm-tile-label">Open reports</span><strong>{m.reports.filter((r) => r.status === 'open').length}</strong></div>
            </div>

            {!m.moderator && !m.platform && (
              <div className="adm-actions">
                {st?.suspended === true
                  ? <button type="button" className="btn" disabled={busy} onClick={() => setMode('reinstate')}>Reinstate</button>
                  : <button type="button" className="btn adm-danger" disabled={busy} onClick={() => setMode('suspend')}>Suspend</button>}
                {m.profile != null && (st?.verified === true
                  ? <button type="button" className="btn" disabled={busy} onClick={() => { void act('unverify') }}>Remove verification</button>
                  : <button type="button" className="btn" disabled={busy || st?.suspended === true} onClick={() => { void act('verify') }}><Icon name="check" size={16} />Verify creator</button>)}
              </div>
            )}

            {mode === 'suspend' && (
              <form className="adm-form" onSubmit={(e) => { e.preventDefault(); void act('suspend', { reason, note }) }}>
                <div className="field">
                  <label htmlFor="sus-reason">Reason</label>
                  <select id="sus-reason" className="input" required value={reason} onChange={(e) => setReason(e.target.value)}>
                    <option value="" disabled>Choose a reason</option>
                    {Object.entries(reasons).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </div>
                <div className="field"><label htmlFor="sus-note">Internal note</label><textarea id="sus-note" className="input" rows={3} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} placeholder="What happened, report or notice reference. Moderators only." /></div>
                <p className="hint">Hides all their listings, stops new sales, and blocks publishing, pre-sales, resale offers and comments. Buyers keep access to what they own. For illegal files, also publish a takedown so every BSV Zone host removes them.</p>
                <div className="adm-actions"><button type="submit" className="btn adm-danger-solid" disabled={busy || reason === ''}>Suspend {name}</button><button type="button" className="btn btn-ghost" onClick={() => setMode(undefined)}>Cancel</button></div>
              </form>
            )}
            {mode === 'reinstate' && (
              <form className="adm-form" onSubmit={(e) => { e.preventDefault(); void act('reinstate', { note }) }}>
                <div className="field"><label htmlFor="rei-note">Internal note</label><textarea id="rei-note" className="input" rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. appeal upheld" /></div>
                <div className="adm-actions"><button type="submit" className="btn btn-gold" disabled={busy}>Reinstate {name}</button><button type="button" className="btn btn-ghost" onClick={() => setMode(undefined)}>Cancel</button></div>
              </form>
            )}

            <section className="adm-sect">
              <h3 className="adm-h3">Listings</h3>
              {m.listings.length === 0 && <p className="muted">None.</p>}
              <div className="list">
                {m.listings.map((l) => (
                  <Link key={l.id} href={listingPath(l)} className="list-row adm-list-link">
                    <span className="tag">{KIND_LABELS[l.kind]}</span>
                    <span style={{ flex: 1, minWidth: 0 }} className="adm-ellipsis">{l.title}</span>
                    {l.takenDown && <span className="adm-badge suspended">Taken down</span>}
                    <span className="mono muted">{l.sales} sold</span>
                  </Link>
                ))}
              </div>
            </section>

            {m.reports.length > 0 && (
              <section className="adm-sect">
                <h3 className="adm-h3">Reports against their listings</h3>
                <div className="list">
                  {m.reports.map((r) => (
                    <div key={r.id} className="list-row"><span className="tag">{r.reason}</span><span style={{ flex: 1 }} className="muted">{new Date(r.createdAt).toLocaleDateString()}{r.note !== '' ? ` · ${r.note}` : ''}</span><span className={`adm-badge${r.status === 'open' ? ' suspended' : ''}`}>{r.status}</span></div>
                  ))}
                </div>
              </section>
            )}

            <section className="adm-sect">
              <h3 className="adm-h3">History</h3>
              {m.audit.length === 0 && <p className="muted">No moderator actions yet.</p>}
              <ol className="adm-timeline">
                {m.audit.map((e) => <li key={e.id}><strong>{AUDIT_LABELS[e.action] ?? e.action}</strong> <span className="muted">by {e.actorHandle != null ? `@${e.actorHandle}` : shortKey(e.actorKey, 6, 4)} · {new Date(e.at).toLocaleString()}</span>{e.note != null && <div className="muted">{e.note}</div>}</li>)}
              </ol>
            </section>
          </>
        )}
      </div>
    </div>
  )
}
