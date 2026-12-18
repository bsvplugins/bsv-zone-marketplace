'use client'

import Link from 'next/link'
import { useState } from 'react'
import { HOLDING_REASONS, TAKEDOWN_REASONS, type TakedownReason } from '@bsvzone/shared'
import { apiAuthed } from '@/lib/api'
import { useWallet } from '@/lib/wallet'
import { Icon } from './Icon'

/** Report a listing to BSV Zone moderators (spec §13.8). Reports are tied to the reporter's account. */
export function ReportButton ({ listingId }: { listingId: string }) {
  const { status, authFetch } = useWallet()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState<TakedownReason>('other')
  const [note, setNote] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean, text: string }>()

  // No wallet: the open report form takes it from here (spec §11.5).
  if (status !== 'connected') return <Link href={`/report?listing=${encodeURIComponent(listingId)}`} className="btn" prefetch={false}><Icon name="warn" size={18} />Report</Link>
  const send = async (): Promise<void> => {
    if (authFetch == null) return
    const r = await apiAuthed<{ error?: string, hidden?: boolean }>(authFetch, '/reports', { method: 'POST', body: { listingId, reason, note } })
    setMsg(r.status === 201 ? { ok: true, text: r.data?.hidden === true ? 'Thanks. This listing is now hidden for everyone until a moderator has reviewed it.' : 'Thanks. A moderator will review it.' } : { ok: false, text: r.data?.error ?? 'Could not send the report' })
    if (r.status === 201) setOpen(false)
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <button type="button" className="btn" onClick={() => setOpen((o) => !o)} aria-expanded={open}><Icon name="warn" size={18} />Report</button>
      {open && (
        <form className="notice" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 10 }} onSubmit={(e) => { e.preventDefault(); void send() }}>
          <div className="field">
            <label htmlFor={`rr-${listingId}`}>Reason</label>
            <select id={`rr-${listingId}`} className="input" value={reason} onChange={(e) => setReason(e.target.value as TakedownReason)}>
              {(Object.keys(TAKEDOWN_REASONS) as TakedownReason[]).map((r) => <option key={r} value={r}>{TAKEDOWN_REASONS[r]}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor={`rn-${listingId}`}>Details (optional)</label>
            <textarea id={`rn-${listingId}`} className="textarea" rows={3} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} placeholder="For copyright claims, say which work and how to reach you." />
          </div>
          {HOLDING_REASONS.includes(reason) && <p className="hint" style={{ margin: 0 }}>This hides the listing at once until a moderator has looked. If someone is in immediate danger, contact your local police first.</p>}
          {/* Copyright claims are formal notices with a signature and sworn statements (spec §11.7). */}
          {reason === 'copyright'
            ? <Link href={`/report?listing=${encodeURIComponent(listingId)}&reason=copyright`} className="btn btn-light" style={{ alignSelf: 'flex-end' }} prefetch={false}>Continue to the copyright notice form</Link>
            : <button type="submit" className="btn btn-light" style={{ alignSelf: 'flex-end' }}>Send report</button>}
        </form>
      )}
      {msg != null && <p className={msg.ok ? 'success' : 'error'} role="status" style={{ margin: 0 }}>{msg.text}</p>}
    </div>
  )
}
