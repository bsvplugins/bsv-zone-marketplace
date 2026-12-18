'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import type { Licence, Listing, PurchaseIntent, VerifyPurchaseResponse } from '@bsvzone/shared'
import { inMembership, shortKey } from '@bsvzone/shared'
import { apiAuthed } from '@/lib/api'
import { env } from '@/lib/env'
import { referralFor } from '@/lib/referral'
import { createIntent, payIntent, warmPurchase, storeLicenceToken, storeReceipt, unlockContentKey, verifyPurchase } from '@/lib/lazy'
import { Price } from '@/lib/rates'
import { useWallet } from '@/lib/wallet'

type State =
  | { kind: 'idle' }
  | { kind: 'review'; intent: PurchaseIntent }
  | { kind: 'working'; msg: string }
  | { kind: 'pending'; msg: string; intent: PurchaseIntent; txid: string; beef: string }
  | { kind: 'error'; msg: string }

/**
 * Checkout (spec §5): create an intent → review the split → pay all outputs in
 * one wallet transaction → API verifies → key released → receipt saved.
 */
export function PayPanel ({ listing, onUnlocked, intentPath, label, compact }: {
  listing: Listing
  onUnlocked: (key: number[], expiresAt: number) => void
  /** Defaults to a first-hand purchase; resale copies pass /offers/:id/intents. */
  intentPath?: string
  label?: string
  compact?: boolean
}) {
  const { wallet, authFetch, status } = useWallet()
  // A connected wallet means a purchase may follow: fetch the payment code now so Buy doesn't wait for it.
  useEffect(() => { if (wallet != null) warmPurchase() }, [wallet])
  const [state, setState] = useState<State>({ kind: 'idle' })
  const [tries, setTries] = useState(0)
  const [myLicence, setMyLicence] = useState<Licence & { canUnlock: boolean }>()
  // Discount codes (spec §13.18) apply to ordinary purchases only, not resale copies.
  const canDiscount = intentPath == null && listing.access.priceSats > 0 && listing.access.model !== 'metered'
  const [codeOpen, setCodeOpen] = useState(false)
  const [codeText, setCodeText] = useState('')
  const [codeError, setCodeError] = useState<string>()
  const [discount, setDiscount] = useState<{ code: string, percentOff: number, priceSats: number }>()

  // Holders of a licence (bought, resale, gift or loan) unlock without paying again.
  useEffect(() => {
    if (authFetch == null || intentPath != null) return
    apiAuthed<Array<Licence & { canUnlock: boolean }>>(authFetch, '/licences').then(({ status, data }) => {
      if (status === 200) setMyLicence(data.find((l) => l.listingId === listing.id && l.canUnlock))
    }).catch(() => {})
  }, [authFetch, listing.id, intentPath])

  // While the network confirms, re-check every 4 s for up to 5 minutes (ARC callbacks settle it server-side).
  useEffect(() => {
    if (state.kind !== 'pending' || tries >= 75 || authFetch == null) return
    const t = setTimeout(() => {
      setTries((n) => n + 1)
      // settle is declared below the early returns; the timer only fires after render, when it exists.
      // eslint-disable-next-line react-hooks/immutability
      void settle(state.intent, state.txid, state.beef).catch(() => {})
    }, 4000)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, tries])

  // Members of this creator (spec §13.19) open what the membership covers without paying again.
  const [memberUntil, setMemberUntil] = useState<string>()
  const [payInstead, setPayInstead] = useState(false)
  useEffect(() => {
    if (authFetch == null || intentPath != null || !inMembership(listing)) return
    apiAuthed<Array<{ creatorKey: string, until: string }>>(authFetch, '/memberships/mine').then(({ status, data }) => {
      if (status === 200) setMemberUntil(data.find((m) => m.creatorKey === listing.creatorKey)?.until)
    }).catch(() => {})
  }, [authFetch, listing, intentPath])

  const openWithMembership = async (): Promise<void> => {
    if (wallet == null || authFetch == null) return
    setState({ kind: 'working', msg: 'Unlocking with your membership…' })
    try {
      const { status: code, data } = await apiAuthed<VerifyPurchaseResponse & { error?: string }>(authFetch, '/memberships/key', { method: 'POST', body: { listingId: listing.id } })
      if (code !== 200) throw new Error(data?.error ?? 'Could not unlock')
      onUnlocked(await unlockContentKey(wallet, listing.id, data), data.expiresAt ?? 0)
      setState({ kind: 'idle' })
    } catch (e) { setState({ kind: 'error', msg: e instanceof Error ? e.message : String(e) }) }
  }

  // A rental or pay-per-view that still has time left opens again without paying (spec §5.4).
  const [rentedUntil, setRentedUntil] = useState<number>()
  useEffect(() => {
    if (authFetch == null || intentPath != null || (listing.access.model !== 'rent' && listing.access.model !== 'ppv')) return
    apiAuthed<{ expiresAt?: number }>(authFetch, `/purchases/access/${encodeURIComponent(listing.id)}`).then(({ status, data }) => {
      if (status === 200) setRentedUntil(data.expiresAt)
    }).catch(() => {})
  }, [authFetch, listing.id, listing.access.model, intentPath])

  const openRental = async (): Promise<void> => {
    if (wallet == null || authFetch == null) return
    setState({ kind: 'working', msg: 'Opening your rental…' })
    try {
      const { status: code, data } = await apiAuthed<VerifyPurchaseResponse & { error?: string }>(authFetch, '/purchases/access', { method: 'POST', body: { listingId: listing.id } })
      if (code !== 200) { if (code === 410) setRentedUntil(undefined); throw new Error(data?.error ?? 'Could not unlock') }
      onUnlocked(await unlockContentKey(wallet, listing.id, data), data.expiresAt ?? 0)
      setState({ kind: 'idle' })
    } catch (e) { setState({ kind: 'error', msg: e instanceof Error ? e.message : String(e) }) }
  }

  const openWithLicence = async (): Promise<void> => {
    if (myLicence == null || wallet == null || authFetch == null) return
    setState({ kind: 'working', msg: 'Unlocking with your licence…' })
    try {
      const { status: code, data } = await apiAuthed<VerifyPurchaseResponse & { error?: string }>(authFetch, `/licences/${encodeURIComponent(myLicence.id)}/key`, { method: 'POST' })
      if (code !== 200) throw new Error(data?.error ?? 'Could not unlock')
      onUnlocked(await unlockContentKey(wallet, listing.id, data), data.expiresAt ?? 0)
      setState({ kind: 'idle' })
    } catch (e) { setState({ kind: 'error', msg: e instanceof Error ? e.message : String(e) }) }
  }

  if (myLicence != null && state.kind !== 'working') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, width: '100%' }}>
        <button type="button" className="btn btn-gold btn-lg" onClick={() => { void openWithLicence() }}>Open with your licence</button>
        <span className="hint">You hold licence #{myLicence.serial}{myLicence.lentTo != null ? ' (on loan to you)' : ''}.</span>
      </div>
    )
  }

  if (rentedUntil != null && state.kind !== 'working' && state.kind !== 'review' && state.kind !== 'pending') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, width: '100%' }}>
        <button type="button" className="btn btn-gold btn-lg" onClick={() => { void openRental() }}>Open again</button>
        <span className="hint">You’ve already paid: your access runs until {new Date(rentedUntil * 1000).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}.</span>
        {state.kind === 'error' && <p className="error" role="alert" style={{ margin: 0 }}>{state.msg}</p>}
      </div>
    )
  }

  if (memberUntil != null && !payInstead && myLicence == null && state.kind !== 'working' && state.kind !== 'review' && state.kind !== 'pending') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, width: '100%' }}>
        <button type="button" className="btn btn-gold btn-lg" onClick={() => { void openWithMembership() }}>Open with your membership</button>
        <span className="hint">Included in your membership until {new Date(memberUntil).toLocaleDateString()}.</span>
        {listing.access.model === 'buy' && <button type="button" className="btn" onClick={() => setPayInstead(true)}>Buy it to keep instead</button>}
        {state.kind === 'error' && <p className="error" role="alert" style={{ margin: 0 }}>{state.msg}</p>}
      </div>
    )
  }

  if (listing.access.payees.length === 0) {
    return <p className="hint">Sample listing: payments are disabled until a creator publishes it.</p>
  }
  if (status !== 'connected' || wallet == null || authFetch == null) {
    return (
      <>
        <Link href="/connect" className="btn btn-gold">Connect wallet to buy</Link>
        <Link href="/start" className="hint">No wallet yet? Get started</Link>
      </>
    )
  }

  const fail = (e: unknown): void => setState({ kind: 'error', msg: e instanceof Error ? e.message : String(e) })

  const applyCode = async (): Promise<void> => {
    setCodeError(undefined)
    try {
      const res = await fetch(`${env.apiUrl}/discounts/check`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ listingId: listing.id, code: codeText }) })
      const data = await res.json() as { code?: string, percentOff?: number, priceSats?: number, error?: string }
      if (!res.ok || data.code == null || data.percentOff == null || data.priceSats == null) { setCodeError(data.error ?? 'That code isn’t valid for this listing'); return }
      setDiscount({ code: data.code, percentOff: data.percentOff, priceSats: data.priceSats })
    } catch { setCodeError('Could not check that code. Try again.') }
  }

  const start = async (): Promise<void> => {
    setState({ kind: 'working', msg: 'Preparing your purchase…' })
    try { setState({ kind: 'review', intent: await createIntent(authFetch, listing.id, intentPath, intentPath == null ? referralFor(listing.id) : undefined, canDiscount ? discount?.code : undefined) }) } catch (e) { fail(e) }
  }

  const settle = async (intent: PurchaseIntent, txid: string, beef: string): Promise<void> => {
    setState({ kind: 'working', msg: 'Verifying your payment on-chain…' })
    const res = await verifyPurchase(authFetch, intent.id, txid, beef)
    if (res.status === 'pending-confirmation') { setState({ kind: 'pending', msg: res.reason ?? 'Waiting for the network.', intent, txid, beef }); return }
    if (res.status !== 'released') { setState({ kind: 'error', msg: res.reason ?? 'Payment was not accepted.' }); return }
    const key = await unlockContentKey(wallet, listing.id, res)
    await storeReceipt(wallet, { listingId: listing.id, paymentTxid: txid, model: listing.access.model, expiresAt: res.expiresAt ?? 0 })
    if (res.licenceId != null) {
      const serial = Number(res.licenceId.split('#')[1] ?? 0)
      await storeLicenceToken(wallet, { id: res.licenceId, listingId: listing.id, serial }).catch(() => {})
    }
    setState({ kind: 'idle' })
    onUnlocked(key, res.expiresAt ?? 0)
  }

  const pay = async (intent: PurchaseIntent): Promise<void> => {
    setState({ kind: 'working', msg: 'Approve the payment in your wallet…' })
    try {
      const { txid, beef } = await payIntent(wallet, intent, listing.meta.title)
      await settle(intent, txid, beef)
    } catch (e) { fail(e) }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, width: '100%', textAlign: 'left' }}>
      {(state.kind === 'idle' || state.kind === 'error') && (
        <button type="button" className={compact === true ? 'btn btn-gold' : 'btn btn-gold btn-lg'} onClick={() => { void start() }}>
          {label ?? <>Buy for&nbsp;<Price sats={discount?.priceSats ?? listing.access.priceSats} showFiat={false} /></>}
        </button>
      )}
      {(state.kind === 'idle' || state.kind === 'error') && canDiscount && (
        discount != null
          ? <span className="hint" role="status">Code {discount.code} applied: {discount.percentOff}% off. <button type="button" className="link-btn" onClick={() => { setDiscount(undefined); setCodeText('') }}>Remove</button></span>
          : codeOpen
            ? (
              <form style={{ display: 'flex', gap: 8 }} onSubmit={(e) => { e.preventDefault(); void applyCode() }}>
                <input className="input mono" style={{ minWidth: 0, flex: 1, textTransform: 'uppercase' }} aria-label="Discount code" placeholder="Discount code" maxLength={24} value={codeText} onChange={(e) => { setCodeText(e.target.value); setCodeError(undefined) }} />
                <button type="submit" className="btn" disabled={codeText.trim().length < 3}>Apply</button>
              </form>
              )
            : <button type="button" className="link-btn hint" style={{ alignSelf: 'flex-start' }} onClick={() => setCodeOpen(true)}>Have a discount code?</button>
      )}
      {codeError != null && state.kind !== 'review' && <p className="error" role="alert" style={{ margin: 0 }}>{codeError}</p>}

      {state.kind === 'review' && (
        <>
          <div className="card" style={{ padding: 14, background: 'var(--bg)', display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13 }}>
            <span className="muted" style={{ fontWeight: 600, letterSpacing: '0.05em', fontSize: 12 }}>WHERE YOUR PAYMENT GOES</span>
            {state.intent.outputs.map((o) => (
              <div key={o.derivationSuffix} style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
                <span>{o.role === 'platform' ? 'BSV Zone platform (1%)' : o.role === 'seller' ? 'Seller' : o.role === 'referrer' ? (o.label ?? 'Referral reward') : o.role === 'operator' ? (o.label ?? 'Marketplace fee') : (o.label ?? shortKey(o.identityKey, 6, 4))}</span>
                <span className="mono">{o.satoshis.toLocaleString()} sats</span>
              </div>
            ))}
            <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid var(--border)', paddingTop: 8 }}>
              <strong>Total</strong><Price sats={state.intent.priceSats} />
            </div>
          </div>
          <button type="button" className="btn btn-gold btn-lg" onClick={() => { void pay(state.intent) }}>Pay with wallet</button>
          <span className="hint">One transaction pays everyone directly. Price held for 15 minutes.</span>
        </>
      )}

      {state.kind === 'working' && <p className="hint" role="status">{state.msg}</p>}
      {state.kind === 'pending' && (
        <>
          <p className="hint" role="status">{state.msg}</p>
          <button type="button" className="btn" onClick={() => { void settle(state.intent, state.txid, state.beef).catch(fail) }}>Check again</button>
        </>
      )}
      {state.kind === 'error' && <p className="error" role="alert">{state.msg}</p>}
    </div>
  )
}
