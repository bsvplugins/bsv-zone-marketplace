'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import { bsvToSats, formatBsv, newPhrase, phraseProblem, type WalletBalance, type ZoneWallet } from '@bsvzone/shared'
import { Logo } from '@/components/Icon'
import { BackupSteps, PhraseEntry, PhraseGrid, TestBackup } from '@/components/wallet/Backup'
import { env } from '@/lib/env'
import { Price, useRates } from '@/lib/rates'
import { useBrowserValue } from '@/lib/stored'
import { toast } from '@/lib/toast'
import { useWallet } from '@/lib/wallet'
import { builtinWallet } from '@/lib/wallets/builtin'
import { ASK_ABOVE_CHOICES, askAbove, setAskAbove } from '@/lib/wallets/builtin/approve'
import { WALLET_CHANGED, hasWallet, isBackedUp, readPhrase, removeWallet, saveWallet } from '@/lib/wallets/builtin/device'
import { SITE } from '@/lib/brand'

type View = 'home' | 'create' | 'restore' | 'backup'
const column = { display: 'flex', flexDirection: 'column', gap: 14 } as const
const say = (e: unknown): string => (e instanceof Error ? e.message : String(e))

export default function WalletPage () {
  const { status, adapter, adapterName, connect, disconnect } = useWallet()
  const [exists, setExists] = useState<boolean>()
  const [view, setView] = useState<View>('home')
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [typed, setTyped] = useState('')

  useEffect(() => {
    const load = (): void => { hasWallet().then(setExists).catch(() => setExists(false)) }
    load()
    window.addEventListener(WALLET_CHANGED, load)
    return () => window.removeEventListener(WALLET_CHANGED, load)
  }, [])

  const zone = adapter === 'builtin' && status === 'connected' ? builtinWallet() : undefined
  const other = status === 'connected' && adapter !== 'builtin'

  const create = async (): Promise<void> => {
    setBusy(true); setError(undefined)
    try {
      await saveWallet(newPhrase(), false)
      await connect('builtin')
      setView('backup')
    } catch (e) { setError(say(e)) } finally { setBusy(false) }
  }
  const restore = async (): Promise<void> => {
    const problem = phraseProblem(typed)
    if (problem != null) { setError(problem); return }
    setBusy(true); setError(undefined)
    try {
      // They hold the words already, so this wallet counts as backed up.
      await saveWallet(typed, true)
      setTyped('')
      await connect('builtin')
      setView('home')
    } catch (e) { setError(say(e)) } finally { setBusy(false) }
  }

  return (
    <div className="container" style={{ display: 'flex', justifyContent: 'center' }}>
      <div className="panel" style={{ width: '100%', maxWidth: 520, ...column, gap: 18, borderRadius: 24, borderColor: 'var(--border-strong)' }}>
        <Logo size={34} />

        {exists == null && <span className="muted" role="status">Opening…</span>}

        {exists === false && view === 'home' && (
          <div style={column}>
            <h1 style={{ fontSize: 28 }}>Your {SITE} wallet</h1>
            <p style={{ fontSize: 14, lineHeight: 1.55, color: 'var(--text-3)' }}>
              No BSV wallet? Make one here in a minute. It lives in this browser, the keys never leave your device, and {SITE} never holds your money.
            </p>
            {other && <div className="notice" role="note"><span>You are connected with {adapterName}. You do not need this wallet as well, and making one will switch you to it.</span></div>}
            <button type="button" className="btn btn-gold btn-lg" disabled={busy} onClick={() => { void create() }}>{busy ? 'Making your wallet…' : 'Create a wallet'}</button>
            <button type="button" className="btn btn-lg" onClick={() => { setError(undefined); setView('restore') }}>I have my twelve words</button>
            {error != null && <p className="error" role="alert">{error}</p>}
            <span className="hint">Already have Yours Wallet or another BSV wallet? <Link href="/connect">Connect it instead</Link>.</span>
          </div>
        )}

        {exists === false && view === 'restore' && (
          <form style={column} onSubmit={(e) => { e.preventDefault(); void restore() }}>
            <h1 style={{ fontSize: 26 }}>Bring your wallet back</h1>
            <span style={{ fontSize: 14, lineHeight: 1.5, color: 'var(--text-3)' }}>Type the twelve words you wrote down. They stay on this device.</span>
            <PhraseEntry value={typed} onChange={(v) => { setTyped(v); setError(undefined) }} autoFocus />
            {error != null && <p className="error" role="alert">{error}</p>}
            <button type="submit" className="btn btn-gold btn-lg" disabled={busy || typed.trim() === ''}>{busy ? 'Opening your wallet…' : 'Restore wallet'}</button>
            <button type="button" className="btn" onClick={() => { setError(undefined); setView('home') }}>Back</button>
          </form>
        )}

        {exists === true && zone == null && (
          <div style={column}>
            <h1 style={{ fontSize: 28 }}>Your {SITE} wallet</h1>
            <span style={{ fontSize: 14, lineHeight: 1.5, color: 'var(--text-3)' }}>
              {other ? `There is a ${SITE} wallet on this device, but you are connected with ${adapterName}.` : 'There is a wallet on this device.'}
            </span>
            <button type="button" className="btn btn-gold btn-lg" disabled={status === 'connecting'} onClick={() => { void connect('builtin') }}>{status === 'connecting' ? 'Opening…' : other ? 'Switch to the BSV Zone wallet' : 'Open wallet'}</button>
            {status === 'error' && <p className="error" role="alert">This wallet could not be opened in this browser. If you have your twelve words, remove it and restore from them.</p>}
          </div>
        )}

        {zone != null && view === 'backup' && <BackupSteps onDone={() => { setView('home'); toast('Wallet backed up') }} onLater={() => setView('home')} />}
        {zone != null && view !== 'backup' && <WalletHome zone={zone} onBackup={() => setView('backup')} onRemoved={disconnect} />}
      </div>
    </div>
  )
}

