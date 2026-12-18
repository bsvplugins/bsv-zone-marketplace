'use client'

import Link from 'next/link'
import { useIsModerator } from '@/lib/moderators'
import { useEffect, useRef, useState } from 'react'
import { shortKey } from '@bsvzone/shared'
import { useHandle } from '@/lib/nav'
import { newMatchCounts } from '@/lib/saved-searches'
import { CurrencySelect } from '@/lib/rates'
import { useWallet } from '@/lib/wallet'
import { Icon } from './Icon'

/** Account menu under the header avatar (design: Discover, signed in). Rarer pages live here. */
export function AccountMenu () {
  const { identityKey, adapter, adapterName, disconnect } = useWallet()
  const handle = useHandle(identityKey)
  const [open, setOpen] = useState(false)
  const [fresh, setFresh] = useState(0)
  const box = useRef<HTMLDivElement>(null)
  const isMod = useIsModerator(identityKey)

  useEffect(() => {
    const load = (): void => { newMatchCounts().then((m) => setFresh([...m.values()].reduce((a, b) => a + b, 0))).catch(() => {}) }
    load()
    window.addEventListener('bsvzone:saved-searches', load)
    return () => window.removeEventListener('bsvzone:saved-searches', load)
  }, [])
  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent | KeyboardEvent): void => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !box.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', close)
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', close) }
  }, [open])

  if (identityKey == null) return null
  const name = handle != null ? `@${handle}` : shortKey(identityKey)
  const item = (href: string, label: string, extra?: React.ReactNode): React.ReactNode => (
    <Link prefetch={false} role="menuitem" href={href} className="menu-item" onClick={() => setOpen(false)}>{label}{extra}</Link>
  )

  return (
    <div ref={box} style={{ position: 'relative' }}>
      <button type="button" className="btn" style={{ paddingLeft: 6 }} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span className="avatar" style={{ background: 'var(--gold)', borderRadius: 9, width: 32, height: 32 }}>{(handle ?? identityKey.slice(2)).charAt(0).toUpperCase()}</span>
        <span className="hide-sm" style={{ fontWeight: 600 }}>{name}</span>
        {fresh > 0 && <span className="badge" aria-label={`${fresh} new matches for saved searches`}>{fresh}</span>}
        <Icon name="chevronDown" size={14} strokeWidth={2.4} />
      </button>
      {open && (
        <div role="menu" className="menu">
          <div className="menu-head">
            <strong>{name}</strong>
            <span className="mono muted" style={{ fontSize: 12 }}>{adapterName} · {shortKey(identityKey)}</span>
          </div>
          {adapter === 'builtin' && item('/wallet', 'Wallet')}
          {item(`/creator/${identityKey}`, 'Your creator page')}
          {item('/vault?folder=purchases', 'Library')}
          {item('/studio', 'Studio & earnings')}
          {item('/saved', 'Saved searches', fresh > 0 ? <span className="badge" style={{ marginLeft: 'auto' }}>{fresh} new</span> : undefined)}
          {item('/library', 'Offline library')}
          {item('/verify', 'Verify a file')}
          {item('/connect', 'Profile & Terms')}
          {isMod && item('/admin', 'Admin')}
          <div className="menu-item lt-lg-only" style={{ justifyContent: 'space-between', cursor: 'default' }}>Show prices in <CurrencySelect /></div>
          <button type="button" role="menuitem" className="menu-item danger" onClick={() => { setOpen(false); disconnect() }}>{adapter === 'builtin' ? 'Sign out' : 'Disconnect wallet'}</button>
        </div>
      )}
    </div>
  )
}
