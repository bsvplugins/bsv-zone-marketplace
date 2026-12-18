import { MINIMUM_AGE } from './terms.js'

/**
 * Age on a given day from a date of birth (spec §11.7). Used by the neutral
 * age question on the Connect page; the date of birth is never sent anywhere.
 */
export function ageOn (birth: { year: number, month: number, day: number }, today = new Date()): number {
  let age = today.getFullYear() - birth.year
  const m = today.getMonth() + 1
  if (m < birth.month || (m === birth.month && today.getDate() < birth.day)) age--
  return age
}

/** A real calendar date, not in the future. */
export function isValidBirthDate (b: { year: number, month: number, day: number }, today = new Date()): boolean {
  if (![b.year, b.month, b.day].every(Number.isInteger)) return false
  const d = new Date(Date.UTC(b.year, b.month - 1, b.day))
  if (d.getUTCFullYear() !== b.year || d.getUTCMonth() !== b.month - 1 || d.getUTCDate() !== b.day) return false
  return b.year >= 1900 && d.getTime() <= today.getTime()
}

export const isOldEnough = (b: { year: number, month: number, day: number }, today = new Date()): boolean => ageOn(b, today) >= MINIMUM_AGE
