'use client'

import { useCallback, useEffect, useState } from 'react'
import type { DiscountCode, Listing } from '@bsvzone/shared'
import { apiAuthed, apiGet } from '@/lib/api'
import { useWallet } from '@/lib/wallet'

const EMPTY = { code: '', percent: '20', listingId: '', days: '', maxUses: '' }

/**
 * Studio: discount codes (spec §13.18). A code takes a percentage off one
 * listing or all of yours; buyers type it on the buy panel. Everyone's share,
 * including the platform's 1%, is worked out on the reduced price.
 */
export function DiscountManager () {
  const { authFetch, identityKey } = useWallet()
  const [codes, setCodes] = useState<DiscountCode[]>()
  const [listings, setListings] = useState<Listing[]>([])
  const [form, setForm] = useState<typeof EMPTY>()
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)

  const load = useCallback(() => {
    if (authFetch == null || identityKey == null) return
    apiAuthed<DiscountCode[]>(authFetch, '/discounts/mine').then((r) => setCodes(r.status === 200 ? r.data : [])).catch(() => setCodes([]))
    apiGet<Listing[]>(`/listings?creator=${identityKey}&limit=200`).then((all) => setListings(all.filter((l) => l.access.priceSats > 0 && l.access.model !== 'metered'))).catch(() => setListings([]))
  }, [authFetch, identityKey])
  useEffect(load, [load])
  if (authFetch == null || identityKey == null) return null
  const titles = new Map(listings.map((l) => [l.id, l.meta.title]))

  const create = async (): Promise<void> => {
    if (form == null) return
    setBusy(true); setError(undefined)
    try {
      const days = Number(form.days)
      const body = {
        code: form.code, percentOff: Math.round(Number(form.percent)), listingId: form.listingId || undefined,
        expiresAt: form.days.trim() !== '' && days > 0 ? new Date(Date.now() + days * 86_400_000).toISOString() : undefined,
        maxUses: form.maxUses.trim() !== '' ? Math.round(Number(form.maxUses)) : undefined
      }
      const r = await apiAuthed<DiscountCode & { error?: string }>(authFetch, '/discounts', { method: 'POST', body })
      if (r.status !== 201) throw new Error(r.data?.error ?? 'Could not create the code.')
      setForm(undefined); load()
    } catch (e) { setError(e instanceof Error ? e.message : String(e)) } finally { setBusy(false) }
  }
  const remove = async (code: string): Promise<void> => {
    setError(undefined)
    const r = await apiAuthed<{ error?: string }>(authFetch, `/discounts/${encodeURIComponent(code)}`, { method: 'DELETE' })
    if (r.status >= 400) setError(r.data?.error ?? 'Could not remove the code.'); else load()
  }
  const state = (d: DiscountCode): string => d.expiresAt != null && d.expiresAt <= new Date().toISOString() ? 'Expired' : d.maxUses != null && d.uses >= d.maxUses ? 'Used up' : 'Active'

  return (
    <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }} aria-labelledby="codes-title">
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2, flex: '1 1 260px' }}>
          <h2 id="codes-title" style={{ fontSize: 18 }}>Discount codes</h2>
          <span className="hint">Give your audience a code for a launch or a sale. Buyers enter it when they buy, and you’re paid your share of the reduced price.</span>
        </div>
        {form == null && <button type="button" className="btn btn-gold" disabled={listings.length === 0} onClick={() => { setError(undefined); setForm(EMPTY) }}>New code</button>}
      </div>

      {form != null && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="choice-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))' }}>
            <div className="field"><label htmlFor="dc-code">Code</label><input id="dc-code" className="input mono" style={{ textTransform: 'uppercase' }} maxLength={24} placeholder="LAUNCH20" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} /><span className="hint">3 to 24 letters, digits or hyphens</span></div>
            <div className="field"><label htmlFor="dc-pct">Percent off</label><input id="dc-pct" className="input mono" type="number" min={1} max={90} value={form.percent} onChange={(e) => setForm({ ...form, percent: e.target.value })} /><span className="hint">1 to 90</span></div>
            <div className="field"><label htmlFor="dc-days">Ends after (days)</label><input id="dc-days" className="input mono" type="number" min={1} placeholder="No end" value={form.days} onChange={(e) => setForm({ ...form, days: e.target.value })} /></div>
            <div className="field"><label htmlFor="dc-max">Uses allowed</label><input id="dc-max" className="input mono" type="number" min={1} placeholder="No limit" value={form.maxUses} onChange={(e) => setForm({ ...form, maxUses: e.target.value })} /></div>
          </div>
          <div className="field">
            <label htmlFor="dc-listing">Works on</label>
            <select id="dc-listing" className="input" value={form.listingId} onChange={(e) => setForm({ ...form, listingId: e.target.value })}>
              <option value="">All my paid listings</option>
              {listings.map((l) => <option key={l.id} value={l.id}>{l.meta.title}</option>)}
            </select>
            <span className="hint">Not pay-as-you-go listings, resale copies or series bundles.</span>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn btn-gold" disabled={busy || form.code.trim().length < 3} onClick={() => { void create() }}>{busy ? 'Saving…' : 'Create code'}</button>
            <button type="button" className="btn" disabled={busy} onClick={() => setForm(undefined)}>Cancel</button>
          </div>
        </div>
      )}
      {error != null && <p className="error" role="alert" style={{ margin: 0 }}>{error}</p>}

      <div className="list">
        {codes == null && <div className="list-row muted">Loading…</div>}
        {codes?.length === 0 && <div className="list-row muted">{listings.length === 0 ? 'Publish a paid listing first, then make a code for it.' : 'No codes yet.'}</div>}
        {codes?.map((d) => (
          <div key={d.code} className="list-row">
            <div style={{ flex: 1, minWidth: 0 }}>
              <strong className="mono">{d.code}</strong> <span className="muted">· {d.percentOff}% off · {state(d)}</span>
              <div className="muted" style={{ fontSize: 13 }}>
                {d.listingId != null ? (titles.get(d.listingId) ?? 'One listing') : 'All paid listings'} · used {d.uses}{d.maxUses != null ? ` of ${d.maxUses}` : ''}{d.expiresAt != null ? ` · ends ${new Date(d.expiresAt).toLocaleDateString()}` : ''}
              </div>
            </div>
            <button type="button" className="btn" onClick={() => { void remove(d.code) }}>Remove</button>
          </div>
        ))}
      </div>
    </section>
  )
}
