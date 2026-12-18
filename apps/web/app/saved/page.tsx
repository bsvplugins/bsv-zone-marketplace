'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { newMatchCounts, removeSearch, useSavedSearches } from '@/lib/saved-searches'

/** Saved searches (spec §7.1): kept in this browser, with a count of new matches since you last looked. */
export default function SavedPage () {
  const list = useSavedSearches()
  const [fresh, setFresh] = useState<Map<string, number>>(new Map())
  // Count new matches whenever the list of saved searches changes.
  useEffect(() => { newMatchCounts().then(setFresh).catch(() => {}) }, [list])

  return (
    <div className="container" style={{ maxWidth: 900, display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <h1 style={{ fontSize: 32 }}>Saved searches</h1>
        <p className="muted" style={{ margin: 0, lineHeight: 1.6 }}>Save any search from its results page. New listings that match show here and as a count in your account menu. Saved searches stay in this browser.</p>
      </div>
      <div className="list">
        {list.length === 0 && <div className="list-row muted">Nothing saved yet. <Link href="/search">Search</Link>, then press Save search.</div>}
        {list.map((s) => {
          const n = fresh.get(s.params) ?? 0
          return (
            <div key={s.id} className="list-row" style={{ flexWrap: 'wrap' }}>
              <div style={{ flex: 1, minWidth: 220 }}>
                <Link href={`/search?${s.params}`} style={{ fontWeight: 600, color: 'var(--text)' }}>{s.label}</Link>
                <div className="muted mono" style={{ fontSize: 12, wordBreak: 'break-all' }}>{decodeURIComponent(s.params.replace(/\+/g, ' ')) || 'Everything'}</div>
              </div>
              {n > 0 && <span className="badge">{n} new</span>}
              <Link href={`/search?${s.params}`} className="btn">Open</Link>
              <button type="button" className="linklike" onClick={() => removeSearch(s.params)}>Remove</button>
            </div>
          )
        })}
      </div>
    </div>
  )
}
