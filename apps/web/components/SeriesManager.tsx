'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import type { Listing, Series, SeriesView } from '@bsvzone/shared'
import { SATS_PER_BSV, bsvToSats, formatBsv } from '@bsvzone/shared'
import { apiAuthed, apiGet } from '@/lib/api'
import { useWallet } from '@/lib/wallet'

interface Summary { id: string, title: string, count: number, bundlePriceSats?: number }
interface Draft { id?: string, title: string, description: string, listingIds: string[], bundle: string }
const EMPTY: Draft = { title: '', description: '', listingIds: [], bundle: '' }

/**
 * Studio: group your listings into series (spec §13.16), put them in order,
 * and optionally sell the whole series for one bundle price. A series is only
 * a grouping; removing one never touches the listings or copies already sold.
 */
export function SeriesManager () {
  const { authFetch, identityKey } = useWallet()
  const [mine, setMine] = useState<Summary[]>()
  const [listings, setListings] = useState<Listing[]>([])
  const [draft, setDraft] = useState<Draft>()
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)

  const load = useCallback(() => {
    if (identityKey == null) return
    apiGet<Summary[]>(`/series?creator=${identityKey}`).then(setMine).catch(() => setMine([]))
    apiGet<Listing[]>(`/listings?creator=${identityKey}&limit=200`).then(setListings).catch(() => setListings([]))
  }, [identityKey])
  useEffect(load, [load])

  if (authFetch == null || identityKey == null) return null
  const byId = new Map(listings.map((l) => [l.id, l]))
  const chosen = draft?.listingIds.map((id) => byId.get(id)).filter((l): l is Listing => l != null) ?? []
  const separate = chosen.reduce((n, l) => n + l.access.priceSats, 0)
  const canBundle = chosen.length >= 2 && chosen.every((l) => l.access.model === 'buy' && l.access.priceSats > 0)
  const bundleSats = draft != null && draft.bundle.trim() !== '' ? bsvToSats(Number(draft.bundle) || 0) : 0

  const edit = async (id: string): Promise<void> => {
    setError(undefined)
    try {
      const s = await apiGet<SeriesView>(`/series/${encodeURIComponent(id)}`)
      setDraft({ id: s.id, title: s.title, description: s.description ?? '', listingIds: s.listingIds, bundle: s.bundlePriceSats != null ? String(s.bundlePriceSats / SATS_PER_BSV) : '' })
    } catch { setError('Could not load that series.') }
  }
  const move = (i: number, by: number): void => {
    if (draft == null) return
    const ids = [...draft.listingIds]; const j = i + by
    if (j < 0 || j >= ids.length) return
    [ids[i], ids[j]] = [ids[j], ids[i]]
    setDraft({ ...draft, listingIds: ids })
  }
  const save = async (): Promise<void> => {
    if (draft == null) return
    setBusy(true); setError(undefined)
    try {
      const body = { title: draft.title, description: draft.description, listingIds: draft.listingIds, bundlePriceSats: canBundle && bundleSats > 0 ? bundleSats : undefined }
      const r = await apiAuthed<Series & { error?: string }>(authFetch, draft.id != null ? `/series/${encodeURIComponent(draft.id)}` : '/series', { method: draft.id != null ? 'PUT' : 'POST', body })
      if (r.status >= 400) throw new Error(r.data?.error ?? 'Could not save the series.')
      setDraft(undefined); load()
    } catch (e) { setError(e instanceof Error ? e.message : String(e)) } finally { setBusy(false) }
  }
  const remove = async (): Promise<void> => {
    if (draft?.id == null) return
    setBusy(true); setError(undefined)
    try {
      const r = await apiAuthed<{ error?: string }>(authFetch, `/series/${encodeURIComponent(draft.id)}`, { method: 'DELETE' })
      if (r.status >= 400) throw new Error(r.data?.error ?? 'Could not remove the series.')
      setDraft(undefined); load()
    } catch (e) { setError(e instanceof Error ? e.message : String(e)) } finally { setBusy(false) }
  }

  return (
    <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }} aria-labelledby="series-title">
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2, flex: '1 1 260px' }}>
          <h2 id="series-title" style={{ fontSize: 18 }}>Series and bundles</h2>
          <span className="hint">Group episodes, an album or a course on one page, in your order. If every part is Buy to own, you can sell them all for one bundle price.</span>
        </div>
        {draft == null && <button type="button" className="btn btn-gold" disabled={listings.length === 0} onClick={() => { setError(undefined); setDraft(EMPTY) }}>New series</button>}
      </div>

      {draft == null && (
        <div className="list">
          {mine == null && <div className="list-row muted">Loading…</div>}
          {mine?.length === 0 && <div className="list-row muted">{listings.length === 0 ? 'Publish something first, then group it into a series.' : 'No series yet.'}</div>}
          {mine?.map((s) => (
            <div key={s.id} className="list-row">
              <div style={{ flex: 1, minWidth: 0 }}>
                <strong style={{ fontWeight: 600 }}>{s.title}</strong>
                <div className="muted" style={{ fontSize: 13 }}>{s.count} {s.count === 1 ? 'part' : 'parts'}{s.bundlePriceSats != null ? ` · bundle ${formatBsv(s.bundlePriceSats)}` : ''}</div>
              </div>
              <Link href={`/series/${s.id}`} className="btn">View</Link>
              <button type="button" className="btn" onClick={() => { void edit(s.id) }}>Edit</button>
            </div>
          ))}
        </div>
      )}

      {draft != null && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="field"><label htmlFor="se-title">Series title</label><input id="se-title" className="input" maxLength={120} value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} /></div>
          <div className="field"><label htmlFor="se-desc">Description (optional)</label><textarea id="se-desc" className="textarea" rows={2} maxLength={1000} value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} /></div>
          <div className="field">
            <span className="label">In this series, in order</span>
            {chosen.length === 0 && <span className="hint">Add listings from the list below.</span>}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {chosen.map((l, i) => (
                <div key={l.id} className="series-row">
                  <span className="mono muted">{i + 1}</span>
                  <span className="grow">{l.meta.title}</span>
                  <span className="mono muted" style={{ fontSize: 12 }}>{l.access.priceSats === 0 ? 'Free' : formatBsv(l.access.priceSats)}</span>
                  <button type="button" className="btn" aria-label={`Move ${l.meta.title} up`} disabled={i === 0} onClick={() => move(i, -1)}>↑</button>
                  <button type="button" className="btn" aria-label={`Move ${l.meta.title} down`} disabled={i === chosen.length - 1} onClick={() => move(i, 1)}>↓</button>
                  <button type="button" className="btn" aria-label={`Remove ${l.meta.title} from the series`} onClick={() => setDraft({ ...draft, listingIds: draft.listingIds.filter((id) => id !== l.id) })}>Remove</button>
                </div>
              ))}
            </div>
          </div>
          <div className="field">
            <span className="label">Your listings</span>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 260, overflowY: 'auto' }}>
              {listings.filter((l) => !draft.listingIds.includes(l.id)).map((l) => (
                <div key={l.id} className="series-row">
                  <span className="grow">{l.meta.title}</span>
                  <span className="mono muted" style={{ fontSize: 12 }}>{l.access.model === 'buy' ? 'Buy to own' : l.access.model}</span>
                  <button type="button" className="btn" onClick={() => setDraft({ ...draft, listingIds: [...draft.listingIds, l.id] })}>Add</button>
                </div>
              ))}
              {listings.every((l) => draft.listingIds.includes(l.id)) && <span className="hint">Everything you’ve published is in this series.</span>}
            </div>
          </div>
          <div className="field">
            <label htmlFor="se-bundle">Bundle price in BSV (optional)</label>
            <input id="se-bundle" className="input mono" inputMode="decimal" disabled={!canBundle} value={canBundle ? draft.bundle : ''} onChange={(e) => setDraft({ ...draft, bundle: e.target.value })} />
            <span className="hint">
              {!canBundle
                ? 'Needs at least two parts, all Buy to own with a price.'
                : bundleSats > 0
                  ? (bundleSats < separate ? `Buyers save ${Math.round((1 - bundleSats / separate) * 100)}% on ${formatBsv(separate)} bought separately. Each part’s payees are paid in proportion to its own price.` : `Must be less than ${formatBsv(separate)}, the price of buying each part.`)
                  : `Bought separately these cost ${formatBsv(separate)}. Leave empty for no bundle.`}
            </span>
          </div>
          {error != null && <p className="error" role="alert" style={{ margin: 0 }}>{error}</p>}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <button type="button" className="btn btn-gold" disabled={busy || draft.title.trim() === '' || chosen.length === 0} onClick={() => { void save() }}>{busy ? 'Saving…' : 'Save series'}</button>
            <button type="button" className="btn" disabled={busy} onClick={() => setDraft(undefined)}>Cancel</button>
            {draft.id != null && <button type="button" className="btn" style={{ marginLeft: 'auto' }} disabled={busy} onClick={() => { void remove() }}>Remove series</button>}
          </div>
          {draft.id != null && <span className="hint">Removing a series only removes the grouping. Your listings, and copies already sold, stay as they are.</span>}
        </div>
      )}
      {draft == null && error != null && <p className="error" role="alert" style={{ margin: 0 }}>{error}</p>}
    </section>
  )
}
