'use client'

import { useState } from 'react'
import { cleanPhrase, isPhraseWord, keysFromPhrase, phraseProblem, quizPositions } from '@bsvzone/shared'
import { env } from '@/lib/env'
import { markBackedUp, readPhrase } from '@/lib/wallets/builtin/device'
import { SITE } from '@/lib/brand'

const wordInput = { autoComplete: 'off', autoCorrect: 'off', autoCapitalize: 'none', spellCheck: false } as const

/** The twelve words, numbered. Kept out of page translation and hidden until asked for. */
export function PhraseGrid ({ words }: { words: string[] }) {
  return (
    <ol translate="no" className="phrase-grid" aria-label="Your twelve recovery words, in order">
      {words.map((w, i) => (
        <li key={i}><span className="muted">{i + 1}</span><strong className="mono">{w}</strong></li>
      ))}
    </ol>
  )
}

/**
 * Backing up (spec §3.3): see the words, write them down, then prove it by
 * typing three of them back. Only then may the wallet take money in.
 */
export function BackupSteps ({ onDone, onLater }: { onDone: () => void, onLater?: () => void }) {
  const [step, setStep] = useState<'ready' | 'words' | 'quiz'>('ready')
  const [words, setWords] = useState<string[]>([])
  const [written, setWritten] = useState(false)
  const [positions, setPositions] = useState<number[]>([])
  const [typed, setTyped] = useState<Record<number, string>>({})
  const [error, setError] = useState<string>()

  const show = async (): Promise<void> => {
    try {
      setWords((await readPhrase()).split(' '))
      setStep('words')
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }
  const startQuiz = (): void => { setPositions(quizPositions()); setTyped({}); setError(undefined); setStep('quiz') }
  const check = async (): Promise<void> => {
    const wrong = positions.filter((p) => cleanPhrase(typed[p] ?? '') !== words[p])
    if (wrong.length > 0) {
      setError(`Word ${wrong.map((p) => p + 1).join(' and ')} ${wrong.length === 1 ? 'does' : 'do'} not match. Check what you wrote down, or go back and look again.`)
      return
    }
    await markBackedUp()
    setWords([])
    onDone()
  }

  if (step === 'ready') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <h2 style={{ fontSize: 20 }}>Back up your wallet</h2>
        <p style={{ fontSize: 14, lineHeight: 1.55, color: 'var(--text-2)' }}>
          Your wallet is twelve words. Write them on paper, in order, and keep the paper somewhere safe. On a new phone or computer, those words bring your wallet and your money back.
        </p>
        <div className="notice" role="note">
          <span>
            <strong>{SITE} cannot reset this for you.</strong> We never see your words and keep no copy. If you lose this device, or clear this browser’s data, and do not have the words, the money in the wallet is gone. Anyone who sees the words can take it, so never type them anywhere but here and never send them to anyone.
          </span>
        </div>
        <span className="hint">It takes about two minutes. Make sure nobody can see your screen.</span>
        <button type="button" className="btn btn-gold btn-lg" onClick={() => { void show() }}>Show my twelve words</button>
        {onLater != null && <button type="button" className="btn" onClick={onLater}>Do this later</button>}
        {onLater != null && <span className="hint" style={{ textAlign: 'center' }}>Until you back up, the wallet will not take money in.</span>}
        {error != null && <p className="error" role="alert">{error}</p>}
      </div>
    )
  }

  if (step === 'words') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <h2 style={{ fontSize: 20 }}>Write these down, in order</h2>
        <PhraseGrid words={words} />
        <span className="hint">Paper is safest. A photo or a note on this device is lost with the device, and anything in the cloud can be read by whoever gets into that account.</span>
        <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', fontSize: 14, cursor: 'pointer' }}>
          <input type="checkbox" checked={written} onChange={(e) => setWritten(e.target.checked)} style={{ flex: 'none', width: 18, height: 18, margin: '1px 0 0', accentColor: '#F0B93A' }} />
          <span>I have written down all twelve words, in order.</span>
        </label>
        <button type="button" className="btn btn-gold btn-lg" disabled={!written} onClick={startQuiz}>Next: check my copy</button>
      </div>
    )
  }

  return (
    <form style={{ display: 'flex', flexDirection: 'column', gap: 14 }} onSubmit={(e) => { e.preventDefault(); void check() }}>
      <h2 style={{ fontSize: 20 }}>Check your copy</h2>
      <span style={{ fontSize: 14, lineHeight: 1.5, color: 'var(--text-2)' }}>Type these three words from what you wrote down.</span>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 10 }}>
        {positions.map((p, i) => (
          <div className="field" key={p}>
            <label htmlFor={`quiz-${p}`}>Word {p + 1}</label>
            <input id={`quiz-${p}`} className="input mono" style={{ minWidth: 0 }} autoFocus={i === 0} {...wordInput} value={typed[p] ?? ''} onChange={(e) => { setTyped((t) => ({ ...t, [p]: e.target.value })); setError(undefined) }} />
          </div>
        ))}
      </div>
      {error != null && <p className="error" role="alert">{error}</p>}
      <button type="submit" className="btn btn-gold btn-lg" disabled={positions.some((p) => (typed[p] ?? '').trim() === '')}>Finish backup</button>
      <button type="button" className="btn" onClick={() => { setError(undefined); setStep('words') }}>Look at the words again</button>
    </form>
  )
}

