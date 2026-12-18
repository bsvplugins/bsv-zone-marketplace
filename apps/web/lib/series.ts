import type { SeriesView } from '@bsvzone/shared'
import { env } from './env'

export interface SeriesSummary { id: string, title: string, creatorKey: string, count: number, bundlePriceSats?: number, updatedAt: string }
export interface SeriesPlace { id: string, title: string, index: number, count: number, bundlePriceSats?: number, previous?: { id: string, title: string, kind: string }, next?: { id: string, title: string, kind: string } }

const get = async <T,>(path: string, fallback: T): Promise<T> => {
  try {
    const res = await fetch(`${env.apiUrl}${path}`, { next: { revalidate: 30 }, signal: AbortSignal.timeout(2000) })
    return res.ok ? (await res.json()) as T : fallback
  } catch { return fallback }
}

/** A series with its listings (spec §13.16), or undefined if there is none. */
export const getSeries = async (id: string): Promise<SeriesView | undefined> => await get<SeriesView | undefined>(`/series/${encodeURIComponent(id)}`, undefined)
/** The series a listing belongs to, with its place in each. */
export const seriesOfListing = async (listingId: string): Promise<SeriesPlace[]> => await get<SeriesPlace[]>(`/listings/${encodeURIComponent(listingId)}/series`, [])
/** A creator's series, or every series when no creator is given. */
export const listSeries = async (creatorKey?: string): Promise<SeriesSummary[]> => await get<SeriesSummary[]>(`/series${creatorKey != null ? `?creator=${creatorKey}` : ''}`, [])
