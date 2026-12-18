'use client'

import { migrateLegacyStorage } from './legacy-storage'
import type { AuthFetch, WalletInterface } from '@bsv/sdk'
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { env } from './env'
import type { AdapterId } from './wallets'

/**
 * The wallet adapters and the BSV library are about a megabyte of script, and
 * most visitors browse without a wallet. They load the first time someone
 * connects (or had a wallet connected last time), not with every page.
 */
type Loaded = { adapters: typeof import('./wallets'), builtin: typeof import('./wallets/builtin'), sdk: typeof import('@bsv/sdk') }
let loading: Promise<Loaded> | undefined
let loaded: Loaded | undefined
function loadWalletCode (): Promise<Loaded> {
  loading ??= Promise.all([import('./wallets'), import('./wallets/builtin'), import('@bsv/sdk')])
    .then(([adapters, builtin, sdk]) => { loaded = { adapters, builtin, sdk }; return loaded })
    .catch((e) => { loading = undefined; throw e })
  return loading
}
/** Nothing to close unless the wallet code was ever loaded. */
const closeBuiltin = (): void => { loaded?.builtin.closeBuiltin() }

type Status = 'disconnected' | 'connecting' | 'connected' | 'error'

interface WalletState {
  status: Status
  error?: string
  /** Which wallet adapter is connected. */
  adapter?: AdapterId
  adapterName?: string
  wallet?: WalletInterface
  identityKey?: string
  authFetch?: AuthFetch
  connect: (adapter: AdapterId) => Promise<void>
  disconnect: () => void
}

const WalletContext = createContext<WalletState | undefined>(undefined)
if (typeof window !== 'undefined') migrateLegacyStorage()

const LAST_ADAPTER_KEY = 'bsvzone.wallet'

function readLast (): AdapterId | undefined {
  try { return (window.localStorage.getItem(LAST_ADAPTER_KEY) as AdapterId | null) ?? undefined } catch { return undefined }
}
function writeLast (id?: AdapterId): void {
  try {
    if (id == null) window.localStorage.removeItem(LAST_ADAPTER_KEY)
    else window.localStorage.setItem(LAST_ADAPTER_KEY, id)
  } catch { /* storage unavailable */ }
}

/**
 * Connects the user's wallet through one of the adapters in lib/wallets
 * (spec §3.1). Every adapter yields a BRC-100 wallet interface, so checkout,
 * encryption, receipts and earnings work the same for all of them.
 */
export function WalletProvider ({ children }: { children: ReactNode }): ReactNode {
  const [status, setStatus] = useState<Status>('disconnected')
  const [error, setError] = useState<string>()
  const [adapter, setAdapter] = useState<AdapterId>()
  const [wallet, setWallet] = useState<WalletInterface>()
  const [identityKey, setIdentityKey] = useState<string>()
  const [adapterName, setAdapterName] = useState<string>()
  const [authFetch, setAuthFetch] = useState<AuthFetch>()

  const connect = useCallback(async (id: AdapterId) => {
    setStatus('connecting')
    setError(undefined)
    let code: Loaded
    try { code = await loadWalletCode() } catch { setError('The wallet code could not be loaded. Check your connection and try again.'); setStatus('error'); return }
    const a = code.adapters.getAdapter(id)
    if (a == null) { setStatus('disconnected'); return }
    // Drop the previous wallet first: a failed switch must not keep acting as the old account.
    closeBuiltin()
    setWallet(undefined)
    setAuthFetch(undefined)
    setIdentityKey(undefined)
    setAdapter(id)
    setAdapterName(a.name)
    try {
      const c = await a.connect(env.originator)
      setWallet(c.wallet)
      setAuthFetch(new code.sdk.AuthFetch(c.wallet))
      setIdentityKey(c.identityKey)
      setStatus('connected')
      writeLast(id)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      setStatus('error')
    }
  }, [])

  const disconnect = useCallback(() => {
    closeBuiltin()
    setWallet(undefined)
    setAuthFetch(undefined)
    setIdentityKey(undefined)
    setAdapter(undefined)
    setAdapterName(undefined)
    setStatus('disconnected')
    writeLast(undefined)
  }, [])

  // Reconnect the wallet used last time, if it is still reachable. Visitors who never connected load nothing.
  useEffect(() => {
    const last = readLast()
    if (last == null) return
    loadWalletCode()
      .then(async (code) => { const a = code.adapters.getAdapter(last); if (a != null && await a.detect() === 'available') void connect(a.id) })
      .catch(() => {})
  }, [connect])

  const value = useMemo<WalletState>(
    () => ({ status, error, adapter, adapterName, wallet, identityKey, authFetch, connect, disconnect }),
    [status, error, adapter, adapterName, wallet, identityKey, authFetch, connect, disconnect]
  )

  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>
}

export function useWallet (): WalletState {
  const ctx = useContext(WalletContext)
  if (ctx == null) throw new Error('useWallet must be used inside <WalletProvider>')
  return ctx
}
