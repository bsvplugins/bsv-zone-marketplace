'use client'

import { useStoredJson, writeStored } from './stored'

/** "Save for later" (audit phase 2): kept in this browser, shown in the Offline library page. */
export interface SavedItem { id: string, title: string, kind: string, href: string, savedAt: string }
const KEY = 'bsvzone.savedItems'
const NONE: SavedItem[] = []

/** Everything saved for later, kept up to date as items are saved or removed. */
export const useSavedItems = (): SavedItem[] => useStoredJson<SavedItem[]>(KEY, NONE)
/** Whether one item is saved for later. */
export const useIsSaved = (id: string | undefined): boolean => useSavedItems().some((s) => s.id === id)

export function savedItems (): SavedItem[] {
  try { return JSON.parse(localStorage.getItem(KEY) ?? '[]') as SavedItem[] } catch { return [] }
}
export function isSavedItem (id: string): boolean { return savedItems().some((s) => s.id === id) }
export function toggleSavedItem (item: Omit<SavedItem, 'savedAt'>): boolean {
  const all = savedItems()
  const on = all.some((s) => s.id === item.id)
  const next = on ? all.filter((s) => s.id !== item.id) : [{ ...item, savedAt: new Date().toISOString() }, ...all].slice(0, 200)
  writeStored(KEY, JSON.stringify(next))
  return !on
}
