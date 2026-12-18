'use client'

import { useCallback, useEffect, useState } from 'react'
import type { PurchaseIntent, VerificationRequest, VerificationSettings } from '@bsvzone/shared'
import { apiAuthed, apiGet } from '@/lib/api'
import { payIntent } from '@/lib/lazy'
import { Price } from '@/lib/rates'
import { useWallet } from '@/lib/wallet'
import { VerifiedBadge } from './VerifiedBadge'

type State = { kind: 'idle' } | { kind: 'working', msg: string } | { kind: 'error', msg: string }

/**
 * Studio: ask to be verified (spec §13.17). The member pays a one-off review
 * fee and says who they are; a moderator approves or declines. The fee pays
 * for the review and is not returned if the request is declined.
 */
export function VerificationCard () {
  const { wallet, authFetch } = useWallet()
  const [offer, setOffer] = useState<VerificationSettings>()
  const [mine, setMine] = useState<{ verified: boolean, requests: VerificationRequest[] }>()
  const [note, setNote] = useState('')
  const [state, setState] = useState<State>({ kind: 'idle' })

  const load = useCallback(() => {
    if (authFetch == null) return
    apiGet<VerificationSettings>('/verification/offer').then(setOffer).catch(() => {})
    apiAuthed<{ verified: boolean, requests: VerificationRequest[] }>(authFetch, '/verification/mine').then((r) => { if (r.status === 200) setMine(r.data) }).catch(() => {})
  }, [authFetch])
  useEffect(load, [load])

  if (wallet == null || authFetch == null || mine == null || offer == null) return null
  const latest = mine.requests[0]
  const pending = latest?.status === 'pending'

  const request = async (): Promise<void> => {
    try {
      setState({ kind: 'working', msg: 'Preparing…' })
      const started = await apiAuthed<{ intent: PurchaseIntent, error?: string }>(authFetch, '/verification/intents', { method: 'POST', body: { note } })
      if (started.status !== 201) throw new Error(started.data?.error ?? 'Could not start the request.')
      setState({ kind: 'working', msg: 'Approve the payment in your wallet…' })
      const { txid, beef } = await payIntent(wallet, started.data.intent, 'Verification review')
      for (let attempt = 0; attempt < 10; attempt++) {
        setState({ kind: 'working', msg: 'Confirming your payment…' })
        const res = await apiAuthed<{ status: string, reason?: string }>(authFetch, '/verification/verify', { method: 'POST', body: { intentId: started.data.intent.id, txid, beef } })
        if (res.data?.status === 'requested') { setState({ kind: 'idle' }); setNote(''); load(); return }
        if (res.data?.status !== 'pending-confirmation') throw new Error(res.data?.reason ?? 'The payment was not accepted.')
        await new Promise((resolve) => setTimeout(resolve, 2500))
      }
      throw new Error(`Your payment (${txid.slice(0, 12)}…) is still waiting for the network. Reload in a minute; if your request doesn’t show, contact support with that transaction ID.`)
    } catch (e) { setState({ kind: 'error', msg: e instanceof Error ? e.message : String(e) }) }
  }

  return (
    <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }} aria-labelledby="verify-title">
      <h2 id="verify-title" style={{ fontSize: 18, display: 'flex', alignItems: 'center', gap: 8 }}>Verification {mine.verified && <VerifiedBadge size={18} />}</h2>
      {mine.verified
        ? <p className="muted" style={{ margin: 0 }}>You’re verified. The badge shows beside your name on your profile and listings.</p>
        : pending
          ? <p className="muted" style={{ margin: 0 }} role="status">Your request is with our moderators. We’ll notify you when it’s decided.</p>
          : (
            <>
              <p className="muted" style={{ margin: 0, lineHeight: 1.6 }}>A verified badge tells buyers you are who you say you are. A moderator reviews each request by hand.</p>
              {latest?.status === 'declined' && <p className="error" role="status" style={{ margin: 0 }}>Your last request wasn’t approved: {latest.reason}</p>}
              {!offer.enabled
                ? <p className="muted" style={{ margin: 0 }}>Verification requests are closed right now.</p>
                : (
                  <>
                    <div className="field">
                      <label htmlFor="verify-note">Who are you, and where else can we find you?</label>
                      <textarea id="verify-note" className="textarea" rows={3} maxLength={600} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Your name or brand, and links to a website or social accounts that mention your BSV Zone handle." />
                      <span className="hint">Moderators see this. Put your BSV Zone handle on one of the pages you link, so we can confirm they’re yours.</span>
                    </div>
                    <button type="button" className="btn btn-gold" style={{ alignSelf: 'flex-start' }} disabled={state.kind === 'working' || note.trim().length < 20} onClick={() => { void request() }}>
                      {state.kind === 'working' ? state.msg : <>Request verification ·&nbsp;<Price sats={offer.feeSats} showFiat={false} /></>}
                    </button>
                    <span className="hint">The fee pays for the review. Blockchain payments are final, so it isn’t returned if your request is declined.</span>
                  </>
                  )}
            </>
            )}
      {state.kind === 'error' && <p className="error" role="alert" style={{ margin: 0 }}>{state.msg}</p>}
    </section>
  )
}
