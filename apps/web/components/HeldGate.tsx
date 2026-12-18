'use client'

import Link from 'next/link'
import type { ReactNode } from 'react'
import { CHILD_SAFETY_PATH } from '@bsvzone/shared'
import { useIsModerator } from '@/lib/moderators'
import { useWallet } from '@/lib/wallet'
import { SITE } from '@/lib/brand'

/**
 * A listing hidden by a child safety report (spec §11.3): nobody sees its page
 * until a moderator has dismissed the report. Moderators see it, with a banner,
 * so they can review what was reported.
 */
export function HeldGate ({ held, children }: { held: boolean, children: ReactNode }) {
  const { identityKey } = useWallet()
  const isMod = useIsModerator(identityKey)
  if (!held) return <>{children}</>
  if (isMod) {
    return (
      <>
        <div className="container"><p className="error" role="status" style={{ marginBottom: 16 }}>Hidden from everyone else: a child safety report is open on this listing. Review it, then act on the report in <Link href="/admin">Admin</Link>.</p></div>
        {children}
      </>
    )
  }
  return (
    <div className="container">
      <section className="mature-gate" aria-labelledby="held-title">
        <h1 id="held-title">This listing is hidden</h1>
        <p style={{ color: 'var(--text-2)', lineHeight: 1.55 }}>It was reported under the <Link href={CHILD_SAFETY_PATH}>Child Safety Policy</Link> and is hidden while BSV Zone moderators review it.</p>
        <div className="row"><Link href="/" className="btn">Back to {SITE}</Link></div>
      </section>
    </div>
  )
}
