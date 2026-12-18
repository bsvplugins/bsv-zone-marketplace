'use client'

import { useCallback, useEffect, useState } from 'react'
import type { VerificationRequest, VerificationSettings } from '@bsvzone/shared'
import { SATS_PER_BSV, bsvToSats, formatBsv, shortKey } from '@bsvzone/shared'
import { useAdmin } from '@/lib/admin'
import { Price } from '@/lib/rates'

interface Row extends VerificationRequest { displayName?: string, handle?: string, verifiedNow: boolean }
interface Data { settings: VerificationSettings, totalSats: number, requests: Row[] }
const day = (iso: string): string => new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })

/** Paid verification (spec §13.17): the review fee, and requests to approve or decline. */
export function AdminVerification ({ onOpenMember }: { onOpenMember: (key: string) => void }) {
  const api = useAdmin()
  const [data, setData] = useState<Data>()
  const [error, setError] = useState<string>()
  const [form, setForm] = useState({ enabled: true, fee: '' })
  const [saved, setSaved] = useState(false)
  const [declining, setDeclining] = useState<{ id: string, reason: string }>()

  const load = useCallback(() => {
    api<Data>('/admin/verification').then((d) => { setData(d); setForm({ enabled: d.settings.enabled, fee: String(d.settings.feeSats / SATS_PER_BSV) }) }).catch((e: Error) => setError(e.message))
  }, [api])
  useEffect(load, [load])

  const run = async (f: () => Promise<unknown>): Promise<void> => { setError(undefined); setSaved(false); try { await f(); load() } catch (e) { setError(e instanceof Error ? e.message : String(e)) } }

  if (data == null) return error != null ? <p className="error" role="alert">{error}</p> : <p className="muted">Loading…</p>
  const waiting = data.requests.filter((r) => r.status === 'pending')
  return (
    <div className="adm-stack">
      <div className="panel adm-card">
        <h3 className="adm-h3">Review fee</h3>
        <p className="muted adm-help">Members pay this once, in BSV, to ask for the verified badge. It pays for your review and isn’t returned if you decline, which the request form tells them before they pay.</p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, alignItems: 'flex-end' }}>
          <div className="field" style={{ flex: '1 1 180px' }}><label htmlFor="vf">Fee (BSV)</label><input id="vf" className="input mono" inputMode="decimal" value={form.fee} onChange={(e) => setForm({ ...form, fee: e.target.value })} /></div>
          <label style={{ display: 'flex', gap: 8, alignItems: 'center', minHeight: 44, cursor: 'pointer' }}><input type="checkbox" checked={form.enabled} onChange={(e) => setForm({ ...form, enabled: e.target.checked })} style={{ width: 18, height: 18 }} />Accepting requests</label>
          <button type="button" className="btn btn-gold" onClick={() => { void run(async () => { await api('/admin/verification/settings', { method: 'PUT', body: { enabled: form.enabled, feeSats: bsvToSats(Number(form.fee)) } }); setSaved(true) }) }}>Save</button>
        </div>
        {saved && <p className="success" role="status" style={{ margin: 0 }}>Saved.</p>}
        {error != null && <p className="error" role="alert" style={{ margin: 0 }}>{error}</p>}
        <p className="muted adm-help">{waiting.length} waiting for review. Total fees: <Price sats={data.totalSats} />. Collect them under Earnings in your vault.</p>
      </div>
      <div className="list">
        {data.requests.length === 0 && <div className="list-row muted">No verification requests yet.</div>}
        {data.requests.map((r) => (
          <div key={r.id} className="list-row" style={{ flexWrap: 'wrap', alignItems: 'flex-start' }}>
            <div style={{ flex: '1 1 320px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
              <button type="button" className="adm-list-link" style={{ textAlign: 'left', padding: 0, background: 'none', border: 0, cursor: 'pointer', font: 'inherit' }} onClick={() => onOpenMember(r.identityKey)}>
                <strong>{r.displayName ?? 'No profile'}</strong>{r.handle != null && <span className="muted"> @{r.handle}</span>} <span className="mono muted">{shortKey(r.identityKey, 8, 6)}</span>
              </button>
              <span style={{ fontSize: 14, lineHeight: 1.55, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{r.note}</span>
              <span className="muted" style={{ fontSize: 12 }}>{day(r.createdAt)} · paid {formatBsv(r.paidSats)}{r.status === 'declined' && r.reason != null ? ` · declined: ${r.reason}` : ''}</span>
            </div>
            {r.status === 'pending'
              ? (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  <button type="button" className="btn btn-gold" onClick={() => { void run(async () => await api(`/admin/verification/${r.id}/approve`, { method: 'POST' })) }}>Approve</button>
                  <button type="button" className="btn" onClick={() => setDeclining({ id: r.id, reason: '' })}>Decline</button>
                </div>
                )
              : <span className={`adm-badge${r.status === 'approved' ? ' verified' : ''}`}>{r.status === 'approved' ? 'Approved' : 'Declined'}</span>}
            {declining?.id === r.id && (
              <div style={{ flex: '1 1 100%', display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'flex-end' }}>
                <div className="field" style={{ flex: '1 1 320px' }}><label htmlFor={`dr-${r.id}`}>Reason shown to the applicant</label><input id={`dr-${r.id}`} className="input" maxLength={500} value={declining.reason} onChange={(e) => setDeclining({ id: r.id, reason: e.target.value })} /></div>
                <button type="button" className="btn btn-light" disabled={declining.reason.trim().length < 5} onClick={() => { void run(async () => { await api(`/admin/verification/${r.id}/decline`, { method: 'POST', body: { reason: declining.reason } }); setDeclining(undefined) }) }}>Decline request</button>
                <button type="button" className="btn" onClick={() => setDeclining(undefined)}>Cancel</button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
