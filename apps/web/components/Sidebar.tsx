'use client'

import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import { useState } from 'react'
import { useBrowserValue, useStoredString, writeStored } from '@/lib/stored'
import { CATEGORIES, shortKey } from '@bsvzone/shared'
import { env } from '@/lib/env'
import { useFollowing } from '@/lib/following'
import { BROWSE, categoryHref, useBlockHeight, useIsCreator } from '@/lib/nav'
import { sectionByKind } from '@/lib/sections'
import { useWallet } from '@/lib/wallet'
import { Icon } from './Icon'

const RAIL_KEY = 'bsvzone.sidebar.rail'

const LIBRARY = [
  { href: '/vault?folder=purchases', label: 'Purchases' },
  { href: '/vault?folder=licences', label: 'Licences' },
  { href: '/vault?folder=pledges', label: 'Pledges' },
  { href: '/vault?folder=shared', label: 'Shared with me' },
  { href: '/library', label: 'Offline' }
]

const createLinks = (me: string): Array<{ href: string, label: string, icon: string }> => [
  { href: '/publish', label: 'Publish', icon: 'upload' },
  { href: '/vault?folder=earnings', label: 'Earnings', icon: 'coin' },
  { href: `/presales?creator=${me}`, label: 'My pre-sales', icon: 'spark' },
  { href: '/studio', label: 'Studio', icon: 'chart' }
]

/**
 * Main navigation (design: Discover, Navigation). Grouped by what people are
 * doing: Browse, Following, Library, Create. Categories expand in place; the
 * whole sidebar collapses to an icon rail, remembered per browser. On phones
 * the bottom tabs and the menu drawer take over (MobileNav).
 */
