import type { OutputPointer } from './types.js'

/**
 * Free previews of paid tracks (spec §6.2). The publisher's browser cuts the
 * opening of the track, at reduced quality, and stores it on-chain in the
 * clear as a plain WAV file. The listing's `meta.preview` names the data
 * outputs that hold it, so anyone can play it without a wallet and the full
 * file stays encrypted.
 */
export const PREVIEW_SECONDS = 30
/** Preview sound quality: stereo, 16-bit, half the CD sample rate. About 2.6 MB for 30 seconds. */
export const PREVIEW_SAMPLE_RATE = 22050
export const PREVIEW_MIME = 'audio/wav'
/** Largest clip accepted, and the most data outputs it may span. */
export const PREVIEW_MAX_BYTES = 6 * 1024 * 1024
export const PREVIEW_MAX_CHUNKS = 16

export interface PreviewClip {
  /** The on-chain data outputs that hold the clip, in order. */
  chunks: OutputPointer[]
  mime: typeof PREVIEW_MIME
  /** Length of the clip in seconds. */
  seconds: number
}

/** Explains what is wrong with a listing's `meta.preview`, or returns undefined if it is fine. */
export function checkPreviewClip (p: unknown): string | undefined {
  if (typeof p !== 'object' || p == null) return 'The preview must name its on-chain data'
  const { chunks, mime, seconds } = p as Partial<PreviewClip>
  if (mime !== PREVIEW_MIME) return 'The preview must be a WAV clip'
  if (typeof seconds !== 'number' || !(seconds > 0) || seconds > 60) return 'The preview must be between 1 and 60 seconds'
  if (!Array.isArray(chunks) || chunks.length < 1 || chunks.length > PREVIEW_MAX_CHUNKS) return `The preview must span 1 to ${PREVIEW_MAX_CHUNKS} data outputs`
  for (const c of chunks) {
    if (typeof c?.txid !== 'string' || !/^[0-9a-f]{64}$/.test(c.txid) || !Number.isSafeInteger(c.vout) || c.vout < 0) return 'The preview names a data output that is not valid'
  }
  return undefined
}

/**
 * Packs sound as a 16-bit PCM WAV file. `channels` holds one Float32Array per
 * channel, all the same length, with samples from -1 to 1.
 */
export function encodeWav (channels: Float32Array[], sampleRate: number): Uint8Array {
  const count = channels.length
  const frames = channels[0]?.length ?? 0
  const dataBytes = frames * count * 2
  const out = new Uint8Array(44 + dataBytes)
  const v = new DataView(out.buffer)
  const text = (at: number, s: string): void => { for (let i = 0; i < s.length; i++) out[at + i] = s.charCodeAt(i) }
  text(0, 'RIFF'); v.setUint32(4, 36 + dataBytes, true); text(8, 'WAVE')
  text(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, count, true)
  v.setUint32(24, sampleRate, true); v.setUint32(28, sampleRate * count * 2, true); v.setUint16(32, count * 2, true); v.setUint16(34, 16, true)
  text(36, 'data'); v.setUint32(40, dataBytes, true)
  let at = 44
  for (let i = 0; i < frames; i++) {
    for (let c = 0; c < count; c++) {
      const s = Math.max(-1, Math.min(1, channels[c][i]))
      v.setInt16(at, Math.round(s < 0 ? s * 0x8000 : s * 0x7fff), true)
      at += 2
    }
  }
  return out
}

/** Fades the first `inSeconds` in and the last `outSeconds` out, in place, so a cut clip doesn't click or stop dead. */
export function fadeEdges (channels: Float32Array[], sampleRate: number, inSeconds: number, outSeconds: number): void {
  for (const ch of channels) {
    const a = Math.min(ch.length, Math.round(inSeconds * sampleRate))
    const b = Math.min(ch.length, Math.round(outSeconds * sampleRate))
    for (let i = 0; i < a; i++) ch[i] *= i / a
    for (let i = 0; i < b; i++) ch[ch.length - 1 - i] *= i / b
  }
}

/** True if a listing carries a playable preview clip. */
export function hasPreviewClip (l: { kind: string, meta: { preview?: PreviewClip, audience?: string }, rated?: string }): boolean {
  // No free preview of an 18+ listing, whoever rated it (spec §11.3).
  return (l.rated ?? l.meta.audience) !== 'mature' && l.kind === 'audio' && l.meta.preview != null && checkPreviewClip(l.meta.preview) === undefined
}
