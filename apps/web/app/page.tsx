import Link from 'next/link'
import { coverSrc } from '@/lib/cover'
import { redirect } from 'next/navigation'
import type { ContentKind } from '@bsvzone/shared'
import { CATEGORIES } from '@bsvzone/shared'
import { AudioShowcase, BookShowcase, FileShowcase, SoftwareShowcase, VideoShowcase } from '@/components/HomeShowcases'
import { ContinueWatching } from '@/components/ContinueWatching'
import { HomeHero, type HeroCategory } from '@/components/HomeHero'
import { hrefFor } from '@/components/ResultsList'
import { PhoneSearchPill } from '@/components/PhoneSearchPill'
import { getListings } from '@/lib/listings'
import { toneFor } from '@/lib/format'
import { SECTIONS, sectionHref } from '@/lib/sections'
import type { Metadata } from 'next'
import { JsonLd, siteJsonLd } from '@/lib/jsonld'
import { SITE } from '@/lib/brand'

export const metadata: Metadata = { alternates: { canonical: '/' } }

const steps = [
  { n: '1', title: 'Publish', body: 'Drop in a video, track, book or file. It is fingerprinted, encrypted if paid, and written to BSV.', tone: 'blue' },
  { n: '2', title: 'Set the split', body: 'Price it in BSV and share each sale by percentage across your team. Buyers see USD, JPY, GBP, EUR or AUD too.', tone: 'orange' },
  { n: '3', title: 'Someone buys', body: 'One payment from Yours Wallet or any BRC-100 wallet. Their receipt unlocks the file anywhere.', tone: 'violet' },
  { n: '4', title: 'Everyone’s paid', body: 'The same transaction pays every team member and the 1% platform fee, straight to their wallets.', tone: 'ink' }
]

const UNITS: Record<ContentKind, string> = { video: 'FILMS & VIDEOS', audio: 'TRACKS & SHOWS', ebook: 'BOOKS', file: 'FILES & APPS' }

const quick = [
  { label: 'Free', href: '/search?price=free' },
  { label: 'Under 0.001 BSV', href: '/search?price=under-0.001' },
  { label: 'New this week', href: '/search?published=week&sort=newest' },
  { label: 'Buy to own', href: '/search?access=buy' },
  { label: 'Fully on-chain', href: '/search?storage=outputs' },
  { label: 'Pay as you go', href: '/search?access=metered' }
]

