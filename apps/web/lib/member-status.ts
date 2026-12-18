import type { Audience } from '@bsvzone/shared'
import { env } from './env'

/**
 * Who moderators have suspended or verified (spec §13.11), from the API's
 * public /members/status. Listings read straight from the overlay are
 * filtered with it, so a suspended member's listings disappear from the site
 * at once even though their tokens stay on-chain. Cached for a minute.
 */
export interface MemberStatus { suspended: Set<string>, verified: Set<string>, /** Listings hidden by a child safety report (spec §11.3). */ held: Set<string>, /** Moderator audience ratings by listing ID. */ rated: Record<string, Audience> }

let cached: { at: number, value: Promise<MemberStatus> } | undefined
const EMPTY: MemberStatus = { suspended: new Set(), verified: new Set(), held: new Set(), rated: {} }

export function memberStatus (): Promise<MemberStatus> {
  if (cached != null && Date.now() - cached.at < 60_000) return cached.value
  const value = fetch(`${env.apiUrl}/members/status`, { signal: AbortSignal.timeout(2000) })
    .then(async (r) => {
      if (!r.ok) return EMPTY
      const d = await r.json() as { suspended?: string[], verified?: string[], held?: string[], rated?: Record<string, Audience> }
      return { suspended: new Set(d.suspended ?? []), verified: new Set(d.verified ?? []), held: new Set(d.held ?? []), rated: d.rated ?? {} }
    })
    .catch(() => EMPTY)
  cached = { at: Date.now(), value }
  return value
}
