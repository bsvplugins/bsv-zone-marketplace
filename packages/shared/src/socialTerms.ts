import { PLATFORM_FEE_BPS } from './protocol.js'

// The social fee table and split, kept free of the BSV library so pages can show prices
// without loading it. `social.ts` builds and checks the transactions.

export type SocialType = 'comment' | 'like' | 'follow' | 'tip'

/** Minimum payment to the recipient, in satoshis. Anything above is a tip. */
export const SOCIAL_FEES: Record<SocialType, number> = { comment: 10, like: 1, follow: 1, tip: 100 }
/** Longest message that can ride with a tip. */
export const TIP_NOTE_MAX_CHARS = 280
export const COMMENT_MAX_CHARS = 2000

/**
 * Social payments of this many sats or more carry the 1% platform fee
 * (spec §13.6, §14 Q7). Below it, a 1-sat minimum fee would double the cost.
 */
export const SOCIAL_FEE_THRESHOLD_SATS = 100

/** Split a social payment of `totalSats` into the creator's part and the platform fee. */
export function socialSplit (totalSats: number): { creatorSats: number, platformSats: number } {
  const total = Math.floor(totalSats)
  const platformSats = total >= SOCIAL_FEE_THRESHOLD_SATS ? Math.max(1, Math.ceil((total * PLATFORM_FEE_BPS) / 10000)) : 0
  return { creatorSats: total - platformSats, platformSats }
}
