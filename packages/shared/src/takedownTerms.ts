// The reasons a file can be reported for, kept free of the BSV library so the report form loads without it.

export type TakedownReason = 'child-safety' | 'terrorism' | 'intimate-image' | 'adult' | 'rating' | 'copyright' | 'illegal' | 'malware' | 'privacy' | 'fraud' | 'other'
export const TAKEDOWN_REASONS: Record<TakedownReason, string> = {
  'child-safety': 'Child safety: harm to or sexualisation of a child',
  terrorism: 'Terrorist or violent extremist content',
  'intimate-image': 'Intimate image or video shared without consent',
  adult: 'Adults-only content (pornography, graphic violence)',
  rating: 'Wrong audience rating (not suitable for the audience it is labelled for)',
  copyright: 'Copyright or licence claim',
  illegal: 'Illegal content',
  malware: 'Malware or harmful software',
  privacy: 'Private information',
  fraud: 'Scam or fraud',
  other: 'Other'
}
/** A report for one of these hides the listing at once, until a moderator has looked (spec §11.3). */
export const HOLDING_REASONS: TakedownReason[] = ['child-safety', 'terrorism', 'intimate-image']

/** Copyright repeat-infringer rule (spec §11.5): this many listings removed for copyright suspends the account. */
export const COPYRIGHT_STRIKES_LIMIT = 3
/** Longest text of a report's details or an appeal. */
export const APPEAL_MAX_CHARS = 2000
export const LEGAL_CONTACT_EMAIL = 'support@bsv.zone'

/**
 * US copyright notice and counter-notice (spec §11.7), following 17 U.S.C. §512(c)(3) and §512(g)(3). The statements
 * are shown word for word on the forms and stored with each notice. Wording for legal review.
 */
export const COPYRIGHT_NOTICE_STATEMENTS = [
  'I have a good faith belief that the use of the material described above is not authorized by the copyright owner, its agent, or the law.',
  'The information in this notice is accurate, and under penalty of perjury, I am the owner, or authorized to act on behalf of the owner, of an exclusive right that is allegedly infringed.'
] as const
export const COUNTER_NOTICE_STATEMENTS = [
  'Under penalty of perjury, I have a good faith belief that the material was removed or disabled as a result of mistake or misidentification of the material to be removed or disabled.',
  'I consent to the jurisdiction of the Federal District Court for the judicial district in which my address is located, or, if my address is outside the United States, for any judicial district in which BSV Zone may be found, and I will accept service of process from the person who provided the original notice or an agent of that person.'
] as const
/** A counter-notice restores the listing after this many weekdays, unless the claimant tells us they have gone to court. 11 weekdays stays within the 10 to 14 business days the law sets, even with one public holiday in between. */
export const COUNTER_NOTICE_RESTORE_WEEKDAYS = 11

/** The date `weekdays` weekdays (Monday to Friday) after `from`. */
export function addWeekdays (from: Date, weekdays: number): Date {
  const d = new Date(from.getTime())
  let left = weekdays
  while (left > 0) { d.setUTCDate(d.getUTCDate() + 1); const w = d.getUTCDay(); if (w !== 0 && w !== 6) left-- }
  return d
}