/** A box for typing all twelve words, saying what is wrong as you go. */
export function PhraseEntry ({ value, onChange, autoFocus = false }: { value: string, onChange: (v: string) => void, autoFocus?: boolean }) {
  const words = cleanPhrase(value).split(' ').filter(Boolean)
  // While typing, only complain about finished words: the last one may be half-typed.
  const settled = /\s$/.test(value) || words.length === 12 ? words : words.slice(0, -1)
  const unknown = settled.filter((w) => !isPhraseWord(w))
  return (
    <div className="field">
      <label htmlFor="phrase">Your twelve words, in order</label>
      <textarea id="phrase" className="input mono" rows={3} autoFocus={autoFocus} {...wordInput} placeholder="word1 word2 word3 …" value={value} onChange={(e) => onChange(e.target.value)} style={{ resize: 'vertical', lineHeight: 1.6 }} />
      <span className="hint" aria-live="polite">
        {unknown.length > 0 ? `Not a recovery word: ${unknown.join(', ')}. Check the spelling.` : `${words.length} of 12 words`}
      </span>
    </div>
  )
}

/** "Test my backup": type the words and learn whether they open this wallet, without moving anything. */
export function TestBackup ({ address, onClose }: { address: string, onClose: () => void }) {
  const [typed, setTyped] = useState('')
  const [result, setResult] = useState<{ ok: boolean, text: string }>()
  const network = env.network
  const test = (): void => {
    const problem = phraseProblem(typed)
    if (problem != null) { setResult({ ok: false, text: problem }); return }
    const matches = keysFromPhrase(typed).funds.toPublicKey().toAddress(network === 'mainnet' ? 'mainnet' : 'testnet') === address
    setResult(matches
      ? { ok: true, text: 'Your backup works. These words open this wallet.' }
      : { ok: false, text: 'Those are real recovery words, but for a different wallet. Check the order, or back up again.' })
    if (matches) setTyped('')
  }
  const ready = cleanPhrase(typed).split(' ').filter(Boolean).length === 12
  return (
    <form style={{ display: 'flex', flexDirection: 'column', gap: 12 }} onSubmit={(e) => { e.preventDefault(); test() }}>
      <span style={{ fontSize: 14, lineHeight: 1.5, color: 'var(--text-2)' }}>Type the words from your paper copy. Nothing is sent or moved; this only checks them against the wallet on this device.</span>
      <PhraseEntry value={typed} onChange={(v) => { setTyped(v); setResult(undefined) }} autoFocus />
      {result != null && <p className={result.ok ? 'success' : 'error'} role="status">{result.text}</p>}
      <div style={{ display: 'flex', gap: 10 }}>
        <button type="submit" className="btn btn-gold" disabled={!ready}>Test my backup</button>
        <button type="button" className="btn" onClick={onClose}>Close</button>
      </div>
    </form>
  )
}
