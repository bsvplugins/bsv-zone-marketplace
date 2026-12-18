import {
  Beef, HD, Mnemonic, P2PKH, PrivateKey, ProtoWallet, Random, Transaction, UnlockingScript, Utils, LockingScript
} from '@bsv/sdk'
import type {
  AbortActionArgs, AbortActionResult, AuthenticatedResult, CreateActionArgs, CreateActionResult, GetHeightResult,
  GetNetworkResult, GetVersionResult, InternalizeActionArgs, InternalizeActionResult, ListActionsResult,
  ListOutputsArgs, ListOutputsResult, RelinquishOutputArgs, RelinquishOutputResult, SignActionArgs, SignActionResult,
  WalletInterface
} from '@bsv/sdk'

/**
 * The BSV Zone built-in wallet (spec §3.3): a wallet made in the browser for
 * people who arrive without one.
 *
 * Everything is derived from twelve words, and nothing about the wallet is
 * kept on a server. So that the words alone bring the money back on a new
 * device, the wallet keeps its balance at ONE address derived from them:
 * change always returns there, and payments received at one-off keys (sales,
 * refunds) are moved there. A fresh device finds the balance by asking the
 * chain what that address holds.
 */

// ---------------------------------------------------------------- recovery phrase

export const PHRASE_WORDS = 12
/** Where the money lives: the standard BSV path, so the same words open the balance in other wallets. */
const FUNDS_PATH = "m/44'/236'/0'/0/0"
/** The account ID. Kept apart from the money key so signing in never touches it. */
const IDENTITY_PATH = "m/44'/236'/1'/0/0"

/** Twelve new words from the browser's secure random source. */
export const newPhrase = (): string => Mnemonic.fromRandom(128).toString()

/** Lower-case, single-spaced: what people type or paste, tidied. */
export const cleanPhrase = (typed: string): string => typed.toLowerCase().replace(/[^a-z]+/g, ' ').trim()

const wordSet = new Set<string>(new Mnemonic().Wordlist.value)
/** Is this one of the 2,048 words a phrase can contain? */
export const isPhraseWord = (word: string): boolean => wordSet.has(word)

/** Why a typed phrase cannot be used, or undefined when it is good. */
export function phraseProblem (typed: string): string | undefined {
  const words = cleanPhrase(typed).split(' ').filter(Boolean)
  if (words.length !== PHRASE_WORDS) return `A recovery phrase has ${PHRASE_WORDS} words. You entered ${words.length}.`
  const unknown = words.filter((w) => !isPhraseWord(w))
  if (unknown.length > 0) return `Not a recovery word: ${unknown.join(', ')}. Check the spelling.`
  try {
    if (!new Mnemonic().fromString(words.join(' ')).check()) return 'Those words do not make a valid phrase. Check their order and spelling.'
  } catch {
    return 'Those words do not make a valid phrase. Check their order and spelling.'
  }
  return undefined
}

export interface PhraseKeys { identity: PrivateKey, funds: PrivateKey }

export function keysFromPhrase (phrase: string): PhraseKeys {
  const clean = cleanPhrase(phrase)
  const problem = phraseProblem(clean)
  if (problem != null) throw new Error(problem)
  const root = HD.fromSeed(new Mnemonic().fromString(clean).toSeed())
  return { identity: root.derive(IDENTITY_PATH).privKey, funds: root.derive(FUNDS_PATH).privKey }
}

/** Positions (0-based, ascending) to quiz when checking someone wrote their phrase down. */
export function quizPositions (count = 3): number[] {
  const picked = new Set<number>()
  while (picked.size < count) picked.add(Random(1)[0] % PHRASE_WORDS)
  return [...picked].sort((a, b) => a - b)
}

// ---------------------------------------------------------------- storage and chain

/** An output the wallet can spend. */
export interface WalletCoin {
  /** txid.vout */
  outpoint: string
  satoshis: number
  /** Locking script, hex. */
  lockingScript: string
  /** Set for a payment received at a one-off key (BRC-29); absent for the wallet's own address. */
  derivation?: { prefix: string, suffix: string, sender: string }
  /** Block height, or 0 while unconfirmed. */
  height: number
  /** The chain has listed this output at the wallet's address. */
  seen?: boolean
  /** This device made it (change from its own payment), so it already holds the transactions needed to spend it. */
  own?: boolean
  /** Its stored proof reaches a block. */
  proven?: boolean
  /** When this device first learned of it (ms). */
  at: number
}

