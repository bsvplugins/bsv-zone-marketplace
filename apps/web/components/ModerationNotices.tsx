'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import { APPEAL_MAX_CHARS, AUDIENCE_LABELS, COUNTER_NOTICE_STATEMENTS, TAKEDOWN_REASONS, type Audience, type TakedownReason } from '@bsvzone/shared'
import { apiAuthed } from '@/lib/api'
import { useWallet } from '@/lib/wallet'

interface Notice {
  listingId: string
  title: string
  kind: 'held' | 'removed' | 'rated' | 'suspended'
  reason: string
  note?: string
  at?: string
  purged?: boolean
  appeal?: { id: string, status: 'open' | 'upheld' | 'rejected', text: string, createdAt: string, decidedAt?: string, decisionNote?: string, restoreAfter?: string, counter?: boolean }
}
const SUSPEND: Record<string, string> = { 'child-safety': 'a breach of the Child Safety Policy', illegal: 'illegal content', fraud: 'fraud or scams', spam: 'spam', copyright: 'repeated copyright infringement', abuse: 'harassment or abuse', impersonation: 'impersonation', other: 'a breach of the Terms' }
const why = (r: string): string => (TAKEDOWN_REASONS[r as TakedownReason] ?? r).toLowerCase()

/** What the notice says happened, and what it means for the creator. */
function describe (n: Notice): { what: string, effect: string } {
  if (n.kind === 'suspended') return { what: `Your account is suspended for ${SUSPEND[n.reason] ?? 'a breach of the Terms'}.`, effect: 'Your listings are hidden and you cannot publish, sell or post. You keep what you have bought, and money already earned is still yours to collect.' }
  if (n.kind === 'held') return { what: `“${n.title}” is hidden while a moderator reviews a report: ${why(n.reason)}.`, effect: 'Nobody can see, buy or open it until the review is finished. If the report is dismissed it comes back as it was.' }
  if (n.kind === 'rated') return { what: `A moderator changed the audience rating of “${n.title}” to ${AUDIENCE_LABELS[n.reason as Audience] ?? n.reason}.`, effect: 'The listing stays up with the new rating.' }
  return { what: `“${n.title}” was removed by a moderator: ${why(n.reason)}.`, effect: n.purged === true ? 'It is no longer listed, sold or served, earlier buyers can no longer open it through BSV Zone, and our copies of the file were deleted. The copy you wrote to the blockchain cannot be erased by anyone.' : 'It is no longer listed or sold. People who already bought it keep their copy.' }
}

/**
 * Moderation decisions about the signed-in creator's listings or account, with the reason and an appeal (spec §11.5).
 * Shows nothing for almost everyone.
 */
