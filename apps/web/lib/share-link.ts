'use client'

import { toast } from './toast'

/** The phone's own share sheet where there is one; otherwise copy the link. */
export async function shareLink (title: string, href: string): Promise<void> {
  const url = new URL(href, window.location.origin).toString()
  try {
    if (typeof navigator.share === 'function') { await navigator.share({ title, url }); return }
    await navigator.clipboard.writeText(url)
    toast('Link copied')
  } catch { /* cancelled */ }
}

/** Something worth installing the app for just happened (a save, a purchase): the install prompt may show. */
export function engaged (): void {
  window.dispatchEvent(new Event('bsvzone:engaged'))
}