/** A 1-sat token the wallet keeps in a named basket (receipts, licences, listings). */
export interface WalletToken {
  outpoint: string
  satoshis: number
  lockingScript: string
  basket: string
  customInstructions?: string
  tags?: string[]
}

/** Where one device keeps what it knows. Nothing here leaves the device. */
export interface ZoneWalletStore {
  coins: () => Promise<WalletCoin[]>
  putCoins: (coins: WalletCoin[]) => Promise<void>
  removeCoins: (outpoints: string[]) => Promise<void>
  /** Outpoints this device has spent, with when (ms). */
  spent: () => Promise<Record<string, number>>
  setSpent: (spent: Record<string, number>) => Promise<void>
  tokens: (basket: string) => Promise<WalletToken[]>
  putToken: (token: WalletToken) => Promise<void>
  removeToken: (outpoint: string) => Promise<void>
  /** A transaction with the proofs needed to spend from it (BEEF). */
  beef: (txid: string) => Promise<number[] | undefined>
  putBeef: (txid: string, beef: number[]) => Promise<void>
}

export interface ChainOutput { txid: string, vout: number, satoshis: number, height: number }

/** The wallet's view of the network. */
export interface ZoneChain {
  /** Unspent outputs paying this locking script (hex). */
  unspent: (lockingScript: string) => Promise<ChainOutput[]>
  /** BEEF for a mined transaction. Throws while it is unconfirmed. */
  beef: (txid: string) => Promise<number[]>
  /** Send a transaction to miners. Throws if they refuse it. */
  broadcast: (beef: number[], txid: string) => Promise<void>
  height: () => Promise<number>
}

/** What the person is asked to approve before money leaves the wallet. */
export interface SpendRequest {
  description: string
  /** Everything leaving the wallet: payments plus the network fee. */
  satoshis: number
  fee: number
  outputs: Array<{ satoshis: number, description: string }>
}

export interface ZoneWalletOptions {
  phrase: string
  network: 'mainnet' | 'testnet'
  store: ZoneWalletStore
  chain: ZoneChain
  /** Ask the person; resolve true to go ahead. Without it every spend is refused. */
  approve?: (request: SpendRequest) => Promise<boolean>
  /** A reason receiving is not allowed yet (no backup), or undefined. */
  receiveBlocked?: () => string | undefined
  /**
   * Run one piece of work at a time across everything sharing this device's store (other tabs).
   * Without it, two tabs can pick the same coin; the network refuses the second payment.
   */
  exclusive?: <T>(work: () => Promise<T>) => Promise<T>
  /** Called whenever the balance may have changed. */
  onChange?: () => void
  now?: () => number
}

export interface WalletBalance {
  /** Spendable now. */
  available: number
  /** Arrived but waiting for its first confirmation. */
  pending: number
}

/** Network fee rate, satoshis per 1,000 bytes. */
export const FEE_SATS_PER_KB = 100
/** One-off-key payments are moved to the wallet's address once they add up to this. */
export const SWEEP_AT_SATS = 2_000
/** How long a coin this device made may go unlisted by the chain before it is treated as gone. */
const UNSEEN_GRACE_MS = 30 * 60_000
/** BRC-29 payment protocol. */
const PAYMENT_PROTOCOL: [2, string] = [2, '3241645161d8']
const P2PKH_INPUT_BYTES = 148
const P2PKH_OUTPUT_BYTES = 34

const varint = (n: number): number => (n < 253 ? 1 : n < 0x10000 ? 3 : 5)
const unsupported = (): never => { throw new Error('The BSV Zone wallet does not support this') }

interface Planned {
  tx: Transaction
  txid?: string
  spent: WalletCoin[]
  /** Indexes of the wallet's own inputs, with the key that signs each. */
  mine: Array<{ index: number, key: PrivateKey, coin: WalletCoin }>
  change?: { vout: number, satoshis: number }
  tokens: WalletToken[]
  noSend: boolean
}

export class ZoneWallet extends ProtoWallet {
  readonly network: 'mainnet' | 'testnet'
  readonly identityKey: string
  readonly address: string
  private readonly funds: PrivateKey
  private readonly identity: PrivateKey
  private readonly fundsScript: string
  private readonly store: ZoneWalletStore
  private readonly chain: ZoneChain
  private readonly opts: ZoneWalletOptions
  private readonly pending = new Map<string, Planned>()
  private queue: Promise<unknown> = Promise.resolve()

