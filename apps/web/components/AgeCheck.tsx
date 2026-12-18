'use client'

import { useState } from 'react'
import { isOldEnough, isValidBirthDate } from '@bsvzone/shared'
import { useStoredString, writeStored } from '@/lib/stored'
import { SITE } from '@/lib/brand'

/** Remembered in this browser: the answer passed, or a refusal that is not offered again. */
export const AGE_OK_KEY = 'bsvzone.age.ok'
export const AGE_REFUSED_KEY = 'bsvzone.age.refused'
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/**
 * Neutral age question before sign-up (spec §11.7). It asks for a date of
 * birth with no default and no hint of the age needed, as the US FTC expects
 * of an age screen. Under 18 is refused, and the refusal is kept in this
 * browser so the question is not offered again. The date is never stored or
 * sent: only "passed" or "refused" is kept, in this browser.
 */
export function useAgeStatus (): 'unknown' | 'ok' | 'refused' {
  const refused = useStoredString(AGE_REFUSED_KEY)
  const ok = useStoredString(AGE_OK_KEY)
  return refused === '1' ? 'refused' : ok === '1' ? 'ok' : 'unknown'
}

export function AgeCheck () {
  const [day, setDay] = useState('')
  const [month, setMonth] = useState('')
  const [year, setYear] = useState('')
  const [error, setError] = useState<string>()
  const thisYear = new Date().getFullYear()
  const submit = (): void => {
    const b = { year: Number(year), month: Number(month), day: Number(day) }
    if (!isValidBirthDate(b)) { setError('Enter a real date.'); return }
    if (isOldEnough(b)) writeStored(AGE_OK_KEY, '1'); else writeStored(AGE_REFUSED_KEY, '1')
  }
  return (
    <form className="field" style={{ gap: 10 }} onSubmit={(e) => { e.preventDefault(); submit() }}>
      <fieldset style={{ border: 0, padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
        <legend style={{ fontSize: 14, fontWeight: 600, marginBottom: 8 }}>What is your date of birth?</legend>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.6fr 1.2fr', gap: 8 }}>
          <select className="select" aria-label="Day" value={day} onChange={(e) => setDay(e.target.value)} required>
            <option value="">Day</option>
            {Array.from({ length: 31 }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}
          </select>
          <select className="select" aria-label="Month" value={month} onChange={(e) => setMonth(e.target.value)} required>
            <option value="">Month</option>
            {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
          </select>
          <select className="select" aria-label="Year" value={year} onChange={(e) => setYear(e.target.value)} required>
            <option value="">Year</option>
            {Array.from({ length: thisYear - 1900 + 1 }, (_, i) => thisYear - i).map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
        </div>
      </fieldset>
      <span className="hint">We don’t store your date of birth or send it anywhere.</span>
      {error != null && <p className="error" role="alert" style={{ margin: 0 }}>{error}</p>}
      <button type="submit" className="btn btn-light" style={{ alignSelf: 'flex-start' }} disabled={day === '' || month === '' || year === ''}>Continue</button>
    </form>
  )
}

/** Shown, in place of the sign-up form, to someone who is too young. */
export function AgeRefused () {
  return (
    <div className="notice" role="status" style={{ flexDirection: 'column', gap: 6 }}>
      <strong>Sorry, you can’t create a {SITE} account.</strong>
      <span style={{ fontSize: 14, lineHeight: 1.5 }}>You need to be 18 or over to create an account, publish, buy or comment. You can still browse and watch free content.</span>
    </div>
  )
}
