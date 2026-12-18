'use client'

import { Icon } from './Icon'

export interface SplitRow { identityKey: string, pct: string, label: string }

/** Team split rows: identity key, name and share. Used on Publish and Start a pre-sale. */
export function TeamSplitEditor ({ rows, setRows, error, note }: { rows: SplitRow[], setRows: (r: SplitRow[]) => void, error?: string, note?: string }) {
  return (
    <div className="section" style={{ gap: 12 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 }}>
        <h3 style={{ fontSize: 16 }}>Who gets paid</h3>
        <span className="hint">Shares of what remains after the 1% platform fee</span>
      </div>
      {rows.map((r, i) => (
        <div key={i} style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 3fr) minmax(0, 1.4fr) 90px 44px', gap: 8, alignItems: 'end' }}>
          <div className="field">
            <label htmlFor={`pk-${i}`}>Identity key</label>
            <input id={`pk-${i}`} className="input mono" style={{ fontSize: 12 }} placeholder="02… or 03…" value={r.identityKey} onChange={(e) => setRows(rows.map((x, j) => j === i ? { ...x, identityKey: e.target.value } : x))} />
          </div>
          <div className="field">
            <label htmlFor={`lb-${i}`}>Name</label>
            <input id={`lb-${i}`} className="input" placeholder="e.g. Editor" value={r.label} onChange={(e) => setRows(rows.map((x, j) => j === i ? { ...x, label: e.target.value } : x))} />
          </div>
          <div className="field">
            <label htmlFor={`pc-${i}`}>Share %</label>
            <input id={`pc-${i}`} className="input mono" inputMode="decimal" value={r.pct} onChange={(e) => setRows(rows.map((x, j) => j === i ? { ...x, pct: e.target.value } : x))} />
          </div>
          <button type="button" className="btn btn-icon" aria-label={`Remove payee ${i + 1}`} disabled={rows.length === 1} onClick={() => setRows(rows.filter((_, j) => j !== i))}><Icon name="close" size={16} /></button>
        </div>
      ))}
      <button type="button" className="btn" style={{ alignSelf: 'flex-start' }} disabled={rows.length >= 20} onClick={() => setRows([...rows, { identityKey: '', pct: '0', label: '' }])}>
        <Icon name="plus" size={16} />Add a team member
      </button>
      {error != null && <p className="hint" style={{ color: 'var(--red-ink)' }}>{error}</p>}
      {note != null && <span className="hint">{note}</span>}
    </div>
  )
}