  constructor (opts: ZoneWalletOptions) {
    const keys = keysFromPhrase(opts.phrase)
    super(keys.identity)
    this.opts = opts
    this.network = opts.network
    this.identity = keys.identity
    this.funds = keys.funds
    this.identityKey = keys.identity.toPublicKey().toString()
    this.address = keys.funds.toPublicKey().toAddress(opts.network === 'mainnet' ? 'mainnet' : 'testnet')
    this.fundsScript = new P2PKH().lock(keys.funds.toPublicKey().toHash() as number[]).toHex()
    this.store = opts.store
    this.chain = opts.chain
  }

  private now (): number { return (this.opts.now ?? Date.now)() }
  private changed (): void { try { this.opts.onChange?.() } catch { /* a listener's problem */ } }

  /** One wallet operation at a time, so two spends never pick the same coin. */
  private async lock<T> (work: () => Promise<T>): Promise<T> {
    const guarded = this.opts.exclusive != null ? async () => await (this.opts.exclusive as NonNullable<ZoneWalletOptions['exclusive']>)(work) : work
    const run = this.queue.then(guarded, guarded)
    this.queue = run.catch(() => {})
    return await run
  }

  // -------------------------------------------------------------- balance

  async balance (): Promise<WalletBalance> {
    let available = 0; let pending = 0
    for (const c of await this.store.coins()) {
      if (this.spendable(c)) available += c.satoshis
      else pending += c.satoshis
    }
    return { available, pending }
  }

  /** A coin can be spent once this device holds a proof chain for it: its own change, a claimed payment, or a mined deposit. */
  private spendable (c: WalletCoin): boolean {
    return c.proven === true || c.derivation != null || c.own === true
  }

  /**
   * Bring this device's view in line with the chain: learn of deposits, fetch
   * proofs for what has been mined, and drop what was spent elsewhere.
   * `strict` trusts the chain completely (used after a refused payment).
   */
  async sync (strict = false): Promise<WalletBalance> {
    return await this.lock(async () => await this.syncNow(strict))
  }

  private async syncNow (strict: boolean): Promise<WalletBalance> {
    const listed = await this.chain.unspent(this.fundsScript)
    const onChain = new Map(listed.map((o) => [`${o.txid}.${o.vout}`, o]))
    const spent = await this.store.spent()
    const coins = await this.store.coins()
    const known = new Map(coins.map((c) => [c.outpoint, c]))
    const put: WalletCoin[] = []
    const remove: string[] = []

    for (const [outpoint, o] of onChain) {
      if (spent[outpoint] != null && !strict) continue
      const have = known.get(outpoint)
      const coin: WalletCoin = have ?? { outpoint, satoshis: o.satoshis, lockingScript: this.fundsScript, height: 0, at: this.now() }
      const before = JSON.stringify(coin)
      coin.seen = true
      coin.height = o.height
      if (o.height > 0 && coin.proven !== true) {
        try {
          await this.store.putBeef(o.txid, await this.chain.beef(o.txid))
          coin.proven = true
        } catch { /* proof not served yet: try again next time */ }
      }
      if (have == null || JSON.stringify(coin) !== before) put.push(coin)
    }
    for (const c of coins) {
      if (c.derivation != null) {
        // One-off-key payments are not listed under the wallet's address; ask about each only when being strict.
        if (strict && !(await this.chain.unspent(c.lockingScript)).some((o) => `${o.txid}.${o.vout}` === c.outpoint)) remove.push(c.outpoint)
        continue
      }
      if (onChain.has(c.outpoint)) continue
      // Listed before and gone now: spent from another device. Never listed: give the network time, unless strict.
      if (c.seen === true || strict || this.now() - c.at > UNSEEN_GRACE_MS) remove.push(c.outpoint)
    }
    // Forget spends the chain has caught up with.
    const stillSpent: Record<string, number> = {}
    for (const [outpoint, at] of Object.entries(spent)) if (onChain.has(outpoint) && !strict) stillSpent[outpoint] = at
    if (put.length > 0) await this.store.putCoins(put)
    if (remove.length > 0) await this.store.removeCoins(remove)
    if (Object.keys(stillSpent).length !== Object.keys(spent).length) await this.store.setSpent(stillSpent)
    if (put.length > 0 || remove.length > 0) this.changed()
    return await this.balance()
  }

