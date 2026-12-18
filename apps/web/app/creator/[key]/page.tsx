import Link from 'next/link'
import { notFound } from 'next/navigation'
import type { ContentKind, Listing } from '@bsvzone/shared'
import { ACCESS_LABELS, KIND_LABELS, shortKey } from '@bsvzone/shared'
import { CreatorFollow } from '@/components/CreatorFollow'
import { MembershipButton } from '@/components/MembershipButton'
import { PresaleProgress } from '@/components/PresaleProgress'
import { env } from '@/lib/env'
import { CoverImage } from '@/components/InfoCard'
import { accentFor, toneFor } from '@/lib/format'
import { getListings } from '@/lib/listings'
import { listSeries } from '@/lib/series'
import { loadPresales } from '@/lib/presales-server'
import { Price } from '@/lib/rates'
import type { Metadata } from 'next'
import { privatePage } from '@/lib/site'
import { VerifiedBadge } from '@/components/VerifiedBadge'
import { SITE } from '@/lib/brand'


interface Profile { identityKey: string, displayName?: string, handle?: string, termsAcceptedAt?: string, verified?: boolean, suspended?: boolean }

async function profileOf (key: string): Promise<Profile | undefined> {
  try {
    const res = await fetch(`${env.apiUrl}/profiles/${key}`, { cache: 'no-store', signal: AbortSignal.timeout(2000) })
    return res.ok ? ((await res.json()) as Profile) : undefined
  } catch { return undefined }
}

const hrefFor = (l: Listing): string => `/${l.kind === 'ebook' ? 'book' : 'watch'}/${encodeURIComponent(l.id)}`
const TABS = ['listings', 'presales', 'about'] as const
const SORTS = { newest: 'Newest', popular: 'Most bought', price: 'Price: low to high' } as const

/** Creator page (design: Creator): everything one creator published, their pre-sales, and Follow. */
export async function generateMetadata ({ params }: { params: Promise<{ key: string }> }): Promise<Metadata> {
  const { key } = await params
  const profile = await profileOf(key)
  if (profile == null) return privatePage('Creator')
  const name = profile.displayName ?? (profile.handle != null ? `@${profile.handle}` : 'Creator')
  const title = profile.handle != null && profile.displayName != null ? `${profile.displayName} (@${profile.handle})` : name
  const description = `Videos, music, ebooks and files by ${name} on ${SITE}. Pay the creator directly in BSV.`
  return { title, description, alternates: { canonical: `/creator/${key}` }, openGraph: { type: 'profile', url: `/creator/${key}`, title, description }, twitter: { card: 'summary_large_image', title, description } }
}

