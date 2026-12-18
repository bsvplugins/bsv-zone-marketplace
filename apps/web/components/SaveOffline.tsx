'use client'

import { useEffect, useState } from 'react'
import type { Listing } from '@bsvzone/shared'
import { isOffline, removeOffline, saveOffline } from '@/lib/lazy'
import { useWallet } from '@/lib/wallet'
import { Icon } from './Icon'

/** Keep an unlocked file on this device, still encrypted, for the offline library (spec §13.8). */
export function SaveOffline ({ listing, contentKey }: { listing: Listing, contentKey?: number[] }) {
  const { wallet } = useWallet()
  const [saved, setSaved] = useState(false)
  const [busy, setBusy] = useState(false)
  const [pct, setPct] = useState<number>()
  const [error, setError] = useState<string>()

  useEffect(() => { isOffline(listing.id).then(setSaved).catch(() => setSaved(false)) }, [listing.id])
  if (listing.sha256 === '' || listing.storage.mode === 'segments') return null

  const toggle = async (): Promise<void> => {
    setBusy(true)
    setError(undefined)
    try {
      if (saved) { await removeOffline(listing.id); setSaved(false) } else {
        if (wallet == null) throw new Error('Connect your wallet first')
        await saveOffline(wallet, listing, contentKey, (f) => setPct(Math.floor(f * 100)))
        setSaved(true)
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
      setPct(undefined)
    }
  }

  return (
    <span style={{ display: 'inline-flex', flexDirection: 'column', gap: 4 }}>
      <button type="button" className="btn" disabled={busy} onClick={() => { void toggle() }} title="Kept encrypted on this device; your wallet unlocks it">
        <Icon name={saved ? 'check' : 'folder'} size={18} />{busy ? (pct != null && pct < 100 ? `Saving… ${pct}%` : 'Saving…') : saved ? 'Saved offline' : 'Save offline'}
      </button>
      {error != null && <span className="error" style={{ fontSize: 12 }}>{error}</span>}
    </span>
  )
}
