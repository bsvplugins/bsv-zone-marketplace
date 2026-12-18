'use client'

import { useEffect, useRef, useState } from 'react'

interface Toast { id: number, text: string, action?: { label: string, run: () => void } }

/** One message at a time, announced to screen readers; tap the action (e.g. Undo) before it fades. */
export function Toaster () {
  const [t, setT] = useState<Toast>()
  const timer = useRef<number>(0)
  useEffect(() => {
    const on = (e: Event): void => {
      const d = (e as CustomEvent<Omit<Toast, 'id'>>).detail
      window.clearTimeout(timer.current)
      setT({ id: Date.now(), ...d })
      timer.current = window.setTimeout(() => setT(undefined), d.action != null ? 4500 : 2600)
    }
    window.addEventListener('bsvzone:toast', on)
    return () => { window.removeEventListener('bsvzone:toast', on); window.clearTimeout(timer.current) }
  }, [])
  return (
    <div aria-live="polite" className="toaster">
      {t != null && (
        <div key={t.id} className="toast-card">
          <span>{t.text}</span>
          {t.action != null && <button type="button" onClick={() => { t.action?.run(); setT(undefined) }}>{t.action.label}</button>}
        </div>
      )}
    </div>
  )
}
