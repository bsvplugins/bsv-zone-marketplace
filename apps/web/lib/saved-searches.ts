'use client'

import type { Listing } from '@bsvzone/shared'
import { env } from './env'
import { useStoredJson, writeStored } from './stored'

/**
 * Saved searches (spec §7.1), kept in this browser. Each remembers the
 * listing IDs it last saw; new matches show as a count in the account menu
 * and on the Saved searches page.
 */
export interface SavedSearch { id: string, label: string, params: string, seen: string[], savedAt: string }

const KEY = 'bsvzone.savedSearches'

export function savedSearches (): SavedSearch[] {
  try { return JSON.parse(localStorage.getItem(KEY) ?? '[]') as SavedSearch[] } catch { return [] }
}

function write (list: SavedSearch[]): void {
  writeStored(KEY, JSON.stringify(list))
  window.dispatchEvent(new Event('bsvzone:saved-searches'))
}

const NONE: SavedSearch[] = []
/** The saved searches, kept up to date as they are saved, removed or marked seen. */
export const useSavedSearches = (): SavedSearch[] => useStoredJson<SavedSearch[]>(KEY, NONE)

export function isSaved (params: string): boolean { return savedSearches().some((s) => s.params === params) }

export function saveSearch (label: string, params: string, resultIds: string[]): void {
  write([...savedSearches().filter((s) => s.params !== params), { id: crypto.randomUUID(), label, params, seen: resultIds, savedAt: new Date().toISOString() }])
}

export function removeSearch (params: string): void { write(savedSearches().filter((s) => s.params !== params)) }

export function markSeen (params: string, ids: string[]): void {
  write(savedSearches().map((s) => s.params === params ? { ...s, seen: [...new Set([...s.seen, ...ids])] } : s))
}

/** Listing IDs matching a saved search right now (from the API's search). */
export async function currentMatches (params: string): Promise<Listing[]> {
  const res = await fetch(`${env.apiUrl}/search?${params}&limit=200`, { signal: AbortSignal.timeout(4000) })
  if (!res.ok) return []
  return ((await res.json()) as { results: Listing[] }).results
}

/** New matches per saved search. */
export async function newMatchCounts (): Promise<Map<string, number>> {
  const out = new Map<string, number>()
  for (const s of savedSearches()) {
    try {
      const seen = new Set(s.seen)
      out.set(s.params, (await currentMatches(s.params)).filter((l) => !seen.has(l.id)).length)
    } catch { out.set(s.params, 0) }
  }
  return out
}