export function Sidebar () {
  const path = usePathname()
  const params = useSearchParams()
  const { identityKey, status } = useWallet()
  const signedIn = status === 'connected' && identityKey != null
  const following = useFollowing(identityKey)
  const isCreator = useIsCreator(identityKey)
  const height = useBlockHeight()
  const kind = params.get('kind')
  const [open, setOpen] = useState<string | null>(path === '/search' ? kind : null)
  // Remembered choice; with none, start as a rail on narrow desktops (1024–1279 px)
  // so pages with their own side panel (search filters, Up next) keep room.
  const savedRail = useStoredString(RAIL_KEY)
  const narrow = useBrowserValue(() => window.innerWidth < 1280, false)
  const rail = savedRail != null ? savedRail === '1' : narrow
  const toggleRail = (): void => { writeStored(RAIL_KEY, rail ? '0' : '1') }
  const here = (href: string): boolean => {
    const [p, q] = href.split('?')
    if (p !== path) return false
    if (q == null) return true
    return [...new URLSearchParams(q).entries()].every(([k, v]) => params.get(k) === v)
  }
  const current = (href: string): 'page' | undefined => here(href) ? 'page' : undefined

  if (rail) {
    return (
      <nav aria-label="Main" className="sidebar sidebar-rail">
        <button type="button" className="icon-btn" onClick={toggleRail} aria-label="Expand sidebar"><Icon name="panel" size={18} /></button>
        <Link prefetch={false} href="/" className="rail-link" aria-current={current('/')}><Icon name="home" color={here('/') ? 'var(--text)' : 'currentColor'} />Home</Link>
        {BROWSE.map((b) => (
          <Link prefetch={false} key={b.kind} href={categoryHref(b.kind)} className="rail-link" aria-current={current(categoryHref(b.kind))}><Icon name={b.icon} color={sectionByKind(b.kind).color} />{b.label.split(' ')[0]}</Link>
        ))}
        <Link prefetch={false} href="/presales" className="rail-link" aria-current={current('/presales')}><Icon name="spark" />Pre-sales</Link>
        <span className="rail-sep" aria-hidden="true" />
        <Link prefetch={false} href="/vault?folder=purchases" className="rail-link"><Icon name="lock" />Library</Link>
        <Link prefetch={false} href="/publish" className="rail-link"><Icon name="upload" />Create</Link>
      </nav>
    )
  }

  return (
    <nav aria-label="Main" className="sidebar">
      <div className="nav-head">
        <span className="nav-label" style={{ margin: 0 }}>BROWSE</span>
        <button type="button" className="icon-btn" onClick={toggleRail} aria-label="Collapse sidebar"><Icon name="panel" size={16} /></button>
      </div>
      <Link prefetch={false} href="/" className="nav-link" aria-current={current('/')}>
        <Icon name="home" color={here('/') ? 'var(--text)' : 'currentColor'} />Discover
      </Link>
      {BROWSE.map((b) => {
        const expanded = open === b.kind
        return (
          <div key={b.kind}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
              <Link prefetch={false} href={categoryHref(b.kind)} className="nav-link" style={{ flex: 1 }} aria-current={current(categoryHref(b.kind))}>
                <Icon name={b.icon} color={sectionByKind(b.kind).color} />{b.label}
              </Link>
              <button type="button" className="icon-btn" aria-expanded={expanded} aria-label={`${expanded ? 'Hide' : 'Show'} ${b.label} categories`}
                onClick={() => setOpen(expanded ? null : b.kind)} style={{ transform: expanded ? 'rotate(90deg)' : undefined }}>
                <Icon name="chevron" size={14} strokeWidth={2.4} />
              </button>
            </div>
            {expanded && CATEGORIES[b.kind].map((c) => (
              <Link prefetch={false} key={c} href={categoryHref(b.kind, c)} className="nav-sub" aria-current={current(categoryHref(b.kind, c))}>{c}</Link>
            ))}
          </div>
        )
      })}
      <Link prefetch={false} href="/presales" className="nav-link" aria-current={current('/presales')}><Icon name="spark" />Pre-sales</Link>

      {signedIn
        ? (
          <>
            {following.length > 0 && (
              <>
                <div className="nav-label">FOLLOWING</div>
                {following.slice(0, 8).map((f) => (
                  <Link prefetch={false} key={f.key} href={`/creator/${f.key}`} className="nav-link" aria-current={path === `/creator/${f.key}` ? 'page' : undefined}>
                    <span className="avatar" style={{ width: 26, height: 26, fontSize: 12 }}>{f.key.slice(2, 3).toUpperCase()}</span>
                    <span className="mono" style={{ fontSize: 13 }}>{shortKey(f.key, 6, 4)}</span>
                  </Link>
                ))}
              </>
            )}

            <div className="nav-label">LIBRARY</div>
            <Link prefetch={false} href="/vault?folder=purchases" className="nav-link"><Icon name="lock" />Library</Link>
            {LIBRARY.map((l) => <Link prefetch={false} key={l.href} href={l.href} className="nav-sub" aria-current={current(l.href)}>{l.label}</Link>)}

            <div className="nav-label">CREATE</div>
            {isCreator
              ? createLinks(identityKey).map((l) => <Link prefetch={false} key={l.href} href={l.href} className="nav-link" aria-current={current(l.href)}><Icon name={l.icon} />{l.label}</Link>)
              : <Link prefetch={false} href="/publish" className="nav-link"><Icon name="upload" />Start creating</Link>}
          </>
          )
        : (
          <div className="status-card" style={{ marginTop: 18, gap: 10 }}>
            <strong style={{ color: 'var(--text)' }}>Your library lives in your wallet</strong>
            <span style={{ lineHeight: 1.5 }}>Connect to see purchases, licences, pledges and creators you follow.</span>
            <Link prefetch={false} href="/connect" className="btn btn-gold">Connect wallet</Link>
          </div>
          )}

      <div className="status-card" style={{ marginTop: 22 }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--text-2)' }}>
          <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#34D399' }} />
          BSV {env.network === 'mainnet' ? 'mainnet' : 'testnet'}
          {height != null && <span className="mono">· block {height.toLocaleString('en-US')}</span>}
        </span>
        <span style={{ lineHeight: 1.5 }}>Files are written to Bitcoin SV and indexed by the BSV Zone overlay.</span>
      </div>
      <span className="legal-links"><Link prefetch={false} href="/terms">Terms</Link> · <Link prefetch={false} href="/privacy">Privacy</Link> · <Link prefetch={false} href="/child-safety">Child safety</Link> · <Link prefetch={false} href="/legal">Legal</Link> · <Link prefetch={false} href="/support">Support</Link></span>
    </nav>
  )
}
