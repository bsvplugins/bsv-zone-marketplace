'use client'

import { HeroEqualizer } from './HeroEqualizer'
import { HeroCodeRain } from './HeroCodeRain'
import Link from 'next/link'
import { useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { Price } from '@/lib/rates'
import { Icon } from './Icon'

export interface HeroCategory {
  slug: string
  short: string
  verb: string
  icon: string
  color: string
  deep: string
  ink: string
  count: number
  unit: string
  pitch: string
  href: string
  featured?: { title: string, href: string, priceSats: number, handle: string, tone: string, cover?: string, meta: string }
}

/**
 * Home hero (design: Home F). A pill tablist of the four categories; the
 * block below takes the chosen category's colour, word and featured item.
 */
export function HomeHero ({ categories }: { categories: HeroCategory[] }) {
  const [at, setAt] = useState(0)
  const tabs = useRef<Array<HTMLButtonElement | null>>([])
  const c = categories[at]

  const onKey = (e: KeyboardEvent<HTMLDivElement>): void => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    let next = at + step
    if (e.key === 'Home') next = 0
    if (e.key === 'End') next = categories.length - 1
    if (next === at && step === 0 && e.key !== 'Home' && e.key !== 'End') return
    e.preventDefault()
    next = (next + categories.length) % categories.length
    setAt(next)
    tabs.current[next]?.focus()
  }

  const style = { '--hc': c.color, '--hc-deep': c.deep, '--hc-ink': c.ink } as CSSProperties

  return (
    <section className="hf-hero-wrap" aria-label="Browse by category">
      <div role="tablist" aria-label="Categories" className="hf-tabs" onKeyDown={onKey}>
        {categories.map((t, i) => (
          <button key={t.slug} ref={(el) => { tabs.current[i] = el }} type="button" role="tab" id={`hf-tab-${t.slug}`} aria-controls="hf-panel"
            aria-selected={i === at} tabIndex={i === at ? 0 : -1} className="hf-tab" onClick={() => setAt(i)}>
            <span className="hf-dot" style={{ background: t.color }} aria-hidden="true" />{t.short}
          </button>
        ))}
      </div>

      <div role="tabpanel" id="hf-panel" aria-labelledby={`hf-tab-${c.slug}`} className="hf-hero" style={style}>
        {/* A picture of the medium fills the curved shape on the right: a TV test signal for videos, an equalizer for music. */}
        {c.slug === 'videos' && <span className="hf-signal" aria-hidden="true" />}
        {c.slug === 'music' && <span className="hf-signal hf-signal-music" aria-hidden="true"><HeroEqualizer /></span>}
        {c.slug === 'ebooks' && <span className="hf-signal hf-signal-ebooks" aria-hidden="true" />}
        {c.slug === 'files' && <span className="hf-signal hf-signal-files" aria-hidden="true"><HeroCodeRain /></span>}
        <div className="hf-hero-text">
          <span className="hf-count">{c.count.toLocaleString()} {c.unit} ON BITCOIN SV</span>
          <h1 className="hf-word" key={c.slug}>{c.verb.endsWith('.') ? <>{c.verb.slice(0, -1)}<span className="hf-full-stop">.</span></> : c.verb}</h1>
          <p className="hf-pitch">{c.pitch}</p>
          <div className="hf-actions">
            <Link href={c.href} className="hf-explore">Explore {c.short.toLowerCase()} <span aria-hidden="true">→</span></Link>
            <span className="hf-note"><Icon name="check" size={14} strokeWidth={2.6} />No account needed to browse</span>
          </div>
        </div>

        <div className="hf-float" aria-hidden={c.featured == null}>
          {c.featured != null && (
            <Link href={c.featured.href} className="hf-card hf-card-main" key={`f-${c.slug}`}>
              <span className="hf-card-art" style={{ background: c.featured.tone }}><Icon name={c.icon} size={34} color="#fff" />{c.featured.cover != null && <img src={c.featured.cover} alt="" decoding="async" onError={(e) => { e.currentTarget.hidden = true }} />}</span>
              <span className="hf-card-body">
                <span className="hf-card-kicker">FEATURED · {c.featured.meta}</span>
                <span className="hf-card-title">{c.featured.title}</span>
                <span className="hf-card-meta">@{c.featured.handle} · <Price sats={c.featured.priceSats} showFiat={false} /></span>
              </span>
            </Link>
          )}
          <span className="hf-card hf-badge hf-badge-a"><Icon name="coin" size={16} />Paid in one transaction</span>
          <span className="hf-card hf-badge hf-badge-b"><Icon name="check" size={16} strokeWidth={2.6} />Fingerprint on-chain</span>
        </div>
      </div>
    </section>
  )
}
