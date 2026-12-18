import type { Listing } from '@bsvzone/shared'
import { extensionForMime, viewableMime } from '@bsvzone/shared'
import { extFromMime } from './format'

/**
 * Open decrypted content for the reader. Only safe document types (PDF, plain
 * text, images) open in a tab; everything else, including anything that could
 * run script on the BSV Zone origin such as HTML or SVG, downloads as a file.
 */
export function openOrDownload (bytes: Uint8Array | number[], listing: Pick<Listing, 'meta'>): void {
  const data = bytes instanceof Uint8Array ? bytes : Uint8Array.from(bytes)
  const type = viewableMime(listing.meta.mime)
  if (type != null) {
    const url = URL.createObjectURL(new Blob([data as BlobPart], { type }))
    window.open(url, '_blank', 'noopener')
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
    return
  }
  saveAs(data, listing)
}

/** The name a listing's file is saved under: its title plus the extension for its type. */
export function downloadName (listing: Pick<Listing, 'meta'>): string {
  const base = listing.meta.title.replace(/[^\p{L}\p{N} ._-]+/gu, '').trim().slice(0, 80) || 'download'
  const ext = extensionForMime(listing.meta.mime) ?? extFromMime(listing.meta.mime).toLowerCase()
  return base.toLowerCase().endsWith(`.${ext}`) ? base : `${base}.${ext}`
}

/** Save decrypted content to the device. Always a download, never opened on the BSV Zone origin. */
export function saveAs (bytes: Uint8Array | number[], listing: Pick<Listing, 'meta'>): void {
  const data = bytes instanceof Uint8Array ? bytes : Uint8Array.from(bytes)
  const url = URL.createObjectURL(new Blob([data as BlobPart], { type: 'application/octet-stream' }))
  const a = document.createElement('a')
  a.href = url
  a.download = downloadName(listing)
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
