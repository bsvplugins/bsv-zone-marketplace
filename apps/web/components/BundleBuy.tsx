'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import type { PurchaseIntent } from '@bsvzone/shared'
import { apiAuthed } from '@/lib/api'
import { payIntent, storeLicenceToken } from '@/lib/lazy'
import { captureReferral, referralFor } from '@/lib/referral'
import { Price } from '@/lib/rates'
import { engaged } from '@/lib/share-link'
import { useWallet } from '@/lib/wallet'

type State = { kind: 'idle' } | { kind: 'working', msg: string } | { kind: 'done', count: number } | { kind: 'error', msg: string }

/**
 * Buy every listing in a series for its bundle price (spec §13.16): one
 * payment from the wallet, and the buyer gets a licence for each listing.
 * Each part then opens from its own page with "Open with your licence".
 */
export function BundleBuy ({ seriesId, listingIds, title, priceSats }: { seriesId: string, listingIds: string[], title: string, priceSats: number }) {
  // A referral link to the series, or to any listing in it, counts for the bundle (spec §13.12).
  useEffect(() => { captureReferral(`series:${seriesId}`) }, [seriesId])
  const { wallet, authFetch, status } = useWallet()
  const [state, setState] = useState<State>({ kind: 'idle' })

  if (status !== 'connected' || wallet == null || authFetch == null) {
    return <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}><Link href="/connect" className="btn btn-gold">Connect wallet to buy</Link><Link href="/start" className="hint">No wallet yet? Get started</Link></div>
  }

  const buy = async (): Promise<void> => {
    try {
      setState({ kind: 'working', msg: 'Preparing…' })
      const started = await apiAuthed<{ intent: PurchaseIntent, error?: string }>(authFetch, '/bundles/intents', { method: 'POST', body: { seriesId, ref: referralFor(`series:${seriesId}`) ?? listingIds.map(referralFor).find((r) => r != null) } })
      if (started.status !== 201) throw new Error(started.data?.error ?? 'Could not start the purchase.')
      setState({ kind: 'working', msg: 'Approve the payment in your wallet…' })
      const { txid, beef } = await payIntent(wallet, started.data.intent, title)
      // The network can take a few seconds to see a payment: ask again before giving up.
      for (let attempt = 0; attempt < 10; attempt++) {
        setState({ kind: 'working', msg: 'Confirming your payment…' })
        const res = await apiAuthed<{ status: string, reason?: string, licences?: Array<{ id: string, listingId: string, serial: number }> }>(authFetch, '/bundles/verify', { method: 'POST', body: { intentId: started.data.intent.id, txid, beef } })
        if (res.data?.status === 'released' && res.data.licences != null) {
          // The licence tokens are a convenience copy in the wallet; the API's record is what unlocks.
          for (const l of res.data.licences) await storeLicenceToken(wallet, l).catch(() => {})
          setState({ kind: 'done', count: res.data.licences.length }); engaged(); return
        }
        if (res.data?.status !== 'pending-confirmation') throw new Error(res.data?.reason ?? 'The payment was not accepted.')
        await new Promise((resolve) => setTimeout(resolve, 2500))
      }
      throw new Error(`Your payment (${txid.slice(0, 12)}…) is still waiting for the network. Reload this page in a minute; if the series is not unlocked, contact support with that transaction ID.`)
    } catch (e) { setState({ kind: 'error', msg: e instanceof Error ? e.message : String(e) }) }
  }

  if (state.kind === 'done') return <p className="success" role="status" style={{ margin: 0 }}>All {state.count} parts are yours. Open any of them below.</p>
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 220 }}>
      <button type="button" className="btn btn-gold btn-lg" disabled={state.kind === 'working'} onClick={() => { void buy() }}>
        {state.kind === 'working' ? state.msg : <>Buy the series ·&nbsp;<Price sats={priceSats} showFiat={false} /></>}
      </button>
      {state.kind === 'error' && <p className="error" role="alert" style={{ margin: 0 }}>{state.msg}</p>}
    </div>
  )
}
