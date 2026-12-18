import Link from 'next/link'
import { notFound } from 'next/navigation'
import type { PresaleView } from '@bsvzone/shared'
import { KIND_LABELS, PRESALE_FEE_RESERVE_SATS, shortKey } from '@bsvzone/shared'
import { PresaleActions } from '@/components/PresaleActions'
import { PresaleProgress } from '@/components/PresaleProgress'
import { env } from '@/lib/env'
import { accentFor, toneFor } from '@/lib/format'
import { Price } from '@/lib/rates'
import type { Metadata } from 'next'
import { privatePage } from '@/lib/site'
import { SITE } from '@/lib/brand'


async function load (id: string): Promise<PresaleView | undefined> {
  try {
    const res = await fetch(`${env.apiUrl}/presales/${encodeURIComponent(id)}`, { cache: 'no-store', signal: AbortSignal.timeout(2000) })
    return res.ok ? ((await res.json()) as PresaleView) : undefined
  } catch {
    return undefined
  }
}

export async function generateMetadata ({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params
  const p = await load(id)
  if (p == null) return privatePage('Pre-sale')
  const description = p.description.replace(/\s+/g, ' ').trim().slice(0, 157) + (p.description.length > 157 ? '…' : '')
  const path = `/presales/${encodeURIComponent(p.id)}`
  return { title: `${p.title} (pre-sale)`, description, alternates: { canonical: path }, openGraph: { type: 'website', url: path, title: p.title, description }, twitter: { card: 'summary_large_image', title: p.title, description } }
}

export default async function PresalePage ({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const p = await load(id)
  if (p == null) notFound()
  const handle = p.creatorHandle ?? p.creatorKey.slice(0, 8)
  const deadline = new Date(p.deadline * 1000).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })
  const funded = p.pledgedSats >= p.goalSats
  const released = p.status === 'released'
  const STATUS: Record<PresaleView['status'], [string, string]> = { open: [funded ? 'Goal reached' : 'Open', funded ? 'status-ok' : 'status-open'], releasing: ['Releasing', 'status-open'], released: ['Released', 'status-ok'], cancelled: ['Cancelled', 'status-bad'], expired: ['Ended', 'status-bad'] }
  const timeline = [
    { title: 'Launched', when: new Date(p.createdAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }), body: 'Pledges open.', on: true },
    { title: 'Goal', when: funded ? 'Reached' : 'Not yet', body: `Release needs the goal pledged.`, on: funded },
    { title: 'Published', when: released ? 'Done' : 'Waiting', body: `The finished work goes on ${SITE} as Buy to own.`, on: released },
    { title: 'Deadline', when: deadline, body: 'After this, backers can reclaim if nothing was released.', on: p.status === 'expired' }
  ]
  return (
    <div className="container" style={{ maxWidth: 1320, display: 'flex', flexDirection: 'column', gap: 16 }}>
      <nav aria-label="Breadcrumb" className="muted" style={{ fontSize: 13, display: 'flex', gap: 8 }}>
        <Link href="/presales" style={{ color: 'inherit' }}>← Pre-sales</Link><span>/</span><span style={{ color: 'var(--text-2)' }}>{p.title}</span>
      </nav>
      <div className="ps-layout">
        <div className="ps-media">
          <div className="thumb" style={{ position: 'relative', borderRadius: 18, background: toneFor(p.id), aspectRatio: '16 / 7' }}>
            <span className="thumb-badge" style={{ left: 12, top: 12, right: 'auto', bottom: 'auto' }}>Pre-sale · {KIND_LABELS[p.kind]}{p.category != null ? ` · ${p.category}` : ''}</span>
          </div>
          <h1 style={{ fontSize: 34, lineHeight: 1.12 }}>{p.title}</h1>
          <Link href={`/creator/${p.creatorKey}`} style={{ display: 'flex', alignItems: 'center', gap: 10, color: 'var(--text)', alignSelf: 'flex-start', textDecoration: 'none' }}>
            <span className="avatar" style={{ width: 38, height: 38, fontSize: 15, background: accentFor(handle) }}>{handle.charAt(0).toUpperCase()}</span>
            <span style={{ display: 'flex', flexDirection: 'column' }}><strong>@{handle}</strong><span className="muted mono" style={{ fontSize: 12 }}>{shortKey(p.creatorKey, 6, 4)} · team split: {p.payees.length} {p.payees.length === 1 ? 'person' : 'people'}</span></span>
          </Link>
          <p style={{ margin: 0, lineHeight: 1.75, color: 'var(--text-2)', whiteSpace: 'pre-wrap' }}>{p.description === '' ? 'No description yet.' : p.description}</p>
        </div>
        <div className="ps-body">
          <section aria-labelledby="how" className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <h2 id="how" style={{ fontSize: 20 }}>How your pledge is protected</h2>
            <ol style={{ margin: 0, paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 10, fontSize: 14, lineHeight: 1.6, color: 'var(--text-2)' }}>
              <li>Your pledge is locked on BSV in an output that needs both your key and BSV Zone’s key to spend.</li>
              <li>When you pledge, you sign two payments in advance: one to the creator team, and one back to you that only becomes valid at the deadline ({deadline}).</li>
              <li>BSV Zone adds its signature to the creator’s payment only if the work is published before the deadline and the goal is met.</li>
              <li>You keep the signed refund (in this browser, and as a file you can download), so you can reclaim without asking anyone.</li>
            </ol>
            <span className="muted" style={{ fontSize: 13 }}>A {PRESALE_FEE_RESERVE_SATS}-sat reserve on top of your pledge pays the network fee for whichever payment happens.</span>
          </section>

          <section aria-labelledby="timeline" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <h2 id="timeline" style={{ fontSize: 20 }}>Timeline</h2>
            <div className="timeline">
              {timeline.map((t) => (
                <div key={t.title} className={t.on ? 'timeline-step on' : 'timeline-step'}>
                  <span className="when">{t.when}</span>
                  <strong style={{ fontSize: 14 }}>{t.title}</strong>
                  <span className="muted" style={{ fontSize: 13, lineHeight: 1.5 }}>{t.body}</span>
                </div>
              ))}
            </div>
          </section>
        </div>
        <aside className="ps-aside">
          <div className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 }}>
              <span style={{ fontSize: 14 }}>Pledge from <Price sats={p.priceSats} showFiat={false} /></span>
              <span className={`status-badge ${STATUS[p.status][1]}`}>{STATUS[p.status][0]}</span>
            </div>
            <PresaleProgress p={p} />
            {released && p.listingId != null && <Link href={`/watch/${encodeURIComponent(p.listingId)}`} className="btn btn-gold">Open the finished work</Link>}
            <PresaleActions presale={p} />
          </div>
          <span className="hint" style={{ padding: '0 4px' }}>Pledges close one hour before the deadline. The deadline can’t be moved.</span>
        </aside>
      </div>
    </div>
  )
}
