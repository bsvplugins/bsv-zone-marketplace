'use client'

import Link from 'next/link'
import { useEffect } from 'react'
import { SITE } from '@/lib/brand'

/** Error page (audit phase 2): what happened and how to carry on. */
export default function ErrorPage ({ error, reset }: { error: Error & { digest?: string }, reset: () => void }) {
  useEffect(() => { console.error(error) }, [error])
  return (
    <div className="container" style={{ maxWidth: 720, display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 18, paddingTop: 64, paddingBottom: 64 }}>
      <span className="pill" style={{ color: 'var(--red-ink)' }}>Something went wrong</span>
      <h1 style={{ fontSize: 'clamp(28px, 5vw, 40px)', letterSpacing: '-0.02em' }}>This page didn’t load</h1>
      <p className="muted" style={{ margin: 0, fontSize: 16, lineHeight: 1.6 }}>
        {SITE} or the BSV network didn’t answer in time. Nothing was paid or published by this error. Try again, or come back in a minute.
      </p>
      {error.digest != null && <span className="mono muted" style={{ fontSize: 12 }}>Reference {error.digest}</span>}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
        <button type="button" className="btn btn-gold" onClick={reset}>Try again</button>
        <Link href="/" className="btn">Go to Discover</Link>
      </div>
    </div>
  )
}
