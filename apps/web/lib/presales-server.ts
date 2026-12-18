import type { PresaleView } from '@bsvzone/shared'
import { env } from './env'

/** Pre-sales from the API (server components). With a creator key, includes ended ones. */
export async function loadPresales (creator?: string): Promise<PresaleView[]> {
  try {
    const q = creator != null && /^0[23][0-9a-f]{64}$/i.test(creator) ? `?creator=${creator}&all=1` : ''
    const res = await fetch(`${env.apiUrl}/presales${q}`, { cache: 'no-store', signal: AbortSignal.timeout(2000) })
    return res.ok ? ((await res.json()) as PresaleView[]) : []
  } catch {
    return []
  }
}
