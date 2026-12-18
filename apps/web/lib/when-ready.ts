// Likes, comments and follower counts need the BSV library to read. Nobody is looking at them in the
// first second, so they wait until the page has finished loading and the browser has a quiet moment,
// leaving the player and the buy button to come up first.

/** Run `fn` once the page has loaded and the browser is idle. Returns a function that cancels it. */
export function afterLoad (fn: () => void): () => void {
  let cancelled = false
  let idle: number | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  const run = (): void => { if (!cancelled) fn() }
  const whenIdle = (): void => {
    if (cancelled) return
    if (typeof window.requestIdleCallback === 'function') idle = window.requestIdleCallback(run, { timeout: 4000 })
    else timer = setTimeout(run, 1200)
  }
  if (document.readyState === 'complete') whenIdle()
  else window.addEventListener('load', whenIdle, { once: true })
  return () => {
    cancelled = true
    window.removeEventListener('load', whenIdle)
    if (idle != null) window.cancelIdleCallback?.(idle)
    if (timer != null) clearTimeout(timer)
  }
}
