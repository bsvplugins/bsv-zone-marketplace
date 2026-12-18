'use client'

import { usePathname, useRouter } from 'next/navigation'
import { useState } from 'react'
import Link from 'next/link'
import type { ContentKind, FacetCount, FacetKey, SearchQuery, SortKey } from '@bsvzone/shared'
import { CATEGORIES, LENGTH_BANDS, PAGES_BANDS, PRICE_BANDS, PUBLISHED_BANDS, QUICK_FILTERS, SIZE_BANDS, SORTS, emptyQuery, facetLabel, formatBsv, formatFiat, genresOf, queryToParams } from '@bsvzone/shared'
import { sectionHref } from '@/lib/sections'
import { useRates } from '@/lib/rates'

const TITLES: Record<FacetKey, string> = {
  kind: 'TYPE', category: 'CATEGORY', genre: 'GENRE', price: 'PRICE', access: 'ACCESS', licence: 'LICENCE', platform: 'PLATFORM', extras: 'MORE', format: 'FORMAT', length: 'LENGTH', size: 'FILE SIZE', pages: 'LENGTH', published: 'PUBLISHED', storage: 'STORAGE', audience: 'AUDIENCE'
}
const DEFAULT_FACETS: FacetKey[] = ['kind', 'category', 'genre', 'price', 'access', 'licence', 'platform', 'extras', 'format', 'length', 'size', 'pages', 'published', 'storage', 'audience']

/**
 * On a section page (/music, /music/podcasts) the type, and maybe the category,
 * come from the path: they are locked, left out of the URL and the panel.
 */
export interface Scope {
  kind?: ContentKind
  category?: string
  /** Facets to show, in order (default: all). */
  facets?: FacetKey[]
  /** Label for the genre facet ("Genre", "Topic", "Type"). */
  genreLabel?: string
}

const lockedOut = (q: SearchQuery, scope?: Scope): SearchQuery => ({
  ...q,
  kind: scope?.kind != null ? [] : q.kind,
  category: scope?.category != null ? [] : q.category
})

/** Price slider: position 0–100 maps to 0–0.02 BSV on a curve, so small prices get most of the travel. */
const SLIDER_MAX_SATS = 2_000_000
const pctToSats = (pct: number): number | undefined => pct >= 100 ? undefined : Math.round(Math.pow(pct / 100, 2) * SLIDER_MAX_SATS)
const satsToPct = (sats?: number): number => sats == null ? 100 : Math.min(100, Math.round(Math.sqrt(sats / SLIDER_MAX_SATS) * 100))

/** Fixed display order where it matters; other facets list what the results contain. */
const ORDER: Partial<Record<FacetKey, string[]>> = {
  kind: ['video', 'audio', 'ebook', 'file'],
  price: PRICE_BANDS.map((b) => b.value),
  access: ['free', 'ppv', 'metered', 'buy', 'rent', 'chapter'],
  licence: ['transferable', 'resale-offers'],
  platform: ['Windows', 'macOS', 'Linux', 'iOS', 'Android', 'Web'],
  extras: ['preview', 'following'],
  length: LENGTH_BANDS.map((b) => b.value),
  size: SIZE_BANDS.map((b) => b.value),
  pages: PAGES_BANDS.map((b) => b.value),
  published: PUBLISHED_BANDS.map((b) => b.value),
  storage: ['outputs', 'uhrp'],
  audience: ['kids', 'general'],
  category: Object.values(CATEGORIES).flat()
}

function useNavigate (scope?: Scope): (q: SearchQuery) => void {
  const router = useRouter()
  const path = usePathname()
  return (q) => {
    const p = queryToParams(lockedOut(q, scope)).toString()
    router.push(`${path}${p !== '' ? `?${p}` : ''}`)
  }
}

