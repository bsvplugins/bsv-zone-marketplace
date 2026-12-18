'use client'

import { useCallback, useEffect, useState } from 'react'
import type { Promotion, PromotionOffer, PromotionSettings } from '@bsvzone/shared'
import { KIND_LABELS, SATS_PER_BSV, bsvToSats, formatBsv } from '@bsvzone/shared'
import { useAdmin } from '@/lib/admin'
import { Price } from '@/lib/rates'

interface Row extends Promotion { title?: string, state: 'running' | 'queued' | 'ended' }
interface Data { settings: PromotionSettings, offer: PromotionOffer, totalSats: number, promotions: Row[] }
const day = (iso: string): string => new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })

/** Promoted listings (spec §13.13): what a slot costs, how many there are, and every promotion sold. */
export function AdminPromotions () {
  const api = useAdmin()
  const [data, setData] = useState<Data>()
  const [error, setError] = useState<string>()
  const [form, setForm] = useState({ enabled: true, price: '', slots: '', maxDays: '' })
  const [saved, setSaved] = useState(false)

  const load = useCallback(() => {
    api<Data>('/admin/promotions').then((d) => {
      setData(d)
      setForm({ enabled: d.settings.enabled, price: String(d.settings.pricePerDaySats / SATS_PER_BSV), slots: String(d.settings.slotsPerSection), maxDays: String(d.settings.maxDays) })
    }).catch((e: Error) => setError(e.message))
  }, [api])
  useEffect(load, [load])

  const save = async (): Promise<void> => {
    setError(undefined); setSaved(false)
    try {
      await api('/admin/promotions/settings', { method: 'PUT', body: { enabled: form.enabled, pricePerDaySats: bsvToSats(Number(form.price)), slotsPerSection: Math.round(Number(form.slots)), maxDays: Math.round(Number(form.maxDays)) } })
      setSaved(true); load()
    } catch (e) { setError(e instanceof Error ? e.message : String(e)) }
  }

  if (data == null) return error != null ? <p className="error" role="alert">{error}</p> : <p className="muted">Loading…</p>
  return (
    <div className="adm-stack">
      <div className="panel adm-card">
        <h3 className="adm-h3">Price and slots</h3>
        <p className="muted adm-help">Creators pay this price per day, in BSV, straight to the platform wallet, for a marked “Promoted” row at the top of their section. Changes apply to new promotions; ones already paid for run to their end.</p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, alignItems: 'flex-end' }}>
          <div className="field" style={{ flex: '1 1 160px' }}><label htmlFor="pp">Price per day (BSV)</label><input id="pp" className="input mono" inputMode="decimal" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} /></div>
          <div className="field" style={{ flex: '1 1 140px' }}><label htmlFor="ps">Slots per section</label><input id="ps" className="input mono" type="number" min={0} max={12} value={form.slots} onChange={(e) => setForm({ ...form, slots: e.target.value })} /></div>
          <div className="field" style={{ flex: '1 1 140px' }}><label htmlFor="pd">Longest run (days)</label><input id="pd" className="input mono" type="number" min={1} max={365} value={form.maxDays} onChange={(e) => setForm({ ...form, maxDays: e.target.value })} /></div>
          <label style={{ display: 'flex', gap: 8, alignItems: 'center', minHeight: 44, cursor: 'pointer' }}><input type="checkbox" checked={form.enabled} onChange={(e) => setForm({ ...form, enabled: e.target.checked })} style={{ width: 18, height: 18 }} />On sale</label>
          <button type="button" className="btn btn-gold" onClick={() => { void save() }}>Save</button>
        </div>
        {saved && <p className="success" role="status" style={{ margin: 0 }}>Saved.</p>}
        {error != null && <p className="error" role="alert" style={{ margin: 0 }}>{error}</p>}
        <p className="muted adm-help">Free slots now: {(Object.keys(data.offer.free) as Array<keyof typeof data.offer.free>).map((k) => `${KIND_LABELS[k]} ${data.offer.free[k]}/${data.settings.slotsPerSection}`).join(' · ')}. Total sold: <Price sats={data.totalSats} />. Collect it under Earnings in your vault.</p>
      </div>
      <div className="panel adm-card adm-card-flush">
        <div className="adm-table-wrap">
          <table className="adm-table">
            <thead><tr><th>Listing</th><th>Section</th><th>State</th><th>From</th><th>To</th><th className="num">Days</th><th className="num">Paid</th></tr></thead>
            <tbody>
              {data.promotions.length === 0 && <tr><td colSpan={7} className="muted">No promotions sold yet.</td></tr>}
              {data.promotions.map((p) => (
                <tr key={p.id}>
                  <td>{p.title ?? p.listingId}</td><td>{KIND_LABELS[p.kind]}</td>
                  <td><span className={`adm-badge${p.state === 'running' ? ' verified' : ''}`}>{p.state === 'running' ? 'Running' : p.state === 'queued' ? 'Queued' : 'Ended'}</span></td>
                  <td>{day(p.startsAt)}</td><td>{day(p.endsAt)}</td><td className="num">{p.days}</td><td className="num mono">{formatBsv(p.paidSats)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
