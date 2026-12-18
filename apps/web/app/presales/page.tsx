import Link from 'next/link'
import { cookies } from 'next/headers'
import type { ContentKind, PresaleView } from '@bsvzone/shared'
import { KIND_LABELS } from '@bsvzone/shared'
import { PresaleProgress } from '@/components/PresaleProgress'
import { FOLLOWING_COOKIE } from '@/lib/following-cookie'
import { accentFor, toneFor } from '@/lib/format'
import { loadPresales } from '@/lib/presales-server'
import { Price } from '@/lib/rates'
import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'Pre-sales', description: 'Back files before they are made. Pledges are held on Bitcoin SV and refunded if a pre-sale misses its goal.', alternates: { canonical: '/presales' } }

type Show = 'all' | 'ending' | 'funded' | 'new' | 'following'
type Sort = 'ending' | 'funded' | 'newest' | 'backers'
const SHOW: Array<[Show, string]> = [['all', 'All'], ['ending', 'Ending soon'], ['funded', 'Nearly funded'], ['new', 'New'], ['following', 'Following']]
const SORT: Array<[Sort, string]> = [['ending', 'Ending soon'], ['funded', 'Nearly funded'], ['newest', 'Newest'], ['backers', 'Most backers']]
const DAY = 86_400

const STEPS = [
  ['Locked, not sent', 'Your pledge sits in an output that needs both your key and BSV Zone’s to move.'],
  ['Released on delivery', 'The creator team is paid only when the finished work is published before the deadline.'],
  ['Refund you already hold', 'You keep a signed refund that pays you back after the deadline, without asking anyone.']
]

