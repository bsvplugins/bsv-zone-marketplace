'use client'

import { useCallback, useEffect, useState } from 'react'
import { shortKey } from '@bsvzone/shared'
import { useAdmin } from '@/lib/admin'
import { isOwnerKey, moderatorList } from '@/lib/moderators'
import { useWallet } from '@/lib/wallet'

interface Moderator { identityKey: string, displayName?: string, handle?: string, platform: boolean, removable: boolean }

/**
 * Moderator wallets (spec §13.8). The platform owner is always one. The owner
 * can add and remove others here; every BSV Zone host picks the change up
 * within a minute. Keys set in the server settings (MODERATOR_KEYS) are fixed.
 */
export function AdminModerators ({ onOpenMember }: { onOpenMember: (key: string) => void }) {
  const api = useAdmin()
  const { identityKey } = useWallet()
  const owner = isOwnerKey(identityKey)
  const [mods, setMods] = useState<Moderator[]>()
  const [error, setError] = useState<string>()
  const [key, setKey] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean, text: string }>()
  const [busy, setBusy] = useState(false)
  const load = useCallback(async () => { try { setMods(await api<Moderator[]>('/admin/moderators')) } catch (e) { setError((e as Error).message) } }, [api])
  // Loads when the tab opens; state is set when the request returns.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load() }, [load])

  const change = async (run: () => Promise<unknown>, done: string): Promise<void> => {
    setBusy(true); setMsg(undefined)
    try { await run(); setMsg({ ok: true, text: done }); setKey(''); void moderatorList(true); await load() } catch (e) { setMsg({ ok: false, text: (e as Error).message }) } finally { setBusy(false) }
  }

  if (error != null) return <p className="error" role="alert">{error}</p>
  return (
    <div className="adm-stack">
      {msg != null && <p className={msg.ok ? 'success' : 'error'} role="status">{msg.text}</p>}
      <div className="list">
        {mods == null && <div className="list-row muted">Loading…</div>}
        {mods?.map((m) => (
          <div key={m.identityKey} className="list-row" style={{ flexWrap: 'wrap', gap: 10 }}>
            <button type="button" className="adm-list-link" style={{ flex: 1, minWidth: 200, textAlign: 'left', background: 'none', border: 0, padding: 0, color: 'inherit', font: 'inherit', cursor: 'pointer' }} onClick={() => onOpenMember(m.identityKey)}>
              <strong>{m.displayName ?? 'No profile yet'}</strong>{m.handle != null && <span className="muted"> @{m.handle}</span>}
            </button>
            {m.platform ? <span className="adm-badge verified">Platform owner</span> : !m.removable && <span className="adm-badge">Server setting</span>}
            <span className="mono muted">{shortKey(m.identityKey, 8, 6)}</span>
            {owner && m.removable && <button type="button" className="btn" disabled={busy} onClick={() => { void change(async () => await api(`/admin/moderators/${m.identityKey}`, { method: 'DELETE' }), 'Moderator removed') }}>Remove</button>}
          </div>
        ))}
      </div>
      <div className="panel adm-card">
        <h3 className="adm-h3">Add a moderator</h3>
        {owner
          ? (
            <form style={{ display: 'flex', flexDirection: 'column', gap: 10 }} onSubmit={(e) => { e.preventDefault(); void change(async () => await api('/admin/moderators', { method: 'POST', body: { identityKey: key.trim() } }), 'Moderator added') }}>
              <div className="field">
                <label htmlFor="mod-key">Their wallet identity key</label>
                <input id="mod-key" className="input mono" style={{ fontSize: 13 }} value={key} onChange={(e) => setKey(e.target.value)} placeholder="02… or 03… (66 characters)" autoComplete="off" spellCheck={false} />
                <span className="hint">They need a BSV Zone profile first. You can copy the key from their page under Users.</span>
              </div>
              <button type="submit" className="btn btn-gold" style={{ alignSelf: 'flex-start' }} disabled={busy || key.trim() === ''}>Add moderator</button>
            </form>
            )
          : <p className="muted adm-help">Only the platform owner can add or remove moderators.</p>}
        <p className="muted adm-help">Moderators can review reports, change audience ratings, publish takedowns, and suspend or verify members. They cannot add other moderators or change payment settings. The list is public, because every BSV Zone host checks takedowns against it. Changes reach every host within a minute and are recorded in the audit log.</p>
      </div>
    </div>
  )
}
