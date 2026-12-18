'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useDialogFocus } from '@/lib/use-dialog-focus'
import type { Listing } from '@bsvzone/shared'
import { KIND_LABELS, asListingId, formatBsv } from '@bsvzone/shared'
import { apiGet } from '@/lib/api'
import { CATEGORY_LINKS, PAGES } from '@/lib/nav'
import { useWallet } from '@/lib/wallet'
import { useMedia } from '@/lib/use-media'
import { SECTIONS, sectionHref } from '@/lib/sections'
import { Icon } from './Icon'
import { useStoredJson, writeStored } from '@/lib/stored'
import { SITE } from '@/lib/brand'

type Scope = 'All' | 'Listings' | 'Creators' | 'Categories' | 'Pages'
interface Row { id: string, label: string, meta: string, href: string, price?: string, initial?: string }
interface Group { title: string, rows: Row[] }

const RECENT_KEY = 'bsvzone.recentSearches'
const NO_RECENT: string[] = []
const hrefFor = (l: Listing): string => `/${l.kind === 'ebook' ? 'book' : 'watch'}/${encodeURIComponent(l.id)}`

/**
 * Search everything (design: Navigation): ⌘K / Ctrl+K anywhere, or the
 * "bsvzone:palette" event. Listings, creators, categories and pages in one list;
 * a pasted TXID opens the listing; Enter on nothing searches all listings.
 */
