'use client'

/** Show a short message above the tab bar (design: Phone app). Rendered by <Toaster/> in the root layout. */
export function toast (text: string, action?: { label: string, run: () => void }): void {
  window.dispatchEvent(new CustomEvent('bsvzone:toast', { detail: { text, action } }))
}
