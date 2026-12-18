'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import type { PurchaseIntent } from '@bsvzone/shared'
import { apiAuthed, apiGet } from '@/lib/api'
import { payIntent } from '@/lib/lazy'
import { Price } from '@/lib/rates'
import { engaged } from '@/lib/share-link'
import { useWallet } from '@/lib/wallet'

interface Offer { enabled: boolean, priceSats?: number, days?: number, listings?: number }
type State = { kind: 'idle' } | { kind: 'working', msg: string } | { kind: 'error', msg: string }
const day = (iso: string): string => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })

/**
 * Join a creator's membership (spec §13.19): one payment for 30 days of
 * everything they sell on their own. Nothing renews by itself; the member
 * pays again when they want another 30 days, which are added to the end.
 */
export function MembershipButton ({ creatorKey, name }: { creatorKey: string, name: string }) {
  const { wallet, authFetch, identityKey, status } = useWallet()
  const [offer, setOffer] = useState<Offer>()
  const [until, setUntil] = useState<string>()
  const [state, setState] = useState<State>({ kind: 'idle' })

  const load = useCallback(() => {
    apiGet<Offer>(`/memberships/plan/${creatorKey}`).then(setOffer).catch(() => setOffer({ enabled: false }))
    if (authFetch != null) apiAuthed<Array<{ creatorKey: string, until: string }>>(authFetch, '/memberships/mine').then((r) => { if (r.status === 200) setUntil(r.data.find((m) => m.creatorKey === creatorKey)?.until) }).catch(() => {})
  }, [authFetch, creatorKey])
  useEffect(load, [load])

  if (offer == null || !offer.enabled || offer.priceSats == null || identityKey === creatorKey) return null

  const join = async (): Promise<void> => {
    if (wallet == null || authFetch == null) return
    try {
      setState({ kind: 'working', msg: 'Preparing…' })
      const started = await apiAuthed<{ intent: PurchaseIntent, error?: string }>(authFetch, '/memberships/intents', { method: 'POST', body: { creatorKey } })
      if (started.status !== 201) throw new Error(started.data?.error ?? 'Could not start the membership.')
      setState({ kind: 'working', msg: 'Approve the payment in your wallet…' })
      const { txid, beef } = await payIntent(wallet, started.data.intent, `Membership: ${name}`)
      for (let attempt = 0; attempt < 10; attempt++) {
        setState({ kind: 'working', msg: 'Confirming your payment…' })
        const res = await apiAuthed<{ status: string, reason?: string, until?: string }>(authFetch, '/memberships/verify', { method: 'POST', body: { intentId: started.data.intent.id, txid, beef } })
        if (res.data?.status === 'joined') { setUntil(res.data.until); setState({ kind: 'idle' }); engaged(); return }
        if (res.data?.status !== 'pending-confirmation') throw new Error(res.data?.reason ?? 'The payment was not accepted.')
        await new Promise((resolve) => setTimeout(resolve, 2500))
      }
      throw new Error(`Your payment (${txid.slice(0, 12)}…) is still waiting for the network. Reload in a minute; if you’re not a member then, contact support with that transaction ID.`)
    } catch (e) { setState({ kind: 'error', msg: e instanceof Error ? e.message : String(e) }) }
  }

  return (
    <section className="card member-card" aria-label={`Membership: ${name}`}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0, flex: '1 1 260px' }}>
        <strong>{until != null ? `You’re a member until ${day(until)}` : `Become a member of ${name}`}</strong>
        <span className="muted" style={{ fontSize: 14, lineHeight: 1.5 }}>
          <Price sats={offer.priceSats} /> for {offer.days} days opens {offer.listings === 1 ? 'the 1 listing' : `all ${offer.listings ?? 0} listings`} {name} sells on their own, and anything new they publish in that time. Nothing renews by itself.
        </span>
        {state.kind === 'error' && <span className="error" role="alert">{state.msg}</span>}
      </div>
      {status !== 'connected' || wallet == null
        ? <Link href="/connect" className="btn btn-gold">Connect wallet to join</Link>
        : <button type="button" className="btn btn-gold" disabled={state.kind === 'working'} onClick={() => { void join() }}>{state.kind === 'working' ? state.msg : until != null ? `Add ${offer.days} days` : 'Join'}</button>}
    </section>
  )
}
