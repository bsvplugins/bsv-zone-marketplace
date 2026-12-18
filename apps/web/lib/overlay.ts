import { LookupResolver, TopicBroadcaster, type Broadcaster, type BroadcastFailure, type BroadcastResponse, type Transaction } from '@bsv/sdk'
import { LISTING_LOOKUP_SERVICE, SOCIAL_LOOKUP_SERVICE, TAKEDOWN_LOOKUP_SERVICE } from '@bsvzone/shared'
import { env } from './env'

/**
 * Overlay access. Hosts are found through SHIP/SLAP as usual; when
 * NEXT_PUBLIC_OVERLAY_URL names our own host, it is also asked directly, so a
 * freshly deployed host works before its advertisements have spread. Answers
 * are still checked token by token, so an extra host cannot add fake records.
 */
const extraHosts = (): Record<string, string[]> | undefined => {
  const url = env.overlayUrl
  if (url === '') return undefined
  // ls_ship lets the broadcaster find our host's own SHIP advertisements.
  return Object.fromEntries([LISTING_LOOKUP_SERVICE, SOCIAL_LOOKUP_SERVICE, TAKEDOWN_LOOKUP_SERVICE, 'ls_ship', 'ls_slap'].map((s) => [s, [url]]))
}

export const overlayResolver = (): LookupResolver => new LookupResolver({ networkPreset: env.network, additionalHosts: extraHosts() })

/**
 * Publishing a listing, a social action or a takedown. Hosts are found through
 * SHIP advertisements; if none can be found (our host has not advertised yet,
 * or its adverts lapsed), the transaction goes straight to our own overlay host
 * instead of failing. A host that was found and refused the transaction is not
 * retried.
 */
export const overlayBroadcaster = (topics: string[]): Broadcaster =>
  withOwnHost(new TopicBroadcaster(topics, { networkPreset: env.network, resolver: overlayResolver() }), topics, env.overlayUrl)

/** Codes that mean "no host could be found", as opposed to "a host refused it". */
const DISCOVERY_FAILURES = new Set(['ERR_NO_HOSTS_INTERESTED'])

export function withOwnHost (primary: Broadcaster, topics: string[], hostUrl: string, fetcher: typeof fetch = fetch): Broadcaster {
  return {
    broadcast: async (tx: Transaction): Promise<BroadcastResponse | BroadcastFailure> => {
      let first: BroadcastResponse | BroadcastFailure | undefined
      let discoveryFailed = false
      try {
        first = await primary.broadcast(tx)
        if (first.status === 'success') return first
        discoveryFailed = DISCOVERY_FAILURES.has(first.code)
      } catch (e) {
        // The SHIP lookup itself failed (no tracker answered).
        discoveryFailed = true
        first = { status: 'error', code: 'ERR_SHIP_LOOKUP', description: e instanceof Error ? e.message : String(e) }
      }
      if (!discoveryFailed || hostUrl === '') return first
      return await submitToHost(tx, topics, hostUrl, fetcher)
    }
  }
}

/** The overlay submit call (the same request TopicBroadcaster makes to each host it finds). */
async function submitToHost (tx: Transaction, topics: string[], hostUrl: string, fetcher: typeof fetch): Promise<BroadcastResponse | BroadcastFailure> {
  const txid = tx.id('hex')
  let res: Response
  try {
    res = await fetcher(`${hostUrl.replace(/\/+$/, '')}/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream', 'X-Topics': topics.join(',') },
      body: new Uint8Array(tx.toBEEF()),
      redirect: 'error',
      signal: AbortSignal.timeout(30_000)
    })
  } catch (e) {
    return { status: 'error', code: 'ERR_OVERLAY_UNREACHABLE', txid, description: `The BSV Zone overlay could not be reached: ${e instanceof Error ? e.message : String(e)}` }
  }
  const steak = (await res.json().catch(() => undefined)) as Record<string, { outputsToAdmit?: number[], coinsToRetain?: number[], coinsRemoved?: number[] }> | undefined
  if (!res.ok || steak == null || typeof steak !== 'object') {
    return { status: 'error', code: `ERR_OVERLAY_${res.status}`, txid, description: 'The BSV Zone overlay did not accept the transaction' }
  }
  // Every topic must be acknowledged: something admitted, kept or spent (an unlike or unfollow admits nothing new).
  const missing = topics.filter((t) => {
    const s = steak[t]
    return s == null || ((s.outputsToAdmit?.length ?? 0) === 0 && (s.coinsToRetain?.length ?? 0) === 0 && (s.coinsRemoved?.length ?? 0) === 0)
  })
  if (missing.length > 0) return { status: 'error', code: 'ERR_NOT_ADMITTED', txid, description: `The overlay did not admit this transaction for ${missing.join(', ')}` }
  return { status: 'success', txid, message: 'Sent to the BSV Zone overlay' }
}
