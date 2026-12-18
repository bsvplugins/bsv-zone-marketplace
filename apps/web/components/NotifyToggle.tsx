'use client'

import { useEffect, useState } from 'react'
import { apiAuthed, apiGet } from '@/lib/api'
import { toast } from '@/lib/toast'
import { useWallet } from '@/lib/wallet'
import { Icon } from './Icon'
import { useBrowserValue } from '@/lib/stored'

const b64urlToBytes = (s: string): Uint8Array => {
  const pad = '='.repeat((4 - (s.length % 4)) % 4)
  const raw = atob((s + pad).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(raw, (c) => c.charCodeAt(0))
}

/**
 * Turn sale, earnings and pre-sale notifications on or off for this device
 * (spec §13.9). iPhone needs BSV Zone installed on the home screen first.
 */
export function NotifyToggle () {
  const { status, authFetch } = useWallet()
  const supported = useBrowserValue(() => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window, false)
  const [on, setOn] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!supported) return
    void navigator.serviceWorker.ready.then((r) => r.pushManager.getSubscription()).then((s) => setOn(s != null)).catch(() => {})
  }, [supported])

  if (!supported || status !== 'connected' || authFetch == null) return null
  const toggle = async (): Promise<void> => {
    setBusy(true)
    try {
      const reg = await navigator.serviceWorker.ready
      const existing = await reg.pushManager.getSubscription()
      if (existing != null) {
        await apiAuthed(authFetch, '/push/unsubscribe', { method: 'POST', body: { endpoint: existing.endpoint } }).catch(() => {})
        await existing.unsubscribe()
        setOn(false); toast('Notifications off on this device')
        return
      }
      if ((await Notification.requestPermission()) !== 'granted') { toast('Notifications are blocked in your settings'); return }
      const { publicKey } = await apiGet<{ publicKey: string }>('/push/key')
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64urlToBytes(publicKey) as BufferSource })
      const r = await apiAuthed<{ error?: string }>(authFetch, '/push/subscribe', { method: 'POST', body: { subscription: sub.toJSON() } })
      if (r.status !== 201) { await sub.unsubscribe(); toast(r.data?.error ?? 'Could not turn notifications on'); return }
      setOn(true); toast('You’ll be told about sales and pre-sales')
    } catch {
      toast('Could not change notifications here')
    } finally { setBusy(false) }
  }
  return (
    <button type="button" className="nav-link" aria-pressed={on} disabled={busy} onClick={() => { void toggle() }}>
      <Icon name="bell" />{on ? 'Notifications on' : 'Turn on notifications'}
    </button>
  )
}
