/**
 * The Music banner's picture: an equalizer whose bars rise and fall.
 *
 * Drawn here (not an image) so it can move. The bars come from a fixed seed,
 * so the server and the browser draw exactly the same ones. Each bar only
 * scales, which the browser animates cheaply; people who ask for reduced
 * motion get the still picture.
 */

const W = 1472
const H = 832
const BARS = 84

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

interface Bar { x: number, back: number, front: number, dur: number, delay: number, low: number }

const bars: Bar[] = (() => {
  const rnd = seeded(20261210)
  const gap = W / BARS
  const out: Bar[] = []
  for (let i = 0; i < BARS; i++) {
    const t = (i + 0.5) / BARS
    // A few swells across the width, quieter at both ends, like music.
    const swell = 0.18 + 0.82 * Math.abs(Math.sin(t * Math.PI * 3.1 + 0.4)) * (0.55 + 0.45 * Math.sin(t * Math.PI * 1.3 + 1.1) ** 2)
    const e = swell * (0.35 + 0.65 * Math.sin(Math.PI * t) ** 0.6)
    let back = Math.max(12, e * (190 + rnd() * 200))
    const front = Math.max(5, back * (0.3 + rnd() * 0.42))
    if (rnd() < 0.06) back *= 1.5
    out.push({ x: Math.round((i * gap + (gap - 7) / 2) * 10) / 10, back: Math.round(back), front: Math.round(front), dur: Math.round((0.7 + rnd() * 1.3) * 100) / 100, delay: -Math.round(rnd() * 200) / 100, low: Math.round((0.25 + rnd() * 0.3) * 100) / 100 })
  }
  return out
})()

export function HeroEqualizer () {
  return (
    <svg className="hf-eq" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="hf-eq-g" gradientUnits="userSpaceOnUse" x1="0" x2={W} y1="0" y2="0">
          <stop offset="0" stopColor="#C98A3A" /><stop offset=".14" stopColor="#FFC53D" /><stop offset=".3" stopColor="#FF9A5A" /><stop offset=".5" stopColor="#F23DE0" /><stop offset=".68" stopColor="#A77BFF" /><stop offset=".86" stopColor="#45C8FF" /><stop offset="1" stopColor="#2F7FD9" />
        </linearGradient>
      </defs>
      <g fill="url(#hf-eq-g)" opacity=".32">
        {bars.map((b) => <rect key={b.x} className="hf-eq-bar" x={b.x} y={H / 2 - b.back} width="7" height={b.back * 2} rx="2" style={{ animationDuration: `${b.dur * 1.7}s`, animationDelay: `${b.delay}s`, ['--low' as string]: Math.min(0.9, b.low + 0.3) }} />)}
      </g>
      <g fill="url(#hf-eq-g)">
        {bars.map((b) => <rect key={b.x} className="hf-eq-bar" x={b.x} y={H / 2 - b.front} width="7" height={b.front * 2} rx="2" style={{ animationDuration: `${b.dur}s`, animationDelay: `${b.delay}s`, ['--low' as string]: b.low }} />)}
        <rect x="0" y={H / 2 - 1.5} width={W} height="3" opacity=".9" />
      </g>
    </svg>
  )
}
