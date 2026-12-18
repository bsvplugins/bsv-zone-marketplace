'use client'

import { useState } from 'react'
import type { Listing } from '@bsvzone/shared'
import { formatBsv } from '@bsvzone/shared'
import { PayPanel } from './PayPanel'

/** Buy one resale copy: same checkout, outputs pay seller + royalty + fee. */
export function ResaleBuy ({ listing, offerId, priceSats }: { listing: Listing; offerId: string; priceSats: number }) {
  const [done, setDone] = useState(false)
  if (done) return <span className="pill pill-teal">Yours now: open it above</span>
  return (
    <div style={{ minWidth: 220 }}>
      <PayPanel listing={listing} intentPath={`/offers/${encodeURIComponent(offerId)}/intents`} label={`Buy this copy · ${formatBsv(priceSats)}`} compact onUnlocked={() => { setDone(true); window.dispatchEvent(new Event('bsvzone:owned')) }} />
    </div>
  )
}
