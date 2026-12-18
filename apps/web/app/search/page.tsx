import Link from 'next/link'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import type { FacetKey, Listing, SearchQuery } from '@bsvzone/shared'
import { FACET_KEYS, KIND_LABELS, asListingId, facetLabel, formatBsv, queryFromParams, queryToParams } from '@bsvzone/shared'
import { ResultsList, hrefFor } from '@/components/ResultsList'
import { MobileFilters, SaveSearchButton } from '@/components/SearchExtras'
import { ActiveFilters, QuickFilters, SearchFilters, SortSelect } from '@/components/SearchFilters'
import { FOLLOWING_COOKIE } from '@/lib/following-cookie'
import { getListing, getListings, searchCatalogue } from '@/lib/listings'
import { Pager } from '@/components/Pager'
import { SITE } from '@/lib/brand'

type Params = Record<string, string | string[] | undefined>


/** Search results with facets (spec §7.1). Filters live in the URL, so every search is shareable. */
export default async function SearchPage ({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams
  const get = (k: string): string | null => { const v = params[k]; return Array.isArray(v) ? v[0] ?? null : v ?? null }
  const getAll = (k: string): string[] => { const v = params[k]; return v == null ? [] : Array.isArray(v) ? v : [v] }
  const query = queryFromParams(get, getAll)
  const followingKeys = ((await cookies()).get(FOLLOWING_COOKIE)?.value ?? '').split('.').filter((k) => /^0[23][0-9a-f]{64}$/i.test(k))
  query.followingKeys = followingKeys
  // The search itself runs in the API's database; these are only fetched if that can't be reached.
  const local = async (): Promise<Listing[]> => await getListings({ limit: 500, mature: query.audience.includes('mature') })

  // A TXID or listing ID opens the item directly.
  const id = asListingId(query.q)
  if (id != null) {
    const hit = await getListing(id).catch(() => undefined)
    if (hit != null) redirect(hrefFor(hit))
  }

  const { results, total, facets, recover, page, pages } = await searchCatalogue(query, Number(get('page')), local)
  const activeCount = FACET_KEYS.reduce((n, k) => n + ((query[k] as string[]).length), 0) + (query.maxSats != null ? 1 : 0) + (query.minSats != null ? 1 : 0)
  const queryString = queryToParams(query).toString()
  const without = (key: FacetKey | 'maxSats' | 'minSats' | 'q', value: string): string => {
    const next: SearchQuery = key === 'maxSats' || key === 'minSats' ? { ...query, [key]: undefined } : key === 'q' ? { ...query, q: '' } : { ...query, [key]: (query[key] as string[]).filter((v) => v !== value) }
    const p = queryToParams(next).toString()
    return `/search${p !== '' ? `?${p}` : ''}`
  }
  const recoverLabel = (key: FacetKey | 'maxSats' | 'minSats' | 'q', value: string): string =>
    key === 'maxSats' ? `Up to ${formatBsv(Number(value))}` : key === 'minSats' ? `From ${formatBsv(Number(value))}` : key === 'q' ? `“${value}”` : facetLabel(key, value)
  const heading = query.q.trim() !== '' ? `Results for “${query.q.trim()}”` : query.kind.length === 1 && query.category.length === 0 ? KIND_LABELS[query.kind[0]] : query.category.length === 1 ? query.category[0] : `Browse ${SITE}`

  return (
    <div className="shell" style={{ maxWidth: 1600, margin: '0 auto' }}>
      <div className="desktop-only"><SearchFilters query={query} facets={facets} /></div>
      <div className="main" style={{ gap: 18, paddingTop: 24 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: 12 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <h1 style={{ fontSize: 28 }}>{heading}</h1>
            <span className="muted" role="status" style={{ fontSize: 14 }}>{total} {total === 1 ? 'result' : 'results'}</span>
          </div>
          <div style={{ marginLeft: 'auto', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
            <MobileFilters total={total} activeCount={activeCount}><SearchFilters query={query} facets={facets} /></MobileFilters>
            {total > 0 && <SaveSearchButton label={heading} params={queryString} resultIds={results.map((r) => r.id)} />}
            <SortSelect query={query} />
          </div>
        </div>
        <QuickFilters query={query} signedIn={followingKeys.length > 0} />
        <ActiveFilters query={query} />

        {id != null && <p className="notice">No listing with ID <span className="mono">{id}</span> was found.</p>}

        {total === 0
          ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, padding: '56px 24px', borderRadius: 16, border: '1px dashed var(--border-strong)', textAlign: 'center' }}>
              <span style={{ fontFamily: 'var(--font-display)', fontSize: 20, fontWeight: 600 }}>Nothing matches that search</span>
              {recover.length > 0
                ? (
                  <>
                    <span className="muted" style={{ fontSize: 14 }}>Remove one of these to see results:</span>
                    <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 8 }}>
                      {recover.map((r) => <Link key={`${r.key}:${r.value}`} href={without(r.key, r.value)} className="btn">Remove {recoverLabel(r.key, r.value)} → {r.count} {r.count === 1 ? 'result' : 'results'}</Link>)}
                    </div>
                  </>
                  )
                : <span className="muted" style={{ fontSize: 14 }}>Try a broader search.</span>}
              <Link href="/search" className="btn btn-light">Clear search</Link>
            </div>
            )
          : (
            <>
              <ResultsList results={results} />
              <Pager page={page} pages={pages} href={(n) => `/search?${queryString}${queryString !== '' ? '&' : ''}page=${n}`} />
            </>
            )}
      </div>
    </div>
  )
}
