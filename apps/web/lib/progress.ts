'use client'

import { useMemo } from 'react'
import { useStoredJson } from './stored'

/** Where you stopped watching or listening, kept on this device only. */
export interface Progress { id: string, title: string, kind: string, href: string, at: number, duration: number, updatedAt: number }

const KEY = 'bsvzone.progress'
const NONE: Progress[] = []
const all = (): Progress[] => { try { return JSON.parse(localStorage.getItem(KEY) ?? '[]') as Progress[] } catch { return [] } }
const unfinished = (list: Progress[]): Progress[] => list.filter((p) => p.duration > 0 && p.at / p.duration > 0.03 && p.at / p.duration < 0.95).sort((a, b) => b.updatedAt - a.updatedAt)

export function saveProgress (p: Omit<Progress, 'updatedAt'>): void {
  try {
    const rest = all().filter((x) => x.id !== p.id)
    localStorage.setItem(KEY, JSON.stringify([{ ...p, updatedAt: Date.now() }, ...rest].slice(0, 30)))
  } catch { /* storage unavailable */ }
}

/** Unfinished items, most recent first (between 3% and 95% through). */
export function inProgress (): Progress[] { return unfinished(all()) }

/** The same list for a component: empty on the server and until the page has loaded. */
export function useInProgress (): Progress[] {
  const list = useStoredJson<Progress[]>(KEY, NONE)
  return useMemo(() => unfinished(list), [list])
}
