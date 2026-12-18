'use client'

import { useEffect, useRef, useState } from 'react'
import type { PromotionOffer, PurchaseIntent, Promotion, ContentKind } from '@bsvzone/shared'
import { formatBsv } from '@bsvzone/shared'
import { apiAuthed, apiGet } from '@/lib/api'
import { payIntent } from '@/lib/lazy'
import { Price } from '@/lib/rates'
import { useWallet } from '@/lib/wallet'
import { Icon } from './Icon'

const CHOICES = [1, 3, 7, 14, 30]
const when = (iso: string): string => new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })

type State = { kind: 'idle' } | { kind: 'working', msg: string } | { kind: 'done', promotion: Promotion } | { kind: 'error', msg: string }

/**
 * Promote a listing (spec §13.13): its creator or a payee pays the platform a
 * daily price for a marked "Promoted" slot at the top of the listing's section.
 * Shown only to the listing's owners. Paid from the wallet like any purchase.
 */
export function PromoteButton ({ listingId, title, kind, ownerKeys }: { listingId: string, title: string, kind: ContentKind, ownerKeys: string[] }) {
  const { wallet, authFetch, identityKey } = useWallet()
  const [open, setOpen] = useState(false)
  const [offer, setOffer] = useState<PromotionOffer>()
  const [days, setDays] = useState(7)
  const [state, setState] = useState<State>({ kind: 'idle' })
  const box = useRef<HTMLDivElement>(null)
  const owner = identityKey != null && ownerKeys.includes(identityKey)

  useEffect(() => {
    if (!open) return
    apiGet<PromotionOffer>('/promotions/offer').then(setOffer).catch(() => setState({ kind: 'error', msg: 'Could not load promotion prices.' }))
    const close = (e: MouseEvent | KeyboardEvent): void => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !box.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', close)
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', close) }
  }, [open])

  if (!owner || wallet == null || authFetch == null) return null

  const choices = offer != null ? CHOICES.filter((d) => d <= offer.maxDays) : []
  const chosen = offer != null ? Math.min(days, offer.maxDays) : days
  const onSale = offer != null && offer.enabled && offer.slotsPerSection > 0

  const pay = async (): Promise<void> => {
    try {
      setState({ kind: 'working', msg: 'Preparing…' })
      const started = await apiAuthed<{ intent: PurchaseIntent, error?: string }>(authFetch, '/promotions/intents', { method: 'POST', body: { listingId, days: chosen } })
      if (started.status !== 201) throw new Error(started.data?.error ?? 'Could not start the promotion.')
      setState({ kind: 'working', msg: 'Approve the payment in your wallet…' })
      const { txid, beef } = await payIntent(wallet, started.data.intent, `Promote ${title}`)
      // The network can take a few seconds to see a payment: ask again a few times before giving up.
      for (let attempt = 0; attempt < 8; attempt++) {
        setState({ kind: 'working', msg: 'Confirming your payment…' })
        const res = await apiAuthed<{ status: string, reason?: string, promotion?: Promotion }>(authFetch, '/promotions/verify', { method: 'POST', body: { intentId: started.data.intent.id, txid, beef } })
        if (res.data?.status === 'promoted' && res.data.promotion != null) { setState({ kind: 'done', promotion: res.data.promotion }); return }
        if (res.data?.status !== 'pending-confirmation') throw new Error(res.data?.reason ?? 'The payment was not accepted.')
        await new Promise((resolve) => setTimeout(resolve, 2500))
      }
      throw new Error(`Your payment (${txid.slice(0, 12)}…) is still waiting for the network. Open Promote again in a minute, or contact support with that transaction ID.`)
    } catch (e) { setState({ kind: 'error', msg: e instanceof Error ? e.message : String(e) }) }
  }

  return (
    <div ref={box} style={{ position: 'relative' }}>
      <button type="button" className="btn" aria-expanded={open} onClick={() => setOpen((o) => !o)}><Icon name="spark" size={18} />Promote</button>
      {open && (
        <div role="dialog" aria-label="Promote this listing" className="panel promote-pop">
          <strong>Promote this listing</strong>
          {state.kind === 'done'
            ? <p className="success" role="status" style={{ margin: 0 }}>Promoted from {when(state.promotion.startsAt)} to {when(state.promotion.endsAt)}.</p>
            : offer == null
              ? <span className="muted">Loading prices…</span>
              : !onSale
                  ? <span className="muted">Promotions aren’t on sale right now.</span>
                  : (
                    <>
                      <span className="hint">Shows in a marked “Promoted” row at the top of its section. {offer.free[kind] > 0 ? `${offer.free[kind]} of ${offer.slotsPerSection} slots free now.` : 'All slots are taken, so it starts when the next one frees up.'}</span>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                        {choices.map((d) => <button key={d} type="button" className={d === chosen ? 'btn btn-light' : 'btn'} style={{ minHeight: 40, padding: '0 12px' }} aria-pressed={d === chosen} onClick={() => setDays(d)}>{d} {d === 1 ? 'day' : 'days'}</button>)}
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, fontSize: 14 }}>
                        <span>{chosen} × {formatBsv(offer.pricePerDaySats)} a day</span><Price sats={chosen * offer.pricePerDaySats} />
                      </div>
                      <button type="button" className="btn btn-gold" disabled={state.kind === 'working'} onClick={() => { void pay() }}>{state.kind === 'working' ? state.msg : 'Pay with wallet'}</button>
                      <span className="hint">Paid to BSV Zone. Blockchain payments are final, so promotions can’t be refunded.</span>
                    </>
                    )}
          {state.kind === 'error' && <p className="error" role="alert" style={{ margin: 0 }}>{state.msg}</p>}
        </div>
      )}
    </div>
  )
}