  // -------------------------------------------------------------- spending

  private keyFor (c: WalletCoin): PrivateKey {
    if (c.derivation == null) return this.funds
    const deriver = this.keyDeriver
    if (deriver == null) throw new Error('Wallet keys are not available')
    return deriver.derivePrivateKey(PAYMENT_PROTOCOL, `${c.derivation.prefix} ${c.derivation.suffix}`, c.derivation.sender)
  }

  private async sourceOf (txid: string): Promise<Transaction> {
    let beef = await this.store.beef(txid)
    if (beef == null) {
      beef = await this.chain.beef(txid)
      await this.store.putBeef(txid, beef)
    }
    const tx = Beef.fromBinary(beef).findAtomicTransaction(txid)
    if (tx == null) throw new Error('The wallet is missing a transaction it needs. Refresh the balance and try again.')
    return tx
  }

  /**
   * Build a transaction: the caller's inputs and outputs, then enough of the
   * wallet's coins to pay for them, with the rest returned to the wallet's address.
   */
  private async plan (args: CreateActionArgs, o: { sendAllTo?: string, internal?: boolean } = {}): Promise<Planned> {
    const tx = new Transaction(args.version ?? 1, [], [], args.lockTime ?? 0)
    const inputBeef = args.inputBEEF != null ? Beef.fromBinary(args.inputBEEF) : undefined
    let callerSats = 0
    let size = 10
    for (const input of args.inputs ?? []) {
      const [txid, vout] = input.outpoint.split('.')
      const source = inputBeef?.findAtomicTransaction(txid)
      if (source == null) throw new Error(`The transaction for input ${input.outpoint} was not supplied`)
      const index = Number(vout)
      callerSats += source.outputs[index]?.satoshis ?? 0
      const unlockingScript = input.unlockingScript != null ? UnlockingScript.fromHex(input.unlockingScript) : undefined
      const length = unlockingScript != null ? unlockingScript.toBinary().length : (input.unlockingScriptLength ?? 107)
      size += 40 + varint(length) + length
      tx.addInput({ sourceTransaction: source, sourceOutputIndex: index, sequence: input.sequenceNumber ?? 0xffffffff, unlockingScript })
    }
    let outSats = 0
    const tokens: Array<Omit<WalletToken, 'outpoint'> & { vout: number }> = []
    for (const [vout, output] of (args.outputs ?? []).entries()) {
      const script = LockingScript.fromHex(output.lockingScript)
      const length = script.toBinary().length
      size += 8 + varint(length) + length
      outSats += output.satoshis
      tx.addOutput({ lockingScript: script, satoshis: output.satoshis })
      if (output.basket != null) tokens.push({ vout, satoshis: output.satoshis, lockingScript: output.lockingScript, basket: output.basket, customInstructions: output.customInstructions, tags: output.tags })
    }

    const fee = (bytes: number): number => Math.ceil(bytes * FEE_SATS_PER_KB / 1000)
    const coins = (await this.store.coins()).filter((c) => this.spendable(c))
    // One-off-key payments first, so every spend also gathers them at the wallet's address; then oldest proven coins.
    const order = [
      ...coins.filter((c) => c.derivation != null),
      ...coins.filter((c) => c.derivation == null).sort((a, b) => Number(b.proven === true) - Number(a.proven === true) || b.satoshis - a.satoshis)
    ]
    const chosen: WalletCoin[] = []
    let inSats = callerSats
    const everything = o.sendAllTo != null || o.internal === true
    for (const c of order) {
      const settled = inSats >= outSats + fee(size + P2PKH_OUTPUT_BYTES)
      if (!everything && settled && c.derivation == null) break
      chosen.push(c)
      inSats += c.satoshis
      size += P2PKH_INPUT_BYTES
    }
    const withChange = fee(size + P2PKH_OUTPUT_BYTES)
    if (inSats < outSats + fee(size) || (everything && inSats <= withChange)) {
      const short = outSats + withChange - inSats
      throw new Error(everything ? 'There is not enough in the wallet to cover the network fee.' : `Not enough in your wallet: ${short.toLocaleString('en-US')} more satoshis needed. Add funds and try again.`)
    }

    const mine: Planned['mine'] = []
    for (const c of chosen) {
      const [txid, vout] = c.outpoint.split('.')
      tx.addInput({ sourceTransaction: await this.sourceOf(txid), sourceOutputIndex: Number(vout), sequence: 0xffffffff })
      mine.push({ index: tx.inputs.length - 1, key: this.keyFor(c), coin: c })
    }
    let change: Planned['change']
    const left = inSats - outSats - withChange
    if (left > 0) {
      const script = o.sendAllTo ?? this.fundsScript
      tx.addOutput({ lockingScript: LockingScript.fromHex(script), satoshis: left })
      if (o.sendAllTo == null) change = { vout: tx.outputs.length - 1, satoshis: left }
    }
    const paidFee = inSats - outSats - (left > 0 ? left : 0)

    if (o.internal !== true) {
      const leaving = outSats + paidFee + (o.sendAllTo != null ? left : 0) - callerSats
      const request: SpendRequest = {
        description: args.description,
        satoshis: Math.max(leaving, 0),
        fee: paidFee,
        outputs: [
          ...(args.outputs ?? []).map((out) => ({ satoshis: out.satoshis, description: out.outputDescription })),
          ...(o.sendAllTo != null ? [{ satoshis: left, description: 'Sent out of the wallet' }] : [])
        ]
      }
      if (this.opts.approve == null || !(await this.opts.approve(request))) throw new Error('Payment cancelled')
    }
    return {
      tx,
      spent: chosen,
      mine,
      change,
      tokens: tokens.map((t) => ({ outpoint: `.${t.vout}`, satoshis: t.satoshis, lockingScript: t.lockingScript, basket: t.basket, customInstructions: t.customInstructions, tags: t.tags })),
      noSend: args.options?.noSend === true
    }
  }

