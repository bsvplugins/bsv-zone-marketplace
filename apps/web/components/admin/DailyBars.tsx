'use client'

import { useId, useState } from 'react'

/**
 * One series of daily bars (single hue, so no legend), with a hover/focus
 * tooltip and a table view. Thin bars, 2px gaps, rounded data ends on the
 * baseline, recessive grid.
 */
export function DailyBars ({ title, points, format, color = 'var(--zone)' }: {
  title: string
  points: Array<{ day: string, value: number }>
  format: (v: number) => string
  color?: string
}) {
  const [hover, setHover] = useState<number>()
  const [table, setTable] = useState(false)
  const id = useId()
  const W = 640; const H = 180; const top = 12; const bottom = 22; const left = 4
  const max = Math.max(1, ...points.map((p) => p.value))
  const nice = niceMax(max)
  const n = Math.max(points.length, 1)
  const slot = (W - left) / n
  const bar = Math.max(1, slot - 2)
  const y = (v: number): number => top + (H - top - bottom) * (1 - v / nice)
  const label = (d: string): string => new Date(`${d}T00:00:00Z`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', timeZone: 'UTC' })
  const ticks = [0, nice / 2, nice]
  const every = Math.ceil(n / 6)
  const h = hover != null ? points[hover] : undefined

  return (
    <figure className="adm-chart" aria-labelledby={`${id}-t`}>
      <figcaption className="adm-chart-head">
        <span id={`${id}-t`} className="adm-chart-title">{title}</span>
        <button type="button" className="linklike" onClick={() => setTable((t) => !t)}>{table ? 'Show chart' : 'Show table'}</button>
      </figcaption>
      {table
        ? (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead><tr><th scope="col">Day</th><th scope="col" className="num">{title}</th></tr></thead>
              <tbody>{points.map((p) => <tr key={p.day}><td>{label(p.day)}</td><td className="num mono">{format(p.value)}</td></tr>)}</tbody>
            </table>
          </div>
          )
        : (
          <div className="adm-plot" onMouseLeave={() => setHover(undefined)}>
            <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${title}, daily`} preserveAspectRatio="none">
              {ticks.map((t) => <line key={t} x1={0} x2={W} y1={y(t)} y2={y(t)} className="adm-grid" />)}
              {points.map((p, i) => {
                const x = left + i * slot + 1
                const yy = y(p.value)
                const hgt = Math.max(0, H - bottom - yy)
                const r = Math.min(4, bar / 2, hgt)
                return (
                  <g key={p.day}>
                    {hgt > 0 && <path d={`M${x},${H - bottom} V${yy + r} Q${x},${yy} ${x + r},${yy} H${x + bar - r} Q${x + bar},${yy} ${x + bar},${yy + r} V${H - bottom} Z`} fill={color} opacity={hover == null || hover === i ? 1 : 0.45} />}
                    {/* Hit target covers the whole column, not just the bar. */}
                    <rect x={left + i * slot} y={0} width={slot} height={H - bottom} fill="transparent" tabIndex={0} aria-label={`${label(p.day)}: ${format(p.value)}`}
                      onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} onBlur={() => setHover(undefined)} />
                    {i % every === 0 && <text x={x + bar / 2} y={H - 6} textAnchor="middle" className="adm-axis">{label(p.day)}</text>}
                  </g>
                )
              })}
            </svg>
            <div className="adm-ticks" aria-hidden="true">{[...ticks].reverse().map((t) => <span key={t}>{format(t)}</span>)}</div>
            {h != null && hover != null && (
              <div className="adm-tip" role="status" style={{ left: `${Math.min(88, Math.max(12, ((hover + 0.5) / n) * 100))}%` }}>
                <span className="muted">{label(h.day)}</span>
                <strong className="mono">{format(h.value)}</strong>
              </div>
            )}
          </div>
          )}
    </figure>
  )
}

function niceMax (v: number): number {
  const p = 10 ** Math.floor(Math.log10(v))
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= v) return m * p
  return 10 * p
}
