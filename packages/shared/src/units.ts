import { SATS_PER_BSV } from './protocol.js'

export const bsvToSats = (bsv: number): number => Math.round(bsv * SATS_PER_BSV)

/** Format satoshis as a BSV string, e.g. 420000 → "0.0042 BSV". */
export function formatBsv (sats: number, opts: { unit?: boolean } = {}): string {
  if (sats === 0) return 'Free'
  const bsv = (sats / SATS_PER_BSV).toFixed(8).replace(/0+$/, '').replace(/\.$/, '')
  const padded = bsv.includes('.') && bsv.split('.')[1].length < 4 ? Number(bsv).toFixed(4) : bsv
  return opts.unit === false ? padded : `${padded} BSV`
}

export const shortKey = (key: string, head = 4, tail = 4): string =>
  key.length <= head + tail + 1 ? key : `${key.slice(0, head)}…${key.slice(-tail)}`

const fiatFormat: Record<string, Intl.NumberFormat> = {}

/** Format a sats amount in fiat, e.g. formatFiat(420000, 52.3, 'AUD') → "A$0.22". */
export function formatFiat (sats: number, bsvPrice: number, code: string, locale = 'en-US'): string {
  fiatFormat[`${locale}-${code}`] ??= new Intl.NumberFormat(locale, { style: 'currency', currency: code, maximumFractionDigits: code === 'JPY' ? 0 : 2 })
  const amount = (sats / 100_000_000) * bsvPrice
  // A real price that rounds to nothing must not read as "$0.00": say it is under the smallest unit instead.
  const smallest = code === 'JPY' ? 1 : 0.01
  if (sats > 0 && amount < smallest / 2) return `under ${fiatFormat[`${locale}-${code}`].format(smallest)}`
  return fiatFormat[`${locale}-${code}`].format(amount)
}
