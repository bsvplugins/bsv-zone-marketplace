import { cleanPhrase, type WalletCoin, type WalletToken, type ZoneWalletStore } from '@bsvzone/shared'

/**
 * What the built-in wallet keeps on this device (spec §3.3), in IndexedDB.
 *
 * The recovery phrase is sealed with an AES key the browser will not export:
 * a copy of the browser's files does not give up the words. Nothing here is
 * sent anywhere; the only backup is the twelve words the person writes down.
 */

const DB = 'bsvzone-wallet'
const STORES = ['meta', 'coins', 'tokens', 'beef'] as const
type StoreName = typeof STORES[number]

function open (): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1)
    req.onupgradeneeded = () => {
      const d = req.result
      d.createObjectStore('meta')
      d.createObjectStore('coins', { keyPath: 'outpoint' })
      d.createObjectStore('tokens', { keyPath: 'outpoint' })
      d.createObjectStore('beef')
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error ?? new Error('This browser would not open wallet storage'))
  })
}

async function run<T> (store: StoreName, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await open()
  try {
    return await new Promise<T>((resolve, reject) => {
      const t = d.transaction(store, mode)
      const r = fn(t.objectStore(store))
      // Resolve when the write is durable, not merely queued.
      t.oncomplete = () => resolve(r.result)
      t.onerror = () => reject(t.error ?? r.error)
      t.onabort = () => reject(t.error ?? new Error('Wallet storage was interrupted'))
    })
  } finally {
    d.close()
  }
}

const getMeta = async <T,>(key: string): Promise<T | undefined> => await run<T | undefined>('meta', 'readonly', (s) => s.get(key) as IDBRequest<T | undefined>)
const putMeta = async (key: string, value: unknown): Promise<void> => { await run('meta', 'readwrite', (s) => s.put(value, key)) }

interface Sealed { iv: Uint8Array<ArrayBuffer>, data: ArrayBuffer }

/** Announced whenever the wallet on this device is made, removed, backed up or changes balance. */
export const WALLET_CHANGED = 'bsvzone:wallet'
export const walletChanged = (): void => { window.dispatchEvent(new Event(WALLET_CHANGED)) }

/** Is there a built-in wallet on this device? */
export async function hasWallet (): Promise<boolean> {
  try {
    return (await getMeta<Sealed>('phrase')) != null
  } catch {
    return false
  }
}

/** Seal a recovery phrase on this device. Refuses to replace a wallet that is already here. */
export async function saveWallet (phrase: string, backedUp: boolean): Promise<void> {
  if (await hasWallet()) throw new Error('There is already a wallet on this device. Remove it first.')
  const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(cleanPhrase(phrase)))
  await putMeta('key', key)
  await putMeta('backedUp', backedUp)
  await putMeta('phrase', { iv, data } satisfies Sealed)
  // Ask the browser not to clear this storage when the disk runs low.
  try { await navigator.storage?.persist?.() } catch { /* best effort */ }
  walletChanged()
}

/** The recovery phrase, for opening the wallet or showing it for backup. */
export async function readPhrase (): Promise<string> {
  const [key, sealed] = [await getMeta<CryptoKey>('key'), await getMeta<Sealed>('phrase')]
  if (key == null || sealed == null) throw new Error('There is no wallet on this device')
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: sealed.iv }, key, sealed.data))
}

export const isBackedUp = async (): Promise<boolean> => (await getMeta<boolean>('backedUp')) === true
export async function markBackedUp (): Promise<void> {
  await putMeta('backedUp', true)
  backedUpNow = true
  walletChanged()
}

/** Kept in step with storage so the wallet can check without waiting. */
let backedUpNow = false
export const backedUpCached = (): boolean => backedUpNow
export async function loadBackedUp (): Promise<boolean> {
  backedUpNow = await isBackedUp()
  return backedUpNow
}

/**
 * Coins belong to one network. When the site moves from testnet to mainnet the
 * same twelve words open a mainnet wallet, so what this device remembered about
 * testnet coins is dropped; the words and the backup flag stay. Returns true
 * when something was cleared.
 */
export async function matchNetwork (network: string): Promise<boolean> {
  const stored = await getMeta<string>('network')
  if (stored === network) return false
  // A wallet saved before this check existed was made on testnet.
  const was = stored ?? 'testnet'
  if (was !== network) {
    const d = await open()
    try {
      await new Promise<void>((resolve, reject) => {
        const t = d.transaction(['coins', 'tokens', 'beef', 'meta'], 'readwrite')
        for (const name of ['coins', 'tokens', 'beef'] as const) t.objectStore(name).clear()
        t.objectStore('meta').delete('spent')
        t.oncomplete = () => resolve()
        t.onerror = () => reject(t.error)
        t.onabort = () => reject(t.error)
      })
    } finally {
      d.close()
    }
  }
  await putMeta('network', network)
  return was !== network
}

/** Take the wallet off this device. The money stays on chain, reachable with the twelve words. */
export async function removeWallet (): Promise<void> {
  const d = await open()
  try {
    await new Promise<void>((resolve, reject) => {
      const t = d.transaction([...STORES], 'readwrite')
      for (const name of STORES) t.objectStore(name).clear()
      t.oncomplete = () => resolve()
      t.onerror = () => reject(t.error)
      t.onabort = () => reject(t.error)
    })
  } finally {
    d.close()
  }
  backedUpNow = false
  walletChanged()
}

export const deviceStore: ZoneWalletStore = {
  coins: async () => await run<WalletCoin[]>('coins', 'readonly', (s) => s.getAll() as IDBRequest<WalletCoin[]>),
  putCoins: async (coins) => {
    const d = await open()
    try {
      await new Promise<void>((resolve, reject) => {
        const t = d.transaction('coins', 'readwrite')
        for (const c of coins) t.objectStore('coins').put(c)
        t.oncomplete = () => resolve()
        t.onerror = () => reject(t.error)
        t.onabort = () => reject(t.error)
      })
    } finally { d.close() }
  },
  removeCoins: async (outpoints) => {
    const d = await open()
    try {
      await new Promise<void>((resolve, reject) => {
        const t = d.transaction('coins', 'readwrite')
        for (const o of outpoints) t.objectStore('coins').delete(o)
        t.oncomplete = () => resolve()
        t.onerror = () => reject(t.error)
        t.onabort = () => reject(t.error)
      })
    } finally { d.close() }
  },
  spent: async () => (await getMeta<Record<string, number>>('spent')) ?? {},
  setSpent: async (spent) => { await putMeta('spent', spent) },
  tokens: async (basket) => (await run<WalletToken[]>('tokens', 'readonly', (s) => s.getAll() as IDBRequest<WalletToken[]>)).filter((t) => t.basket === basket),
  putToken: async (token) => { await run('tokens', 'readwrite', (s) => s.put(token)) },
  removeToken: async (outpoint) => { await run('tokens', 'readwrite', (s) => s.delete(outpoint)) },
  beef: async (txid) => {
    const b = await run<Uint8Array | undefined>('beef', 'readonly', (s) => s.get(txid) as IDBRequest<Uint8Array | undefined>)
    return b != null ? Array.from(b) : undefined
  },
  putBeef: async (txid, beef) => { await run('beef', 'readwrite', (s) => s.put(Uint8Array.from(beef), txid)) }
}