export default async function DiscoverPage ({ searchParams }: { searchParams: Promise<{ kind?: string; q?: string }> }) {
  const { kind, q } = await searchParams
  // Old links (/?kind=audio) open the section's own home page.
  if (kind != null && kind in CATEGORIES) redirect(sectionHref(kind as ContentKind))
  const all = await getListings({ q })
  const home = q == null
  const videos = all.filter((l) => l.kind === 'video')
  const books = all.filter((l) => l.kind === 'ebook')
  const tracks = all.filter((l) => l.kind === 'audio')
  const files = all.filter((l) => l.kind === 'file')
  const hero: HeroCategory[] = SECTIONS.map((sec) => {
    const items = all.filter((l) => l.kind === sec.kind)
    const f = items.find((l) => l.access.priceSats > 0) ?? items[0]
    return {
      slug: sec.slug, short: sec.short, verb: sec.verb, icon: sec.icon, color: sec.color, deep: sec.deep, ink: sec.ink,
      count: items.length, unit: UNITS[sec.kind], pitch: sec.tagline, href: sectionHref(sec.kind),
      featured: f == null
        ? undefined
        : { title: f.meta.title, href: hrefFor(f), priceSats: f.access.priceSats, handle: f.creatorHandle ?? f.creatorKey.slice(0, 8), tone: toneFor(f.id), cover: coverSrc(f), meta: (f.meta.category ?? sec.short).toUpperCase() }
    }
  })

  return (
    <div className="shell">
      <JsonLd data={siteJsonLd()} />
      <div className="main">
        {home && (
          <div className="phone-only phone-top">
            <div className="large-title" data-page-title="Discover" aria-hidden="true">Discover</div>
            <PhoneSearchPill />
          </div>
        )}
        {home && <HomeHero categories={hero} />}
        {home && (
          <nav aria-label="Quick filters" className="hf-quick">
            {quick.map((s) => <Link prefetch={false} key={s.label} href={s.href} className="sub-chip">{s.label}</Link>)}
            <Link prefetch={false} href="/search" className="sub-chip hf-quick-all">All filters &amp; sorting →</Link>
          </nav>
        )}
        {home && <ContinueWatching />}

        {q != null && <p className="muted">Results for “{q}”: {all.length}</p>}

        <VideoShowcase videos={videos} />
        <AudioShowcase audio={tracks} />
        <BookShowcase books={books} />
        <FileShowcase files={files.filter((f) => f.meta.category !== 'Software')} />
        <SoftwareShowcase apps={files.filter((f) => f.meta.category === 'Software')} />

        {home && (
          <section className="hf-section" aria-labelledby="hf-how">
            <h2 id="hf-how" className="hf-h2">From creator to you,<br />in one transaction.</h2>
            <ol className="hf-steps">
              {steps.map((s) => (
                <li key={s.n} className={`hf-step hf-step-${s.tone}`}>
                  <span className="hf-step-n">{s.n}</span>
                  <span className="hf-step-title">{s.title}</span>
                  <span className="hf-step-body">{s.body}</span>
                </li>
              ))}
            </ol>
          </section>
        )}

        {home && (
          <section className="hf-section" aria-labelledby="hf-more">
            <h2 id="hf-more" className="hf-h2">More than buy and download</h2>
            <div className="hf-features">
              <Link prefetch={false} href="/search?access=metered" className="hf-feat hf-feat-orange">
                <span className="hf-feat-k">PAY AS YOU GO</span>
                <span className="hf-feat-t">Stream by the second</span>
                <span className="hf-feat-b">Watch or listen and pay only for what you play, in tiny BSV payments.</span>
              </Link>
              <Link prefetch={false} href="/search?licence=transferable" className="hf-feat hf-feat-violet">
                <span className="hf-feat-k">LICENCES</span>
                <span className="hf-feat-t">Own it, resell it</span>
                <span className="hf-feat-b">Transferable licences live in your wallet. Pass them on or take resale offers.</span>
              </Link>
              <Link prefetch={false} href="/presales" className="hf-feat hf-feat-green">
                <span className="hf-feat-k">PRE-SALES</span>
                <span className="hf-feat-t">Back it before it ships</span>
                <span className="hf-feat-b">Pledge toward a goal. If it isn’t met by the deadline, pledges go back.</span>
              </Link>
              <div className="hf-feat hf-feat-white hf-feat-wide">
                <span className="hf-feat-k">PROOF OF CREATION</span>
                <span className="hf-feat-t">Every file has a fingerprint on BSV</span>
                <span className="hf-feat-b">Check any file against its on-chain record before you open it, and prove when you made your own work.</span>
                <Link prefetch={false} href="/verify" className="hf-feat-btn">Verify a file →</Link>
              </div>
              <Link prefetch={false} href="/studio" className="hf-feat hf-feat-ink">
                <span className="hf-feat-k">PAID SOCIAL</span>
                <span className="hf-feat-t">Followers who pay</span>
                <span className="hf-feat-b">Tips, comments and follows, settled on-chain with the creator.</span>
              </Link>
            </div>
          </section>
        )}

        {home && (
          <section className="hf-cta" aria-labelledby="hf-cta">
            <h2 id="hf-cta">Bring a wallet. That’s it.</h2>
            <p>No sign-up form, no ID upload. Yours Wallet or any BRC-100 wallet.</p>
            <Link prefetch={false} href="/connect" className="hf-cta-btn">Connect wallet</Link>
            <p><Link prefetch={false} href="/start">No wallet yet? Get started in a few minutes</Link></p>
          </section>
        )}

        <footer className="footer">
          <span>© {SITE}. Content is published by its creators and stored on the BSV blockchain.</span>
          <span><Link prefetch={false} href="/terms">Terms</Link> · <Link prefetch={false} href="/privacy">Privacy</Link> · <Link prefetch={false} href="/guide">Creator guide</Link> · <Link prefetch={false} href="/support">Support</Link></span>
        </footer>
      </div>
    </div>
  )
}
