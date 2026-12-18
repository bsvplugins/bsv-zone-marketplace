'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useDialogFocus } from '@/lib/use-dialog-focus'
import { isSaved, markSeen, removeSearch, saveSearch, useSavedSearches } from '@/lib/saved-searches'

/** Save this search; the account menu then shows new matches (spec §7.1). */
export function SaveSearchButton ({ label, params, resultIds }: { label: string, params: string, resultIds: string[] }) {
  const saved = useSavedSearches().some((s) => s.params === params)
  // Looking at a saved search's results marks them as seen.
  useEffect(() => { if (isSaved(params)) markSeen(params, resultIds) }, [params, resultIds])
  return (
    <button type="button" className={saved ? 'btn btn-saved' : 'btn'} aria-pressed={saved}
      onClick={() => { if (saved) removeSearch(params); else saveSearch(label, params, resultIds) }}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" /></svg>
      {saved ? 'Saved' : 'Save search'}
    </button>
  )
}

/**
 * Phones: the filter panel opens as a bottom sheet. Choosing a filter updates
 * the URL straight away, so the button below always shows the live count.
 */
export function MobileFilters ({ total, activeCount, children }: { total: number, activeCount: number, children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const sheet = useRef<HTMLDivElement>(null)
  useDialogFocus(open, sheet)
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent): void => { if (e.key === 'Escape') setOpen(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])
  return (
    <>
      <button type="button" className="btn mobile-only" onClick={() => setOpen(true)} aria-expanded={open}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M4 6h16M7 12h10M10 18h4" /></svg>
        Filters{activeCount > 0 ? ` · ${activeCount}` : ''}
      </button>
      {open && (
        <div className="sheet-backdrop" onClick={(e) => { if (e.target === e.currentTarget) setOpen(false) }}>
          <div ref={sheet} role="dialog" aria-modal="true" aria-label="Filters" className="sheet">
            <div className="sheet-body">{children}</div>
            <div className="sheet-foot">
              <button type="button" className="btn btn-gold" style={{ width: '100%', minHeight: 52 }} onClick={() => setOpen(false)}>
                {total === 0 ? 'No results: remove a filter' : `Show ${total} ${total === 1 ? 'result' : 'results'}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
