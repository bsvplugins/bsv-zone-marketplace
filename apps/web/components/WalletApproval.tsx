'use client'

import { useCallback, useEffect, useState } from 'react'
import { Price } from '@/lib/rates'
import { setAsker, type PendingApproval } from '@/lib/wallets/builtin/approve'
import { BottomSheet } from './BottomSheet'

/**
 * The built-in wallet's "approve this payment?" question (spec §3.3). Other
 * wallets ask in their own window; this one asks here. Closing it means no.
 */
export function WalletApproval () {
  const [queue, setQueue] = useState<PendingApproval[]>([])
  useEffect(() => {
    setAsker((p) => setQueue((q) => [...q, p]))
    return () => setAsker(undefined)
  }, [])
  const current = queue[0]
  const answer = useCallback((yes: boolean) => {
    setQueue((q) => {
      q[0]?.answer(yes)
      return q.slice(1)
    })
  }, [])
  const no = useCallback(() => answer(false), [answer])
  if (current == null) return null
  const { request } = current
  const lines = request.outputs.filter((o) => o.satoshis > 1)

  return (
    <BottomSheet open onClose={no} label="Approve payment">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14, padding: '4px 18px 20px' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span className="muted" style={{ fontSize: 12, fontWeight: 600, letterSpacing: '0.05em' }}>PAY FROM YOUR BSV ZONE WALLET</span>
          <h2 style={{ fontSize: 20, overflowWrap: 'anywhere' }}>{request.description}</h2>
        </div>
        <div className="sheet-price">
          <span className="muted" style={{ fontSize: 13 }}>Total</span>
          <strong style={{ fontSize: 18 }}><Price sats={request.satoshis} /></strong>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13, color: 'var(--text-2)' }}>
          {lines.map((o, i) => (
            <span key={i} style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
              <span style={{ overflowWrap: 'anywhere', minWidth: 0 }}>{o.description}</span><span style={{ flex: 'none', whiteSpace: 'nowrap' }}><Price sats={o.satoshis} showFiat={false} /></span>
            </span>
          ))}
          <span style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
            <span>Network fee</span><span style={{ flex: 'none', whiteSpace: 'nowrap' }}><Price sats={request.fee} showFiat={false} /></span>
          </span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: 10 }}>
          <button type="button" className="btn btn-lg" onClick={no}>Cancel</button>
          <button type="button" className="btn btn-gold btn-lg" autoFocus onClick={() => answer(true)}>Pay</button>
        </div>
        <span className="hint" style={{ textAlign: 'center' }}>Payments are final. Change how often you are asked on the Wallet page.</span>
      </div>
    </BottomSheet>
  )
}
