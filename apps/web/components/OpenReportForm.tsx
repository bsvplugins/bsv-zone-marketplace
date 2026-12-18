'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { APPEAL_MAX_CHARS, COPYRIGHT_NOTICE_STATEMENTS, HOLDING_REASONS, TAKEDOWN_REASONS, type TakedownReason } from '@bsvzone/shared'
import { env } from '@/lib/env'

/**
 * Report form for anyone (spec §11.5): no wallet or account needed. A rights
 * holder, a parent or an authority pastes the listing's address, says what is
 * wrong, and leaves an email address for the reply.
 */
export function OpenReportForm () {
  const [listing, setListing] = useState('')
  const [reason, setReason] = useState<TakedownReason>('copyright')
  const [note, setNote] = useState('')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [website, setWebsite] = useState('')
  // Copyright notice fields (spec §11.7).
  const [work, setWork] = useState('')
  const [address, setAddress] = useState('')
  const [phone, setPhone] = useState('')
  const [signature, setSignature] = useState('')
  const [sworn, setSworn] = useState(false)
  const copyright = reason === 'copyright'
  const [goodFaith, setGoodFaith] = useState(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean, text: string }>()
  // A "Report" link on a listing brings its address with it.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search)
    const from = q.get('listing')
    const r = q.get('reason')
    // Read once from the address after hydration; state is set from it.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (from != null) setListing(from)
    if (r != null && r in TAKEDOWN_REASONS) setReason(r as TakedownReason)
  }, [])

  const send = async (): Promise<void> => {
    setBusy(true); setMsg(undefined)
    try {
      const res = await fetch(`${env.apiUrl}/reports/open`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ listing, reason, note, name, email, goodFaith, website, ...(copyright ? { work, address, phone, signature, sworn } : {}) }) })
      const data = await res.json().catch(() => ({})) as { error?: string }
      if (res.status === 201) { setMsg({ ok: true, text: 'Thank you. Your report has reached our moderators, and we will reply to the email address you gave.' }); setNote(''); setGoodFaith(false) } else setMsg({ ok: false, text: res.status === 429 ? 'Too many reports from this connection. Please try again in an hour, or email us.' : data.error ?? 'Could not send the report. Please email us instead.' })
    } catch { setMsg({ ok: false, text: 'Could not reach BSV Zone. Please try again, or email us.' }) } finally { setBusy(false) }
  }

  return (
    <form className="panel section" style={{ display: 'flex', flexDirection: 'column', gap: 16, maxWidth: 720 }} onSubmit={(e) => { e.preventDefault(); void send() }}>
      <div className="field">
        <label htmlFor="or-listing">Address of the listing</label>
        <input id="or-listing" className="input" required value={listing} onChange={(e) => setListing(e.target.value)} placeholder="https://bsv.zone/watch/…" />
        <span className="hint">Open the listing on BSV Zone and copy the address from your browser.</span>
      </div>
      <div className="field">
        <label htmlFor="or-reason">What is wrong with it?</label>
        <select id="or-reason" className="select" value={reason} onChange={(e) => setReason(e.target.value as TakedownReason)}>
          {(Object.keys(TAKEDOWN_REASONS) as TakedownReason[]).map((r) => <option key={r} value={r}>{TAKEDOWN_REASONS[r]}</option>)}
        </select>
        {HOLDING_REASONS.includes(reason) && <span className="hint">We treat this as urgent. If someone is in immediate danger, contact your local police first.</span>}
      </div>
      <div className="field">
        <label htmlFor="or-note">Details</label>
        <textarea id="or-note" className="textarea" rows={5} required minLength={10} maxLength={APPEAL_MAX_CHARS} value={note} onChange={(e) => setNote(e.target.value)} placeholder={reason === 'copyright' ? 'Which work is yours, where the original can be seen, and that you are the owner or act for the owner.' : 'What it shows or does, and where in the file.'} />
      </div>
      <div className="grid-2" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 16 }}>
        <div className="field"><label htmlFor="or-name">{copyright ? 'Your full legal name' : 'Your name (optional)'}</label><input id="or-name" className="input" maxLength={120} autoComplete="name" required={copyright} value={name} onChange={(e) => setName(e.target.value)} /></div>
        <div className="field"><label htmlFor="or-email">Your email</label><input id="or-email" className="input" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /><span className="hint">Used only to reply about this report.</span></div>
      </div>
      {copyright && (
        <fieldset className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 14, padding: 16, margin: 0 }}>
          <legend style={{ fontWeight: 600, padding: '0 6px' }}>Copyright notice</legend>
          <div className="field"><label htmlFor="or-work">The copyrighted work</label><textarea id="or-work" className="textarea" rows={2} required minLength={5} maxLength={1000} value={work} onChange={(e) => setWork(e.target.value)} placeholder="Title, and where the original can be seen (a link, ISBN, release)" /></div>
          <div className="field"><label htmlFor="or-address">Your postal address</label><textarea id="or-address" className="textarea" rows={2} required minLength={10} maxLength={500} autoComplete="street-address" value={address} onChange={(e) => setAddress(e.target.value)} /></div>
          <div className="field"><label htmlFor="or-phone">Your phone number (optional)</label><input id="or-phone" className="input" type="tel" maxLength={40} autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /></div>
          <ul style={{ margin: 0, paddingLeft: 20, fontSize: 14, lineHeight: 1.55 }}>{COPYRIGHT_NOTICE_STATEMENTS.map((t) => <li key={t}>{t}</li>)}</ul>
          <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', fontSize: 14, lineHeight: 1.5 }}>
            <input type="checkbox" checked={sworn} onChange={(e) => setSworn(e.target.checked)} style={{ width: 18, height: 18, flex: 'none' }} />
            <span>I make both statements above.</span>
          </label>
          <div className="field"><label htmlFor="or-signature">Signature: type your full legal name</label><input id="or-signature" className="input" required maxLength={120} value={signature} onChange={(e) => setSignature(e.target.value)} /><span className="hint">A false copyright notice can make you liable for damages. We may send a copy of this notice to the person who published the listing.</span></div>
        </fieldset>
      )}
      {/* Not for people: bots fill it in, and the server then drops the report. */}
      <div aria-hidden="true" style={{ position: 'absolute', left: -9999, width: 1, height: 1, overflow: 'hidden' }}><label>Website<input tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} /></label></div>
      <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', fontSize: 14, lineHeight: 1.5 }}>
        <input type="checkbox" checked={goodFaith} onChange={(e) => setGoodFaith(e.target.checked)} style={{ width: 18, height: 18, flex: 'none' }} />
        <span>What I have written is accurate, and I am making this report in good faith.</span>
      </label>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
        <button type="submit" className="btn btn-gold" disabled={busy || !goodFaith || (copyright && (!sworn || signature.trim() === ''))}>{copyright ? 'Send copyright notice' : 'Send report'}</button>
        <span className="muted" style={{ fontSize: 13 }}>Have a BSV Zone wallet? The Report button on the listing is quicker. See also <Link href="/legal">Legal contacts</Link>.</span>
      </div>
      {msg != null && <p className={msg.ok ? 'success' : 'error'} role="status" style={{ margin: 0 }}>{msg.text}</p>}
    </form>
  )
}