  private async signMine (p: Planned): Promise<void> {
    // Signing reads the other inputs' outpoints, so give unsigned ones an empty script first.
    for (const input of p.tx.inputs) input.unlockingScript ??= new UnlockingScript()
    for (const m of p.mine) {
      const template = new P2PKH().unlock(m.key, 'all', false, m.coin.satoshis, LockingScript.fromHex(m.coin.lockingScript))
      p.tx.inputs[m.index].unlockingScript = await template.sign(p.tx, m.index)
    }
  }

  /** Send the signed transaction and record what it changed. */
  private async settle (p: Planned): Promise<{ txid: string, tx: number[] }> {
    const txid = p.tx.id('hex')
    const beef = p.tx.toBEEF()
    if (!p.noSend) {
      try {
        await this.chain.broadcast(beef, txid)
      } catch (e) {
        // Most often a coin this device thought it had was spent elsewhere: fall back to what the chain says.
        await this.syncNow(true).catch(() => {})
        throw new Error(`The network did not accept the payment${e instanceof Error && e.message !== '' ? ` (${e.message})` : ''}. Your balance has been refreshed; try again.`)
      }
    }
    await this.store.putBeef(txid, beef)
    const spent = await this.store.spent()
    for (const c of p.spent) spent[c.outpoint] = this.now()
    await this.store.setSpent(spent)
    await this.store.removeCoins(p.spent.map((c) => c.outpoint))
    if (p.change != null) {
      await this.store.putCoins([{ outpoint: `${txid}.${p.change.vout}`, satoshis: p.change.satoshis, lockingScript: this.fundsScript, height: 0, own: true, at: this.now() }])
    }
    for (const t of p.tokens) await this.store.putToken({ ...t, outpoint: `${txid}${t.outpoint}` })
    this.changed()
    return { txid, tx: p.tx.toAtomicBEEF() }
  }

  async createAction (args: CreateActionArgs): Promise<CreateActionResult> {
    return await this.lock(async () => {
      const p = await this.plan(args)
      const waiting = p.tx.inputs.some((input, i) => input.unlockingScript == null && !p.mine.some((m) => m.index === i))
      if (waiting) {
        // The caller signs its own inputs (tokens it is spending) and comes back through signAction.
        for (const input of p.tx.inputs) input.unlockingScript ??= new UnlockingScript()
        const reference = Utils.toBase64(Random(12))
        this.pending.set(reference, p)
        return { signableTransaction: { tx: p.tx.toAtomicBEEF(), reference } }
      }
      await this.signMine(p)
      return await this.settle(p)
    })
  }

