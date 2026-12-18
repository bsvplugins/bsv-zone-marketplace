'use client'

import Link from 'next/link'
import type { CSSProperties, ReactNode } from 'react'
import { hasPreviewClip, type Listing } from '@bsvzone/shared'
import { haptic, usePlayer } from '@/lib/player'
import { previewUrl } from '@/lib/preview-clip'

const playIcon = (size: number, fill: string): ReactNode => <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" fill={fill} /></svg>
const openIcon = (size: number, stroke: string): ReactNode => <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={stroke} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
const pauseIcon = (size: number, fill: string): ReactNode => <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h4v14H7zM13 5h4v14h-4z" fill={fill} /></svg>

/** True while this listing's preview clip is the thing in the player. */
export function usePreview (listing: Listing): { has: boolean, current: boolean, playing: boolean, toggle: () => void } {
  const player = usePlayer()
  const has = hasPreviewClip(listing)
  const current = player.now?.preview === true && player.now.listing.id === listing.id
  return {
    has,
    current,
    playing: current && player.playing,
    toggle: () => {
      haptic()
      if (current) player.toggle()
      else player.play(listing, previewUrl(listing), 0, { preview: true })
    }
  }
}

/**
 * The round play button on a track tile. A track with a free preview clip
 * plays it here, in the app-wide player. A track without one has nothing to
 * play before buying, so the button opens the track's page and says so.
 */
export function PreviewButton ({ listing, href, size, iconSize, fill, style }: {
  listing: Listing, href: string, size: number, iconSize: number, fill: string, style?: CSSProperties
}) {
  const preview = usePreview(listing)
  const box: CSSProperties = { flex: 'none', width: size, height: size, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0, cursor: 'pointer', ...style }
  // No play triangle here: nothing plays until the track is bought, so the button shows where it leads.
  if (!preview.has) return <Link href={href} aria-label={`Open ${listing.meta.title}`} title="Open track" style={box}>{openIcon(iconSize, fill)}</Link>
  return (
    <button type="button" onClick={preview.toggle} aria-pressed={preview.playing} aria-label={`${preview.playing ? 'Pause' : 'Play'} preview of ${listing.meta.title}`} style={box}>
      {preview.playing ? pauseIcon(iconSize, fill) : playIcon(iconSize, fill)}
    </button>
  )
}

/** "Preview 0:30" under a featured track, only when the track has one. */
export function PreviewLength ({ listing }: { listing: Listing }) {
  const seconds = hasPreviewClip(listing) ? Math.round(listing.meta.preview?.seconds ?? 0) : 0
  if (seconds <= 0) return <span>No preview</span>
  return <span>Preview 0:{String(seconds).padStart(2, '0')}</span>
}