function WalletHome ({ zone, onBackup, onRemoved }: { zone: ZoneWallet, onBackup: () => void, onRemoved: () => void }) {
  const [balance, setBalance] = useState<WalletBalance>()
  const [backedUp, setBackedUp] = useState<boolean>()
  const [refreshing, setRefreshing] = useState(false)
  const [syncError, setSyncError] = useState<string>()
  const [open, setOpen] = useState<'send' | 'test' | 'words' | 'remove'>()

  const load = useCallback(() => {
    zone.balance().then(setBalance).catch(() => {})
    isBackedUp().then(setBackedUp).catch(() => {})
  }, [zone])
  const refresh = useCallback(async () => {
    setRefreshing(true); setSyncError(undefined)
    try { setBalance(await zone.sync()) } catch (e) { setSyncError(say(e)) } finally { setRefreshing(false) }
  }, [zone])

  useEffect(() => {
    load()
    // Ask the network once on opening; the Refresh button does the same on demand.
    zone.sync().then(setBalance).catch((e) => setSyncError(say(e)))
    window.addEventListener(WALLET_CHANGED, load)
    return () => window.removeEventListener(WALLET_CHANGED, load)
  }, [load, zone])

  return (
    <div style={{ ...column, gap: 18 }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <span className="muted" style={{ fontSize: 12, fontWeight: 600, letterSpacing: '0.05em' }}>YOUR BSV ZONE WALLET{env.network === 'testnet' ? ' · TESTNET' : ''}</span>
        <h1 style={{ fontSize: 30 }} aria-live="polite">{balance == null ? '…' : balance.available === 0 ? <span className="mono gold">0 BSV</span> : <Price sats={balance.available} />}</h1>
        {balance != null && balance.pending > 0 && <span className="hint">+ {formatBsv(balance.pending)} arriving. It can be spent after its first confirmation, usually about ten minutes.</span>}
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <button type="button" className="btn" disabled={refreshing} onClick={() => { void refresh() }}>{refreshing ? 'Checking…' : 'Refresh'}</button>
          {syncError != null && <span className="error" role="alert" style={{ fontSize: 13 }}>{syncError}</span>}
        </div>
      </div>

      {backedUp === false && (
        <div className="notice" role="alert" style={{ flexDirection: 'column' }}>
          <span><strong>Not backed up yet.</strong> Write down your twelve words before adding money. Until you do, the wallet will not take money in.</span>
          <button type="button" className="btn btn-gold" style={{ alignSelf: 'flex-start' }} onClick={onBackup}>Back up now</button>
        </div>
      )}

      {backedUp === true && <AddFunds address={zone.address} />}

      <section style={column} aria-labelledby="w-send">
        <h2 id="w-send" style={{ fontSize: 18 }}>Send</h2>
        {open === 'send'
          ? <Send zone={zone} available={balance?.available ?? 0} onClose={() => setOpen(undefined)} />
          : <button type="button" className="btn" style={{ alignSelf: 'flex-start' }} disabled={(balance?.available ?? 0) === 0} onClick={() => setOpen('send')}>Send BSV to an address</button>}
      </section>

      <section style={column} aria-labelledby="w-safety">
        <h2 id="w-safety" style={{ fontSize: 18 }}>Backup and safety</h2>
        {backedUp === true && <span className="pill pill-teal" style={{ alignSelf: 'flex-start' }}>Backed up</span>}
        {open === 'test' && <TestBackup address={zone.address} onClose={() => setOpen(undefined)} />}
        {open === 'words' && <ShowWords onClose={() => setOpen(undefined)} />}
        {open === 'remove' && <Remove balance={balance} backedUp={backedUp === true} onClose={() => setOpen(undefined)} onRemoved={onRemoved} />}
        {(open == null || open === 'send') && (
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {backedUp === true && <button type="button" className="btn" onClick={() => setOpen('test')}>Test my backup</button>}
            {backedUp === true && <button type="button" className="btn" onClick={() => setOpen('words')}>Show my twelve words</button>}
            <button type="button" className="btn" onClick={() => setOpen('remove')}>Remove from this device</button>
          </div>
        )}
        <AskLimit />
        <span className="hint">This is a spending wallet for {SITE}. If you earn a lot here, send what you do not need for spending to a wallet you keep for savings.</span>
      </section>

      <span className="hint">Next: <Link href="/connect">set up your profile</Link>, or <Link href="/">go to {SITE}</Link>.</span>
    </div>
  )
}

type Onramp =
  | { available: true, url: string, provider: string, minEur: number, feeMinPercent: number, feeMaxPercent: number, feeMinEur: number }
  | { available: false, reason: 'off' | 'not-configured' | 'testnet' | 'country' | 'unreachable' }

function AddFunds ({ address }: { address: string }) {
  const { currency } = useRates()
  const [copied, setCopied] = useState(false)
  const [onramp, setOnramp] = useState<Onramp>()
  // Coming back from paying by card (the on-ramp returns people to /wallet?funded=1).
  const returned = useBrowserValue(() => new URLSearchParams(window.location.search).get('funded') === '1', false)

  useEffect(() => {
    let live = true
    fetch(`${env.apiUrl}/onramp?address=${encodeURIComponent(address)}&currency=${currency}`, { signal: AbortSignal.timeout(12_000) })
      .then(async (r) => (r.ok ? await r.json() as Onramp : undefined))
      .then((o) => { if (live) setOnramp(o) })
      .catch(() => {})
    return () => { live = false }
  }, [address, currency])

  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(address)
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
    } catch { toast('Could not copy. Select the address and copy it by hand.') }
  }
  const card = onramp?.available === true ? onramp : undefined
  const pct = (n: number): string => `${Number(n.toFixed(2))}%`
  return (
    <section style={column} aria-labelledby="w-add">
      <h2 id="w-add" style={{ fontSize: 18 }}>Add funds</h2>
      {returned && <p className="success" role="status">Thanks. Your BSV shows here as soon as {card?.provider ?? 'the card provider'} sends it, usually within a few minutes. Press Refresh to check.</p>}
      {card != null && (
        <div style={column}>
          <a className="btn btn-gold btn-lg" href={card.url} target="_blank" rel="noopener noreferrer">Buy BSV with a card</a>
          <span className="hint">
            Card, Apple Pay, Google Pay or bank transfer, through {card.provider}. They check your identity, take the payment and send the BSV straight to this wallet. {SITE} never sees your card or holds your money.
            {card.minEur > 0 ? ` Smallest purchase: about €${Number(card.minEur.toFixed(2))}.` : ''}
            {card.feeMaxPercent > 0 ? ` Their fee: ${pct(card.feeMinPercent)} to ${pct(card.feeMaxPercent)}${card.feeMinEur > 0 ? `, at least €${Number(card.feeMinEur.toFixed(2))}` : ''}.` : ''}
          </span>
        </div>
      )}
      {onramp?.available === false && onramp.reason === 'country' && <span className="hint">Buying BSV with a card is not available where you are yet. You can still send BSV to your address below.</span>}
      <span style={{ fontSize: 14, lineHeight: 1.5, color: 'var(--text-2)' }}>{card != null ? 'Or send' : 'Send'} {env.network === 'testnet' ? 'testnet ' : ''}BSV to this address from an exchange or another wallet. It is always the same address.</span>
      <div className="field">
        <span className="label">Your address</span>
        <span className="mono" translate="no" style={{ padding: '11px 12px', borderRadius: 10, background: 'var(--bg)', border: '1px solid var(--border)', fontSize: 13, color: 'var(--text-2)', overflowWrap: 'anywhere', userSelect: 'all' }}>{address}</span>
      </div>
      <button type="button" className="btn" style={{ alignSelf: 'flex-start' }} onClick={() => { void copy() }}>{copied ? 'Copied' : 'Copy address'}</button>
      <span className="hint">Send only BSV (Bitcoin SV). Other coins sent here are lost.</span>
    </section>
  )
}

