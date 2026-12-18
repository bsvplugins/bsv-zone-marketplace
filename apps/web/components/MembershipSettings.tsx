'use client'

import { useCallback, useEffect, useState } from 'react'
import { SATS_PER_BSV, bsvToSats } from '@bsvzone/shared'
import { apiAuthed } from '@/lib/api'
import { useWallet } from '@/lib/wallet'

interface Mine { plan: { enabled: boolean, priceSats: number }, days: number, members: number, listings: number }

/** Studio: offer a membership (spec §13.19): a price for 30 days of everything you sell on your own. */
export function MembershipSettings () {
  const { authFetch } = useWallet()
  const [mine, setMine] = useState<Mine>()
  const [form, setForm] = useState({ enabled: false, price: '' })
  const [note, setNote] = useState<{ ok: boolean, text: string }>()

  const load = useCallback(() => {
    if (authFetch == null) return
    apiAuthed<Mine>(authFetch, '/memberships/plan').then((r) => {
      if (r.status !== 200) return
      setMine(r.data); setForm({ enabled: r.data.plan.enabled, price: r.data.plan.priceSats > 0 ? String(r.data.plan.priceSats / SATS_PER_BSV) : '' })
    }).catch(() => {})
  }, [authFetch])
  useEffect(load, [load])
  if (authFetch == null || mine == null) return null

  const save = async (): Promise<void> => {
    setNote(undefined)
    const r = await apiAuthed<{ error?: string }>(authFetch, '/memberships/plan', { method: 'PUT', body: { enabled: form.enabled, priceSats: bsvToSats(Number(form.price) || 0) } })
    if (r.status !== 200) { setNote({ ok: false, text: r.data?.error ?? 'Could not save.' }); return }
    setNote({ ok: true, text: 'Saved.' }); load()
  }

  return (
    <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }} aria-labelledby="member-title">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        <h2 id="member-title" style={{ fontSize: 18 }}>Membership</h2>
        <span className="hint">Fans pay once for {mine.days} days of everything you sell on your own, including anything new you publish. They’re paid to you in the same transaction, less the 1% fee. Nothing renews by itself: members pay again to stay.</span>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, alignItems: 'flex-end' }}>
        <div className="field" style={{ flex: '1 1 200px' }}><label htmlFor="mp">Price for {mine.days} days (BSV)</label><input id="mp" className="input mono" inputMode="decimal" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} /></div>
        <label style={{ display: 'flex', gap: 8, alignItems: 'center', minHeight: 44, cursor: 'pointer' }}><input type="checkbox" checked={form.enabled} onChange={(e) => setForm({ ...form, enabled: e.target.checked })} style={{ width: 18, height: 18 }} />Offer a membership</label>
        <button type="button" className="btn btn-gold" disabled={!(Number(form.price) > 0)} onClick={() => { void save() }}>Save</button>
      </div>
      {note != null && <p className={note.ok ? 'success' : 'error'} role={note.ok ? 'status' : 'alert'} style={{ margin: 0 }}>{note.text}</p>}
      <span className="muted" style={{ fontSize: 14 }}>{mine.members} {mine.members === 1 ? 'member' : 'members'} now · {mine.listings} {mine.listings === 1 ? 'listing' : 'listings'} included.</span>
      <span className="hint">Included: listings with a set price where you are the only payee. Not included: pay-as-you-go listings, and listings you share with a team, so co-creators are always paid per sale.</span>
    </section>
  )
}
