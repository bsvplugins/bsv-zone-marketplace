'use client'

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { EpubChapter } from '@bsvzone/shared'
import { chapterPage, loadLook, loadPlace, readerBackground, saveLook, savePlace, type ReaderLook, type ReaderTheme } from '@/lib/reader'
import { Icon } from './Icon'

export interface ReaderSource {
  /** Remembers the reader's place per listing. */
  id: string
  title: string
  chapters: Array<{ title: string }>
  load: (index: number) => Promise<EpubChapter>
  /** Chapters that must be bought first, and what to show in their place. */
  isLocked?: (index: number) => boolean
  locked?: (index: number, opened: () => void) => ReactNode
}

const THEME_NAMES: Record<ReaderTheme, string> = { light: 'Light', sepia: 'Sepia', dark: 'Dark' }

/**
 * The in-app ebook reader (spec §13.20): a full-window view with a contents
 * list, previous / next, text size and three themes. Each chapter is shown in
 * a sandboxed frame, so nothing inside a book can run script or touch the site.
 */
export function BookReader ({ source, onClose }: { source: ReaderSource, onClose: () => void }) {
  const total = source.chapters.length
  const [index, setIndex] = useState(() => Math.min(loadPlace(source.id), total - 1))
  const [look, setLook] = useState<ReaderLook>(loadLook)
  const [chapter, setChapter] = useState<{ index: number, data: EpubChapter }>()
  const [error, setError] = useState<string>()
  const [tick, setTick] = useState(0)
  const isLocked = source.isLocked?.(index) ?? false

  useEffect(() => {
    let stale = false
    savePlace(source.id, index)
    if (isLocked) return
    source.load(index).then((data) => { if (!stale) setChapter({ index, data }) }).catch((e: unknown) => { if (!stale) setError(e instanceof Error ? e.message : String(e)) })
    return () => { stale = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, isLocked, tick, source.id])

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = overflow }
  }, [onClose])

  const change = useCallback((next: Partial<ReaderLook>) => { setLook((l) => { const v = { ...l, ...next }; saveLook(v); return v }) }, [])
  const page = useMemo(() => chapter != null && chapter.index === index && !isLocked ? chapterPage(chapter.data, look) : undefined, [chapter, index, isLocked, look])
  const go = (to: number): void => { if (to >= 0 && to < total) { setError(undefined); setIndex(to) } }

  return createPortal(
    <div className="reader" role="dialog" aria-modal="true" aria-label={`Reading ${source.title}`} data-theme={look.theme} style={{ background: readerBackground(look.theme) }}>
      <header className="reader-bar">
        <button type="button" className="btn btn-icon" onClick={onClose} aria-label="Close the reader"><Icon name="close" size={18} /></button>
        <label className="reader-toc">
          <span className="sr-only">Chapter</span>
          <select className="input" value={index} onChange={(e) => go(Number(e.target.value))}>
            {source.chapters.map((c, i) => <option key={i} value={i}>{c.title}{source.isLocked?.(i) === true ? ' (locked)' : ''}</option>)}
          </select>
        </label>
        <div className="reader-tools">
          <button type="button" className="btn btn-icon" onClick={() => change({ fontPx: Math.max(12, look.fontPx - 2) })} aria-label="Smaller text" disabled={look.fontPx <= 12}><span aria-hidden="true" style={{ fontSize: 13, fontWeight: 700 }}>A</span></button>
          <button type="button" className="btn btn-icon" onClick={() => change({ fontPx: Math.min(32, look.fontPx + 2) })} aria-label="Larger text" disabled={look.fontPx >= 32}><span aria-hidden="true" style={{ fontSize: 19, fontWeight: 700 }}>A</span></button>
          <label>
            <span className="sr-only">Theme</span>
            <select className="input" value={look.theme} onChange={(e) => change({ theme: e.target.value as ReaderTheme })}>
              {(Object.keys(THEME_NAMES) as ReaderTheme[]).map((t) => <option key={t} value={t}>{THEME_NAMES[t]}</option>)}
            </select>
          </label>
        </div>
      </header>

      <div className="reader-body">
        {isLocked
          ? <div className="reader-locked">{source.locked?.(index, () => setTick((n) => n + 1))}</div>
          : error != null
            ? <div className="reader-locked"><p className="error" role="alert">{error}</p><button type="button" className="btn" onClick={() => { setError(undefined); setTick((n) => n + 1) }}>Try again</button></div>
            : page == null
              ? <p className="reader-wait" role="status">Loading from the chain…</p>
              // sandbox="" : no scripts, no forms, no pop-ups, no access to this site, no navigating the window.
              : <iframe key={index} className="reader-frame" title={source.chapters[index]?.title ?? source.title} sandbox="" referrerPolicy="no-referrer" srcDoc={page} />}
      </div>

      <footer className="reader-bar reader-foot">
        <button type="button" className="btn" onClick={() => go(index - 1)} disabled={index === 0}>Previous</button>
        <span className="reader-count">{index + 1} of {total}</span>
        <button type="button" className="btn btn-gold" onClick={() => go(index + 1)} disabled={index >= total - 1}>Next</button>
      </footer>
    </div>,
    document.body
  )
}
