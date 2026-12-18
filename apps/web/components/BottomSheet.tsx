'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useDialogFocus } from '@/lib/use-dialog-focus'

/**
 * Bottom sheet (design: Phone app): slides up over the page, closes on the
 * backdrop, Escape, or a downward swipe on its handle or header. Keeps focus
 * inside while open and returns it to the opener on close.
 */
export function BottomSheet ({ open, onClose, label, children, full = false }: { open: boolean, onClose: () => void, label: string, children: ReactNode, full?: boolean }) {
  const panel = useRef<HTMLDivElement>(null)
  const [drag, setDrag] = useState(0)
  const start = useRef<number | null>(null)
  const openedAt = useRef(0)
  useDialogFocus(open, panel)
  // The finger that opened a sheet (long press) lifts over its backdrop: ignore that first tap.
  useEffect(() => { if (open) openedAt.current = Date.now() }, [open])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent): void => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev }
  }, [open, onClose])

  if (!open || typeof document === 'undefined') return null
  const onDown = (e: React.PointerEvent): void => { start.current = e.clientY; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId) }
  const onMove = (e: React.PointerEvent): void => { if (start.current != null) setDrag(Math.max(0, e.clientY - start.current)) }
  const onUp = (): void => {
    if (start.current == null) return
    start.current = null
    if (drag > 110) onClose()
    setDrag(0)
  }

  return createPortal(
    <div className="sheet-layer" onMouseDown={(e) => { if (e.target === e.currentTarget && Date.now() - openedAt.current > 450) onClose() }}>
      <div ref={panel} role="dialog" aria-modal="true" aria-label={label} className={full ? 'bsheet bsheet-full' : 'bsheet'}
        style={{ transform: drag > 0 ? `translateY(${drag}px)` : undefined, transition: drag > 0 ? 'none' : undefined }}>
        <div className="bsheet-grab" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
          <span aria-hidden="true" />
        </div>
        {children}
      </div>
    </div>,
    document.body
  )
}
