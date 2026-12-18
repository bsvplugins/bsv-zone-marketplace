import Link from 'next/link'
import { cookies } from 'next/headers'
import type { Listing, SearchQuery } from '@bsvzone/shared'
import { CATEGORIES, FACET_KEYS, genreOf, queryFromParams, queryToParams, SHORTS_CATEGORY, isShort } from '@bsvzone/shared'
import { ResultsList } from '@/components/ResultsList'
import { MobileFilters, SaveSearchButton } from '@/components/SearchExtras'
import { ActiveFilters, QuickFilters, SearchFilters, SortSelect, type Scope } from '@/components/SearchFilters'
import { CategoryTiles, PresaleShelf, SectionHero, SectionTabs, Shelf, TopCreators } from '@/components/SectionParts'
import { FOLLOWING_COOKIE } from '@/lib/following-cookie'
import { getPromoted } from '@/lib/promoted'
import { getListings, searchCatalogue } from '@/lib/listings'
import { Pager } from './Pager'
import { loadPresales } from '@/lib/presales-server'
import { genresFor, hasFilters, sectionHref, type Section } from '@/lib/sections'
import { SITE } from '@/lib/brand'

type Params = Record<string, string | string[] | undefined>

const SHELF = 12
const byTrend = (a: Listing, b: Listing): number => (b.trend ?? 0) - (a.trend ?? 0) || (b.sales ?? 0) - (a.sales ?? 0)
const bySales = (a: Listing, b: Listing): number => (b.sales ?? 0) - (a.sales ?? 0)
const byNew = (a: Listing, b: Listing): number => Date.parse(b.createdAt ?? '0') - Date.parse(a.createdAt ?? '0')

/**
 * Home page of one content type (/music) or one category in it (/music/podcasts):
 * its own hero, categories, quick filters and shelves. Any filter, sort or
 * search turns the page into results, still inside the section.
 */
