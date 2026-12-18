/**
 * Cover art (spec §4.5): a small public image, stored fully on-chain in one
 * data output. A listing's `meta.cover` names it as `<txid>.<vout>`.
 */

/** Largest cover the publisher will store (bytes). */
export const COVER_MAX_BYTES = 200 * 1024

export interface CoverPointer { txid: string, vout: number }

export function parseCoverPointer (cover: string | undefined): CoverPointer | undefined {
  const m = /^([0-9a-f]{64})\.(\d{1,4})$/.exec(cover ?? '')
  return m == null ? undefined : { txid: m[1], vout: Number(m[2]) }
}

export function formatCoverPointer (p: CoverPointer): string {
  return `${p.txid}.${p.vout}`
}

/**
 * The image type of `bytes` from its magic number, or undefined if it is not a
 * JPEG, PNG or WebP. Covers are only ever served as one of these, never as
 * anything a browser might run (HTML, SVG).
 */
export function sniffImage (bytes: ArrayLike<number>): 'image/jpeg' | 'image/png' | 'image/webp' | undefined {
  const b = (i: number): number => bytes[i] ?? -1
  if (b(0) === 0xff && b(1) === 0xd8 && b(2) === 0xff) return 'image/jpeg'
  if (b(0) === 0x89 && b(1) === 0x50 && b(2) === 0x4e && b(3) === 0x47 && b(4) === 0x0d && b(5) === 0x0a && b(6) === 0x1a && b(7) === 0x0a) return 'image/png'
  if (b(0) === 0x52 && b(1) === 0x49 && b(2) === 0x46 && b(3) === 0x46 && b(8) === 0x57 && b(9) === 0x45 && b(10) === 0x42 && b(11) === 0x50) return 'image/webp'
  return undefined
}