/** Pre-sales (spec §13.7, design: Pre-sales): back work before it is finished. */
export default async function PresalesPage ({ searchParams }: { searchParams: Promise<{ creator?: string, show?: string, sort?: string, kind?: string }> }) {
  const sp = await searchParams
  const all = await loadPresales(sp.creator)
  const show = (SHOW.find(([v]) => v === sp.show)?.[0] ?? 'all')
  const sort = (SORT.find(([v]) => v === sp.sort)?.[0] ?? 'ending')
  const kind = (['video', 'audio', 'ebook', 'file'] as ContentKind[]).find((k) => k === sp.kind)
  const following = new Set(((await cookies()).get(FOLLOWING_COOKIE)?.value ?? '').split('.').filter(Boolean))
  // Rendered on the server for each request, so the clock is read once here.
  // eslint-disable-next-line react-hooks/purity
  const now = Math.floor(Date.now() / 1000)
  const ratio = (p: PresaleView): number => p.pledgedSats / Math.max(1, p.goalSats)
  const age = (p: PresaleView): number => now - Math.floor(Date.parse(p.createdAt) / 1000)

  let list = all.filter((p) => (kind == null || p.kind === kind) && (
    show === 'all' ||
    (show === 'ending' && p.status === 'open' && p.deadline - now <= 7 * DAY) ||
    (show === 'funded' && ratio(p) >= 0.75) ||
    (show === 'new' && age(p) <= 7 * DAY) ||
    (show === 'following' && following.has(p.creatorKey))))
  if (sort === 'ending') list = list.slice().sort((a, b) => a.deadline - b.deadline)
  if (sort === 'funded') list = list.slice().sort((a, b) => ratio(b) - ratio(a))
  if (sort === 'newest') list = list.slice().sort((a, b) => age(a) - age(b))
  if (sort === 'backers') list = list.slice().sort((a, b) => b.backers - a.backers)

  const link = (over: Record<string, string | undefined>): string => {
    const p = new URLSearchParams()
    const merged: Record<string, string | undefined> = { creator: sp.creator, show, sort, kind, ...over }
    for (const [k, v] of Object.entries(merged)) if (v != null && !(k === 'show' && v === 'all') && !(k === 'sort' && v === 'ending')) p.set(k, v)
    const s = p.toString()
    return `/presales${s !== '' ? `?${s}` : ''}`
  }
  const mine = sp.creator != null

  return (
    <div className="container" style={{ maxWidth: 1320, display: 'flex', flexDirection: 'column', gap: 24 }}>
      <section aria-labelledby="ps-title" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: 16 }}>
        <div style={{ flex: '1 1 560px', display: 'flex', flexDirection: 'column', gap: 10 }}>
          <span className="pill pill-gold" style={{ alignSelf: 'flex-start' }}>Pledges held on BSV</span>
          <h1 id="ps-title" style={{ fontSize: 40, letterSpacing: '-0.02em' }}>{mine ? 'Pre-sales by this creator' : 'Pre-sales'}</h1>
          <p className="muted" style={{ margin: 0, maxWidth: 680, lineHeight: 1.6 }}>
            Back a film, album, ebook or app before it’s finished. Your pledge stays locked on chain: the creator gets it only if they publish before the deadline and the goal is met. Otherwise you take it back. Every backer gets a licence to the finished work.
          </p>
        </div>
        <Link href="/presales/new" className="btn btn-gold btn-lg">Start a pre-sale</Link>
      </section>

      <section aria-label="How pledges are protected" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 14 }}>
        {STEPS.map(([t, b], i) => (
          <div key={t} className="card" style={{ display: 'flex', gap: 14 }}>
            <span className="step-num">{i + 1}</span>
            <span style={{ display: 'flex', flexDirection: 'column', gap: 4 }}><strong>{t}</strong><span className="muted" style={{ fontSize: 13, lineHeight: 1.5 }}>{b}</span></span>
          </div>
        ))}
      </section>

      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
        <div role="group" aria-label="Show" style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {SHOW.filter(([v]) => v !== 'following' || following.size > 0).map(([v, label]) => (
            <Link key={v} href={link({ show: v })} className={show === v ? 'quick on' : 'quick'} aria-current={show === v ? 'true' : undefined} style={{ display: 'inline-flex', alignItems: 'center', textDecoration: 'none' }}>{label}</Link>
          ))}
        </div>
        <span style={{ marginLeft: 'auto', display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          <Link href={link({ kind: undefined })} className={kind == null ? 'quick on' : 'quick'} style={{ display: 'inline-flex', alignItems: 'center', textDecoration: 'none' }}>All types</Link>
          {(Object.keys(KIND_LABELS) as ContentKind[]).map((k) => (
            <Link key={k} href={link({ kind: k })} className={kind === k ? 'quick on' : 'quick'} style={{ display: 'inline-flex', alignItems: 'center', textDecoration: 'none' }}>{KIND_LABELS[k]}</Link>
          ))}
        </span>
      </div>
      <nav aria-label="Sort" style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', fontSize: 13 }}>
        <span className="muted">Sort:</span>
        {SORT.map(([v, label]) => <Link key={v} href={link({ sort: v })} aria-current={sort === v ? 'true' : undefined} className={sort === v ? 'sort-link on' : 'sort-link'}>{label}</Link>)}
      </nav>

      {all.length === 0 && <div className="panel muted">No pre-sales running yet. <Link href="/presales/new">Start the first one</Link>.</div>}
      {all.length > 0 && list.length === 0 && <div className="panel muted">No pre-sales match. <Link href={link({ show: 'all', kind: undefined })}>Show all</Link></div>}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 340px), 1fr))', gap: 20 }}>
        {list.map((p) => {
          const handle = p.creatorHandle ?? p.creatorKey.slice(0, 8)
          const funded = p.pledgedSats >= p.goalSats
          const endingSoon = p.status === 'open' && p.deadline - now <= 3 * DAY
          return (
            <Link key={p.id} href={`/presales/${p.id}`} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12, color: 'var(--text)', textDecoration: 'none' }}>
              <div className="thumb" style={{ position: 'relative', borderRadius: 12, background: toneFor(p.id), aspectRatio: '16 / 8' }}>
                <span className="thumb-badge" style={{ left: 8, top: 8, right: 'auto', bottom: 'auto' }}>{KIND_LABELS[p.kind]}{p.category != null ? ` · ${p.category}` : ''}</span>
                {(funded || endingSoon) && p.status === 'open' && <span className="thumb-badge badge-hot" style={{ right: 8, top: 8, left: 'auto', bottom: 'auto' }}>{funded ? 'Goal reached' : 'Ending soon'}</span>}
              </div>
              <strong style={{ fontSize: 17, lineHeight: 1.3 }}>{p.title}</strong>
              <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                <span className="avatar" style={{ width: 24, height: 24, fontSize: 12, background: accentFor(handle) }}>{handle.charAt(0).toUpperCase()}</span>
                @{handle}
                <span className="muted" style={{ marginLeft: 'auto' }}>from <Price sats={p.priceSats} showFiat={false} /></span>
              </span>
              <PresaleProgress p={p} />
            </Link>
          )
        })}
      </div>
    </div>
  )
}
