'use client'

import { useEffect, useRef, useState } from 'react'
import { Icon, Logo } from './Icon'
import { SITE } from '@/lib/brand'

interface BIPEvent extends Event { prompt: () => Promise<void>, userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }
const DISMISS_KEY = 'bsvzone.installDismissedAt'
const QUIET_DAYS = 30

/**
 * Invite people to install BSV Zone on their home screen (design: Phone app),
 * at a moment it's worth it: after they save something or buy something
 * (the "bsvzone:engaged" event), or when they ask (the "bsvzone:install" event).
 * Chrome and Android install in one tap; iPhone gets the two Safari steps.
 */
export function InstallPrompt () {
  const deferred = useRef<BIPEvent | null>(null)
  const [show, setShow] = useState<'prompt' | 'ios' | null>(null)

  useEffect(() => {
    const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
    if (standalone) return
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) && !/crios|fxios/i.test(navigator.userAgent)
    const quiet = (): boolean => {
      try { return Date.now() - Number(localStorage.getItem(DISMISS_KEY) ?? 0) < QUIET_DAYS * 86_400_000 } catch { return false }
    }
    const onBip = (e: Event): void => { e.preventDefault(); deferred.current = e as BIPEvent }
    const offer = (force: boolean): void => {
      if (!force && quiet()) return
      if (deferred.current != null) setShow('prompt'); else if (ios) setShow('ios')
    }
    const onEngaged = (): void => offer(false)
    const onAsk = (): void => offer(true)
    window.addEventListener('beforeinstallprompt', onBip)
    window.addEventListener('bsvzone:engaged', onEngaged)
    window.addEventListener('bsvzone:install', onAsk)
    const installed = (): void => setShow(null)
    window.addEventListener('appinstalled', installed)
    return () => {
      window.removeEventListener('beforeinstallprompt', onBip)
      window.removeEventListener('bsvzone:engaged', onEngaged)
      window.removeEventListener('bsvzone:install', onAsk)
      window.removeEventListener('appinstalled', installed)
    }
  }, [])

  const dismiss = (): void => { setShow(null); try { localStorage.setItem(DISMISS_KEY, String(Date.now())) } catch { /* ignore */ } }
  const install = async (): Promise<void> => {
    const e = deferred.current
    if (e == null) return
    await e.prompt()
    const choice = await e.userChoice
    deferred.current = null
    if (choice.outcome === 'dismissed') dismiss(); else setShow(null)
  }

  if (show == null) return null
  return (
    <div role="dialog" aria-label={`Install ${SITE}`} className="install-card">
      <span className="install-logo"><Logo size={28} /></span>
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
        <strong style={{ fontSize: 15 }}>Get the {SITE} app</strong>
        {show === 'prompt'
          ? <span className="muted" style={{ fontSize: 13 }}>Full screen, keeps playing in the background, and your library opens offline.</span>
          : <span className="muted" style={{ fontSize: 13 }}>In Safari, tap <span style={{ display: 'inline-flex', verticalAlign: 'middle' }}><Icon name="share" size={15} /></span> Share, then <strong style={{ color: 'var(--text)' }}>Add to Home Screen</strong>.</span>}
        <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
          {show === 'prompt' && <button type="button" className="btn btn-gold" onClick={() => { void install() }}>Install</button>}
          <button type="button" className="btn" onClick={dismiss}>{show === 'prompt' ? 'Not now' : 'Got it'}</button>
        </div>
      </div>
    </div>
  )
}
