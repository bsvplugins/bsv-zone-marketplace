'use client'

import { useEffect, useState } from 'react'
import { env } from './env'
import { FOLLOWING_COOKIE } from './following-cookie'

export { FOLLOWING_COOKIE }

export interface Followed { key: string, handle?: string }

/**
 * Creators the connected wallet follows on chain (spec §13.6). Also written to
 * a cookie so server-rendered search can apply the "From creators you follow"
 * filter. The cookie holds public identity keys only.
 */
const NONE: Followed[] = []
export function useFollowing (identityKey: string | undefined): Followed[] {
  // Kept with the account it belongs to, so switching or disconnecting shows nothing stale.
  const [mine, setMine] = useState<{ owner: string, list: Followed[] }>()
  useEffect(() => {
    if (identityKey == null || !env.useOverlay) return
    let alive = true
    // Loaded only for a connected wallet: the social code brings the BSV library with it.
    import('./social').then(async ({ readSocial }) => await readSocial({ type: 'follow', authorKey: identityKey, limit: 200 })).then((rows) => {
      if (!alive) return
      const keys = [...new Set(rows.map((r) => r.target))]
      setMine({ owner: identityKey, list: keys.map((key) => ({ key })) })
      document.cookie = `${FOLLOWING_COOKIE}=${keys.join('.')}; path=/; max-age=86400; samesite=lax`
    }).catch(() => {})
    return () => { alive = false }
  }, [identityKey])
  return mine != null && mine.owner === identityKey ? mine.list : NONE
}
