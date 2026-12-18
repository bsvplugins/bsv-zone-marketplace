import { fromBase64, toBase64, type ChainOutput, type ZoneChain } from '@bsvzone/shared'
import { env } from '../../env'

/** The built-in wallet's view of the network: the BSV Zone API relays, and stores nothing (routes/walletchain.ts). */
async function ask<T> (path: string, init?: RequestInit): Promise<T> {
  let res: Response
  try {
    res = await fetch(`${env.apiUrl}${path}`, { ...init, signal: AbortSignal.timeout(45_000) })
  } catch {
    throw new Error('BSV Zone could not be reached. Check your connection and try again.')
  }
  const data = await res.json().catch(() => undefined) as (T & { error?: string }) | undefined
  if (!res.ok || data == null) throw new Error(data?.error ?? 'BSV Zone could not be reached. Try again shortly.')
  return data
}

export const apiChain: ZoneChain = {
  unspent: async (lockingScript) => (await ask<{ outputs: ChainOutput[] }>(`/wallet/unspent/${lockingScript}`)).outputs,
  beef: async (txid) => fromBase64((await ask<{ beef: string }>(`/wallet/beef/${txid}`)).beef),
  broadcast: async (beef, txid) => {
    await ask('/wallet/broadcast', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ beef: toBase64(beef), txid }) })
  },
  height: async () => (await ask<{ height: number }>('/wallet/height')).height
}
