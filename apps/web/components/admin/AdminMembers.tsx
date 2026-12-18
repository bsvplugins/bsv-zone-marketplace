'use client'

import { useCallback, useEffect, useState } from 'react'
import { formatBsv, shortKey } from '@bsvzone/shared'
import { useAdmin, type MemberRow } from '@/lib/admin'

const FILTERS = [['all', 'Everyone'], ['creators', 'Creators'], ['reported', 'Reported'], ['suspended', 'Suspended'], ['verified', 'Verified']] as const
const SORTS = [['recent', 'Newest'], ['earned', 'Top earners'], ['listings', 'Most listings'], ['reports', 'Most reports']] as const
const PAGE = 50

/** Everyone who has signed the Terms or published: search, filter and open a member. */
export function AdminMembers ({ filter, onFilter, onOpen, refresh }: { filter: string, onFilter: (f: string) => void, onOpen: (key: string) => void, refresh: number }) {
  const api = useAdmin()
  const [q, setQ] = useState('')
  const [sort, setSort] = useState('recent')
  // The page position belongs to one filter, sort and search: change any of them and it is back to the first page.
  const view = `${filter}|${sort}|${q}`
  const [paged, setPaged] = useState<{ view: string, offset: number }>()
  const offset = paged != null && paged.view === view ? paged.offset : 0
  const setOffset = (next: number): void => { setPaged({ view, offset: next }) }
  const [data, setData] = useState<{ total: number, members: MemberRow[] }>()
  const [error, setError] = useState<string>()

  const load = useCallback(async (search: string) => {
    setError(undefined)
    try { setData(await api<{ total: number, members: MemberRow[] }>(`/admin/members?q=${encodeURIComponent(search)}&filter=${filter}&sort=${sort}&limit=${PAGE}&offset=${offset}`)) } catch (e) { setError((e as Error).message) }
  }, [api, filter, sort, offset])
  useEffect(() => { const t = setTimeout(() => { void load(q) }, q === '' ? 0 : 250); return () => clearTimeout(t) }, [load, q, refresh])

  return (
    <div className="adm-stack">
      <div className="adm-toolbar">
        <label className="search adm-search">
          <span className="sr-only">Search members</span>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, @handle or identity key" />
        </label>
        <label className="adm-sort"><span className="muted">Sort</span>
          <select className="input" value={sort} onChange={(e) => setSort(e.target.value)}>{SORTS.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        </label>
      </div>
      <div className="adm-range" role="radiogroup" aria-label="Show">
        {FILTERS.map(([k, v]) => <button key={k} type="button" role="radio" aria-checked={filter === k} className={`quick${filter === k ? ' on' : ''}`} onClick={() => onFilter(k)}>{v}</button>)}
      </div>
      {error != null && <p className="error" role="alert">{error}</p>}
      {data != null && (
        <>
          <div className="adm-table-wrap panel adm-card-flush">
            <table className="adm-table adm-members">
              <thead><tr><th scope="col">Member</th><th scope="col">Joined</th><th scope="col" className="num">Listings</th><th scope="col" className="num">Sales</th><th scope="col" className="num">Earned</th><th scope="col" className="num">Reports</th><th scope="col">Status</th></tr></thead>
              <tbody>
                {data.members.length === 0 && <tr><td colSpan={7} className="muted">No members match.</td></tr>}
                {data.members.map((m) => (
                  <tr key={m.identityKey} onClick={() => onOpen(m.identityKey)} className="adm-row">
                    <td>
                      <button type="button" className="adm-member-btn" onClick={(e) => { e.stopPropagation(); onOpen(m.identityKey) }}>
                        <strong>{m.displayName ?? shortKey(m.identityKey, 6, 4)}</strong>
                        <span className="muted">{m.handle != null ? `@${m.handle}` : <span className="mono">{shortKey(m.identityKey, 6, 4)}</span>}</span>
                      </button>
                    </td>
                    <td className="muted">{m.joinedAt != null && m.joinedAt !== '' ? new Date(m.joinedAt).toLocaleDateString() : '—'}</td>
                    <td className="num mono">{m.liveListings}{m.listings !== m.liveListings ? <span className="muted">/{m.listings}</span> : ''}</td>
                    <td className="num mono">{m.purchasesOfTheirs}</td>
                    <td className="num mono">{m.earnedSats > 0 ? formatBsv(m.earnedSats) : '—'}</td>
                    <td className="num mono">{m.openReports > 0 ? <span className="adm-badge suspended">{m.openReports}</span> : '—'}</td>
                    <td>
                      {m.suspended && <span className="adm-badge suspended">Suspended</span>}
                      {m.verified && <span className="adm-badge verified">Verified</span>}
                      {m.moderator && <span className="adm-badge">Moderator</span>}
                      {!m.suspended && !m.verified && !m.moderator && <span className="muted">Active</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="adm-pager">
            <span className="muted">{data.total === 0 ? 'None' : `${offset + 1}–${Math.min(offset + PAGE, data.total)} of ${data.total.toLocaleString()}`}</span>
            <button type="button" className="btn" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - PAGE))}>Previous</button>
            <button type="button" className="btn" disabled={offset + PAGE >= data.total} onClick={() => setOffset(offset + PAGE)}>Next</button>
          </div>
        </>
      )}
    </div>
  )
}
