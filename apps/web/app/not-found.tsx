import Link from 'next/link'
import { Icon } from '@/components/Icon'
import { SITE } from '@/lib/brand'

/** Branded 404 (audit phase 2): a way back instead of a dead end. */
export default function NotFound () {
  return (
    <div className="container" style={{ maxWidth: 720, display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 18, paddingTop: 64, paddingBottom: 64 }}>
      <span className="pill pill-gold">404</span>
      <h1 style={{ fontSize: 'clamp(30px, 5vw, 44px)', letterSpacing: '-0.02em' }}>We couldn’t find that page</h1>
      <p className="muted" style={{ margin: 0, fontSize: 16, lineHeight: 1.6 }}>
        The link may be old, or the listing may have been withdrawn by its creator or removed by moderators. Files written to BSV stay on chain; you can still check one on Verify a file.
      </p>
      <form action="/search" role="search" aria-label="Search from this page" className="search" style={{ flex: 'none', width: '100%', maxWidth: 560 }}>
        <Icon name="search" size={18} color="var(--muted)" />
        <label htmlFor="nf-q" className="sr-only">Search {SITE}</label>
        <input id="nf-q" name="q" type="search" placeholder="Search titles, creators or paste a TXID" />
      </form>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
        <Link prefetch={false} href="/" className="btn btn-gold">Go to Discover</Link>
        <Link prefetch={false} href="/vault?folder=purchases" className="btn">Your library</Link>
        <Link prefetch={false} href="/verify" className="btn">Verify a file</Link>
      </div>
    </div>
  )
}
