/**
 * A small in-process cache for server-side lookups that many page views share
 * (spec §13.9, "Running at scale"). A value is reused for `ttlMs`; while one
 * lookup is running, every other caller for the same key waits on it instead
 * of starting its own; and if a refresh fails, the last good value is served
 * rather than an empty page. The number of keys is bounded.
 */
export interface TtlCache<T> {
  get: (key: string, load: () => Promise<T>) => Promise<T>
  clear: () => void
  /** Forget one key, so its next caller loads it again. */
  forget: (key: string) => void
  readonly size: number
}

export function ttlCache<T> (ttlMs: number, maxKeys = 300, now: () => number = Date.now): TtlCache<T> {
  const entries = new Map<string, { at: number, value?: T, pending?: Promise<T> }>()
  const evict = (): void => {
    while (entries.size > maxKeys) {
      const oldest = [...entries.entries()].filter(([, e]) => e.pending == null).sort((a, b) => a[1].at - b[1].at)[0]
      if (oldest == null) break
      entries.delete(oldest[0])
    }
  }
  return {
    get: async (key, load) => {
      const hit = entries.get(key)
      if (hit?.value !== undefined && now() - hit.at < ttlMs) return hit.value
      if (hit?.pending != null) return await hit.pending
      const pending = (async () => {
        try {
          const value = await load()
          entries.set(key, { at: now(), value })
          return value
        } catch (e) {
          const stale = entries.get(key)
          if (stale?.value !== undefined) { entries.set(key, { at: stale.at, value: stale.value }); return stale.value }
          entries.delete(key)
          throw e
        }
      })()
      entries.set(key, { at: hit?.at ?? 0, ...(hit?.value !== undefined ? { value: hit.value } : {}), pending })
      evict()
      return await pending
    },
    clear: () => { entries.clear() },
    forget: (key) => { const e = entries.get(key); if (e?.pending == null) entries.delete(key) },
    get size () { return entries.size }
  }
}