function Send ({ zone, available, onClose }: { zone: ZoneWallet, available: number, onClose: () => void }) {
  const [to, setTo] = useState('')
  const [amount, setAmount] = useState('')
  const [all, setAll] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const sats = bsvToSats(Number(amount))
  const valid = to.trim() !== '' && (all || (Number.isFinite(sats) && sats > 0))
  const send = async (): Promise<void> => {
    setBusy(true); setError(undefined)
    try {
      await zone.send(to, all ? 'all' : sats)
      toast('Sent')
      onClose()
    } catch (e) { setError(say(e)) } finally { setBusy(false) }
  }
  return (
    <form style={column} onSubmit={(e) => { e.preventDefault(); void send() }}>
      <div className="field">
        <label htmlFor="send-to">BSV address</label>
        <input id="send-to" className="input mono" autoComplete="off" spellCheck={false} value={to} onChange={(e) => setTo(e.target.value)} />
      </div>
      <div className="field">
        <label htmlFor="send-amount">Amount in BSV</label>
        <input id="send-amount" className="input mono" inputMode="decimal" disabled={all} value={all ? formatBsv(available, { unit: false }) : amount} onChange={(e) => setAmount(e.target.value.replace(',', '.'))} />
        <span className="hint">You have {formatBsv(available)}.</span>
      </div>
      <label style={{ display: 'flex', gap: 10, alignItems: 'center', fontSize: 14, cursor: 'pointer' }}>
        <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} style={{ width: 18, height: 18, accentColor: '#F0B93A' }} />
        <span>Send everything (the network fee comes out of it)</span>
      </label>
      {error != null && <p className="error" role="alert">{error}</p>}
      <div style={{ display: 'flex', gap: 10 }}>
        <button type="submit" className="btn btn-gold" disabled={!valid || busy}>{busy ? 'Sending…' : 'Review and send'}</button>
        <button type="button" className="btn" onClick={onClose}>Cancel</button>
      </div>
      <span className="hint">Sending cannot be undone. Check the address carefully.</span>
    </form>
  )
}

