'use client'

import { useEffect, useState } from 'react'
import type { RatingSummary } from '@bsvzone/shared'
import { apiAuthed, apiGet } from '@/lib/api'
import { useWallet } from '@/lib/wallet'

const STAR = 'M12 2.5l2.9 6.1 6.6.9-4.8 4.6 1.2 6.6L12 17.6l-5.9 3.1 1.2-6.6L2.5 9.5l6.6-.9z'

function Stars ({ value, size = 18 }: { value: number, size?: number }) {
  return (
    <span className="stars" aria-hidden="true">
      {[1, 2, 3, 4, 5].map((n) => (
        <svg key={n} width={size} height={size} viewBox="0 0 24 24" fill={value >= n - 0.25 ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round"><path d={STAR} /></svg>
      ))}
    </span>
  )
}

/**
 * Ratings from verified buyers (spec §13.14). Everyone sees the average; a
 * connected wallet that bought the listing can rate it, and rating again
 * replaces the earlier rating. The API decides who counts as a buyer.
 */
export function Ratings ({ listingId }: { listingId: string }) {
  const { authFetch, status } = useWallet()
  const [summary, setSummary] = useState<RatingSummary>()
  const [mine, setMine] = useState<{ eligible: boolean, stars: number | null }>()
  const [hover, setHover] = useState(0)
  const [error, setError] = useState<string>()
  const id = encodeURIComponent(listingId)

  useEffect(() => { apiGet<RatingSummary>(`/listings/${id}/rating`).then(setSummary).catch(() => {}) }, [id])
  useEffect(() => {
    if (status !== 'connected' || authFetch == null) return
    apiAuthed<{ eligible: boolean, stars: number | null }>(authFetch, `/listings/${id}/rating/mine`).then((r) => { if (r.status === 200) setMine(r.data) }).catch(() => {})
  }, [authFetch, id, status])

  const rate = async (stars: number): Promise<void> => {
    if (authFetch == null) return
    setError(undefined)
    const r = await apiAuthed<{ stars: number, summary: RatingSummary, error?: string }>(authFetch, `/listings/${id}/rating`, { method: 'PUT', body: { stars } })
    if (r.status !== 200) { setError(r.data?.error ?? 'Could not save your rating.'); return }
    setMine({ eligible: true, stars: r.data.stars }); setSummary(r.data.summary)
  }

  const count = summary?.count ?? 0
  if (count === 0 && mine?.eligible !== true) return null
  return (
    <section className="card ratings" aria-labelledby="ratings-title">
      <h2 id="ratings-title" style={{ fontSize: 18 }}>Ratings</h2>
      {count > 0
        ? <p className="ratings-line"><Stars value={summary?.average ?? 0} /><strong>{summary?.average.toFixed(1)}</strong><span className="muted">from {count} {count === 1 ? 'buyer' : 'buyers'}</span></p>
        : <p className="muted" style={{ margin: 0 }}>No ratings yet.</p>}
      {mine?.eligible === true && (
        <div className="ratings-mine">
          <span className="muted">{mine.stars != null ? 'Your rating' : 'You bought this. Rate it:'}</span>
          <span className="stars stars-input" role="radiogroup" aria-label="Your rating" onMouseLeave={() => setHover(0)}>
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} type="button" role="radio" aria-checked={mine.stars === n} aria-label={`${n} ${n === 1 ? 'star' : 'stars'}`} onMouseEnter={() => setHover(n)} onFocus={() => setHover(n)} onBlur={() => setHover(0)} onClick={() => { void rate(n) }}>
                <svg width="26" height="26" viewBox="0 0 24 24" fill={(hover || mine.stars || 0) >= n ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true"><path d={STAR} /></svg>
              </button>
            ))}
          </span>
        </div>
      )}
      {error != null && <p className="error" role="alert" style={{ margin: 0 }}>{error}</p>}
      <span className="hint">Only wallets that bought this listing can rate it.</span>
    </section>
  )
}