/** Faceted filter panel (spec §7.1): counts reflect every other active filter. */
export function SearchFilters ({ query, facets, scope }: { query: SearchQuery; facets: Record<FacetKey, FacetCount[]>; scope?: Scope }) {
  const go = useNavigate(scope)
  const { rates, currency } = useRates()
  // The slider shows the price cap in the address; while it is dragged it shows where the thumb is.
  const [drag, setDrag] = useState<{ from: number | undefined, pct: number }>()
  const pct = drag != null && drag.from === query.maxSats ? drag.pct : satsToPct(query.maxSats)
  const setPct = (value: number): void => { setDrag({ from: query.maxSats, pct: value }) }
  const [allGenres, setAllGenres] = useState(false)
  const capSats = pctToSats(pct)

  const toggle = (key: FacetKey, value: string): void => {
    const current = query[key] as string[]
    const next = current.includes(value) ? current.filter((v) => v !== value) : [...current, value]
    go({ ...query, [key]: next })
  }

  const applyCap = (): void => { go({ ...query, maxSats: pctToSats(pct) }) }

  return (
    <aside aria-label="Filters" className="filters">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <h2 style={{ fontSize: 18 }}>Filters</h2>
        <button type="button" className="link-btn" onClick={() => go({ ...emptyQuery(), q: query.q, sort: query.sort })}>Reset all</button>
      </div>
      {scope?.kind != null && scope.category == null && (
        <nav aria-label="Categories" className="facet" style={{ gap: 2 }}>
          <span className="facet-legend">BROWSE</span>
          {CATEGORIES[scope.kind].map((c) => <Link key={c} href={sectionHref(scope.kind as ContentKind, c)} className="facet-option" style={{ textDecoration: 'none', color: 'inherit' }}>{c} <span aria-hidden="true" style={{ marginLeft: 'auto' }}>›</span></Link>)}
        </nav>
      )}
      {(scope?.facets ?? DEFAULT_FACETS).filter((k) => !(k === 'kind' && scope?.kind != null) && !(k === 'category' && scope?.category != null)).map((key) => {
        const counts = new Map(facets[key].map((f) => [f.value, f.count]))
        const selected = query[key] as string[]
        const order = ORDER[key]
        let values = order != null ? [...order.filter((v) => counts.has(v)), ...[...counts.keys()].filter((v) => !order.includes(v)).sort()] : [...counts.keys()].sort()
        // Type-specific: platforms only matter for files and software.
        if (key === 'platform' && query.kind.length > 0 && !query.kind.includes('file')) values = values.filter((v) => selected.includes(v))
        if (key === 'category' && query.kind.length > 0) {
          const allowed = new Set(query.kind.flatMap((k) => CATEGORIES[k]))
          values = values.filter((v) => allowed.has(v) || selected.includes(v))
        }
        if (key === 'genre') {
          // Genres follow the chosen type and categories, in taxonomy order.
          const kinds = scope?.kind != null ? [scope.kind] : query.kind
          const cats = scope?.category != null ? [scope.category] : query.category
          const allowed = kinds.length === 0 ? [] : kinds.flatMap((k) => genresOf(k, cats.filter((c) => CATEGORIES[k].includes(c))))
          values = [...allowed.filter((v) => counts.has(v)), ...selected.filter((v) => !allowed.includes(v))]
        }
        // Across a whole section the genre list runs long: show the busiest ten first.
        const GENRE_CAP = 10
        const capped = key === 'genre' && !allGenres && values.length > GENRE_CAP
        const hiddenCount = capped ? values.length - GENRE_CAP : 0
        if (capped) {
          const top = new Set([...values].sort((a, b) => (counts.get(b) ?? 0) - (counts.get(a) ?? 0)).slice(0, GENRE_CAP))
          values = values.filter((v) => top.has(v) || selected.includes(v))
        }
        // Length in minutes means nothing for files; page counts only for ebooks; file size for files.
        const kinds = scope?.kind != null ? [scope.kind] : query.kind
        if (kinds.length > 0) {
          if (key === 'length' && !kinds.some((k) => k === 'video' || k === 'audio')) values = values.filter((v) => selected.includes(v))
          if (key === 'pages' && !kinds.includes('ebook')) values = values.filter((v) => selected.includes(v))
          if (key === 'size' && !kinds.includes('file')) values = values.filter((v) => selected.includes(v))
        } else if (key === 'pages' || key === 'size') values = values.filter((v) => selected.includes(v))
        if (values.length === 0) return null
        const title = key === 'genre' && scope?.genreLabel != null ? scope.genreLabel.toUpperCase() : TITLES[key]
        return (
          <fieldset key={key} className="facet">
            <legend>{title}</legend>
            {values.map((v) => {
              const n = counts.get(v) ?? 0
              const on = selected.includes(v)
              return (
                <label key={v} className="facet-option" data-empty={n === 0 && !on}>
                  <input type="checkbox" checked={on} disabled={n === 0 && !on} onChange={() => toggle(key, v)} />
                  <span style={{ flex: 1 }}>{facetLabel(key, v)}</span>
                  <span className="mono muted" style={{ fontSize: 12 }}>{n}</span>
                </label>
              )
            })}
            {key === 'genre' && hiddenCount > 0 && <button type="button" className="link-btn" style={{ alignSelf: 'flex-start' }} onClick={() => setAllGenres(true)}>Show {hiddenCount} more</button>}
            {key === 'genre' && allGenres && values.length > GENRE_CAP && <button type="button" className="link-btn" style={{ alignSelf: 'flex-start' }} onClick={() => setAllGenres(false)}>Show fewer</button>}
          </fieldset>
        )
      })}
      <fieldset className="facet">
        <legend>PRICE ({currency})</legend>
        <label htmlFor="price-cap" style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
          <span>Up to</span>
          <span className="mono gold">{capSats == null ? 'Any price' : rates != null ? formatFiat(capSats, rates.bsv[currency], currency) : formatBsv(capSats)}</span>
        </label>
        <input id="price-cap" type="range" min={0} max={100} value={pct} onChange={(e) => setPct(Number(e.target.value))} onPointerUp={applyCap} onKeyUp={applyCap} onBlur={() => { if (pctToSats(pct) !== query.maxSats) applyCap() }} style={{ width: '100%', accentColor: 'var(--gold)' }} />
        <span className="hint mono">{capSats == null ? 'No limit' : `≈ ${formatBsv(capSats)}`}</span>
      </fieldset>
    </aside>
  )
}

