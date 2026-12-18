'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useDialogFocus } from '@/lib/use-dialog-focus'
import { BROWSE, categoryHref, useIsCreator } from '@/lib/nav'
import { CurrencySelect } from '@/lib/rates'
import { useWallet } from '@/lib/wallet'
import { BrandLockup, Icon } from './Icon'
import { NotifyToggle } from './NotifyToggle'
import { useEarningsBadge } from '@/lib/use-earnings-badge'

/**
 * Phones (design: Navigation): five bottom tabs and a menu drawer replace the
 * sidebar. Create only shows once someone has published; until then the
 * fourth tab is Pre-sales.
 */
export function MobileNav () {
  const path = usePathname()
  const { identityKey } = useWallet()
  const isCreator = useIsCreator(identityKey)
  // Open only on the page it was opened from, so following a link closes it.
  const [openOn, setOpenOn] = useState<string>()
  const drawer = openOn != null && openOn === path
  const setDrawer = useCallback((on: boolean): void => { setOpenOn(on ? path : undefined) }, [path])
  const earnings = useEarningsBadge()
  const panel = useRef<HTMLElement>(null)
  useDialogFocus(drawer, panel)
  useEffect(() => {
    if (!drawer) return
    const onKey = (e: KeyboardEvent): void => { if (e.key === 'Escape') setDrawer(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [drawer, setDrawer])

  useEffect(() => {
    const open = (): void => setDrawer(true)
    window.addEventListener('bsvzone:open-drawer', open)
    return () => window.removeEventListener('bsvzone:open-drawer', open)
  }, [setDrawer])

  const tabs = [
    { href: '/', label: 'Home', icon: 'home', on: path === '/' },
    { href: '/search', label: 'Browse', icon: 'search', on: path === '/search' || /^\/(videos|music|ebooks|files)(\/|$)/.test(path) },
    { href: '/vault?folder=purchases', label: 'Library', icon: 'lock', on: path === '/vault' || path === '/library' },
    isCreator
      ? { href: '/publish', label: 'Create', icon: 'upload', on: path === '/publish' || path === '/studio' }
      : { href: '/presales', label: 'Pre-sales', icon: 'spark', on: path.startsWith('/presales') },
    { href: identityKey != null ? `/creator/${identityKey}` : '/connect', label: 'Account', icon: 'user', on: path === '/connect' || (identityKey != null && path === `/creator/${identityKey}`), badge: earnings }
  ]

  return (
    <>
      <nav aria-label="Tabs" className="tabbar">
        {tabs.map((t) => (
          <Link prefetch={false} key={t.label} href={t.href} className="tab" aria-current={t.on ? 'page' : undefined}
            onClick={(e) => { if (t.on && window.scrollY > 0) { e.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }) } }}>
            <span className="tab-pill"><Icon name={t.icon} size={22} />{'badge' in t && (t.badge ?? 0) > 0 && <span className="tab-badge" aria-label={`${t.badge} earnings to collect`}>{(t.badge ?? 0) > 9 ? '9+' : t.badge}</span>}</span>{t.label}
          </Link>
        ))}
      </nav>
      {drawer && (
        <div className="drawer-backdrop" onClick={(e) => { if (e.target === e.currentTarget) setDrawer(false) }}>
          <nav ref={panel} aria-label="Menu" className="drawer" role="dialog" aria-modal="true">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
              <BrandLockup height={28} />
              <button type="button" className="icon-btn" aria-label="Close menu" onClick={() => setDrawer(false)}><Icon name="close" size={16} /></button>
            </div>
            <div className="nav-label">BROWSE</div>
            {BROWSE.map((b) => <Link prefetch={false} key={b.kind} href={categoryHref(b.kind)} className="nav-link"><Icon name={b.icon} />{b.label}</Link>)}
            <Link prefetch={false} href="/presales" className="nav-link"><Icon name="spark" />Pre-sales</Link>
            <div className="nav-label">MORE</div>
            <Link prefetch={false} href="/saved" className="nav-link"><Icon name="bell" />Saved searches</Link>
            <Link prefetch={false} href="/library" className="nav-link"><Icon name="folder" />Offline library</Link>
            <Link prefetch={false} href="/verify" className="nav-link"><Icon name="check" />Verify a file</Link>
            <span className="legal-links"><Link prefetch={false} href="/terms">Terms</Link> · <Link prefetch={false} href="/privacy">Privacy</Link> · <Link prefetch={false} href="/child-safety">Child safety</Link> · <Link prefetch={false} href="/legal">Legal</Link> · <Link prefetch={false} href="/support">Support</Link></span>
            <button type="button" className="nav-link" onClick={() => { setDrawer(false); window.dispatchEvent(new Event('bsvzone:install')) }}><Icon name="plus" />Install the app</button>
            <NotifyToggle />
            <div className="nav-label">PRICES</div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 12px' }}><span className="muted">Show prices in</span><CurrencySelect /></div>
          </nav>
        </div>
      )}
    </>
  )
}

/** Hamburger shown in the header on phones. */
export function MenuButton () {
  return (
    <button type="button" className="icon-btn mobile-only" aria-label="Open menu" onClick={() => window.dispatchEvent(new Event('bsvzone:open-drawer'))}>
      <Icon name="menu" size={22} />
    </button>
  )
}
