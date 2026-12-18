'use client'

import Link from 'next/link'
import { isOwnerKey, useIsModerator } from '@/lib/moderators'
import { useCallback, useEffect, useState } from 'react'
import type { Listing, TakedownReason } from '@bsvzone/shared'
import { OFFERED_AUDIENCES, AUDIENCE_LABELS, TAKEDOWN_REASONS, audienceOf, shortKey, type Audience } from '@bsvzone/shared'
import { apiAuthed, apiGet } from '@/lib/api'
import { env } from '@/lib/env'
import { publishTakedown, readTakedowns, reverseTakedown, type TakedownItem } from '@/lib/takedown'
import { useWallet } from '@/lib/wallet'

interface Report { id: string, listingId: string, reporterKey: string, reason: TakedownReason, note: string, status: string, createdAt: string, listing?: Listing, contact?: { name?: string, email: string } }
interface AppealRow { id: string, listingId: string, creatorKey: string, text: string, status: 'open' | 'upheld' | 'rejected', createdAt: string, title?: string, creator?: string, decisionNote?: string, restoreAfter?: string, counter?: { name: string, address: string, phone: string, email: string, signature: string }, claimant?: { name?: string, email: string } }

/** Reports and the shared on-chain takedown list (spec §13.8), shown in the admin area's Reports & takedowns tab. */
export function ModerationPanel () {
  const { status, wallet, authFetch, identityKey } = useWallet()
  const [reports, setReports] = useState<Report[]>([])
  const [list, setList] = useState<TakedownItem[]>([])
  const [form, setForm] = useState({ sha256: '', listingId: '', reason: 'copyright' as TakedownReason, note: '' })
  const [busy, setBusy] = useState(false)
  /** Who the reported listing belongs to, and every listing that claims the typed file hash. */
  const [reportedCreator, setReportedCreator] = useState<string>()
  const [matches, setMatches] = useState<Listing[]>()
  const [confirmWide, setConfirmWide] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean, text: string }>()
  const isMod = useIsModerator(identityKey)
  const [purgeId, setPurgeId] = useState('')
  const [appeals, setAppeals] = useState<AppealRow[]>([])
  const [blocked, setBlocked] = useState<Array<{ source: string, count: number }>>([])
  const [blockText, setBlockText] = useState('')
  const [blockSource, setBlockSource] = useState('')
  const [decision, setDecision] = useState<Record<string, string>>({})

  const load = useCallback(async () => {
    if (authFetch == null) return
    const r = await apiAuthed<Report[]>(authFetch, '/moderation/reports')
    if (r.status === 200) setReports(r.data)
    const b = await apiAuthed<Array<{ source: string, count: number }>>(authFetch, '/admin/blocked-hashes')
    if (b.status === 200) setBlocked(b.data)
    const a = await apiAuthed<AppealRow[]>(authFetch, '/moderation/appeals')
    if (a.status === 200) setAppeals(a.data)
    setList(await readTakedowns())
  }, [authFetch])

  // Loads when the page opens; state is set when the request returns.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { if (isMod) void load() }, [isMod, load])

  // A listing's sha256 is only what its creator claims. Before a hash-wide takedown, show every listing that
  // claims the hash, so a reported creator cannot get someone else's work hidden (security audit finding 6).
  useEffect(() => {
    // A new hash needs a new confirmation and a new list of matches.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setConfirmWide(false)
    if (!/^[0-9a-f]{64}$/i.test(form.sha256)) { setMatches(undefined); return }
    let live = true
    apiGet<Listing[]>(`/listings/by-hash/${form.sha256.toLowerCase()}`).then((m) => { if (live) setMatches(m) }).catch(() => { if (live) setMatches([]) })
    return () => { live = false }
  }, [form.sha256])

  if (status !== 'connected' || !isMod) return null

  const run = async (fn: () => Promise<void>, ok: string): Promise<void> => {
    setBusy(true)
    setMsg(undefined)
    try { await fn(); setMsg({ ok: true, text: ok }); await load() } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : String(e) }) } finally { setBusy(false) }
  }

  // Target only the reported listing. A file-hash takedown is a separate, deliberate choice.
  const fromReport = (r: Report): void => { setForm({ sha256: '', listingId: r.listingId, reason: r.reason, note: '' }); setReportedCreator(r.listing?.creatorKey) }
  const others = (matches ?? []).filter((l) => l.id !== form.listingId && (reportedCreator == null || l.creatorKey !== reportedCreator))
  const needsConfirm = form.sha256 !== '' && (matches == null || others.length > 0)
  const setReport = async (id: string, s: 'dismissed' | 'actioned'): Promise<void> => {
    if (authFetch != null) await apiAuthed(authFetch, `/moderation/reports/${id}`, { method: 'POST', body: { status: s } })
    if (s === 'dismissed') setMsg({ ok: true, text: 'Report dismissed (recorded in the audit log)' })
    await load()
  }

  /** Download everything held about a listing and its publisher, for an authority or a lawyer. */
  const caseFile = async (listingId: string): Promise<void> => {
    if (authFetch == null) return
    const r = await apiAuthed<{ error?: string }>(authFetch, `/moderation/listings/${encodeURIComponent(listingId)}/case`)
    if (r.status !== 200) { setMsg({ ok: false, text: r.data?.error ?? 'Could not build the case file' }); return }
    const url = URL.createObjectURL(new Blob([JSON.stringify(r.data, null, 2)], { type: 'application/json' }))
    const a = document.createElement('a'); a.href = url; a.download = `bsvzone-case-${listingId.slice(0, 12)}.json`; a.click()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
    setMsg({ ok: true, text: 'Case file downloaded (recorded in the audit log). It contains personal details: keep it safe.' })
  }
  const changeBlocked = async (path: string, method: 'POST' | 'DELETE', body: unknown, done: string): Promise<void> => {
    if (authFetch == null) return
    const r = await apiAuthed<{ error?: string, added?: number, found?: number, removed?: number }>(authFetch, path, { method, body })
    setMsg(r.status < 300 ? { ok: true, text: `${done}${r.data?.added != null ? `: ${r.data.added} new of ${r.data.found ?? 0}` : r.data?.removed != null ? `: ${r.data.removed} hashes` : ''}` } : { ok: false, text: r.data?.error ?? 'Could not change the list' })
    if (r.status < 300) { setBlockText(''); setBlockSource('') }
    await load()
  }
  const lawsuit = async (a: AppealRow): Promise<void> => {
    if (authFetch == null) return
    const r = await apiAuthed<{ error?: string }>(authFetch, `/moderation/counter-notices/${a.id}/lawsuit`, { method: 'POST', body: { note: decision[a.id] ?? '' } })
    setMsg(r.status === 204 ? { ok: true, text: 'Recorded: the listing stays down while the court case runs.' } : { ok: false, text: r.data?.error ?? 'Could not record it' })
    await load()
  }
  const decide = async (a: AppealRow, status: 'upheld' | 'rejected'): Promise<void> => {
    if (authFetch == null) return
    const r = await apiAuthed<{ error?: string }>(authFetch, `/moderation/appeals/${a.id}`, { method: 'POST', body: { status, note: decision[a.id] ?? '' } })
    setMsg(r.status === 204 ? { ok: true, text: status === 'upheld' ? 'Appeal upheld. Now reverse the action itself: dismiss the report, reverse the takedown, clear the rating or reinstate the member.' : 'Appeal rejected. The creator sees your reason.' } : { ok: false, text: r.data?.error ?? 'Could not save the decision' })
    await load()
  }

  /** Correct a listing's audience rating and close the report as dealt with. */
  const rate = async (r: Report, audience: string): Promise<void> => {
    if (authFetch == null) return
    const done = await apiAuthed<{ error?: string }>(authFetch, `/moderation/listings/${encodeURIComponent(r.listingId)}/audience`, { method: 'POST', body: { audience } })
    if (done.status !== 200) { setMsg({ ok: false, text: done.data?.error ?? 'Could not change the rating' }); return }
    // A child safety report stays open: changing the rating does not answer it.
    if (r.reason === 'rating') await apiAuthed(authFetch, `/moderation/reports/${r.id}`, { method: 'POST', body: { status: 'actioned' } })
    setMsg({ ok: true, text: `Rating set to ${AUDIENCE_LABELS[audience as Audience]} (recorded in the audit log)` })
    await load()
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      {msg != null && <p className={msg.ok ? 'success' : 'error'} role="status">{msg.text}</p>}

      <section className="panel section">
        <h2 style={{ fontSize: 20 }}>Reports</h2>
        <div className="list">
          {reports.filter((r) => r.status === 'open').length === 0 && <div className="list-row muted">No open reports.</div>}
          {reports.filter((r) => r.status === 'open').map((r) => (
            <div key={r.id} className="list-row" style={{ flexWrap: 'wrap' }}>
              <span className="ext">{r.reason.slice(0, 6).toUpperCase()}</span>
              <div style={{ flex: 1, minWidth: 220 }}>
                <Link href={`/${r.listing?.kind === 'ebook' ? 'book' : 'watch'}/${encodeURIComponent(r.listingId)}`} style={{ fontWeight: 600, color: 'var(--text)' }}>{r.listing?.meta.title ?? r.listingId}</Link>
                <div className="muted" style={{ fontSize: 12 }}>by {r.contact != null ? `${r.contact.name ?? 'someone with no wallet'} <${r.contact.email}> (open form)` : shortKey(r.reporterKey, 6, 4)} · {new Date(r.createdAt).toLocaleString()}{r.note !== '' ? ` · ${r.note}` : ''}</div>
              </div>
              <select className="input" style={{ width: 'auto' }} aria-label="Set the audience rating" value="" onChange={(e) => { const a = e.target.value; if (a !== '') void rate(r, a) }}>
                <option value="">Rating: {AUDIENCE_LABELS[audienceOf(r.listing ?? { meta: {} })]}</option>
                {OFFERED_AUDIENCES.map((a) => <option key={a} value={a}>Set to {AUDIENCE_LABELS[a]}</option>)}
              </select>
              <button type="button" className="btn" onClick={() => { void caseFile(r.listingId) }}>Case file</button>
              <button type="button" className="btn" onClick={() => fromReport(r)}>Prepare takedown</button>
              <button type="button" className="linklike" onClick={() => { void setReport(r.id, 'dismissed') }}>Dismiss</button>
            </div>
          ))}
        </div>
      </section>

      <section className="panel section">
        <h2 style={{ fontSize: 20 }}>Appeals</h2>
        <div className="list">
          {appeals.filter((a) => a.status === 'open').length === 0 && <div className="list-row muted">No open appeals.</div>}
          {appeals.filter((a) => a.status === 'open').map((a) => (
            <div key={a.id} className="list-row" style={{ flexWrap: 'wrap', alignItems: 'flex-start' }}>
              <div style={{ flex: 1, minWidth: 260 }}>
                <strong>{a.title ?? a.listingId}</strong> <span className="muted">by @{a.creator ?? shortKey(a.creatorKey, 6, 4)} · {new Date(a.createdAt).toLocaleString()}</span>
                <p style={{ margin: '6px 0 0', fontSize: 14, lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>{a.text}</p>
                {a.counter != null && (
                  <div style={{ marginTop: 8, fontSize: 13, lineHeight: 1.5 }}>
                    <strong>Copyright counter-notice.</strong> From {a.counter.name}, {a.counter.address}, {a.counter.phone}, {a.counter.email}; signed “{a.counter.signature}”.<br />
                    Send a copy to the claimant now{a.claimant != null ? ` (${a.claimant.name ?? ''} <${a.claimant.email}>)` : ' (their contact is in the original report or email)'}. The listing comes back on <strong>{new Date(a.restoreAfter ?? '').toLocaleDateString()}</strong> unless they tell you first that they have gone to court.
                  </div>
                )}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, flex: '1 1 260px' }}>
                <input className="input" aria-label="Reason for the decision, shown to the creator" placeholder={a.counter != null ? "How the claimant told you, and the court or case number" : "Reason, shown to the creator"} maxLength={1000} value={decision[a.id] ?? ''} onChange={(e) => setDecision({ ...decision, [a.id]: e.target.value })} />
                <div style={{ display: 'flex', gap: 8 }}>
                  {a.counter != null
                    ? <button type="button" className="btn" disabled={(decision[a.id] ?? '').trim().length < 5} onClick={() => { void lawsuit(a) }}>Claimant has gone to court</button>
                    : <>
                      <button type="button" className="btn" disabled={(decision[a.id] ?? '').trim().length < 5} onClick={() => { void decide(a, 'upheld') }}>Uphold</button>
                      <button type="button" className="btn" disabled={(decision[a.id] ?? '').trim().length < 5} onClick={() => { void decide(a, 'rejected') }}>Reject</button>
                    </>}
                  {a.listingId !== 'account' && <button type="button" className="linklike" onClick={() => { void caseFile(a.listingId) }}>Case file</button>}
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="panel section">
        <h2 style={{ fontSize: 20 }}>Publish a takedown</h2>
        <p className="muted" style={{ margin: 0, fontSize: 14, lineHeight: 1.6 }}>
          A takedown is a public, signed record on BSV. Every BSV Zone host and the website hide matching listings and stop new sales. A file hash also catches re-uploads of the same file. Keep the note short and free of personal data.
        </p>
        <form style={{ display: 'flex', flexDirection: 'column', gap: 12 }} onSubmit={(e) => {
          e.preventDefault()
          void run(async () => {
            await publishTakedown(wallet!, authFetch!, form)
            // Close the open reports this takedown answers.
            for (const r of reports.filter((x) => x.status === 'open' && x.listingId === form.listingId)) await apiAuthed(authFetch!, `/moderation/reports/${r.id}`, { method: 'POST', body: { status: 'actioned' } })
          }, 'Takedown published')
        }}>
          <div className="field">
            <label htmlFor="tsha">File hash (sha256), optional</label>
            <input id="tsha" className="input mono" value={form.sha256} onChange={(e) => setForm({ ...form, sha256: e.target.value.trim() })} />
            <span className="hint">The hash is whatever each creator declared, not checked against the file. Leave it empty to remove only the listing below.</span>
          </div>
          {form.sha256 !== '' && matches != null && (
            <div className="list" aria-live="polite">
              <div className="list-row muted">{matches.length} listing{matches.length === 1 ? '' : 's'} claim this hash{others.length > 0 ? `, ${others.length} by other creators` : ''}:</div>
              {matches.map((l) => (
                <div key={l.id} className="list-row" style={{ fontSize: 13 }}>
                  <span style={{ flex: 1 }}>{l.meta.title}</span>
                  <span className="mono muted">{shortKey(l.creatorKey, 6, 4)}</span>
                </div>
              ))}
            </div>
          )}
          {needsConfirm && (
            <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: 14 }}>
              <input type="checkbox" checked={confirmWide} onChange={(e) => setConfirmWide(e.target.checked)} />
              <span>I have checked that every listing above really is the same file, including those by other creators, and want them all hidden.</span>
            </label>
          )}
          <div className="field"><label htmlFor="tid">Listing ID</label><input id="tid" className="input mono" value={form.listingId} onChange={(e) => setForm({ ...form, listingId: e.target.value.trim() })} /></div>
          <div className="field">
            <label htmlFor="trs">Reason</label>
            <select id="trs" className="input" value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value as TakedownReason })}>
              {(Object.keys(TAKEDOWN_REASONS) as TakedownReason[]).map((r) => <option key={r} value={r}>{TAKEDOWN_REASONS[r]}</option>)}
            </select>
          </div>
          <div className="field"><label htmlFor="tnote">Public note</label><input id="tnote" className="input" maxLength={280} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="e.g. notice reference" /></div>
          <button type="submit" className="btn btn-gold" style={{ alignSelf: 'flex-start' }} disabled={busy || (form.sha256 === '' && form.listingId === '') || (needsConfirm && !confirmWide)}>Sign & publish takedown</button>
        </form>
      </section>

      <section className="panel section">
        <h2 style={{ fontSize: 20 }}>Delete BSV Zone’s copies</h2>
        <p className="muted" style={{ fontSize: 14, lineHeight: 1.5 }}>Takedowns for illegal content, malware, child safety, terrorism and intimate images delete this server’s copies of the file, cover and preview automatically. Use this for anything else that is already hidden, such as an erasure request after the creator has removed their listing. It cannot be undone, earlier buyers lose access through BSV Zone, and the copy on the blockchain stays.</p>
        <form style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'flex-end' }} onSubmit={(e) => {
          e.preventDefault()
          void (async () => {
            if (authFetch == null) return
            const r = await apiAuthed<{ error?: string, deleted?: number, hosted?: boolean }>(authFetch, `/moderation/listings/${encodeURIComponent(purgeId.trim())}/purge`, { method: 'POST', body: { note: 'request' } })
            setMsg(r.status === 200 ? { ok: true, text: `Deleted ${r.data?.deleted ?? 0} stored piece(s).${r.data?.hosted === true ? ' The file itself is on a storage host this server does not control.' : ''}` } : { ok: false, text: r.data?.error ?? 'Could not delete the copies' })
            if (r.status === 200) setPurgeId('')
          })()
        }}>
          <div className="field" style={{ flex: '1 1 320px' }}><label htmlFor="purge-id">Listing ID</label><input id="purge-id" className="input mono" value={purgeId} onChange={(e) => setPurgeId(e.target.value)} /></div>
          <button type="submit" className="btn" disabled={purgeId.trim() === ''}>Delete copies</button>
          <button type="button" className="btn" disabled={purgeId.trim() === ''} onClick={() => { void caseFile(purgeId.trim()) }}>Download case file</button>
        </form>
      </section>

      <section className="panel section">
        <h2 style={{ fontSize: 20 }}>Blocked files</h2>
        <p className="muted" style={{ fontSize: 14, lineHeight: 1.5 }}>A private list of file hashes that can never be published. The publish page checks every file against it before anything is written to the blockchain; a match is refused, logged against the wallet and emailed to you. Files removed as illegal are added automatically. The hashes are never shown.</p>
        <div className="list">
          {blocked.length === 0 && <div className="list-row muted">The list is empty.</div>}
          {blocked.map((b) => (
            <div key={b.source} className="list-row">
              <span style={{ flex: 1 }}><strong>{b.source}</strong></span><span className="mono muted">{b.count.toLocaleString()} hashes</span>
              {isOwnerKey(identityKey) && !b.source.startsWith('takedown:') && <button type="button" className="btn" onClick={() => { void changeBlocked(`/admin/blocked-hashes/${encodeURIComponent(b.source)}`, 'DELETE', undefined, 'List removed') }}>Remove list</button>}
            </div>
          ))}
        </div>
        {isOwnerKey(identityKey) && (
          <form style={{ display: 'flex', flexDirection: 'column', gap: 10 }} onSubmit={(e) => { e.preventDefault(); void changeBlocked('/admin/blocked-hashes', 'POST', { text: blockText, source: blockSource }, 'List imported') }}>
            <div className="field"><label htmlFor="bl-source">Name of the list</label><input id="bl-source" className="input" value={blockSource} onChange={(e) => setBlockSource(e.target.value)} placeholder="For example: IWF 2026-12" maxLength={60} /></div>
            <div className="field"><label htmlFor="bl-text">Hashes (MD5, SHA-1 or SHA-256; one per line, or a CSV)</label><textarea id="bl-text" className="textarea mono" rows={4} value={blockText} onChange={(e) => setBlockText(e.target.value)} spellCheck={false} /></div>
            <button type="submit" className="btn" style={{ alignSelf: 'flex-start' }} disabled={blockText.trim() === '' || blockSource.trim().length < 2}>Import list</button>
          </form>
        )}
      </section>

      <section className="panel section">
        <h2 style={{ fontSize: 20 }}>Active takedowns</h2>
        <div className="list">
          {list.length === 0 && <div className="list-row muted">None on the overlay{env.useOverlay ? '' : ' (the overlay is switched off for this site)'}.</div>}
          {list.map((t) => (
            <div key={t.id} className="list-row" style={{ flexWrap: 'wrap' }}>
              <span className="ext">{t.reason.slice(0, 6).toUpperCase()}</span>
              <div style={{ flex: 1, minWidth: 220 }}>
                <div className="mono" style={{ fontSize: 12 }}>{t.sha256 !== '' ? `file ${shortKey(t.sha256, 10, 8)}` : ''}{t.listingId !== '' ? ` listing ${shortKey(t.listingId, 8, 6)}` : ''}</div>
                <div className="muted" style={{ fontSize: 12 }}>{t.note} · by {shortKey(t.issuerKey, 6, 4)}</div>
              </div>
              {t.issuerKey === identityKey && <button type="button" className="btn" disabled={busy} onClick={() => { void run(async () => { await reverseTakedown(wallet!, authFetch!, t) }, 'Takedown reversed') }}>Reverse</button>}
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}