/** Removable chips for every active filter, plus "Clear all". */
export function ActiveFilters ({ query, scope }: { query: SearchQuery, scope?: Scope }) {
  const go = useNavigate(scope)
  const chips: Array<{ label: string; remove: () => void }> = []
  for (const key of Object.keys(TITLES) as FacetKey[]) {
    if ((key === 'kind' && scope?.kind != null) || (key === 'category' && scope?.category != null)) continue
    for (const v of query[key] as string[]) {
      chips.push({ label: facetLabel(key, v), remove: () => go({ ...query, [key]: (query[key] as string[]).filter((x) => x !== v) }) })
    }
  }
  if (query.creator != null) chips.push({ label: `by @${query.creator}`, remove: () => go({ ...query, creator: undefined }) })
  if (query.minSats != null) chips.push({ label: `From ${query.minSats / 1e8} BSV`, remove: () => go({ ...query, minSats: undefined }) })
  if (query.maxSats != null) chips.push({ label: `Up to ${query.maxSats / 1e8} BSV`, remove: () => go({ ...query, maxSats: undefined }) })
  if (chips.length === 0) return null
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
      {chips.map((c) => (
        <button key={c.label} type="button" className="chip-active" onClick={c.remove} aria-label={`Remove filter ${c.label}`}>
          {c.label}
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
        </button>
      ))}
      <button type="button" className="link-btn" onClick={() => go({ ...emptyQuery(), q: query.q, sort: query.sort })}>Clear all</button>
    </div>
  )
}

/** One-tap filters above the results (spec §7.1). */
export function QuickFilters ({ query, signedIn, filters = QUICK_FILTERS, scope }: { query: SearchQuery, signedIn: boolean, filters?: Array<{ label: string, key: FacetKey, value: string }>, scope?: Scope }) {
  const go = useNavigate(scope)
  return (
    <div role="group" aria-label="Quick filters" className="quick-filters">
      {filters.filter((f) => f.value !== 'following' || signedIn).filter((f) => !(f.key === 'category' && scope?.category != null)).map((f) => {
        // In a section, a category chip opens that category's page.
        if (f.key === 'category' && scope?.kind != null) return <Link key={f.label} href={sectionHref(scope.kind, f.value)} className="quick">{f.label}</Link>
        const current = query[f.key] as string[]
        const on = current.includes(f.value)
        return (
          <button key={f.label} type="button" aria-pressed={on} className={on ? 'quick on' : 'quick'}
            onClick={() => go({ ...query, [f.key]: on ? current.filter((v) => v !== f.value) : [...current, f.value] })}>
            {f.label}
          </button>
        )
      })}
    </div>
  )
}

export function SortSelect ({ query, scope }: { query: SearchQuery, scope?: Scope }) {
  const go = useNavigate(scope)
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <label htmlFor="sort" className="muted" style={{ fontSize: 13 }}>Sort by</label>
      <select id="sort" className="select" value={query.sort} onChange={(e) => go({ ...query, sort: e.target.value as SortKey })}>
        {SORTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
      </select>
    </div>
  )
}