export async function SectionPage ({ section, category, searchParams }: { section: Section, category?: string, searchParams: Params }) {
  const get = (k: string): string | null => { const v = searchParams[k]; return Array.isArray(v) ? v[0] ?? null : v ?? null }
  const getAll = (k: string): string[] => { const v = searchParams[k]; return v == null ? [] : Array.isArray(v) ? v : [v] }
  const query: SearchQuery = queryFromParams(get, getAll)
  query.kind = [section.kind]
  query.category = category != null ? [category] : query.category
  const followingKeys = ((await cookies()).get(FOLLOWING_COOKIE)?.value ?? '').split('.').filter((k) => /^0[23][0-9a-f]{64}$/i.test(k))
  query.followingKeys = followingKeys

  const all = await getListings({ limit: 500 })
  const inSection = all.filter((l) => l.kind === section.kind)
  const scoped = category != null ? inSection.filter((l) => l.meta.category === category) : inSection
  const scope: Scope = { kind: section.kind, category, facets: section.facets, genreLabel: section.genreLabel }
  const filtering = hasFilters(query) || (category == null && query.category.length > 0)

  const title = category ?? section.label
  const crumbs = category != null ? [{ label: 'Home', href: '/' }, { label: section.label, href: sectionHref(section.kind) }, { label: category }] : undefined
  const creators = new Set(scoped.map((l) => l.creatorKey)).size
  const stats = [
    { label: 'Items', value: String(scoped.length) },
    { label: 'Creators', value: String(creators) },
    { label: 'Free', value: String(scoped.filter((l) => l.access.priceSats === 0).length) },
    { label: 'Fully on-chain', value: String(scoped.filter((l) => l.storage.mode === 'outputs').length) }
  ]
  const featured = [...scoped].sort(byTrend).find((l) => l.access.priceSats > 0) ?? scoped[0]
  const here = category != null ? sectionHref(section.kind, category) : sectionHref(section.kind)
  const withParams = (p: Partial<SearchQuery>): string => {
    const q = queryToParams({ ...query, ...p, kind: [], category: category != null ? [] : (p.category ?? []) }).toString()
    return `${here}${q !== '' ? `?${q}` : ''}`
  }

  const hero = (
    <SectionHero section={section} title={title} crumbs={crumbs}
      eyebrow={category != null ? section.label.toUpperCase() : `${scoped.length} ON-CHAIN ${section.short.toUpperCase()}`}
      tagline={section.kind === 'video' && category === SHORTS_CATEGORY ? 'Vertical videos up to three minutes, made for a phone held upright. Free, or pay the creator directly in BSV.' : category != null ? `${category} on BSV Zone: browse by ${section.genreLabel.toLowerCase()}, filter, and pay the creator directly in BSV.` : section.tagline}
      stats={stats} featured={filtering ? undefined : featured}>
      <Link href={`/publish?kind=${section.kind}${category != null ? `&category=${encodeURIComponent(category)}` : ''}`} className="btn btn-gold">{section.publishLabel}</Link>
      <Link href={withParams({ sort: 'trending' })} className="btn">Browse everything</Link>
    </SectionHero>
  )

  if (filtering) {
    const { results, total, facets, recover, page, pages } = await searchCatalogue(query, Number(get('page')), async () => all)
    const activeCount = FACET_KEYS.filter((k) => k !== 'kind' && !(k === 'category' && category != null)).reduce((n, k) => n + ((query[k] as string[]).length), 0) + (query.maxSats != null ? 1 : 0)
    const params = queryToParams(query).toString()
    return (
      <div className="shell" style={{ maxWidth: 1600, margin: '0 auto' }}>
        <div className="desktop-only"><SearchFilters query={query} facets={facets} scope={scope} /></div>
        <div className="main" style={{ gap: 18, paddingTop: 24 }}>
          <SectionTabs current={section.kind} />
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: 12 }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {crumbs != null
                ? <span className="muted" style={{ fontSize: 13 }}><Link href={sectionHref(section.kind)} style={{ color: 'inherit' }}>{section.label}</Link> / {category}</span>
                : <span className="muted" style={{ fontSize: 13 }}><Link href={sectionHref(section.kind)} style={{ color: 'inherit' }}>{section.label}</Link></span>}
              <h1 style={{ fontSize: 28 }}>{query.genre.length === 1 ? `${query.genre[0]} ${category != null ? category.toLowerCase() : section.short.toLowerCase()}` : title}</h1>
              <span className="muted" role="status" style={{ fontSize: 14 }}>{total} {total === 1 ? 'result' : 'results'}</span>
            </div>
            <div style={{ marginLeft: 'auto', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
              <MobileFilters total={total} activeCount={activeCount}><SearchFilters query={query} facets={facets} scope={scope} /></MobileFilters>
              {total > 0 && <SaveSearchButton label={title} params={params} resultIds={results.map((r) => r.id)} />}
              <SortSelect query={query} scope={scope} />
            </div>
          </div>
          <QuickFilters query={query} signedIn={followingKeys.length > 0} filters={section.quick} scope={scope} />
          <ActiveFilters query={query} scope={scope} />
          {total === 0
            ? (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, padding: '56px 24px', borderRadius: 16, border: '1px dashed var(--border-strong)', textAlign: 'center' }}>
                <span style={{ fontFamily: 'var(--font-display)', fontSize: 20, fontWeight: 600 }}>Nothing in {title.toLowerCase()} matches that yet</span>
                {recover.length > 0 && <span className="muted" style={{ fontSize: 14 }}>Try removing a filter: {recover.length} would bring results back.</span>}
                <Link href={here} className="btn btn-light">Back to {title}</Link>
              </div>
              )
            : <><ResultsList results={results} showKind={false} /><Pager page={page} pages={pages} href={(n) => withParams({}) + (withParams({}).includes('?') ? '&' : '?') + `page=${n}`} /></>}
        </div>
      </div>
    )
  }

  // ---- Home of the section or category: categories, quick filters, shelves ----
  const tiles = category == null
    ? CATEGORIES[section.kind].map((c) => ({
      label: c,
      href: sectionHref(section.kind, c),
      count: inSection.filter((l) => l.meta.category === c).length,
      children: genresFor(section.kind, c).map((g) => ({ label: g, href: sectionHref(section.kind, c, g) }))
    }))
    : genresFor(section.kind, category).map((g) => ({
      label: g,
      href: sectionHref(section.kind, category, g),
      count: scoped.filter((l) => genreOf(l) === g).length
    }))

  // Paid placements (spec §13.13), always labelled as such. On a category page only that category's show.
  const promoted = (await getPromoted(section.kind)).filter((l) => category == null || l.meta.category === category)
  // Trending means bought: until something has sold, the shelf would only repeat New releases under a false label.
  // On the Videos page Shorts have a shelf of their own, upright; the other shelves are for full-width videos.
  const shortsShelf = section.kind === 'video' && category == null ? scoped.filter(isShort).sort(byNew).slice(0, SHELF) : []
  const wide = section.kind === 'video' && category == null ? scoped.filter((l) => !isShort(l)) : scoped
  const trending = wide.filter((l) => (l.trend ?? 0) > 0 || (l.sales ?? 0) > 0).sort(byTrend).slice(0, SHELF)
  const fresh = [...wide].sort(byNew).slice(0, SHELF)
  const best = wide.filter((l) => (l.sales ?? 0) > 0).sort(bySales).slice(0, SHELF)
  const free = wide.filter((l) => l.access.priceSats === 0).slice(0, SHELF)
  const meteredModel = section.kind === 'ebook' ? 'chapter' : 'metered'
  const metered = section.kind === 'file' ? [] : wide.filter((l) => l.access.model === meteredModel).slice(0, SHELF)
  const resale = wide.filter((l) => (l.offers ?? 0) > 0).slice(0, SHELF)
  const groups = category == null
    ? CATEGORIES[section.kind].filter((c) => !(section.kind === 'video' && c === SHORTS_CATEGORY)).map((c) => ({ label: c, href: sectionHref(section.kind, c), items: inSection.filter((l) => l.meta.category === c).sort(byTrend).slice(0, SHELF) }))
    : genresFor(section.kind, category).map((g) => ({ label: g, href: sectionHref(section.kind, category, g), items: scoped.filter((l) => genreOf(l) === g).sort(byTrend).slice(0, SHELF) }))
  const presales = (await loadPresales()).filter((p) => p.kind === section.kind && p.status === 'open' && (category == null || p.category === category)).slice(0, SHELF)
  const id = (s: string): string => `${section.slug}-${s}`
  const what = (category ?? section.short).toLowerCase()
  const meteredLabel = section.kind === 'ebook' ? 'Pay per chapter' : section.kind === 'audio' ? 'Pay as you listen' : 'Pay as you watch'

  return (
    <div className="shell">
      <div className="main" style={{ gap: 36 }}>
        <SectionTabs current={section.kind} />
        {hero}
        <CategoryTiles section={section} title={category == null ? `Browse ${section.label.toLowerCase()}` : `${category} by ${section.genreLabel.toLowerCase()}`} tiles={tiles} />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
            <span className="muted" style={{ fontSize: 13, fontWeight: 600 }}>Quick filters</span>
            <Link href={withParams({ sort: 'trending' })} className="btn" style={{ marginLeft: 'auto', minHeight: 40 }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M4 6h16M7 12h10M10 18h4" /></svg>All filters &amp; sorting
            </Link>
          </div>
          <QuickFilters query={query} signedIn={followingKeys.length > 0} filters={section.quick} scope={scope} />
        </div>

        <Shelf id={id('shorts')} kind={section.kind} title="Shorts" subtitle="Vertical videos up to three minutes" href={sectionHref('video', SHORTS_CATEGORY)} items={shortsShelf} />
        <Shelf id={id('promoted')} kind={section.kind} title="Promoted" subtitle="Paid placement by the creator" href={here} items={promoted.filter((l) => wide.includes(l) || !isShort(l))} />
        <Shelf id={id('trending')} kind={section.kind} title={`Trending in ${what}`} subtitle="Most bought this week" href={withParams({ sort: 'trending' })} items={trending} />
        <Shelf id={id('new')} kind={section.kind} title="New releases" subtitle="Just published on chain" href={withParams({ sort: 'newest' })} items={fresh} />
        <Shelf id={id('best')} kind={section.kind} title="Best sellers" href={withParams({ sort: 'popular' })} items={best} />
        <Shelf id={id('free')} kind={section.kind} title={`Free ${what}`} href={withParams({ price: ['free'] })} items={free} />
        <Shelf id={id('metered')} kind={section.kind} title={meteredLabel} subtitle="Start free, pay only for what you use" href={withParams({ access: [meteredModel] })} items={metered} />
        <Shelf id={id('resale')} kind={section.kind} title="Resale copies on sale" subtitle="Licences offered by their owners, with a royalty to the creator" href={withParams({ licence: ['resale-offers'] })} items={resale} />
        {groups.map((g) => <Shelf key={g.label} id={id(`g-${g.label.replace(/\W+/g, '-')}`)} kind={section.kind} title={g.label} href={g.href} items={g.items} />)}
        <PresaleShelf section={section} presales={presales} />
        <TopCreators section={section} listings={scoped} />

        <footer className="footer">
          <span>© {SITE}. Content is published by its creators and stored on the BSV blockchain.</span>
          <Link href={`/publish?kind=${section.kind}`}>{section.publishLabel} →</Link>
        </footer>
      </div>
    </div>
  )
}
