'use client'

import { useEffect, useState } from 'react'
import { apiAuthed } from './api'
import { useWallet } from './wallet'

/**
 * Unclaimed earnings for the connected wallet, refreshed every two minutes.
 * Also shown on the home-screen icon (Badging API) when BSV Zone is installed.
 */
export function useEarningsBadge (): number {
  const { status, authFetch } = useWallet()
  const [count, setCount] = useState(0)
  const connected = status === 'connected' && authFetch != null
  useEffect(() => {
    const nav = navigator as Navigator & { setAppBadge?: (n?: number) => Promise<void>, clearAppBadge?: () => Promise<void> }
    if (status !== 'connected' || authFetch == null) { void nav.clearAppBadge?.().catch(() => {}); return }
    let stop = false
    const load = (): void => {
      apiAuthed<unknown[]>(authFetch, '/earnings').then((r) => {
        if (stop || r.status !== 200 || !Array.isArray(r.data)) return
        setCount(r.data.length)
        if (r.data.length > 0) void nav.setAppBadge?.(r.data.length).catch(() => {}); else void nav.clearAppBadge?.().catch(() => {})
      }).catch(() => {})
    }
    load()
    const t = window.setInterval(load, 120_000)
    return () => { stop = true; window.clearInterval(t) }
  }, [status, authFetch])
  // Nothing to show while disconnected, whatever was counted before.
  return connected ? count : 0
}
