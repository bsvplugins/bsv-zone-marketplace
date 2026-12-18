'use client'

import { useCallback, useEffect, useState } from 'react'
import { useAdmin } from '@/lib/admin'

interface Data { enabled: boolean, configured: boolean, network: string, testWidget: boolean, showing: boolean }

/**
 * Payments (spec §3.4): the switch for buying BSV with a card through Ramp
 * Network. Off means everyone uses BSV only; nothing else on the site changes.
 */
export function AdminPayments () {
  const api = useAdmin()
  const [data, setData] = useState<Data>()
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)

  const load = useCallback(() => { api<Data>('/admin/onramp').then(setData).catch((e: Error) => setError(e.message)) }, [api])
  useEffect(load, [load])

  const set = async (enabled: boolean): Promise<void> => {
    setBusy(true); setError(undefined)
    try { setData(await api<Data>('/admin/onramp', { method: 'PUT', body: { enabled } })) } catch (e) { setError(e instanceof Error ? e.message : String(e)) } finally { setBusy(false) }
  }

  if (data == null) return error != null ? <p className="error" role="alert">{error}</p> : <p className="muted">Loading…</p>
  // Why the button is not on people's Wallet page even though the switch is on.
  const waiting = !data.configured
    ? 'Ramp’s host API key is not set on the server yet (RAMP_HOST_API_KEY in deploy/.env).'
    : data.network !== 'mainnet' && !data.testWidget
      ? 'This site is on testnet. Ramp sells real BSV, so the button appears once the site is on mainnet.'
      : undefined
  return (
    <div className="adm-stack">
      <div className="panel adm-card">
        <h3 className="adm-h3">Buy BSV with a card (Ramp Network)</h3>
        <p className="muted adm-help">
          When this is on, people with a BSV Zone wallet can buy BSV by card through Ramp Network, where Ramp sells it. Ramp takes the payment, checks identity and sends the BSV to the buyer’s own wallet.
          When it is off, the button is gone for everyone and BSV Zone works with BSV only. Prices, purchases, payouts and wallets are not affected either way.
        </p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, alignItems: 'center' }}>
          <span className={data.enabled ? 'pill pill-teal' : 'pill'} role="status">{data.enabled ? 'On' : 'Off: BSV only'}</span>
          <button type="button" className={data.enabled ? 'btn' : 'btn btn-gold'} disabled={busy} onClick={() => { void set(!data.enabled) }}>
            {busy ? 'Saving…' : data.enabled ? 'Switch off' : 'Switch on'}
          </button>
        </div>
        {error != null && <p className="error" role="alert" style={{ margin: 0 }}>{error}</p>}
        <p className="muted adm-help">
          {!data.enabled
            ? 'Nobody is offered the card option. Anyone already on Ramp’s page can still finish a purchase they started; it arrives in their wallet as usual.'
            : data.showing
              ? 'Showing now to visitors in places where Ramp sells BSV. Everyone else sees only their wallet address.'
              : `Switched on, but not showing yet. ${waiting ?? ''}`}
        </p>
        <p className="muted adm-help">The change takes effect straight away, with no restart, and is recorded in the audit log.</p>
      </div>
    </div>
  )
}
