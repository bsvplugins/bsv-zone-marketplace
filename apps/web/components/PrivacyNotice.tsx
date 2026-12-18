'use client'

import Link from 'next/link'
import { useSyncExternalStore } from 'react'
import { SITE } from '@/lib/brand'

const KEY = 'bsvzone.privacyNoticeSeen'
const EVENT = 'bsvzone:privacy-notice'

const subscribe = (cb: () => void): (() => void) => {
  window.addEventListener(EVENT, cb)
  window.addEventListener('storage', cb)
  return () => { window.removeEventListener(EVENT, cb); window.removeEventListener('storage', cb) }
}
// Private browsing can block storage: then the notice simply shows again next visit.
const seen = (): boolean => { try { return localStorage.getItem(KEY) != null } catch { return false } }

/**
 * Privacy and cookie notice (GDPR / ePrivacy). BSV Zone sets no advertising,
 * analytics or third-party cookies, only storage the features need, so there
 * is nothing to accept or reject: this tells visitors that once and links to
 * the Privacy page. If tracking is ever added, this must become a real choice.
 */
export function PrivacyNotice () {
  const hidden = useSyncExternalStore(subscribe, seen, () => true)
  if (hidden) return null
  const dismiss = (): void => {
    try { localStorage.setItem(KEY, new Date().toISOString().slice(0, 10)) } catch { /* ignore */ }
    window.dispatchEvent(new Event(EVENT))
  }
  return (
    <aside role="region" aria-label="Privacy notice" className="privacy-notice">
      <span className="pn-mark" aria-hidden="true">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 3.2 5 6v5.4c0 4.3 2.9 8.1 7 9.4 4.1-1.3 7-5.1 7-9.4V6l-7-2.8Z" />
          <path d="m8.9 12.2 2.2 2.2 4.1-4.4" />
        </svg>
      </span>
      <div className="pn-body">
        <strong className="pn-title">No tracking here</strong>
        <p>{SITE} uses only the cookies and browser storage it needs to work.</p>
        <ul className="pn-list" aria-label={`What ${SITE} does not use`}>
          <li>No ads</li>
          <li>No analytics</li>
          <li>No third parties</li>
        </ul>
      </div>
      <div className="pn-actions">
        <button type="button" className="btn btn-light" onClick={dismiss}>Got it</button>
        <Link prefetch={false} href="/privacy" className="pn-link">Privacy policy</Link>
      </div>
    </aside>
  )
}
