'use client'

import { useEffect } from 'react'

/** Register the service worker in production builds (installable app, offline shell). */
export function ServiceWorker (): null {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return
    navigator.serviceWorker.register('/sw.js').catch(() => { /* not fatal: the site works without it */ })
  }, [])
  return null
}
