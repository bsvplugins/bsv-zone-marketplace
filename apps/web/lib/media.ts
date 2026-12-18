'use client'

import { MP4BoxBuffer, createFile } from 'mp4box'

/** Duration of an audio or video file, read by the browser. */
export function mediaDuration (file: File): Promise<number> {
  return new Promise((resolve, reject) => {
    const el = document.createElement(file.type.startsWith('audio/') ? 'audio' : 'video')
    const url = URL.createObjectURL(file)
    el.preload = 'metadata'
    el.onloadedmetadata = () => { URL.revokeObjectURL(url); resolve(el.duration) }
    el.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not read the media length')) }
    el.src = url
  })
}

/** A video's own picture size in pixels, read by the browser. Undefined if it cannot be read. */
export function videoSize (file: File): Promise<{ width: number, height: number } | undefined> {
  return new Promise((resolve) => {
    const el = document.createElement('video')
    const url = URL.createObjectURL(file)
    const finish = (size?: { width: number, height: number }): void => { URL.revokeObjectURL(url); el.removeAttribute('src'); resolve(size) }
    el.preload = 'metadata'; el.muted = true
    el.onloadedmetadata = () => finish(el.videoWidth > 0 && el.videoHeight > 0 ? { width: el.videoWidth, height: el.videoHeight } : undefined)
    el.onerror = () => finish()
    el.src = url
  })
}

/** Pay as you go streams MP4 through Media Source Extensions, which needs a fragmented MP4 ('moof' boxes). */
export function isFragmentedMp4 (bytes: Uint8Array): boolean {
  const limit = Math.min(bytes.length - 4, 8 * 1024 * 1024)
  for (let i = 4; i < limit; i++) {
    if (bytes[i] === 0x6d && bytes[i + 1] === 0x6f && bytes[i + 2] === 0x6f && bytes[i + 3] === 0x66) return true
  }
  return false
}

/** Full MIME type with codecs for MediaSource, read from the MP4 header in the first segment. */
export function mp4MimeOf (firstSegment: Uint8Array): Promise<string> {
  return new Promise((resolve, reject) => {
    const file = createFile()
    file.onReady = (info) => resolve(info.mime)
    file.onError = (_module: string, message: string) => reject(new Error(message))
    const ab = firstSegment.slice().buffer
    file.appendBuffer(MP4BoxBuffer.fromArrayBuffer(ab, 0))
    file.flush()
    setTimeout(() => reject(new Error('Could not read the video codecs from the first segment')), 3000)
  })
}

/** MIME type to open a MediaSource buffer with, or undefined when the browser cannot stream it. */
export async function streamMime (mime: string, firstSegment: Uint8Array): Promise<string | undefined> {
  const candidate = mime === 'audio/mpeg' ? 'audio/mpeg' : mime === 'video/mp4' || mime === 'audio/mp4' ? await mp4MimeOf(firstSegment) : undefined
  if (candidate == null || typeof MediaSource === 'undefined') return undefined
  return MediaSource.isTypeSupported(candidate) ? candidate : undefined
}
