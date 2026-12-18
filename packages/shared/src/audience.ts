import type { Listing } from './types.js'

/**
 * Audience ratings and the Child Safety Policy (spec §11.3). Every new listing
 * says who it is for, and its creator agrees to the policy as they publish.
 * Kept free of the BSV library so pages can load it without it.
 */
export type Audience = 'kids' | 'general' | 'mature'
/** Every rating the site understands. `mature` is no longer offered (see OFFERED_AUDIENCES) but is still read, so a listing that carries it stays hidden behind the age check. */
export const AUDIENCES: Audience[] = ['kids', 'general', 'mature']
/**
 * The ratings a creator or moderator can choose. There is no adults-only tier: content that is only suitable for adults
 * is not allowed on BSV Zone at all, because the site has no way to check a viewer's age.
 */
export const OFFERED_AUDIENCES: Audience[] = ['kids', 'general']
/** What is not allowed under any rating, shown on the publish page and in the policy. */
export const ADULTS_ONLY_RULE = 'Content suitable only for adults is not allowed: pornography or sexually explicit material, graphic or gratuitous violence, and anything else that would need an 18+ age limit.'
export const AUDIENCE_LABELS: Record<Audience, string> = { kids: 'Made for kids', general: 'General', mature: '18+ mature' }
/** What each choice means, shown beside it on the publish page. */
export const AUDIENCE_HELP: Record<Audience, string> = {
  kids: 'Made for children. Nothing violent, frightening, sexual or unsafe to copy, and no strong language.',
  general: 'Suitable for a general audience. Not aimed at children, and nothing that would need an 18+ age limit.',
  mature: 'No longer offered. A listing with this rating is hidden from browsing and shown behind an age check.'
}
/** The version of the Child Safety Policy a creator agrees to when publishing. Change it when the policy text changes. */
export const CHILD_SAFETY_POLICY_VERSION = '2026-12-17'
export const CHILD_SAFETY_PATH = '/child-safety'

type Rated = { meta: { audience?: Audience }, rated?: Audience }

/**
 * Who a listing is for. A moderator's rating wins over the creator's. Listings
 * published before ratings existed have none and count as General.
 */
export function audienceOf (l: Rated): Audience {
  const a = l.rated ?? l.meta.audience
  return a != null && AUDIENCES.includes(a) ? a : 'general'
}
export const isMature = (l: Rated): boolean => audienceOf(l) === 'mature'
export const isForKids = (l: Rated): boolean => audienceOf(l) === 'kids'

/** Why a new listing cannot be registered, or undefined: it must carry a rating and the current policy version. */
export function publishAgreementProblem (l: Pick<Listing, 'meta'>): string | undefined {
  if (l.meta.audience == null || !AUDIENCES.includes(l.meta.audience)) return 'Choose who this is for: made for kids, or general'
  if (!OFFERED_AUDIENCES.includes(l.meta.audience)) return 'Adults-only content cannot be published on BSV Zone'
  if (l.meta.policy !== CHILD_SAFETY_POLICY_VERSION) return 'Agree to the current Terms and Child Safety Policy before publishing'
  return undefined
}
