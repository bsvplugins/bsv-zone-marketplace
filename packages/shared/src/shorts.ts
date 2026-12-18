import type { Listing } from './types.js'

/**
 * Shorts (spec §6.4): a category of Videos for short vertical clips, the kind
 * made for a phone held upright. A Short is taller than it is wide and at most
 * three minutes long. The recommended size is 1080 × 1920 (9:16).
 */
export const SHORTS_CATEGORY = 'Shorts'
export const SHORTS_MAX_SECONDS = 180
/** The size creators are told to aim for. */
export const SHORTS_WIDTH = 1080
export const SHORTS_HEIGHT = 1920

type Shaped = Pick<Listing, 'kind'> & { meta: { category?: string, width?: number, height?: number, durationSec?: number } }

/** True for a listing in the Shorts category. */
export function isShort (l: Shaped): boolean {
  return l.kind === 'video' && l.meta.category === SHORTS_CATEGORY
}

/** True for any video that is taller than it is wide, whatever its category: it gets an upright player. */
export function isVerticalVideo (l: Shaped): boolean {
  return l.kind === 'video' && l.meta.width != null && l.meta.height != null && l.meta.height > l.meta.width
}

/** Why a video cannot go in Shorts, or undefined if it can. `width` and `height` are the video's own, in pixels. */
export function shortsProblem (width: number | undefined, height: number | undefined, durationSec: number | undefined): string | undefined {
  if (width == null || height == null || !(width > 0) || !(height > 0)) return 'Shorts need a video whose size can be read'
  if (height <= width) return `Shorts are vertical videos, taller than they are wide (${SHORTS_WIDTH} × ${SHORTS_HEIGHT} is ideal). This one is ${width} × ${height}`
  if (durationSec != null && durationSec > SHORTS_MAX_SECONDS + 0.5) return `Shorts are up to ${SHORTS_MAX_SECONDS / 60} minutes long. This one is ${Math.floor(durationSec / 60)}:${String(Math.round(durationSec % 60)).padStart(2, '0')}`
  return undefined
}
