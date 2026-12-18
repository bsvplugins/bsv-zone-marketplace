'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { haptic } from '@/lib/player'
import { isSavedItem, toggleSavedItem } from '@/lib/saved-items'
import { engaged, shareLink } from '@/lib/share-link'
import { toast } from '@/lib/toast'
import { BottomSheet } from './BottomSheet'
import { Icon } from './Icon'

interface Target { id: string, title: string, href: string, kind: string, creator?: string, handle?: string }

/**
 * Press and hold any card (design: Phone app) for Save, Share and the
 * creator's page. Cards opt in with data-lp-* attributes (see lpAttrs).
 * Right-click does the same on desktop.
 */
export function LongPressMenu () {
  const [target, setTarget] = useState<Target>()
  const [saved, setSaved] = useState(false)
  const timer = useRef<number>(0)
  const start = useRef<{ x: number, y: number, el: HTMLElement } | null>(null)
  const swallow = useRef(false)

  useEffect(() => {
    const read = (el: HTMLElement): Target => ({
      id: el.dataset.lpId ?? '', title: el.dataset.lpTitle ?? '', href: el.dataset.lpHref ?? '/', kind: el.dataset.lpKind ?? '',
      creator: el.dataset.lpCreator, handle: el.dataset.lpHandle
    })
    const open = (el: HTMLElement): void => { const t = read(el); setTarget(t); setSaved(isSavedItem(t.id)); haptic(15) }
    const onStart = (e: TouchEvent): void => {
      const el = (e.target as HTMLElement).closest<HTMLElement>('[data-lp-id]')
      if (el == null || e.touches.length !== 1) return
      start.current = { x: e.touches[0].clientX, y: e.touches[0].clientY, el }
      timer.current = window.setTimeout(() => { swallow.current = true; open(el) }, 480)
    }
    const onMove = (e: TouchEvent): void => {
      if (start.current == null) return
      const dx = e.touches[0].clientX - start.current.x; const dy = e.touches[0].clientY - start.current.y
      if (Math.hypot(dx, dy) > 10) { window.clearTimeout(timer.current); start.current = null }
    }
    const onEnd = (): void => { window.clearTimeout(timer.current); start.current = null }
    const onClick = (e: MouseEvent): void => { if (swallow.current) { e.preventDefault(); e.stopPropagation(); swallow.current = false } }
    const onContext = (e: MouseEvent): void => {
      const el = (e.target as HTMLElement).closest<HTMLElement>('[data-lp-id]')
      if (el == null) return
      e.preventDefault()
      open(el)
    }
    document.addEventListener('touchstart', onStart, { passive: true })
    document.addEventListener('touchmove', onMove, { passive: true })
    document.addEventListener('touchend', onEnd)
    document.addEventListener('touchcancel', onEnd)
    document.addEventListener('click', onClick, true)
    document.addEventListener('contextmenu', onContext)
    return () => {
      document.removeEventListener('touchstart', onStart)
      document.removeEventListener('touchmove', onMove)
      document.removeEventListener('touchend', onEnd)
      document.removeEventListener('touchcancel', onEnd)
      document.removeEventListener('click', onClick, true)
      document.removeEventListener('contextmenu', onContext)
    }
  }, [])

  const close = (): void => setTarget(undefined)
  const t = target
  return (
    <BottomSheet open={t != null} onClose={close} label={t != null ? `Options for ${t.title}` : 'Options'}>
      {t != null && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <strong style={{ fontSize: 16, lineHeight: 1.3, padding: '0 4px 8px' }}>{t.title}</strong>
          <Link href={t.href} className="lp-row" onClick={close}><Icon name="chevron" size={20} />Open</Link>
          <button type="button" className="lp-row" onClick={() => {
            const on = toggleSavedItem({ id: t.id, title: t.title, kind: t.kind, href: t.href })
            setSaved(on); haptic(); if (on) engaged()
            toast(on ? 'Saved for later' : 'Removed from saved')
            close()
          }}><Icon name="bookmark" size={20} />{saved ? 'Remove from saved' : 'Save for later'}</button>
          <button type="button" className="lp-row" onClick={() => { close(); void shareLink(t.title, t.href) }}><Icon name="share" size={20} />Share</button>
          {t.creator != null && <Link href={`/creator/${t.creator}`} className="lp-row" onClick={close}><Icon name="user" size={20} />Go to @{t.handle ?? 'creator'}</Link>}
        </div>
      )}
    </BottomSheet>
  )
}
