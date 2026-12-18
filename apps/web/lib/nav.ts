'use client'

import { useEffect, useState } from 'react'
import type { ContentKind, Listing } from '@bsvzone/shared'
import { CATEGORIES } from '@bsvzone/shared'
import { apiGet } from './api'
import { env, wocNetwork } from './env'
import { sectionHref } from './sections'
import { useStoredString, writeStored } from './stored'

/** Browse sections, shared by the sidebar, the phone drawer and the command palette. */
export const BROWSE: Array<{ kind: ContentKind, label: string, icon: string }> = [
  { kind: 'video', label: 'Videos', icon: 'video' },
  { kind: 'audio', label: 'Music & audio', icon: 'music' },
  { kind: 'ebook', label: 'Ebooks', icon: 'book' },
  { kind: 'file', label: 'Files & software', icon: 'file' }
]

/** Section home pages: /music, /music/podcasts (lib/sections.ts). */
export const categoryHref = (kind: ContentKind, cat?: string): string => sectionHref(kind, cat)

export const CATEGORY_LINKS = BROWSE.flatMap((b) => CATEGORIES[b.kind].map((c) => ({ label: c, section: b.label, href: categoryHref(b.kind, c) })))

/** Pages people jump to by name from the command palette. */
export const PAGES: Array<{ label: string, hint: string, href: string, signedIn?: boolean }> = [
  { label: 'Discover', hint: 'Home', href: '/' },
  { label: 'Pre-sales', hint: 'Back work before it is finished', href: '/presales' },
  { label: 'Library', hint: 'Everything you own', href: '/vault?folder=purchases', signedIn: true },
  { label: 'Licences', hint: 'Resell, gift or lend', href: '/vault?folder=licences', signedIn: true },
  { label: 'Pledges', hint: 'Pre-sales you backed', href: '/vault?folder=pledges', signedIn: true },
  { label: 'Shared with me', hint: 'Files people sent you', href: '/vault?folder=shared', signedIn: true },
  { label: 'Offline library', hint: 'Files saved on this device', href: '/library' },
  { label: 'Earnings', hint: 'Collect what you have been paid', href: '/vault?folder=earnings', signedIn: true },
  { label: 'Publish', hint: 'Upload and price a file', href: '/publish' },
  { label: 'Studio', hint: 'Sales and analytics', href: '/studio', signedIn: true },
  { label: 'Start a pre-sale', hint: 'Fund your next work', href: '/presales/new', signedIn: true },
  { label: 'Saved searches', hint: 'New matches for searches you saved', href: '/saved' },
  { label: 'Verify a file', hint: 'Check a file against the chain', href: '/verify' },
  { label: 'Profile & Terms', hint: 'Your profile', href: '/connect' }
]

/** Current BSV block height, refreshed every minute: from the BSV Zone API's header source, an explorer if that's down. */
export function useBlockHeight (): number | undefined {
  const [h, setH] = useState<number>()
  useEffect(() => {
    let alive = true
    const load = (): void => {
      const set = (n: unknown): boolean => { if (alive && typeof n === 'number') { setH(n); return true } return false }
      fetch(`${env.apiUrl}/chain/height`, { signal: AbortSignal.timeout(5000) })
        .then(async (r) => r.ok ? (await r.json()) as { height?: number } : {})
        .then((d) => { if (set(d.height)) return; throw new Error('no height') })
        .catch(async () => {
          const r = await fetch(`https://api.whatsonchain.com/v1/bsv/${wocNetwork}/chain/info`, { signal: AbortSignal.timeout(5000) })
          set(r.ok ? ((await r.json()) as { blocks?: number }).blocks : undefined)
        })
        .catch(() => {})
    }
    load()
    const t = setInterval(load, 60_000)
    return () => { alive = false; clearInterval(t) }
  }, [])
  return h
}

/** Whether the connected account has published anything (shows the Create section). */
export function useIsCreator (identityKey: string | undefined): boolean {
  // Remembered from last time, so the Create section shows at once; then confirmed with the API.
  const remembered = useStoredString('bsvzone.creator')
  const [checked, setChecked] = useState<{ owner: string, is: boolean }>()
  useEffect(() => {
    if (identityKey == null) return
    apiGet<Listing[]>(`/listings?creator=${identityKey}&limit=1`).then((l) => {
      const is = l.length > 0
      setChecked({ owner: identityKey, is })
      if (is) writeStored('bsvzone.creator', identityKey)
    }).catch(() => {})
  }, [identityKey])
  if (identityKey == null) return false
  return checked != null && checked.owner === identityKey ? checked.is : remembered === identityKey
}

/** The connected account's BSV Zone handle, if it has a profile. */
export function useHandle (identityKey: string | undefined): string | undefined {
  const [found, setFound] = useState<{ owner: string, handle?: string }>()
  useEffect(() => {
    if (identityKey == null) return
    apiGet<{ handle?: string }>(`/profiles/${identityKey}`).then((p) => setFound({ owner: identityKey, handle: p.handle })).catch(() => setFound({ owner: identityKey }))
  }, [identityKey])
  return found != null && found.owner === identityKey ? found.handle : undefined
}