  async signAction (args: SignActionArgs): Promise<SignActionResult> {
    return await this.lock(async () => {
      const p = this.pending.get(args.reference)
      if (p == null) throw new Error('That transaction is no longer waiting to be signed')
      this.pending.delete(args.reference)
      for (const [index, spend] of Object.entries(args.spends)) {
        const input = p.tx.inputs[Number(index)]
        if (input == null) throw new Error(`There is no input ${index}`)
        input.unlockingScript = UnlockingScript.fromHex(spend.unlockingScript)
        if (spend.sequenceNumber != null) input.sequence = spend.sequenceNumber
      }
      await this.signMine(p)
      if (args.options?.noSend === true) p.noSend = true
      return await this.settle(p)
    })
  }

  async abortAction (args: AbortActionArgs): Promise<AbortActionResult> {
    this.pending.delete(args.reference)
    return { aborted: true }
  }

  /** Pay an address from the wallet: an amount, or everything it holds. */
  async send (address: string, satoshis: number | 'all'): Promise<{ txid: string }> {
    const script = addressScript(address, this.network)
    return await this.lock(async () => {
      const p = satoshis === 'all'
        ? await this.plan({ description: 'Send everything out of the wallet' }, { sendAllTo: script })
        : await this.plan({ description: 'Send from the wallet', outputs: [{ satoshis, lockingScript: script, outputDescription: `To ${address}` }] })
      await this.signMine(p)
      return { txid: (await this.settle(p)).txid }
    })
  }

  /** Move payments received at one-off keys to the wallet's own address, so the twelve words alone can find them. */
  async sweep (): Promise<boolean> {
    return await this.lock(async () => await this.sweepNow())
  }

  private async sweepNow (): Promise<boolean> {
    const loose = (await this.store.coins()).filter((c) => c.derivation != null)
    if (loose.reduce((n, c) => n + c.satoshis, 0) < SWEEP_AT_SATS) return false
    try {
      const p = await this.plan({ description: 'Gather received payments' }, { internal: true })
      await this.signMine(p)
      await this.settle(p)
      return true
    } catch {
      return false
    }
  }

  // -------------------------------------------------------------- receiving

  async internalizeAction (args: InternalizeActionArgs): Promise<InternalizeActionResult> {
    const blocked = this.opts.receiveBlocked?.()
    if (blocked != null) throw new Error(blocked)
    return await this.lock(async () => {
      const beef = Beef.fromBinary(args.tx)
      const txid = beef.atomicTxid ?? beef.txs[beef.txs.length - 1]?.txid
      const tx = txid != null ? beef.findTxid(txid)?.tx : undefined
      if (txid == null || tx == null) throw new Error('The payment transaction could not be read')
      const spent = await this.store.spent()
      const have = new Set((await this.store.coins()).map((c) => c.outpoint))
      const coins: WalletCoin[] = []
      for (const o of args.outputs) {
        const output = tx.outputs[o.outputIndex]
        if (output == null) throw new Error(`The payment has no output ${o.outputIndex}`)
        const outpoint = `${txid}.${o.outputIndex}`
        const lockingScript = output.lockingScript.toHex()
        if (o.protocol === 'basket insertion') {
          if (o.insertionRemittance == null) throw new Error('Basket details are missing')
          await this.store.putToken({ outpoint, satoshis: output.satoshis ?? 0, lockingScript, basket: o.insertionRemittance.basket, customInstructions: o.insertionRemittance.customInstructions, tags: o.insertionRemittance.tags })
          continue
        }
        const r = o.paymentRemittance
        if (r == null) throw new Error('Payment details are missing')
        const derivation = { prefix: r.derivationPrefix, suffix: r.derivationSuffix, sender: r.senderIdentityKey }
        const coin: WalletCoin = { outpoint, satoshis: output.satoshis ?? 0, lockingScript, derivation, height: 0, at: this.now() }
        const expected = new P2PKH().lock(this.keyFor(coin).toPublicKey().toHash() as number[]).toHex()
        if (expected !== lockingScript) throw new Error('That payment was not made to this wallet')
        if (have.has(outpoint) || spent[outpoint] != null) continue
        coins.push(coin)
      }
      if (coins.length > 0) {
        await this.store.putBeef(txid, beef.toBinary())
        await this.store.putCoins(coins)
        this.changed()
        await this.sweepNow()
      }
      return { accepted: true }
    })
  }

  // -------------------------------------------------------------- baskets

