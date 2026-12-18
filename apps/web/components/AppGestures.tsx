'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { haptic } from '@/lib/player'

/**
 * Gestures an installed app needs that the browser normally provides
 * (design: Phone app). Only when BSV Zone runs installed (standalone):
 * - swipe in from the left edge to go back;
 * - pull down at the top of a page to refresh it.
 */
export function AppGestures () {
  const router = useRouter()
  const [pull, setPull] = useState(0)
  const [back, setBack] = useState(0)
  const [refreshing, setRefreshing] = useState(false)
  const g = useRef<{ x: number, y: number, mode: 'back' | 'pull' | null, d: number }>({ x: 0, y: 0, mode: null, d: 0 })

  useEffect(() => {
    const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
    if (!standalone) return
    const busy = (): boolean => document.body.style.overflow === 'hidden'
    const onStart = (e: TouchEvent): void => {
      if (e.touches.length !== 1 || busy()) return
      const { clientX: x, clientY: y } = e.touches[0]
      g.current = { x, y, d: 0, mode: x < 24 && window.history.length > 1 ? 'back' : window.scrollY <= 0 ? 'pull' : null }
    }
    const onMove = (e: TouchEvent): void => {
      const s = g.current
      if (s.mode == null) return
      const dx = e.touches[0].clientX - s.x; const dy = e.touches[0].clientY - s.y
      if (s.mode === 'back') { s.d = Math.max(0, Math.min(140, dx)); setBack(s.d) } else if (dy > 0 && Math.abs(dy) > Math.abs(dx)) { s.d = Math.min(120, dy * 0.5); setPull(s.d) } else { s.mode = null; setPull(0) }
    }
    const onEnd = (): void => {
      const s = g.current
      if (s.mode === 'back' && s.d > 90) { haptic(); window.history.back() }
      if (s.mode === 'pull' && s.d > 70) { haptic(); setRefreshing(true); router.refresh(); window.setTimeout(() => setRefreshing(false), 900) }
      setBack(0); setPull(0)
      g.current.mode = null
    }
    document.addEventListener('touchstart', onStart, { passive: true })
    document.addEventListener('touchmove', onMove, { passive: true })
    document.addEventListener('touchend', onEnd)
    document.addEventListener('touchcancel', onEnd)
    return () => {
      document.removeEventListener('touchstart', onStart)
      document.removeEventListener('touchmove', onMove)
      document.removeEventListener('touchend', onEnd)
      document.removeEventListener('touchcancel', onEnd)
    }
  }, [router])

  return (
    <>
      {(pull > 0 || refreshing) && (
        <div className="ptr" style={{ transform: `translate(-50%, ${refreshing ? 56 : pull}px)` }} aria-hidden="true">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" className={refreshing ? 'spin' : undefined} style={{ transform: refreshing ? undefined : `rotate(${pull * 3}deg)` }}><path d="M21 12a9 9 0 1 1-3-6.7L21 8" /><path d="M21 3v5h-5" /></svg>
        </div>
      )}
      {refreshing && <span className="sr-only" role="status">Refreshing</span>}
      {back > 0 && (
        <div className="edge-back" style={{ transform: `translate(${back - 48}px, -50%)`, opacity: Math.min(1, back / 90) }} aria-hidden="true">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6"><path d="m15 6-6 6 6 6" /></svg>
        </div>
      )}
    </>
  )
}
