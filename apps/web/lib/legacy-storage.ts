/**
 * The app was called MegaSV before BSV Zone. Settings saved in this browser
 * under `megasv.*` (currency, saved items and searches, last wallet, watch
 * progress…) are copied once to their `bsvzone.*` names, never overwriting.
 */
export function migrateLegacyStorage (): void {
  try {
    if (localStorage.getItem('bsvzone.migrated') != null) return
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (key?.startsWith('megasv.') !== true) continue
      const next = `bsvzone.${key.slice('megasv.'.length)}`
      const value = localStorage.getItem(key)
      if (value != null && localStorage.getItem(next) == null) localStorage.setItem(next, value)
    }
    localStorage.setItem('bsvzone.migrated', '1')
  } catch { /* storage unavailable: nothing to carry over */ }
}
