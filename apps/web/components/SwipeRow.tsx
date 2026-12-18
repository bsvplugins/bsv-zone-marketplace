'use client'

import { useRef, useState, type ReactNode } from 'react'
import { haptic } from '@/lib/player'

/**
 * A list row you can swipe left on (design: Phone app) to reveal an action,
 * such as Remove. A long swipe runs it straight away. The row keeps its own
 * buttons too, so keyboards and screen readers never need the gesture.
 */
export function SwipeRow ({ children, actionLabel, onAction, className = 'list-row' }: { children: ReactNode, actionLabel: string, onAction: () => void, className?: string }) {
  const [dx, setDx] = useState(0)
  const [open, setOpen] = useState(false)
  const [dragging, setDragging] = useState(false)
  const s = useRef<{ x: number, y: number, base: number, axis: 'x' | 'y' | null } | null>(null)
  const W = 96
  const onStart = (e: React.TouchEvent): void => { s.current = { x: e.touches[0].clientX, y: e.touches[0].clientY, base: open ? -W : 0, axis: null }; setDragging(true) }
  const onMove = (e: React.TouchEvent): void => {
    const st = s.current
    if (st == null) return
    const mx = e.touches[0].clientX - st.x; const my = e.touches[0].clientY - st.y
    if (st.axis == null && Math.hypot(mx, my) > 8) st.axis = Math.abs(mx) > Math.abs(my) ? 'x' : 'y'
    if (st.axis === 'x') setDx(Math.min(0, Math.max(-260, st.base + mx)))
  }
  const onEnd = (): void => {
    const st = s.current
    s.current = null
    setDragging(false)
    if (st?.axis !== 'x') return
    if (dx < -200) { haptic(20); setDx(0); setOpen(false); onAction(); return }
    const o = dx < -W / 2
    setOpen(o); setDx(o ? -W : 0)
  }
  return (
    <div className="swipe-row">
      <button type="button" className="swipe-action" tabIndex={-1} aria-hidden="true" onClick={() => { setOpen(false); setDx(0); onAction() }}>{actionLabel}</button>
      <div className={`${className} swipe-front`} style={{ transform: dx !== 0 ? `translateX(${dx}px)` : undefined, transition: dragging ? 'none' : undefined }}
        onTouchStart={onStart} onTouchMove={onMove} onTouchEnd={onEnd} onTouchCancel={onEnd}>
        {children}
      </div>
    </div>
  )
}
