import type { CSSProperties } from 'react'

/**
 * The Files banner's picture: columns of code falling down a dark screen.
 *
 * Drawn here (not an image) so it can move. The columns come from a fixed
 * seed, so the server and the browser draw exactly the same ones. Each column
 * only slides, which the browser animates cheaply; people who ask for reduced
 * motion get the still picture.
 */

/** What a file is made of: hex, bits and the punctuation of code. */
const GLYPHS = '0123456789ABCDEF0101{}[]()<>/\;:=+-*#$%&|_~^?!'

/** Small seeded generator: the same numbers every time. */
function seeded (seed: number): () => number {
  let a = seed
  return () => {
    a = (a + 0x6D2B79F5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

interface Column { left: number, tail: string, head: string, dur: number, delay: number, rest: number, far: boolean, lit: boolean }

const columns: Column[] = (() => {
  const rnd = seeded(20261211)
  const pick = (): string => GLYPHS[Math.floor(rnd() * GLYPHS.length)]
  const out: Column[] = []
  const make = (count: number, far: boolean): void => {
    for (let i = 0; i < count; i++) {
      const length = (far ? 10 : 8) + Math.floor(rnd() * (far ? 18 : 20))
      const tail = Array.from({ length }, pick).join('\n')
      const dur = Math.round((far ? 9 + rnd() * 9 : 4.5 + rnd() * 6) * 100) / 100
      out.push({
        left: Math.round(((i + 0.15 + rnd() * 0.7) / count) * 1000) / 10,
        tail,
        head: pick(),
        dur,
        delay: -Math.round(rnd() * dur * 100) / 100,
        rest: Math.round(rnd() * 100),
        far,
        lit: !far && rnd() < 0.4
      })
    }
  }
  make(30, true)
  make(34, false)
  return out
})()

export function HeroCodeRain () {
  return (
    <span className="hf-rain">
      {columns.map((c, i) => (
        <span key={i} className={`hf-rain-col${c.far ? ' hf-rain-far' : ''}${c.lit ? ' hf-rain-lit' : ''}`}
          style={{ left: `${c.left}%`, animationDuration: `${c.dur}s`, animationDelay: `${c.delay}s`, '--rest': c.rest } as CSSProperties}>
          <span className="hf-rain-tail">{c.tail}</span>
          <span className="hf-rain-head">{c.head}</span>
        </span>
      ))}
    </span>
  )
}
