'use client'

import Link from 'next/link'
import { useInProgress } from '@/lib/progress'
import { toneFor } from '@/lib/format'

/** "Continue watching" row on Discover, from progress saved on this device. Hidden when empty. */
export function ContinueWatching () {
  const items = useInProgress().slice(0, 6)
  if (items.length === 0) return null
  return (
    <section aria-labelledby="continue-title" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <h2 id="continue-title" style={{ fontSize: 22 }}>Continue</h2>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 240px), 1fr))', gap: 16 }}>
        {items.map((p) => {
          const left = Math.max(0, Math.round((p.duration - p.at) / 60))
          return (
            <Link key={p.id} href={`${p.href}?t=${Math.floor(p.at)}`} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8, color: 'var(--text)', textDecoration: 'none' }}>
              <div className="thumb" style={{ position: 'relative', borderRadius: 10, background: toneFor(p.id) }}>
                <span style={{ position: 'absolute', left: 0, bottom: 0, height: 4, width: `${Math.round((p.at / p.duration) * 100)}%`, background: 'var(--gold)' }} />
              </div>
              <strong style={{ fontSize: 14, lineHeight: 1.3 }}>{p.title}</strong>
              <span className="muted" style={{ fontSize: 12 }}>{left} min left</span>
            </Link>
          )
        })}
      </div>
    </section>
  )
}
