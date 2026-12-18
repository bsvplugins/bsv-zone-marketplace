'use client'

import { useMemo, useSyncExternalStore } from 'react'

/**
 * Values kept in this browser (localStorage), read the way React asks for
 * outside state: the server and the first paint use a fallback, then the
 * stored value takes over, with no effect and no extra render pass. Everything
 * reading the same key updates together, here and across tabs.
 */
const listeners = new Set<() => void>()
/** Call after writing to localStorage so components reading it update. */
export function storedChanged (): void { for (const l of listeners) l() }
function subscribe (onChange: () => void): () => void {
  listeners.add(onChange)
  window.addEventListener('storage', onChange)
  return () => { listeners.delete(onChange); window.removeEventListener('storage', onChange) }
}
const raw = (key: string): string | null => { try { return localStorage.getItem(key) } catch { return null } }

/** The stored string under `key`, or null (also null on the server and before hydration). */
export function useStoredString (key: string): string | null {
  return useSyncExternalStore(subscribe, () => raw(key), () => null)
}

/** The stored JSON under `key`, parsed; `fallback` when missing, unreadable, on the server or before hydration. */
export function useStoredJson<T> (key: string, fallback: T): T {
  const text = useStoredString(key)
  return useMemo(() => { if (text == null) return fallback; try { return JSON.parse(text) as T } catch { return fallback } }, [text, fallback])
}

/** Something only the browser knows (for example the window width), read once after hydration; `fallback` before. */
export function useBrowserValue<T extends string | number | boolean | null | undefined> (read: () => T, fallback: T): T {
  return useSyncExternalStore(subscribe, read, () => fallback)
}

export function writeStored (key: string, value: string): void {
  try { localStorage.setItem(key, value) } catch { /* storage unavailable: the choice lasts for this page */ }
  storedChanged()
}
