'use client'

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { dragScroll } from '@/lib/drag-scroll'
import { Icon } from './Icon'

/**
 * One swipeable row of category tiles with a title and Previous/Next buttons.
 * Touch and trackpads swipe natively (scroll snap); a mouse can drag the row
 * or use the buttons.
 */
export function TileRail ({ id, title, children }: { id: string, title: string, children: ReactNode }) {
  const row = useRef<HTMLDivElement>(null)
  const [edge, setEdge] = useState({ start: true, end: false })

  const measure = useCallback((): void => {
    const el = row.current
    if (el == null) return
    setEdge({ start: el.scrollLeft <= 2, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 2 })
  }, [])

  useEffect(() => {
    const el = row.current
    if (el == null) return
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    el.addEventListener('scroll', measure, { passive: true })
    const stopDrag = dragScroll(el)
    return () => { ro.disconnect(); el.removeEventListener('scroll', measure); stopDrag() }
  }, [measure])

  const move = (dir: 1 | -1): void => {
    const el = row.current
    if (el == null) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    el.scrollBy({ left: dir * el.clientWidth * 0.85, behavior: reduce ? 'auto' : 'smooth' })
  }

  return (
    <section aria-labelledby={id} className="tile-rail">
      <div className="tile-rail-head">
        <h2 id={id} style={{ fontSize: 22 }}>{title}</h2>
        {!(edge.start && edge.end) && (
          <span className="tile-rail-nav">
            <button type="button" className="rail-arrow" aria-label="Previous categories" disabled={edge.start} onClick={() => move(-1)}>
              <span style={{ display: 'flex', transform: 'rotate(180deg)' }}><Icon name="chevron" size={18} strokeWidth={2.4} /></span>
            </button>
            <button type="button" className="rail-arrow" aria-label="Next categories" disabled={edge.end} onClick={() => move(1)}>
              <Icon name="chevron" size={18} strokeWidth={2.4} />
            </button>
          </span>
        )}
      </div>
      <div ref={row} className="cat-tiles" data-start={edge.start} data-end={edge.end}>{children}</div>
    </section>
  )
}
