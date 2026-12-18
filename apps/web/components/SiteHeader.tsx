'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import { useMedia } from '@/lib/use-media'
import { CurrencySelect } from '@/lib/rates'
import { useWallet } from '@/lib/wallet'
import { AccountMenu } from './AccountMenu'
import { BrandLockup, Icon, Logo } from './Icon'
import { MenuButton } from './MobileNav'
import { SearchBox } from './SearchBox'
import { SITE } from '@/lib/brand'

/**
 * Site header (audit phase 1). Desktop: logo, search field, currency,
 * Publish, wallet. Below 1024 px: one 60 px row with menu, logo, a search
 * button that opens the full-screen search, Publish (tablets) and the wallet;
 * currency moves to the account menu and the drawer. Below 1024 px it slides
 * away while scrolling down and comes back on scroll up. Phones (design:
 * Phone app) keep it in place instead, iOS style: once the page's large
 * title scrolls out of view, its name fades into the middle of the header.
 * Pages mark that title with data-page-title (else their first h1 is used).
 */
export function SiteHeader () {
  const { status, identityKey } = useWallet()
  const [hidden, setHidden] = useState(false)
  const phone = useMedia('(max-width: 639px)')
  const path = usePathname()
  const [title, setTitle] = useState<string>()
  const [compact, setCompact] = useState(false)

  useEffect(() => {
    // A new page starts with the full header and no title until its heading is found.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCompact(false)
    setTitle(undefined)
    let obs: IntersectionObserver | undefined
    let tries = 0
    // The page may still be streaming in: look for its title for up to 3 s.
    const find = window.setInterval(() => {
      const el = document.querySelector<HTMLElement>('#content [data-page-title], #content h1')
      if (el == null && ++tries < 30) return
      window.clearInterval(find)
      if (el == null) return
      setTitle((el.dataset.pageTitle ?? el.textContent ?? '').trim())
      obs = new IntersectionObserver(([e]) => setCompact(!e.isIntersecting && e.boundingClientRect.top < 0), { rootMargin: '-64px 0px 0px 0px' })
      obs.observe(el)
    }, 100)
    return () => { window.clearInterval(find); obs?.disconnect() }
  }, [path])

  useEffect(() => {
    let last = window.scrollY
    let ticking = false
    const onScroll = (): void => {
      if (ticking) return
      ticking = true
      requestAnimationFrame(() => {
        const y = window.scrollY
        if (Math.abs(y - last) > 8) { setHidden(!window.matchMedia('(max-width: 639px)').matches && y > last && y > 120); last = y }
        ticking = false
      })
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  return (
    <header className={hidden ? 'header header-hidden' : 'header'} data-compact={phone && compact && title != null && title !== ''}>
      {phone && title != null && <span className="header-title" aria-hidden={!compact}>{title}</span>}
      <MenuButton />
      <Link prefetch={false} href="/" className="brand" aria-label={`${SITE} home`}>
        <BrandLockup height={32} />
        <span className="brand-compact"><Logo size={36} /></span>
      </Link>
      <div className="lg-only header-search"><SearchBox /></div>
      <div className="header-actions">
        <button type="button" className="icon-btn icon-btn-lg lt-lg-only" aria-label="Search" onClick={() => window.dispatchEvent(new Event('bsvzone:palette'))}>
          <Icon name="search" size={22} />
        </button>
        <span className="lg-only"><CurrencySelect /></span>
        <Link prefetch={false} href="/publish" className="btn sm-up"><Icon name="upload" size={18} />Publish</Link>
        {status === 'connected' && identityKey != null
          ? <AccountMenu />
          : (
            <Link prefetch={false} href="/connect" className="btn btn-gold">
              <Icon name="wallet" size={18} strokeWidth={2.2} /><span className="sm-up-inline">Connect wallet</span><span className="sm-down-inline">Connect</span>
            </Link>
            )}
      </div>
    </header>
  )
}
