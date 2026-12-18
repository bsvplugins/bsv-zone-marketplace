import { redirect } from 'next/navigation'

/** Moderation now lives in the admin area (spec §13.11). */
export default function ModerationPage (): never {
  redirect('/admin?tab=moderation')
}