  async listOutputs (args: ListOutputsArgs): Promise<ListOutputsResult> {
    const all = await this.store.tokens(args.basket)
    const wanted = args.tags ?? []
    const matching = wanted.length === 0
      ? all
      : all.filter((t) => (args.tagQueryMode === 'all' ? wanted.every((w) => t.tags?.includes(w)) : wanted.some((w) => t.tags?.includes(w))))
    const offset = args.offset ?? 0
    const page = matching.slice(offset, offset + (args.limit ?? 10))
    return {
      totalOutputs: matching.length,
      outputs: page.map((t) => ({
        outpoint: t.outpoint,
        satoshis: t.satoshis,
        spendable: true,
        ...(args.include === 'locking scripts' ? { lockingScript: t.lockingScript } : {}),
        ...(args.includeCustomInstructions === true && t.customInstructions != null ? { customInstructions: t.customInstructions } : {}),
        ...(args.includeTags === true && t.tags != null ? { tags: t.tags } : {})
      }))
    }
  }

  async relinquishOutput (args: RelinquishOutputArgs): Promise<RelinquishOutputResult> {
    await this.store.removeToken(args.output)
    return { relinquished: true }
  }

  // -------------------------------------------------------------- the rest of the wallet interface

  async isAuthenticated (): Promise<AuthenticatedResult> { return { authenticated: true } }
  async waitForAuthentication (): Promise<AuthenticatedResult> { return { authenticated: true } }
  async getHeight (): Promise<GetHeightResult> { return { height: await this.chain.height() } }
  async getNetwork (): Promise<GetNetworkResult> { return { network: this.network } }
  async getVersion (): Promise<GetVersionResult> { return { version: 'bsvzone-1.0.0' } }
  async listActions (): Promise<ListActionsResult> { return { totalActions: 0, actions: [] } }
  async getHeaderForHeight (): Promise<never> { return unsupported() }
  async acquireCertificate (): Promise<never> { return unsupported() }
  async listCertificates (): Promise<{ totalCertificates: number, certificates: [] }> { return { totalCertificates: 0, certificates: [] } }
  async proveCertificate (): Promise<never> { return unsupported() }
  async relinquishCertificate (): Promise<never> { return unsupported() }
  async discoverByIdentityKey (): Promise<{ totalCertificates: number, certificates: [] }> { return { totalCertificates: 0, certificates: [] } }
  async discoverByAttributes (): Promise<{ totalCertificates: number, certificates: [] }> { return { totalCertificates: 0, certificates: [] } }

  /** This wallet as the standard interface the rest of BSV Zone talks to. */
  asWallet (): WalletInterface { return this as unknown as WalletInterface }
}

/** The locking script (hex) that pays a BSV address, refusing addresses for the other network. */
export function addressScript (address: string, network: 'mainnet' | 'testnet'): string {
  let decoded: { prefix: number[] | string, data: number[] | string }
  try {
    decoded = Utils.fromBase58Check(address.trim())
  } catch {
    throw new Error('That is not a valid BSV address')
  }
  const prefix = (decoded.prefix as number[])[0]
  const data = decoded.data as number[]
  if (data.length !== 20 || (prefix !== 0x00 && prefix !== 0x6f)) throw new Error('That is not a valid BSV address')
  if ((prefix === 0x00) !== (network === 'mainnet')) throw new Error(network === 'mainnet' ? 'That is a testnet address' : 'That is a mainnet address; this site is on testnet')
  return new P2PKH().lock(data).toHex()
}

/** A wallet store held in memory (tests, and browsers with storage switched off). */
export function memoryWalletStore (): ZoneWalletStore {
  const coins = new Map<string, WalletCoin>()
  const tokens = new Map<string, WalletToken>()
  const beefs = new Map<string, number[]>()
  let spent: Record<string, number> = {}
  return {
    coins: async () => [...coins.values()].map((c) => ({ ...c })),
    putCoins: async (list) => { for (const c of list) coins.set(c.outpoint, { ...c }) },
    removeCoins: async (list) => { for (const o of list) coins.delete(o) },
    spent: async () => ({ ...spent }),
    setSpent: async (s) => { spent = { ...s } },
    tokens: async (basket) => [...tokens.values()].filter((t) => t.basket === basket),
    putToken: async (t) => { tokens.set(t.outpoint, t) },
    removeToken: async (o) => { tokens.delete(o) },
    beef: async (txid) => beefs.get(txid),
    putBeef: async (txid, beef) => { beefs.set(txid, beef) }
  }
}
