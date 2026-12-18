'use client'

import { COVER_MAX_BYTES } from '@bsvzone/shared'

/**
 * Cover art made in the browser when a creator picks a file (spec §4.5), so a
 * listing never goes out with placeholder art: a frame from a video, a
 * waveform for audio, a scaled copy of an image. Everything is turned into a
 * JPEG small enough to keep fully on-chain.
 */

const MAX_EDGE = 720

/** Best automatic cover for a file, or undefined if none can be made (ebooks, archives…). */
export async function autoCover (file: File): Promise<Blob | undefined> {
  try {
    if (file.type.startsWith('video/')) return await toCoverJpeg(await videoFrame(file))
    if (file.type.startsWith('audio/')) return await toCoverJpeg(await waveform(file))
    if (/^image\/(jpeg|png|webp|gif|avif)$/.test(file.type)) return await coverFromImage(file)
  } catch { /* no cover: the card keeps its generated art */ }
  return undefined
}

/** A creator's own picture, scaled and re-encoded (which also drops metadata such as GPS). */
export async function coverFromImage (file: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(file)
  try { return await toCoverJpeg(drawScaled(bitmap, bitmap.width, bitmap.height)) } finally { bitmap.close() }
}

function canvas (w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  return c
}

function drawScaled (src: CanvasImageSource, w: number, h: number): HTMLCanvasElement {
  const scale = Math.min(1, MAX_EDGE / Math.max(w, h))
  const c = canvas(Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale)))
  const ctx = c.getContext('2d')
  if (ctx == null) throw new Error('No canvas')
  ctx.drawImage(src, 0, 0, c.width, c.height)
  return c
}

/** JPEG under COVER_MAX_BYTES, lowering quality (then size) until it fits. */
async function toCoverJpeg (c: HTMLCanvasElement): Promise<Blob> {
  let current = c
  for (let shrink = 0; shrink < 4; shrink++) {
    for (const q of [0.82, 0.7, 0.58, 0.45]) {
      const blob = await new Promise<Blob | null>((resolve) => current.toBlob(resolve, 'image/jpeg', q))
      if (blob != null && blob.size <= COVER_MAX_BYTES) return blob
    }
    current = drawScaled(current, current.width * 0.75, current.height * 0.75)
  }
  throw new Error('Could not make the cover small enough')
}

/** A frame a little way in (past black intro frames), at the video's own aspect ratio. */
async function videoFrame (file: File): Promise<HTMLCanvasElement> {
  const url = URL.createObjectURL(file)
  const v = document.createElement('video')
  v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = url
  try {
    await once(v, 'loadedmetadata')
    const d = Number.isFinite(v.duration) ? v.duration : 0
    v.currentTime = Math.min(d * 0.1, 8, Math.max(0, d - 0.1))
    await once(v, 'seeked')
    if (v.videoWidth === 0) throw new Error('No video frames')
    return drawScaled(v, v.videoWidth, v.videoHeight)
  } finally {
    v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url)
  }
}

function once (el: HTMLMediaElement, event: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('Timed out reading the file')), 15_000)
    el.addEventListener(event, () => { clearTimeout(t); resolve() }, { once: true })
    el.addEventListener('error', () => { clearTimeout(t); reject(new Error('The browser cannot read this file')) }, { once: true })
  })
}

/** A square waveform of the first few minutes, in the music section's orange. */
async function waveform (file: File): Promise<HTMLCanvasElement> {
  const head = await file.slice(0, 12 * 1024 * 1024).arrayBuffer()
  const ctx = new OfflineAudioContext(1, 1, 44_100)
  const audio = await ctx.decodeAudioData(head)
  const data = audio.getChannelData(0)
  const size = 640
  const bars = 64
  const c = canvas(size, size)
  const g = c.getContext('2d')
  if (g == null) throw new Error('No canvas')
  g.fillStyle = '#C55A20'
  g.fillRect(0, 0, size, size)
  g.fillStyle = '#F07A3A'
  g.beginPath(); g.arc(size * 0.78, size * 0.2, size * 0.42, 0, Math.PI * 2); g.fill()
  const step = Math.max(1, Math.floor(data.length / bars))
  const peaks: number[] = []
  for (let i = 0; i < bars; i++) {
    let peak = 0
    for (let j = i * step; j < Math.min(data.length, (i + 1) * step); j += 32) peak = Math.max(peak, Math.abs(data[j]))
    peaks.push(peak)
  }
  const top = Math.max(0.01, ...peaks)
  const gap = 3
  const w = (size - 96 - gap * (bars - 1)) / bars
  g.fillStyle = '#FFFFFF'
  peaks.forEach((p, i) => {
    const h = Math.max(6, (p / top) * size * 0.46)
    const x = 48 + i * (w + gap)
    g.beginPath()
    g.roundRect(x, size / 2 - h / 2, w, h, w / 2)
    g.fill()
  })
  return c
}
