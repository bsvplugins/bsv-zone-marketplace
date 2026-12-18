'use client'

import { createContext, useContext, useEffect, useState, type ReactNode, useId } from 'react'
import type { FiatCode, Rates } from '@bsvzone/shared'
import { FIAT_CODES, formatBsv, formatFiat } from '@bsvzone/shared'
import { apiGet } from './api'
import { useStoredString, writeStored } from './stored'

interface RatesState {
  rates?: Rates
  currency: FiatCode
  setCurrency: (c: FiatCode) => void
}

const RatesContext = createContext<RatesState>({ currency: 'USD', setCurrency: () => {} })
const STORAGE_KEY = 'bsvzone.currency'

/** Live BSV rates (from the API) and the viewer's chosen display currency. */
export function RatesProvider ({ children }: { children: ReactNode }) {
  const [rates, setRates] = useState<Rates>()
  const saved = useStoredString(STORAGE_KEY)
  const currency: FiatCode = saved != null && (FIAT_CODES as readonly string[]).includes(saved) ? saved as FiatCode : 'USD'

  useEffect(() => {
    const load = (): void => { apiGet<Rates>('/rates').then(setRates).catch(() => {}) }
    load()
    const t = setInterval(load, 5 * 60 * 1000)
    return () => clearInterval(t)
  }, [])

  const setCurrency = (c: FiatCode): void => { writeStored(STORAGE_KEY, c) }

  return <RatesContext.Provider value={{ rates, currency, setCurrency }}>{children}</RatesContext.Provider>
}

export const useRates = (): RatesState => useContext(RatesContext)

/** BSV price with the viewer's fiat equivalent, e.g. "0.0042 BSV ≈ $0.22". */
export function Price ({ sats, prefix, showFiat = true }: { sats: number; prefix?: string; showFiat?: boolean }) {
  const { rates, currency } = useRates()
  if (sats === 0) return <span className="mono gold">Free</span>
  return (
    <span>
      <span className="mono gold">{prefix != null ? `${prefix} ` : ''}{formatBsv(sats)}</span>
      {showFiat && rates != null && <span className="muted" style={{ fontSize: '0.85em' }}> ≈ {formatFiat(sats, rates.bsv[currency], currency)}</span>}
    </span>
  )
}

export function CurrencySelect () {
  const { currency, setCurrency } = useRates()
  const id = useId()
  return (
    <>
      <label htmlFor={id} className="sr-only">Display currency</label>
      <select id={id} className="select" style={{ minHeight: 44 }} value={currency} onChange={(e) => setCurrency(e.target.value as FiatCode)}>
        {FIAT_CODES.map((c) => <option key={c} value={c}>{c}</option>)}
      </select>
    </>
  )
}

/** Just the viewer's fiat equivalent ("≈ $0.22"), or nothing while rates load or for free items. */
export function FiatPrice ({ sats, prefix = '' }: { sats: number, prefix?: string }) {
  const { rates, currency } = useRates()
  if (sats === 0 || rates == null) return null
  return <span>{prefix}≈ {formatFiat(sats, rates.bsv[currency], currency)}</span>
}
