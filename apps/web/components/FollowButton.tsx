'use client'

import { useEffect, useState } from 'react'
import { SOCIAL_FEES } from '@bsvzone/shared'
import { env } from '@/lib/env'
import { postSocial, readSocial, withdrawSocial, type SocialItem } from '@/lib/lazy'
import { afterLoad } from '@/lib/when-ready'
import { useWallet } from '@/lib/wallet'

/** Follow a creator on chain: pays them SOCIAL_FEES.follow sats; unfollow spends the token (spec §13.6). */
export function FollowButton ({ creatorKey }: { creatorKey: string }) {
  const { wallet, identityKey, status } = useWallet()
  const [followers, setFollowers] = useState<SocialItem[]>([])
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!env.useOverlay) return
    return afterLoad(() => { readSocial({ type: 'follow', target: creatorKey }).then(setFollowers).catch(() => setFollowers([])) })
  }, [creatorKey])

  if (!env.useOverlay || identityKey === creatorKey || !/^0[23][0-9a-f]{64}$/i.test(creatorKey)) return null
  const mine = followers.find((f) => f.authorKey === identityKey)

  const toggle = async (): Promise<void> => {
    if (wallet == null) return
    setBusy(true)
    try {
      if (mine != null) {
        await withdrawSocial(wallet, mine)
        setFollowers((f) => f.filter((x) => x.id !== mine.id))
      } else {
        const item = await postSocial(wallet, { type: 'follow', target: creatorKey, recipientKey: creatorKey })
        setFollowers((f) => [...f, item])
      }
    } catch {
      // Wallet declined or broadcast failed; leave state as it was.
    } finally {
      setBusy(false)
    }
  }

  return (
    <button type="button" className={mine != null ? 'btn' : 'btn btn-light'} disabled={status !== 'connected' || busy} onClick={() => { void toggle() }}
      title={mine != null ? 'Unfollow' : `Follow: pays the creator ${SOCIAL_FEES.follow} sat`} aria-pressed={mine != null}>
      {mine != null ? 'Following' : 'Follow'} · {followers.length}
    </button>
  )
}
