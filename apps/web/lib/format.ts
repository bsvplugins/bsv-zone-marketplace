import { formatOf } from '@bsvzone/shared'
export function formatDuration (sec?: number): string {
  if (sec == null) return ''
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = Math.floor(sec % 60)
  const mm = h > 0 ? String(m).padStart(2, '0') : String(m)
  return `${h > 0 ? `${h}:` : ''}${mm}:${String(s).padStart(2, '0')}`
}

export function formatSize (bytes: number): string {
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let i = 0
  let n = bytes
  while (n >= 1000 && i < units.length - 1) { n /= 1000; i++ }
  return `${n >= 10 || i === 0 ? Math.round(n) : n.toFixed(1)} ${units[i]}`
}

/** Short label for a file type (MP4, PDF, DMG…). One rule for the whole site: see formatOf. */
export function extFromMime (mime: string): string {
  return formatOf(mime)
}

const tones = ['#2A45D6', '#4A2BB8', '#2E7F55', '#B2470C', '#22307A', '#5B32CC', '#0E5A45', '#8A3408']
const accents = ['#F0B93A', '#5EEAD4', '#93C5FD', '#FCA5A5', '#C4B5FD', '#FDBA74', '#86EFAC', '#F9A8D4']
const covers: Array<[string, string]> = [['#F0B93A', '#111318'], ['#1E3A5F', '#E8EAF0'], ['#111318', '#F0B93A'], ['#3B1F2B', '#F9D7E0'], ['#14453D', '#D1FAE5'], ['#2E2A1A', '#F5E6B8']]

function hash (s: string): number {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0
  return Math.abs(h)
}

/** Stable placeholder colours per listing until real thumbnails/covers exist. */
export const toneFor = (id: string): string => tones[hash(id) % tones.length]
export const accentFor = (id: string): string => accents[hash(id) % accents.length]
export const coverFor = (id: string): [string, string] => covers[hash(id) % covers.length]
