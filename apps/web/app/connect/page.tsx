'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { TERMS_STATEMENT, TERMS_VERSION, shortKey, signTerms } from '@bsvzone/shared'
import { Logo } from '@/components/Icon'
import { AgeCheck, AgeRefused, useAgeStatus } from '@/components/AgeCheck'
import { apiAuthed, apiGet } from '@/lib/api'
import { env } from '@/lib/env'
import { useWallet } from '@/lib/wallet'
import { walletAdapters, type AdapterId, type Detection } from '@/lib/wallets'
import { SITE, brand } from '@/lib/brand'

const marks: Record<AdapterId, { mark: string; bg: string; fg: string }> = {
  builtin: { mark: 'Z', bg: '#111318', fg: '#F0B93A' },
  yours: { mark: 'Y', bg: '#F0B93A', fg: '#111318' },
  brc100: { mark: 'B', bg: '#3B5BF6', fg: '#FFFFFF' }
}

const detectionLabel: Record<Detection, string> = {
  available: 'Detected',
  'not-found': 'Not found',
  outdated: 'Update needed'
}

export default function ConnectPage () {
  const { status, error, adapter, adapterName, wallet, identityKey, authFetch, connect } = useWallet()
  const [detected, setDetected] = useState<Partial<Record<AdapterId, Detection>>>({})
  const [displayName, setDisplayName] = useState('')
  const [handle, setHandle] = useState('')
  const [accepted, setAccepted] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [created, setCreated] = useState(false)
  const [saveError, setSaveError] = useState<string>()

  useEffect(() => {
    for (const a of walletAdapters) {
      a.detect().then((d) => setDetected((prev) => ({ ...prev, [a.id]: d }))).catch(() => {})
    }
  }, [])

  // Someone who already has a profile is shown it, not an empty form that reads as if they had none.
  // 'loading' until the answer is in; null when this wallet has no profile yet.
  const [existing, setExisting] = useState<{ displayName: string, handle: string, termsVersion?: string, termsAcceptedAt?: string } | null | 'loading'>('loading')
  useEffect(() => {
    if (identityKey == null) return
    let cancelled = false
    apiGet<{ displayName: string, handle: string, termsVersion?: string, termsAcceptedAt?: string }>(`/profiles/${identityKey}`)
      .then((p) => {
        if (cancelled) return
        setExisting(p); setDisplayName(p.displayName); setHandle(`@${p.handle}`)
        // Terms they have already accepted stay accepted; changed Terms need a fresh tick.
        setAccepted(p.termsVersion === TERMS_VERSION)
      })
      .catch(() => { if (!cancelled) setExisting(null) })
    return () => { cancelled = true }
  }, [identityKey])
  const has = existing != null && existing !== 'loading'
  const age = useAgeStatus()
  const termsCurrent = has && existing.termsVersion === TERMS_VERSION
  const acceptedOn = has && existing.termsAcceptedAt != null ? new Date(existing.termsAcceptedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }) : undefined
  const unchanged = has && termsCurrent && displayName.trim() === existing.displayName && handle.trim().replace(/^@/, '').toLowerCase() === existing.handle.toLowerCase()

  const save = async (): Promise<void> => {
    if (authFetch == null || wallet == null || identityKey == null) return
    setSaving(true)
    setSaveError(undefined)
    try {
      const terms = await signTerms(wallet, identityKey, env.originator)
      const { status: code, data } = await apiAuthed<{ error?: string }>(authFetch, '/profile', {
        method: 'PUT',
        body: { displayName, handle, termsVersion: terms.version, termsSignature: terms.signature }
      })
      if (code === 200) { setSaved(true); setCreated(existing == null); setExisting((prev) => ({ ...(prev != null && prev !== 'loading' ? prev : {}), displayName: displayName.trim(), handle: handle.trim().replace(/^@/, ''), termsVersion: terms.version, termsAcceptedAt: prev != null && prev !== 'loading' && prev.termsVersion === terms.version ? prev.termsAcceptedAt : new Date().toISOString() })) }
      else setSaveError(data?.error ?? 'Could not save your profile.')
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : String(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="container" style={{ display: 'flex', justifyContent: 'center' }}>
      <div role="dialog" aria-labelledby="connect-title" className="panel" style={{ width: '100%', maxWidth: 460, display: 'flex', flexDirection: 'column', gap: 16, borderRadius: 24, borderColor: 'var(--border-strong)' }}>
        <Logo size={34} />

        {status !== 'connected' && (
          <>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <h1 id="connect-title" style={{ fontSize: 28 }}>{status === 'connecting' ? `Approve in ${adapterName ?? 'your wallet'}` : 'Connect a wallet'}</h1>
              <span style={{ fontSize: 14, lineHeight: 1.55, color: 'var(--text-3)' }}>
                {status === 'connecting' ? `Check your wallet and approve the connection request from ${SITE}.` : `Your wallet is your ${SITE} account. Use the BSV wallet you already have, or make one here.`}
              </span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {walletAdapters.map((a) => {
                const d = detected[a.id]
                const m = marks[a.id]
                const busy = status === 'connecting' && adapter === a.id
                return (
                  <div key={a.id} style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '12px 14px', borderRadius: 16, background: 'var(--bg)', border: '1px solid var(--border-strong)' }}>
                    <span style={{ flex: 'none', width: 44, height: 44, borderRadius: 12, background: m.bg, color: m.fg, fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 17, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{m.mark}</span>
                    <span style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
                      <strong>{a.name}</strong>
                      <span className="muted" style={{ fontSize: 13 }}>{a.note}{a.id === 'builtin' ? (d === 'available' ? ' · On this device' : '') : d != null ? ` · ${detectionLabel[d]}` : ' · Checking…'}</span>
                    </span>
                    {d === 'available'
                      ? <button type="button" className="btn btn-gold" disabled={status === 'connecting'} onClick={() => { void connect(a.id) }}>{busy ? 'Waiting…' : a.id === 'builtin' ? 'Open' : 'Connect'}</button>
                      : a.id === 'builtin'
                        ? <Link className="btn btn-gold" href="/wallet">Create wallet</Link>
                        : <a className="btn" href={a.installUrl} target="_blank" rel="noreferrer">{d === 'outdated' ? 'Update' : 'Get it'}</a>}
                  </div>
                )
              })}
            </div>
            {status === 'error' && <p className="error" role="alert">{error}</p>}
            <div className="card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 8, background: 'var(--bg)' }}>
              <span className="muted" style={{ fontSize: 12, fontWeight: 600, letterSpacing: '0.05em' }}>BSV ZONE WILL ASK TO</span>
              <span style={{ fontSize: 13, color: 'var(--text-2)' }}>See your public identity key (your account ID)</span>
              <span style={{ fontSize: 13, color: 'var(--text-2)' }}>Sign your acceptance of the Terms</span>
              <span style={{ fontSize: 13, color: 'var(--text-2)' }}>Request payments, which you approve each time</span>
            </div>
            <span className="hint">{SITE} never sees your keys or seed, and never holds your money.</span>
            <span className="hint">New to BSV? <Link href="/wallet">Create a {SITE} wallet</Link>, or read <Link href="/start">how to get your first BSV</Link>.</span>
          </>
        )}

        {status === 'connected' && identityKey != null && (
          <>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span className="pill pill-teal" style={{ alignSelf: 'flex-start' }}>Connected · {adapterName}</span>
              <h1 id="connect-title" style={{ fontSize: 26 }}>{existing === 'loading' ? 'Your profile' : has ? 'Your profile' : 'Create your profile'}</h1>
              <span style={{ fontSize: 14, lineHeight: 1.5, color: 'var(--text-3)' }}>{has ? 'How you appear to viewers and buyers. Change your name or handle here.' : 'How you appear to viewers and buyers. No ID documents needed.'}</span>
            </div>
            <div className="field">
              <span className="label">Account ID</span>
              <span className="mono" title={identityKey} style={{ padding: '11px 12px', borderRadius: 10, background: 'var(--bg)', border: '1px solid var(--border)', fontSize: 13, color: 'var(--text-2)' }}>{shortKey(identityKey, 10, 8)}</span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }}>
              <div className="field"><label htmlFor="dn">Display name</label><input id="dn" className="input" style={{ minWidth: 0 }} value={displayName} onChange={(e) => setDisplayName(e.target.value)} /></div>
              <div className="field"><label htmlFor="hd">Handle</label><input id="hd" className="input" style={{ minWidth: 0 }} placeholder="@yourname" value={handle} onChange={(e) => setHandle(e.target.value)} /></div>
            </div>
            <div className="field">
              <span className="label">Where your sales are paid</span>
              <span className="hint" style={{ fontSize: 13 }}>Straight to your {adapterName}: each sale goes to a fresh address only your wallet can spend.</span>
            </div>
            {/* New accounts and changed Terms: a neutral date-of-birth question first (spec §11.7). */}
            {!termsCurrent && existing !== 'loading' && age === 'refused' && <AgeRefused />}
            {!termsCurrent && existing !== 'loading' && age === 'unknown' && <AgeCheck />}
            {termsCurrent
              ? <p className="success" role="status" style={{ margin: 0 }}>You accepted the BSV Zone Terms{acceptedOn != null ? ` on ${acceptedOn}` : ''}.</p>
              : age !== 'ok' ? null : (
                <>
                  {has && <p className="hint" role="status" style={{ margin: 0 }}>The Terms have changed since you accepted them. Read and accept the current version to keep publishing and buying.</p>}
                  <label className="notice" style={{ cursor: 'pointer' }}>
                    <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} style={{ flex: 'none', width: 18, height: 18, margin: '1px 0 0', accentColor: '#F0B93A' }} />
                    <span>{TERMS_STATEMENT}</span>
                  </label>
                </>
                )}
            <span className="hint">{brand.operator ? <>You are signing the BSV Zone catalogue Terms, which cover everything published and bought through the shared catalogue. Read the <a href="https://bsv.zone/terms" target="_blank" rel="noopener">BSV Zone Terms</a> and <a href="https://bsv.zone/privacy" target="_blank" rel="noopener">BSV Zone Privacy notice</a>, and this site’s own <Link href="/terms" target="_blank">terms</Link> and <Link href="/privacy" target="_blank">privacy policy</Link>, before you sign.</> : <>Read the <Link href="/terms" target="_blank">Terms</Link> and <Link href="/privacy" target="_blank">Privacy notice</Link> before you sign.</>}</span>
            <button type="button" className="btn btn-gold btn-lg" disabled={existing === 'loading' || (!termsCurrent && age !== 'ok') || !accepted || displayName.trim() === '' || handle.trim() === '' || saving || unchanged} onClick={() => { void save() }}>
              {saving ? 'Approve the signature in your wallet…' : existing === 'loading' ? 'Loading your profile…' : !has ? 'Sign & create account' : unchanged ? 'No changes to save' : 'Sign & save changes'}
            </button>
            <span className="hint" style={{ textAlign: 'center' }}>{has ? 'Your wallet signs each change, so only you can edit your profile.' : 'Your wallet signs your acceptance. It is kept as the record of your agreement.'}</span>
            {saved && <p className="success" role="status">{created ? 'Account created.' : 'Profile saved.'} <Link href="/" className="teal">Enter {SITE}</Link> or <Link href="/publish" className="teal">start publishing</Link>.</p>}
            {saveError != null && <p className="error" role="alert">{saveError}</p>}
          </>
        )}
      </div>
    </div>
  )
}
