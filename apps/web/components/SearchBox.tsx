'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import type { ContentKind } from '@bsvzone/shared'
import { CATEGORIES, KIND_LABELS, asListingId, queryToParams, emptyQuery } from '@bsvzone/shared'
import { Icon } from './Icon'
import { SITE } from '@/lib/brand'

const RECENT_KEY = 'bsvzone.recentSearches'
const SCOPES: Array<{ value: '' | ContentKind; label: string }> = [
  { value: '', label: 'All' }, { value: 'video', label: 'Videos' }, { value: 'audio', label: 'Audio' }, { value: 'ebook', label: 'Ebooks' }, { value: 'file', label: 'Files' }
]

function readRecent (): string[] {
  try { return JSON.parse(window.localStorage.getItem(RECENT_KEY) ?? '[]') as string[] } catch { return [] }
}
function saveRecent (q: string): void {
  try { window.localStorage.setItem(RECENT_KEY, JSON.stringify([q, ...readRecent().filter((r) => r !== q)].slice(0, 6))) } catch { /* storage unavailable */ }
}

/** Header search: type scope, recent searches, category matches, shortcuts and TXID lookup. */
export function SearchBox () {
  const router = useRouter()
  const [q, setQ] = useState('')
  const [scope, setScope] = useState<'' | ContentKind>('')
  const [open, setOpen] = useState(false)
  const [recent, setRecent] = useState<string[]>([])
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const close = (e: MouseEvent): void => { if (box.current != null && !box.current.contains(e.target as Node)) setOpen(false) }
    const slash = (e: KeyboardEvent): void => {
      if (e.key === '/' && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) {
        e.preventDefault()
        box.current?.querySelector('input')?.focus()
      }
    }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', slash)
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', slash) }
  }, [])

  const go = (text: string, extra: { kind?: ContentKind; category?: string } = {}): void => {
    const t = text.trim()
    if (t !== '') saveRecent(t)
    setOpen(false)
    const query = { ...emptyQuery(), q: t, kind: extra.kind != null ? [extra.kind] : scope !== '' ? [scope] : [], category: extra.category != null ? [extra.category] : [] }
    router.push(`/search?${queryToParams(query).toString()}`)
  }

  const needle = q.trim().toLowerCase()
  const categoryMatches = needle.length < 2
    ? []
    : (Object.entries(CATEGORIES) as Array<[ContentKind, string[]]>).flatMap(([kind, cats]) => cats.filter((c) => c.toLowerCase().includes(needle)).map((c) => ({ kind, c }))).slice(0, 5)
  const looksLikeId = asListingId(q) != null

  return (
    <div ref={box} style={{ position: 'relative', flex: '1 1 420px', maxWidth: 720 }}>
      <form role="search" aria-label="Site search" className="search" style={{ maxWidth: 'none', paddingLeft: 6, borderColor: open ? 'var(--gold)' : undefined }} onSubmit={(e) => { e.preventDefault(); go(q) }}>
        <label htmlFor="scope" className="sr-only">Search in</label>
        <select id="scope" value={scope} onChange={(e) => setScope(e.target.value as '' | ContentKind)} className="search-scope">
          {SCOPES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
        </select>
        <Icon name="search" size={18} color="var(--muted)" />
        <label htmlFor="q" className="sr-only">Search {SITE}</label>
        <input id="q" name="q" type="search" autoComplete="off" value={q} onChange={(e) => setQ(e.target.value)}
          onFocus={() => { setRecent(readRecent()); setOpen(true) }}
          onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false) }}
          placeholder="Search titles, creators, tags or paste a TXID" />
        <button type="button" className="kbd hide-sm" aria-label="⌘K search everything" onClick={() => window.dispatchEvent(new Event('bsvzone:palette'))} style={{ background: 'transparent', cursor: 'pointer' }}>⌘K</button>
      </form>

      {open && (
        <div className="suggest" role="dialog" aria-label="Search suggestions">
          {looksLikeId && (
            <button type="button" className="s-item" onClick={() => go(q)}>
              <Icon name="link" size={16} />Open listing <span className="mono muted" style={{ fontSize: 12 }}>{q.trim().slice(0, 16)}…</span>
            </button>
          )}
          {needle !== '' && !looksLikeId && (
            <button type="button" className="s-item" onClick={() => go(q)}>
              <Icon name="search" size={16} />Search for “{q.trim()}”{scope !== '' ? ` in ${KIND_LABELS[scope]}` : ''}
            </button>
          )}
          {categoryMatches.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <span className="facet-legend">CATEGORIES</span>
              {categoryMatches.map(({ kind, c }) => (
                <button key={kind + c} type="button" className="s-item" onClick={() => go('', { kind, category: c })}>{c} <span className="muted">· {KIND_LABELS[kind]}</span></button>
              ))}
            </div>
          )}
          {needle === '' && recent.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <span className="facet-legend">RECENT SEARCHES</span>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {recent.map((r) => <button key={r} type="button" className="sub-chip" style={{ cursor: 'pointer' }} onClick={() => { setQ(r); go(r) }}>{r}</button>)}
              </div>
            </div>
          )}
          {needle === '' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <span className="facet-legend">BROWSE</span>
              {(Object.keys(KIND_LABELS) as ContentKind[]).map((k) => (
                <Link prefetch={false} key={k} href={`/search?kind=${k}`} onClick={() => setOpen(false)}>{KIND_LABELS[k]}</Link>
              ))}
            </div>
          )}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, paddingTop: 12, borderTop: '1px solid var(--border)', fontSize: 13, color: 'var(--text-3)' }}>
            <span><span className="mono" style={{ color: 'var(--text-2)' }}>TXID</span> · Paste a transaction or listing ID to open it directly</span>
            <span>Shortcuts: <span className="mono" style={{ color: 'var(--text-2)' }}>type:ebook</span> <span className="mono" style={{ color: 'var(--text-2)' }}>price:&lt;0.002</span> <span className="mono" style={{ color: 'var(--text-2)' }}>by:@benchlight</span> <span className="mono" style={{ color: 'var(--text-2)' }}>free</span></span>
          </div>
        </div>
      )}
    </div>
  )
}
