import { Hash } from '@bsv/sdk'
import type { MeteredTerms } from './types.js'

// storageModeOf lives in storage.ts, which needs no BSV library, so search and browse code stays light.
export { storageModeOf } from './storage.js'

/**
 * Key for one segment, derived from the listing's master content key
 * (spec §13.4). The creator escrows only the master key; the API derives and
 * releases segment keys one batch at a time.
 */
export function segmentKey (master: number[], index: number): number[] {
  return Hash.sha256([...master, (index >>> 24) & 0xff, (index >>> 16) & 0xff, (index >>> 8) & 0xff, index & 0xff])
}

/** Split bytes into `count` near-equal segments. */
export function splitIntoSegments (data: Uint8Array, count: number): Uint8Array[] {
  const size = Math.ceil(data.length / count)
  const out: Uint8Array[] = []
  for (let i = 0; i < count; i++) out.push(data.subarray(i * size, Math.min(data.length, (i + 1) * size)))
  return out.filter((s) => s.length > 0)
}

/** Terms for a file of a given duration. */
export function meteredTerms (durationSec: number, segmentSeconds = 30, freeSeconds = 60, batchSeconds = 120): MeteredTerms {
  const segmentCount = Math.max(1, Math.ceil(durationSec / segmentSeconds))
  return {
    segmentSeconds,
    segmentCount,
    freeSegments: Math.min(segmentCount, Math.ceil(freeSeconds / segmentSeconds)),
    batchSegments: Math.max(1, Math.round(batchSeconds / segmentSeconds))
  }
}

/** Price for watching the whole thing, segment by segment (free segments excluded). */
export function fullMeteredPrice (perSegmentSats: number, t: MeteredTerms): number {
  return perSegmentSats * Math.max(0, t.segmentCount - t.freeSegments)
}

/** Per-minute price shown to viewers. */
export const perMinuteSats = (perSegmentSats: number, t: MeteredTerms): number => Math.round(perSegmentSats * (60 / t.segmentSeconds))
