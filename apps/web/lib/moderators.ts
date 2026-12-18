'use client'

import { useEffect, useState } from 'react'
import { apiGet } from './api'
import { env } from './env'

/**
 * Who can moderate (spec §13.8): the platform owner, always; keys in the
 * server settings; and moderators the owner added in Admin, which the API
 * lists at /members/status. The first two are known at once; the added ones
 * arrive a moment later.
 */
let asked: { at: number, value: Promise<string[]> } | undefined

export function moderatorList (fresh = false): Promise<string[]> {
  if (fresh || asked == null || Date.now() - asked.at > 60_000) {
    const value = apiGet<{ moderators?: string[] }>('/members/status')
      .then((s) => [...new Set([...env.moderatorKeys, ...(s.moderators ?? [])])])
      .catch(() => env.moderatorKeys)
    asked = { at: Date.now(), value }
  }
  return asked.value
}

/** True when this wallet can moderate. */
export function useIsModerator (identityKey: string | undefined): boolean {
  const [list, setList] = useState<string[]>(env.moderatorKeys)
  useEffect(() => {
    if (identityKey == null) return
    let live = true
    void moderatorList().then((l) => { if (live) setList(l) })
    return () => { live = false }
  }, [identityKey])
  return identityKey != null && list.includes(identityKey)
}

/** True for the platform owner's wallet, the only one that can add or remove moderators. */
export const isOwnerKey = (identityKey: string | undefined): boolean => identityKey != null && identityKey === env.platformKey