function ShowWords ({ onClose }: { onClose: () => void }) {
  const [words, setWords] = useState<string[]>()
  const [error, setError] = useState<string>()
  return (
    <div style={column}>
      {words == null
        ? (
          <>
            <span style={{ fontSize: 14, lineHeight: 1.5, color: 'var(--text-2)' }}>Anyone who sees these words can take the money in this wallet. Make sure nobody can see your screen.</span>
            <button type="button" className="btn btn-gold" style={{ alignSelf: 'flex-start' }} onClick={() => { readPhrase().then((p) => setWords(p.split(' '))).catch((e) => setError(say(e))) }}>Show them</button>
          </>
          )
        : <PhraseGrid words={words} />}
      {error != null && <p className="error" role="alert">{error}</p>}
      <button type="button" className="btn" style={{ alignSelf: 'flex-start' }} onClick={onClose}>{words == null ? 'Cancel' : 'Hide'}</button>
    </div>
  )
}

function Remove ({ balance, backedUp, onClose, onRemoved }: { balance?: WalletBalance, backedUp: boolean, onClose: () => void, onRemoved: () => void }) {
  const [sure, setSure] = useState(false)
  const [error, setError] = useState<string>()
  const holding = (balance?.available ?? 0) + (balance?.pending ?? 0)
  const remove = async (): Promise<void> => {
    try {
      await removeWallet()
      onRemoved()
      toast('Wallet removed from this device')
    } catch (e) { setError(say(e)) }
  }
  return (
    <div style={column}>
      <span style={{ fontSize: 14, lineHeight: 1.5, color: 'var(--text-2)' }}>
        This takes the wallet off this browser. {holding > 0 ? `The ${formatBsv(holding)} in it stays where it is, and only your twelve words can reach it afterwards.` : 'Your twelve words can bring it back later.'}
      </span>
      {!backedUp && holding > 0 && <p className="error" role="alert">This wallet holds money and is not backed up. Back it up first, or the money will be lost.</p>}
      <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', fontSize: 14, cursor: 'pointer' }}>
        <input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} style={{ flex: 'none', width: 18, height: 18, margin: '1px 0 0', accentColor: '#F0B93A' }} />
        <span>{backedUp ? 'I have my twelve words written down.' : 'I understand this wallet cannot be brought back.'}</span>
      </label>
      {error != null && <p className="error" role="alert">{error}</p>}
      <div style={{ display: 'flex', gap: 10 }}>
        <button type="button" className="btn" style={{ color: 'var(--red-ink)' }} disabled={!sure || (!backedUp && holding > 0)} onClick={() => { void remove() }}>Remove wallet</button>
        <button type="button" className="btn" onClick={onClose}>Keep it</button>
      </div>
    </div>
  )
}

function AskLimit () {
  const [limit, setLimit] = useState<number>(() => (typeof window === 'undefined' ? 0 : askAbove()))
  return (
    <div className="field">
      <label htmlFor="ask-above">Ask me before paying</label>
      <select id="ask-above" className="input" value={limit} onChange={(e) => { const n = Number(e.target.value); setAskAbove(n); setLimit(n) }}>
        {ASK_ABOVE_CHOICES.map((n) => <option key={n} value={n}>{n === 0 ? 'Every time' : `More than ${formatBsv(n)}`}</option>)}
        {!ASK_ABOVE_CHOICES.includes(limit as typeof ASK_ABOVE_CHOICES[number]) && <option value={limit}>More than {formatBsv(limit)}</option>}
      </select>
      <span className="hint">Smaller payments, such as the receipt kept after a purchase, go through without asking.</span>
    </div>
  )
}
