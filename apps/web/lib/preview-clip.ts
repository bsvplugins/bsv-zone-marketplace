import { PREVIEW_MAX_BYTES, PREVIEW_SAMPLE_RATE, PREVIEW_SECONDS, encodeWav, fadeEdges, type Listing } from '@bsvzone/shared'
import { env } from './env'

/** Where anyone can play a listing's preview clip. */
export function previewUrl (listing: Pick<Listing, 'id'>): string {
  return `${env.apiUrl}/previews/${encodeURIComponent(listing.id)}`
}

/** How much of a file's start is decoded to find the first 30 seconds: enough for the heaviest studio WAV. */
const HEAD_BYTES = 32 << 20
/** A track this short is decoded whole if its start can't be decoded on its own. */
const WHOLE_FILE_MAX_SECONDS = 20 * 60

type Ctor = typeof AudioContext
type OfflineCtor = typeof OfflineAudioContext
const audioCtor = (): Ctor | undefined => (globalThis as { AudioContext?: Ctor, webkitAudioContext?: Ctor }).AudioContext ?? (globalThis as { webkitAudioContext?: Ctor }).webkitAudioContext
const offlineCtor = (): OfflineCtor | undefined => (globalThis as { OfflineAudioContext?: OfflineCtor, webkitOfflineAudioContext?: OfflineCtor }).OfflineAudioContext ?? (globalThis as { webkitOfflineAudioContext?: OfflineCtor }).webkitOfflineAudioContext

async function decode (bytes: ArrayBuffer): Promise<AudioBuffer | undefined> {
  const Ctx = audioCtor()
  if (Ctx == null) return undefined
  const ctx = new Ctx()
  try { return await ctx.decodeAudioData(bytes) } catch { return undefined } finally { void ctx.close().catch(() => {}) }
}

/**
 * Cuts the free preview of a track in the browser: its first 30 seconds (or
 * all of a shorter track), in stereo at reduced quality, with a short fade at
 * each end, as a WAV file. Only the start of a big file is read. Returns
 * undefined if this browser can't decode the file, so publishing carries on
 * without a preview.
 */
export async function makePreviewClip (file: Blob, durationSec?: number): Promise<{ wav: Uint8Array, seconds: number } | undefined> {
  const Offline = offlineCtor()
  if (Offline == null) return undefined
  // The start of the file is usually enough. If it isn't (the index sits at the end, say), a short track is decoded whole.
  let sound = await decode(await file.slice(0, HEAD_BYTES).arrayBuffer())
  const want = Math.min(PREVIEW_SECONDS, durationSec ?? PREVIEW_SECONDS)
  if ((sound == null || sound.duration < want - 0.5) && file.size > HEAD_BYTES && (durationSec ?? Infinity) <= WHOLE_FILE_MAX_SECONDS) sound = await decode(await file.arrayBuffer()) ?? sound
  if (sound == null || sound.duration < 1) return undefined

  const seconds = Math.min(PREVIEW_SECONDS, sound.duration)
  const frames = Math.floor(seconds * PREVIEW_SAMPLE_RATE)
  const offline = new Offline(2, frames, PREVIEW_SAMPLE_RATE)
  const source = offline.createBufferSource()
  source.buffer = sound
  source.connect(offline.destination)
  source.start(0)
  const cut = await offline.startRendering()
  const channels = [cut.getChannelData(0), cut.getChannelData(1)]
  // A clip cut from a longer track fades out; one that is the whole track ends as the track does.
  fadeEdges(channels, PREVIEW_SAMPLE_RATE, 0.02, sound.duration > seconds + 0.5 || (durationSec ?? 0) > seconds + 0.5 ? 1.5 : 0)
  const wav = encodeWav(channels, PREVIEW_SAMPLE_RATE)
  return wav.length <= PREVIEW_MAX_BYTES ? { wav, seconds: Math.round(seconds * 10) / 10 } : undefined
}
