import type { Listing } from './types.js'

/** Where a listing's bytes live, for display and filters (segments report their first segment's mode). */
export function storageModeOf (l: Listing): 'outputs' | 'uhrp' {
  if (l.storage.mode === 'segments') return l.storage.segments[0]?.mode ?? 'uhrp'
  return l.storage.mode
}
