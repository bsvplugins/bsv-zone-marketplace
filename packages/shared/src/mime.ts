/**
 * File types BSV Zone may open as a document in a browser tab (security audit lead:
 * creator-chosen meta.mime). Anything that can carry script or markup on the
 * BSV Zone origin (HTML, SVG, XML, JavaScript) is never opened, only downloaded.
 */
const VIEWABLE = new Set([
  'application/pdf',
  'text/plain',
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
  'image/avif'
])

/** The type to give a blob that will be opened in a tab, or undefined if it must be downloaded instead. */
export function viewableMime (mime: string | undefined): string | undefined {
  const m = (mime ?? '').toLowerCase().split(';')[0].trim()
  return VIEWABLE.has(m) ? m : undefined
}

/** Safe type for a media element source: audio/* or video/* only. */
export function mediaMime (mime: string | undefined): string {
  const m = (mime ?? '').toLowerCase().split(';')[0].trim()
  return /^(audio|video)\/[a-z0-9.+-]+$/.test(m) ? m : 'application/octet-stream'
}
