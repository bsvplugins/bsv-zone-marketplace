'use client'

import Link from 'next/link'
import type { ReactNode } from 'react'
import { CHILD_SAFETY_PATH } from '@bsvzone/shared'
import { useBrowserValue, writeStored } from '@/lib/stored'

const KEY = 'bsvzone.adult'

/**
 * Age check in front of an 18+ listing (spec §11.3). The page is not shown
 * until the viewer says they are 18 or over; the answer is kept in this
 * browser. BSV Zone has no accounts or identity checks, so this is the
 * viewer's own statement, not proof of age.
 */
export function MatureGate ({ mature, title, children }: { mature: boolean, title: string, children: ReactNode }) {
  const ok = useBrowserValue(() => { try { return localStorage.getItem(KEY) === '1' } catch { return false } }, false)
  if (!mature) return <>{children}</>
  if (ok) return <div className="mature-ok">{children}</div>
  return (
    <div className="container">
      <section className="mature-gate" aria-labelledby="mature-gate-title">
        <span className="audience-badge audience-mature" style={{ alignSelf: 'flex-start' }}>18+</span>
        <h1 id="mature-gate-title">This is for adults only</h1>
        <p style={{ color: 'var(--text-2)', lineHeight: 1.55 }}>The creator rated <strong>{title}</strong> as 18+ mature: it may contain strong violence, strong language or mature themes. Are you 18 or over?</p>
        <div className="row">
          <button type="button" className="btn btn-gold" onClick={() => writeStored(KEY, '1')}>I am 18 or over: show it</button>
          <Link href="/" className="btn">No, take me back</Link>
        </div>
        <p className="hint">Your answer is remembered in this browser only. See the <Link href={CHILD_SAFETY_PATH}>Child Safety Policy</Link>.</p>
      </section>
    </div>
  )
}
