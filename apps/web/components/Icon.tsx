import type { ReactNode } from 'react'
import { brand } from '@/lib/brand'

const paths: Record<string, ReactNode> = {
  search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></>,
  upload: <path d="M12 16V4M6 10l6-6 6 6M4 20h16" />,
  wallet: <><rect x="3" y="6" width="18" height="13" rx="3" /><path d="M16 12.5h2M3 9h15a3 3 0 0 0-3-3" /></>,
  home: <path d="M3 11 12 4l9 7v9h-6v-6H9v6H3z" />,
  video: <><rect x="3" y="5" width="18" height="14" rx="3" /><path d="m10 9 5 3-5 3z" /></>,
  music: <><path d="M9 18V5l11-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="17" cy="16" r="3" /></>,
  book: <><path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z" /><path d="M4 21V5M8 7h7" /></>,
  file: <><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" /><path d="M14 3v6h6" /></>,
  lock: <><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></>,
  bag: <><path d="M5 7h14l-1 13H6z" /><path d="M9 7a3 3 0 0 1 6 0" /></>,
  share: <><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4" /></>,
  folder: <path d="M3 6a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />,
  check: <path d="m5 12 5 5 9-10" />,
  close: <path d="M6 6l12 12M18 6 6 18" />,
  code: <path d="m8 7-5 5 5 5M16 7l5 5-5 5M14 4l-4 16" />,
  plus: <path d="M12 5v14M5 12h14" />,
  link: <path d="M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1" />,
  warn: <><path d="M12 9v4M12 17h.01" /><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" /></>,
  tip: <path d="M12 2v20M17 6H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />,
  bookmark: <path d="M6 3h12v18l-6-4-6 4z" />,
  chevron: <path d="m9 6 6 6-6 6" />,
  chevronDown: <path d="m6 9 6 6 6-6" />,
  panel: <><rect x="3" y="4" width="18" height="16" rx="3" /><path d="M9 4v16" /></>,
  coin: <><circle cx="12" cy="12" r="9" /><path d="M12 7v10M9 9.5h4.5a2 2 0 0 1 0 4H9" /></>,
  chart: <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />,
  spark: <><path d="M12 2v4M12 18v4M4.9 4.9l2.8 2.8M16.3 16.3l2.8 2.8M2 12h4M18 12h4" /><circle cx="12" cy="12" r="4" /></>,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  bell: <><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" /></>
}

export function Icon ({ name, size = 20, color = 'currentColor', strokeWidth = 2 }: { name: keyof typeof paths | string; size?: number; color?: string; strokeWidth?: number }): ReactNode {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} style={{ stroke: color }} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {paths[name]}
    </svg>
  )
}

export function Play ({ size = 16, color = 'currentColor' }: { size?: number; color?: string }): ReactNode {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" fill={color} /></svg>
}

/** The BSV Zone mark (brand kit v1.1): Zone Blue tile, Deep Zone arc, white Z, Signal Gold dot. Smallest size 16 px. */
export function Logo ({ size = 32, title }: { size?: number, title?: string }): ReactNode {
  // An independent marketplace never shows BSV Zone's mark: the logo uploaded in its site admin (shown by the
  // theme's CSS once there is one), or a tile with its initial (spec §13.22).
  if (brand.operator) {
    return (
      <span className="op-mark" style={{ display: 'inline-flex', alignItems: 'center' }}>
        <svg className="brand-mark op-tile" width={size} height={size} viewBox="0 0 48 48" role={title != null ? 'img' : undefined} aria-hidden={title == null ? true : undefined} aria-label={title}>
          <rect width="48" height="48" rx="13" fill="var(--zone, #333)" />
          <text x="24" y="32" textAnchor="middle" fontSize="24" fontWeight="700" fill="#FFFFFF" fontFamily="system-ui, sans-serif">{brand.name.trim().charAt(0).toUpperCase()}</text>
        </svg>
        <img className="op-logo" src={brand.logoUrl !== '' ? brand.logoUrl : '/site/logo'} alt={title ?? brand.name} />
      </span>
    )
  }
  return (
    <svg className="brand-mark" width={size} height={size} viewBox="0 0 48 48" role={title != null ? 'img' : undefined} aria-hidden={title == null ? true : undefined} aria-label={title}>
      <rect width="48" height="48" rx="13" fill="#3B5BF6" />
      <path d="M11.09 48A30 30 0 0 1 48 11.09V35A13 13 0 0 1 35 48Z" fill="#2A45D6" />
      <path d="M12.5 16H29.5L12.5 32H29.5" fill="none" stroke="#FFFFFF" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="36.5" cy="32" r="3" fill="#F0B93A" />
    </svg>
  )
}

/** The horizontal lockup, from the brand kit's outlined artwork (minimum 96 px wide). */
export function BrandLockup ({ height = 32, variant = 'colour' }: { height?: number, variant?: 'colour' | 'colour-on-dark' | 'reversed' }): ReactNode {
  if (brand.operator) {
    return (
      <span className="brand-lockup" style={{ display: 'inline-flex', alignItems: 'center', gap: Math.round(height / 4), height, fontWeight: 700, fontSize: Math.round(height * 0.55), color: variant === 'colour' ? 'var(--text, inherit)' : '#FFFFFF', whiteSpace: 'nowrap' }}>
        <Logo size={height} /><span className="op-name">{brand.name}</span>
      </span>
    )
  }
  return <img className="brand-lockup" src={`/brand/bsv-zone-lockup-${variant}.svg`} alt="BSV Zone" width={Math.round(height * 220.69 / 48)} height={height} style={{ height }} />
}