export function ModerationNotices () {
  const { status, authFetch } = useWallet()
  const [data, setData] = useState<{ notices: Notice[], strikes: number, strikesLimit: number }>()
  const [open, setOpen] = useState<string>()
  const [text, setText] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean, text: string }>()
  // Copyright counter-notice (spec §11.7).
  const [counterFor, setCounterFor] = useState<string>()
  const [cn, setCn] = useState({ name: '', address: '', phone: '', email: '', signature: '', sworn: false, text: '' })
  const load = useCallback(async () => {
    if (authFetch == null) return
    const r = await apiAuthed<{ notices: Notice[], strikes: number, strikesLimit: number }>(authFetch, '/moderation/mine')
    if (r.status === 200) setData(r.data)
  }, [authFetch])
  // Loads once the wallet is connected; state is set when the request returns.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { if (status === 'connected') void load() }, [status, load])

  if (data == null || (data.notices.length === 0 && data.strikes === 0)) return null
  const appeal = async (listingId: string): Promise<void> => {
    if (authFetch == null) return
    const r = await apiAuthed<{ error?: string }>(authFetch, '/moderation/appeals', { method: 'POST', body: { listingId, text } })
    setMsg(r.status === 201 ? { ok: true, text: 'Your appeal was sent. A moderator will reply here.' } : { ok: false, text: r.data?.error ?? 'Could not send the appeal' })
    if (r.status === 201) { setOpen(undefined); setText(''); await load() }
  }

  const counter = async (listingId: string): Promise<void> => {
    if (authFetch == null) return
    const r = await apiAuthed<{ error?: string, restoreAfter?: string }>(authFetch, '/moderation/counter-notices', { method: 'POST', body: { listingId, ...cn } })
    setMsg(r.status === 201 ? { ok: true, text: `Counter-notice sent. Unless the person who complained tells us by ${new Date(r.data?.restoreAfter ?? '').toLocaleDateString()} that they have gone to court, your listing comes back automatically.` } : { ok: false, text: r.data?.error ?? 'Could not send the counter-notice' })
    if (r.status === 201) { setCounterFor(undefined); await load() }
  }

  return (
    <section className="panel section" aria-labelledby="mod-notices" style={{ borderColor: 'var(--red-border)', display: 'flex', flexDirection: 'column', gap: 14 }}>
      <h2 id="mod-notices" style={{ fontSize: 20 }}>Decisions about your content</h2>
      {data.strikes > 0 && <p className="error" role="status" style={{ margin: 0 }}>Copyright strikes: {data.strikes} of {data.strikesLimit}. An account with {data.strikesLimit} listings removed for copyright is suspended. See <Link href="/legal">Legal contacts</Link>.</p>}
      {msg != null && <p className={msg.ok ? 'success' : 'error'} role="status" style={{ margin: 0 }}>{msg.text}</p>}
      {data.notices.map((n) => {
        const d = describe(n)
        return (
          <article key={`${n.kind}-${n.listingId}`} style={{ display: 'flex', flexDirection: 'column', gap: 6, paddingTop: 12, borderTop: '1px solid var(--border)' }}>
            <strong>{d.what}</strong>
            <span style={{ color: 'var(--text-2)', fontSize: 14, lineHeight: 1.5 }}>{d.effect}</span>
            <span className="muted" style={{ fontSize: 13 }}>{n.at != null ? `Decided ${new Date(n.at).toLocaleDateString()}` : ''}{n.note != null && n.note !== '' ? `${n.at != null ? ' · ' : ''}Moderator’s note: ${n.note}` : ''}</span>
            {n.appeal == null && open !== n.listingId && counterFor !== n.listingId && (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button type="button" className="btn" onClick={() => { setOpen(n.listingId); setMsg(undefined) }}>Appeal this decision</button>
                {n.kind === 'removed' && n.reason === 'copyright' && <button type="button" className="btn" onClick={() => { setCounterFor(n.listingId); setMsg(undefined) }}>Send a copyright counter-notice</button>}
              </div>
            )}
            {n.appeal == null && counterFor === n.listingId && (
              <form style={{ display: 'flex', flexDirection: 'column', gap: 10 }} onSubmit={(e) => { e.preventDefault(); void counter(n.listingId) }}>
                <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5 }}>A counter-notice is a legal statement that the removal was a mistake. We send it to the person who complained. Unless they tell us within about two weeks that they have gone to court, your listing comes back automatically. Only send one if you are sure: a false counter-notice can make you liable for damages.</p>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10 }}>
                  <div className="field"><label htmlFor={`cn-name-${n.listingId}`}>Full legal name</label><input id={`cn-name-${n.listingId}`} className="input" required autoComplete="name" maxLength={120} value={cn.name} onChange={(e) => setCn({ ...cn, name: e.target.value })} /></div>
                  <div className="field"><label htmlFor={`cn-phone-${n.listingId}`}>Phone</label><input id={`cn-phone-${n.listingId}`} className="input" type="tel" required autoComplete="tel" maxLength={40} value={cn.phone} onChange={(e) => setCn({ ...cn, phone: e.target.value })} /></div>
                  <div className="field"><label htmlFor={`cn-email-${n.listingId}`}>Email</label><input id={`cn-email-${n.listingId}`} className="input" type="email" required autoComplete="email" value={cn.email} onChange={(e) => setCn({ ...cn, email: e.target.value })} /></div>
                </div>
                <div className="field"><label htmlFor={`cn-address-${n.listingId}`}>Postal address</label><textarea id={`cn-address-${n.listingId}`} className="textarea" rows={2} required autoComplete="street-address" maxLength={500} value={cn.address} onChange={(e) => setCn({ ...cn, address: e.target.value })} /></div>
                <div className="field"><label htmlFor={`cn-text-${n.listingId}`}>What the listing is, and why it was removed by mistake (optional)</label><textarea id={`cn-text-${n.listingId}`} className="textarea" rows={2} maxLength={APPEAL_MAX_CHARS} value={cn.text} onChange={(e) => setCn({ ...cn, text: e.target.value })} /></div>
                <ul style={{ margin: 0, paddingLeft: 20, fontSize: 14, lineHeight: 1.55 }}>{COUNTER_NOTICE_STATEMENTS.map((t) => <li key={t}>{t}</li>)}</ul>
                <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', fontSize: 14 }}><input type="checkbox" checked={cn.sworn} onChange={(e) => setCn({ ...cn, sworn: e.target.checked })} style={{ width: 18, height: 18, flex: 'none' }} /><span>I make both statements above.</span></label>
                <div className="field"><label htmlFor={`cn-sig-${n.listingId}`}>Signature: type your full legal name</label><input id={`cn-sig-${n.listingId}`} className="input" required maxLength={120} value={cn.signature} onChange={(e) => setCn({ ...cn, signature: e.target.value })} /></div>
                <div style={{ display: 'flex', gap: 8 }}><button type="submit" className="btn btn-gold" disabled={!cn.sworn}>Send counter-notice</button><button type="button" className="btn" onClick={() => setCounterFor(undefined)}>Cancel</button></div>
              </form>
            )}
            {n.appeal == null && open === n.listingId && (
              <form style={{ display: 'flex', flexDirection: 'column', gap: 8 }} onSubmit={(e) => { e.preventDefault(); void appeal(n.listingId) }}>
                <label htmlFor={`ap-${n.listingId}`} style={{ fontSize: 14, fontWeight: 600 }}>Why is this decision wrong?</label>
                <textarea id={`ap-${n.listingId}`} className="textarea" rows={4} required minLength={20} maxLength={APPEAL_MAX_CHARS} value={text} onChange={(e) => setText(e.target.value)} placeholder="Say what the content is and why it is allowed. You can appeal once." />
                <div style={{ display: 'flex', gap: 8 }}><button type="submit" className="btn btn-gold">Send appeal</button><button type="button" className="btn" onClick={() => setOpen(undefined)}>Cancel</button></div>
              </form>
            )}
            {n.appeal?.status === 'open' && <span className="pill">{n.appeal.counter === true ? `Counter-notice sent ${new Date(n.appeal.createdAt).toLocaleDateString()}: your listing comes back on ${new Date(n.appeal.restoreAfter ?? '').toLocaleDateString()} unless the claimant goes to court` : `Appeal sent ${new Date(n.appeal.createdAt).toLocaleDateString()}: waiting for a moderator`}</span>}
            {n.appeal != null && n.appeal.status !== 'open' && <span className={n.appeal.status === 'upheld' ? 'success' : 'error'} role="status">Appeal {n.appeal.status === 'upheld' ? 'upheld' : 'rejected'}{n.appeal.decisionNote != null ? `: ${n.appeal.decisionNote}` : ''}</span>}
          </article>
        )
      })}
    </section>
  )
}