export default async function CreatorPage ({ params, searchParams }: { params: Promise<{ key: string }>, searchParams: Promise<{ tab?: string, kind?: string, sort?: string }> }) {
  const { key } = await params
  const sp = await searchParams
  // Identity keys, or the built-in sample creators (`sample-<handle>`) while the overlay is off.
  if (!/^(0[23][0-9a-f]{64}|sample-[a-z0-9_]+)$/i.test(key)) notFound()
  const [profile, all, presales, series] = await Promise.all([profileOf(key), getListings({ creator: key, limit: 500 }), loadPresales(key), listSeries(key)])
  const handle = profile?.handle ?? all[0]?.creatorHandle
  const name = profile?.displayName ?? (handle != null ? `@${handle}` : shortKey(key))
  // Second line: the handle only when the name isn't already the handle; the key only for real identity keys.
  const subline = [name !== `@${handle}` && handle != null ? `@${handle}` : null, /^0[23]/.test(key) ? shortKey(key, 6, 4) : null, `${all.length} ${all.length === 1 ? 'listing' : 'listings'}`].filter(Boolean).join(' · ')
  const tab = (TABS as readonly string[]).includes(sp.tab ?? '') ? sp.tab as typeof TABS[number] : 'listings'
  const kind = (['video', 'audio', 'ebook', 'file'] as const).find((k) => k === sp.kind)
  const sort = (sp.sort ?? 'newest') as keyof typeof SORTS
  const time = (l: Listing): number => (l.createdAt != null ? Date.parse(l.createdAt) : 0)
  let list = all.filter((l) => kind == null || l.kind === kind)
  if (sort === 'popular') list = list.slice().sort((a, b) => (b.sales ?? 0) - (a.sales ?? 0))
  else if (sort === 'price') list = list.slice().sort((a, b) => a.access.priceSats - b.access.priceSats)
  else list = list.slice().sort((a, b) => time(b) - time(a))
  const counts = new Map<ContentKind, number>()
  for (const l of all) counts.set(l.kind, (counts.get(l.kind) ?? 0) + 1)
  const link = (over: Record<string, string | undefined>): string => {
    const p = new URLSearchParams()
    const merged: Record<string, string | undefined> = { tab, kind, sort, ...over }
    for (const [k, v] of Object.entries(merged)) if (v != null && v !== '' && !(k === 'tab' && v === 'listings') && !(k === 'sort' && v === 'newest')) p.set(k, v)
    const s = p.toString()
    return `/creator/${key}${s !== '' ? `?${s}` : ''}`
  }

  return (
    <div className="container" style={{ maxWidth: 1280, display: 'flex', flexDirection: 'column', gap: 24 }}>
      <nav aria-label="Breadcrumb" className="muted" style={{ fontSize: 13, display: 'flex', gap: 8 }}>
        <Link href="/" style={{ color: 'inherit' }}>Discover</Link><span>/</span><span style={{ color: 'var(--text-2)' }}>{name}</span>
      </nav>

      <section aria-labelledby="creator-name" className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="creator-banner" style={{ background: toneFor(key), backgroundImage: 'radial-gradient(#ffffff14 1px, transparent 1px)', backgroundSize: '18px 18px' }} />
        <div className="creator-head">
          <span className="avatar creator-avatar" style={{ background: accentFor(key) }}>{(handle ?? key.slice(2)).charAt(0).toUpperCase()}</span>
          <div style={{ flex: '1 1 300px', display: 'flex', flexDirection: 'column', gap: 6 }}>
            <h1 id="creator-name" className="creator-name">{name}{profile?.verified === true && <> <VerifiedBadge size={22} /></>}</h1>
            <span className="muted" style={{ fontSize: 14 }}>{subline}</span>
          </div>
          <CreatorFollow creatorKey={key} />
        </div>
      </section>
      {profile?.suspended === true && <div className="notice" role="status">This account is suspended by BSV Zone moderators. Its listings are hidden.</div>}

      <div role="tablist" aria-label="Creator sections" style={{ display: 'flex', gap: 4, borderBottom: '1px solid var(--border)' }}>
        {TABS.map((t) => (
          <Link key={t} role="tab" aria-selected={tab === t} href={link({ tab: t })} className={tab === t ? 'tab-link on' : 'tab-link'}>
            {t === 'listings' ? `Listings · ${all.length}` : t === 'presales' ? `Pre-sales · ${presales.length}` : 'About'}
          </Link>
        ))}
      </div>

      {/^0[23]/.test(key) && <MembershipButton creatorKey={key} name={name} />}
      {tab === 'listings' && series.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
          <span className="muted" style={{ fontSize: 13, fontWeight: 600 }}>Series</span>
          {series.map((x) => <Link key={x.id} href={`/series/${x.id}`} className="btn" style={{ minHeight: 40 }}>{x.title} · {x.count}</Link>)}
        </div>
      )}
      {tab === 'listings' && (
        <>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
            <Link href={link({ kind: undefined })} className={kind == null ? 'quick on' : 'quick'} aria-current={kind == null ? 'true' : undefined} style={{ display: 'inline-flex', alignItems: 'center', textDecoration: 'none' }}>All · {all.length}</Link>
            {[...counts.entries()].map(([k, n]) => (
              <Link key={k} href={link({ kind: k })} className={kind === k ? 'quick on' : 'quick'} aria-current={kind === k ? 'true' : undefined} style={{ display: 'inline-flex', alignItems: 'center', textDecoration: 'none' }}>{KIND_LABELS[k]} · {n}</Link>
            ))}
            <span style={{ marginLeft: 'auto', display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {(Object.keys(SORTS) as Array<keyof typeof SORTS>).map((s) => <Link key={s} href={link({ sort: s })} className={sort === s ? 'quick on' : 'quick'} style={{ display: 'inline-flex', alignItems: 'center', textDecoration: 'none' }}>{SORTS[s]}</Link>)}
            </span>
          </div>
          {list.length === 0 && <div className="panel muted">Nothing published here yet.</div>}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 260px), 1fr))', gap: 18 }}>
            {list.map((l) => (
              <Link key={l.id} href={hrefFor(l)} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10, color: 'var(--text)', textDecoration: 'none' }}>
                <div className="thumb" style={{ borderRadius: 12, background: toneFor(l.id), aspectRatio: l.kind === 'ebook' ? '3 / 4' : '16 / 9' }}><CoverImage listing={l} className="ic-cover-img" /></div>
                <strong style={{ lineHeight: 1.3 }}>{l.meta.title}</strong>
                <span style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 13 }}>
                  <span className="muted">{KIND_LABELS[l.kind]} · {ACCESS_LABELS[l.access.model]}</span>
                  <Price sats={l.access.priceSats} showFiat={false} />
                </span>
              </Link>
            ))}
          </div>
        </>
      )}

      {tab === 'presales' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 340px), 1fr))', gap: 18 }}>
          {presales.length === 0 && <div className="panel muted">No pre-sales from this creator.</div>}
          {presales.map((p) => (
            <Link key={p.id} href={`/presales/${p.id}`} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12, color: 'var(--text)', textDecoration: 'none' }}>
              <strong style={{ fontSize: 17 }}>{p.title}</strong>
              <span className="muted" style={{ fontSize: 13 }}>Pledge from <Price sats={p.priceSats} showFiat={false} /></span>
              <PresaleProgress p={p} />
            </Link>
          ))}
        </div>
      )}

      {tab === 'about' && (
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10, maxWidth: 720, fontSize: 14 }}>
          <strong>On chain</strong>
          <span className="muted">Identity key</span>
          <span className="mono" style={{ fontSize: 12, wordBreak: 'break-all' }}>{key}</span>
          {profile?.termsAcceptedAt != null && <span className="muted">Signed the BSV Zone Terms on {new Date(profile.termsAcceptedAt).toLocaleDateString()}</span>}
          <Link href="/verify">Verify a file from this creator</Link>
        </div>
      )}
    </div>
  )
}