export function CommandPalette () {
  const router = useRouter()
  const { identityKey } = useWallet()
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const [scope, setScope] = useState<Scope>('All')
  const [listings, setListings] = useState<Listing[]>([])
  const [active, setActive] = useState(0)
  const recent = useStoredJson<string[]>(RECENT_KEY, NO_RECENT)
  const phone = useMedia('(max-width: 639px)')
  const input = useRef<HTMLInputElement>(null)
  const dialog = useRef<HTMLDivElement>(null)
  useDialogFocus(open, dialog)

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setActive(0); setOpen((o) => !o) }
    }
    const onOpen = (): void => { setActive(0); setOpen(true) }
    window.addEventListener('keydown', onKey)
    window.addEventListener('bsvzone:palette', onOpen)
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('bsvzone:palette', onOpen) }
  }, [])
  useEffect(() => { if (open) setTimeout(() => input.current?.focus(), 0) }, [open])
  const saveRecent = (next: string[]): void => { writeStored(RECENT_KEY, JSON.stringify(next)) }

  // Live listing search (debounced) against the API's index.
  useEffect(() => {
    if (!open) return
    const t = setTimeout(() => {
      const p = new URLSearchParams({ limit: '6' })
      if (q.trim() !== '') p.set('q', q.trim())
      apiGet<{ results: Listing[] }>(`/search?${p.toString()}`).then((r) => setListings(r.results)).catch(() => setListings([]))
    }, 150)
    return () => clearTimeout(t)
  }, [q, open])

  const groups = useMemo<Group[]>(() => {
    const term = q.trim().toLowerCase()
    const has = (s: string): boolean => term === '' || s.toLowerCase().includes(term)
    const want = (s: Scope): boolean => scope === 'All' || scope === s
    const out: Group[] = []
    const id = asListingId(q)
    if (id != null) out.push({ title: 'OPEN BY ID', rows: [{ id: 'tx', label: `Open ${id.slice(0, 12)}…`, meta: 'Transaction or listing ID', href: `/watch/${encodeURIComponent(id)}`, initial: '#' }] })
    if (want('Listings') && listings.length > 0) {
      out.push({ title: 'LISTINGS', rows: listings.slice(0, 5).map((l) => ({ id: l.id, label: l.meta.title, meta: `${KIND_LABELS[l.kind]} · @${l.creatorHandle ?? l.creatorKey.slice(0, 8)}`, href: hrefFor(l), price: l.access.priceSats === 0 ? 'Free' : formatBsv(l.access.priceSats) })) })
    }
    if (want('Creators')) {
      const seen = new Map<string, string>()
      for (const l of listings) if (!seen.has(l.creatorKey) && has(`${l.creatorHandle ?? ''} ${l.creatorKey}`)) seen.set(l.creatorKey, l.creatorHandle ?? l.creatorKey.slice(0, 8))
      if (seen.size > 0) out.push({ title: 'CREATORS', rows: [...seen.entries()].slice(0, 4).map(([key, h]) => ({ id: key, label: `@${h}`, meta: 'Creator page', href: `/creator/${key}`, initial: h.charAt(0).toUpperCase() })) })
    }
    if (want('Categories') && term !== '') {
      const cats = CATEGORY_LINKS.filter((c) => has(`${c.label} ${c.section}`)).slice(0, 5)
      if (cats.length > 0) out.push({ title: 'CATEGORIES', rows: cats.map((c) => ({ id: c.href, label: c.label, meta: c.section, href: c.href })) })
    }
    if (want('Pages')) {
      const pages = PAGES.filter((p) => (identityKey != null || p.signedIn !== true) && has(`${p.label} ${p.hint}`)).slice(0, term === '' ? 6 : 5)
      if (pages.length > 0) out.push({ title: 'PAGES', rows: pages.map((p) => ({ id: p.href, label: p.label, meta: p.hint, href: p.href, initial: '→' })) })
    }
    return out
  }, [q, scope, listings, identityKey])
  const flat = groups.flatMap((g) => g.rows)

  const go = (href: string): void => {
    if (q.trim() !== '') {
      try {
        const recent = [q.trim(), ...(JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]') as string[]).filter((x) => x !== q.trim())].slice(0, 8)
        writeStored(RECENT_KEY, JSON.stringify(recent))
      } catch { /* ignore */ }
    }
    setOpen(false)
    setQ('')
    router.push(href)
  }
  const onKey = (e: React.KeyboardEvent): void => {
    if (e.key === 'Escape') setOpen(false)
    else if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(flat.length - 1, a + 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 1)) }
    else if (e.key === 'Enter') {
      e.preventDefault()
      const row = flat[active]
      go(row != null ? row.href : `/search?q=${encodeURIComponent(q.trim())}`)
    }
  }

  if (!open) return null
  let i = -1
  return (
    <div className="palette-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setOpen(false) }}>
      <div ref={dialog} role="dialog" aria-modal="true" aria-label={`Search ${SITE}`} className="palette" onKeyDown={onKey}>
        <div className="palette-input">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
          <label htmlFor="palette-q" className="sr-only">Search listings, creators, categories and pages</label>
          <input id="palette-q" ref={input} value={q} onChange={(e) => { setQ(e.target.value); setActive(0) }} placeholder="Search listings, creators, pages or paste a TXID"
            role="combobox" aria-expanded="true" aria-controls="palette-list" aria-activedescendant={flat[active] != null ? `pal-${active}` : undefined} autoComplete="off" />
          {phone
            ? <button type="button" className="palette-cancel" onClick={() => setOpen(false)}>Cancel</button>
            : <kbd className="kbd">Esc</kbd>}
        </div>
        <div className="palette-scopes">
          {(['All', 'Listings', 'Creators', 'Categories', 'Pages'] as Scope[]).map((s) => (
            <button key={s} type="button" aria-pressed={scope === s} className={scope === s ? 'quick on' : 'quick'} onClick={() => { setScope(s); setActive(0) }}>{s}</button>
          ))}
        </div>
        <div id="palette-list" role="listbox" className="palette-list">
          {q.trim() === '' && recent.length > 0 && (
            <div role="group" aria-label="Recent searches">
              <div className="palette-group" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>RECENT<button type="button" className="link-btn" onClick={() => saveRecent([])}>Clear</button></div>
              {recent.slice(0, 5).map((r) => (
                <div key={r} style={{ display: 'flex', alignItems: 'center' }}>
                  <button type="button" className="palette-row" style={{ flex: 1 }} onClick={() => { setQ(r); input.current?.focus() }}>
                    <span className="palette-thumb" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg></span>
                    <span style={{ flex: 1, textAlign: 'left' }}>{r}</span>
                  </button>
                  <button type="button" className="icon-btn" aria-label={`Remove ${r} from recent searches`} onClick={() => saveRecent(recent.filter((x) => x !== r))}><Icon name="close" size={14} strokeWidth={2.6} /></button>
                </div>
              ))}
            </div>
          )}
          {q.trim() === '' && (
            <div role="group" aria-label="Browse" style={{ padding: '6px 8px 10px' }}>
              <div className="palette-group" style={{ padding: '6px 4px' }}>BROWSE</div>
              <div className="palette-tiles">
                {SECTIONS.map((s) => (
                  <button key={s.slug} type="button" className="palette-tile" style={{ ['--tile' as string]: s.color }} onClick={() => go(sectionHref(s.kind))}>
                    <Icon name={s.icon} size={20} color={s.color} />
                    <strong>{s.short}</strong>
                    <span className="muted" style={{ fontSize: 12 }}>{s.tagline.split(/[,.]/)[0]}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
          {groups.map((g) => (
            <div key={g.title} role="group" aria-label={g.title}>
              <div className="palette-group">{g.title}</div>
              {g.rows.map((r) => {
                i++
                const n = i
                return (
                  <button key={`${g.title}-${r.id}`} id={`pal-${n}`} type="button" role="option" aria-selected={n === active} className="palette-row" onMouseEnter={() => setActive(n)} onClick={() => go(r.href)}>
                    <span className="palette-thumb">{r.initial ?? ''}</span>
                    <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', textAlign: 'left' }}>
                      <span style={{ fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.label}</span>
                      <span className="muted" style={{ fontSize: 13 }}>{r.meta}</span>
                    </span>
                    {r.price != null && <span className="mono gold" style={{ fontSize: 13 }}>{r.price}</span>}
                  </button>
                )
              })}
            </div>
          ))}
          {flat.length === 0 && <p className="muted" style={{ padding: '24px 12px', textAlign: 'center', margin: 0 }}>No matches. Press Enter to search all listings for “{q}”.</p>}
        </div>
        <div className="palette-foot"><span><kbd className="kbd">↑ ↓</kbd> move</span><span><kbd className="kbd">Enter</kbd> open</span><span><span className="mono">type: price:&lt; by:</span> shortcuts</span></div>
      </div>
    </div>
  )
}
