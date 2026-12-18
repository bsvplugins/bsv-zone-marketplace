'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import { MAX_OPERATOR_FEE_BPS, OPERATOR_TERMS_VERSION, type Operator } from '@bsvzone/shared'
import { apiAuthed } from '@/lib/api'
import { useWallet } from '@/lib/wallet'

const STATUS: Record<Operator['status'], string> = {
  pending: 'Waiting for BSV Zone to review it.',
  approved: 'Approved. Your site can sell through the key service.',
  suspended: 'Suspended. Your site cannot sell through the key service.'
}

/** Apply to use the BSV Zone key service, or change an application (spec §13.22). Needs a connected wallet with a profile. */
export function OperatorApply () {
  const { status, authFetch } = useWallet()
  const [mine, setMine] = useState<Operator | null>()
  const [form, setForm] = useState({ id: '', name: '', origin: '', contactEmail: '', fee: '0' })
  const [agree, setAgree] = useState(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean, text: string }>()

  const load = useCallback(async () => {
    if (authFetch == null) return
    const { status: s, data } = await apiAuthed<Operator>(authFetch, '/operators/mine')
    if (s === 200) { setMine(data); setForm({ id: data.id, name: data.name, origin: data.origin, contactEmail: data.contactEmail, fee: String(data.feeBps / 100) }) } else setMine(null)
  }, [authFetch])
  // Loads once the wallet connects; state is set when the request returns.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load() }, [load])

  if (status !== 'connected') return <p><Link href="/connect">Connect your wallet</Link> to apply. You need a BSV Zone profile; the wallet you use receives your marketplace fee.</p>
  if (mine === undefined) return <p className="muted">Loading…</p>

  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => { setForm({ ...form, [k]: e.target.value }) }
  const submit = async (): Promise<void> => {
    if (authFetch == null) return
    setBusy(true); setMsg(undefined)
    try {
      const feeBps = Math.round(Number(form.fee) * 100)
      const { status: s, data } = await apiAuthed<Operator & { error?: string }>(authFetch, '/operators', { method: 'POST', body: { id: form.id, name: form.name, origin: form.origin, contactEmail: form.contactEmail, feeBps, termsVersion: OPERATOR_TERMS_VERSION } })
      if (s !== 200 && s !== 201) throw new Error(data?.error ?? `Could not send the application (${s})`)
      setMine(data); setAgree(false)
      setMsg({ ok: true, text: 'Sent. BSV Zone will review it and the status below will change.' })
    } catch (e) { setMsg({ ok: false, text: (e as Error).message }) } finally { setBusy(false) }
  }

  return (
    <div className="panel" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 12 }}>
      {mine != null && (
        <p role="status"><strong>{mine.name}</strong> ({mine.origin}): {STATUS[mine.status]}{mine.note != null && <><br /><span className="muted">Note from BSV Zone: {mine.note}</span></>}</p>
      )}
      {msg != null && <p className={msg.ok ? 'success' : 'error'} role="status">{msg.text}</p>}
      {mine?.status !== 'suspended' && (
        <form style={{ display: 'flex', flexDirection: 'column', gap: 12 }} onSubmit={(e) => { e.preventDefault(); void submit() }}>
          <div className="field"><label htmlFor="op-name">Marketplace name</label><input id="op-name" className="input" value={form.name} onChange={set('name')} maxLength={60} required /></div>
          <div className="field"><label htmlFor="op-id">Short ID</label><input id="op-id" className="input mono" value={form.id} onChange={set('id')} maxLength={32} placeholder="my-market" required /><span className="hint">Lower-case letters, digits and hyphens. Your site sends it with each sale.</span></div>
          <div className="field"><label htmlFor="op-origin">Site address</label><input id="op-origin" className="input" type="url" value={form.origin} onChange={set('origin')} placeholder="https://example.com" required /></div>
          <div className="field"><label htmlFor="op-email">Contact email</label><input id="op-email" className="input" type="email" value={form.contactEmail} onChange={set('contactEmail')} required /><span className="hint">Where BSV Zone and the public can reach you about your site.</span></div>
          <div className="field"><label htmlFor="op-fee">Your fee (%)</label><input id="op-fee" className="input" type="number" min={0} max={MAX_OPERATOR_FEE_BPS / 100} step={0.01} value={form.fee} onChange={set('fee')} required /><span className="hint">Up to {MAX_OPERATOR_FEE_BPS / 100}%, paid by the buyer on top of the price.</span></div>
          <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}><input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} /> <span>I accept the operator terms above (version {OPERATOR_TERMS_VERSION}).</span></label>
          <button type="submit" className="btn btn-gold" style={{ alignSelf: 'flex-start' }} disabled={busy || !agree}>{mine == null ? 'Apply' : 'Send changes for review'}</button>
          {mine?.status === 'approved' && <p className="muted">Changing anything sends your marketplace back for review, and it cannot sell until it is approved again.</p>}
        </form>
      )}
    </div>
  )
}
