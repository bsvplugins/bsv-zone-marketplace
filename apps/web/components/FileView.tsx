'use client'
import { useState } from 'react'
import type { Listing } from '@bsvzone/shared'
import { formatOf, viewableMime } from '@bsvzone/shared'
import { fetchContent } from '@/lib/lazy'
import { downloadName, openOrDownload, saveAs } from '@/lib/open-file'
import { canStreamDownload, streamDownload } from '@/lib/stream'
import { formatSize, toneFor } from '@/lib/format'
import { Price } from '@/lib/rates'
import { engaged } from '@/lib/share-link'
import { CoverImage } from './InfoCard'
import { Icon } from './Icon'
import { PayPanel } from './PayPanel'
import { SaveOffline } from './SaveOffline'

/**
 * A downloadable file (zip, program, image, document, 3D model…): its art, what it is, and
 * Buy then Download. Videos and audio get the player; ebooks get the reader. Without this,
 * a zip was handed to the video player, which showed a black box that could never play.
 */
export function FileView ({ listing }: { listing: Listing }) {
  const free = listing.access.priceSats === 0
  const [key, setKey] = useState<number[]>()
  const [busy, setBusy] = useState<'save' | 'open'>()
  const [error, setError] = useState<string>()
  const [saved, setSaved] = useState<'done' | 'started'>()
  const [pct, setPct] = useState<number>()
  const unlocked = free || key != null
  const sample = listing.sha256 === ''
  const canOpen = viewableMime(listing.meta.mime) != null

  // A file stored in parts is handed to the browser's own download manager, decrypted and checked part by
  // part as it is written to disk, so even a very large file never sits in memory. Anything else is fetched,
  // decrypted and checked against its fingerprint here, then saved or opened.
  const get = async (how: 'save' | 'open'): Promise<void> => {
    if (busy != null) return
    setBusy(how); setError(undefined); setSaved(undefined); setPct(undefined)
    try {
      if (how === 'save' && canStreamDownload(listing) && await streamDownload(listing, downloadName(listing), key)) { setSaved('started'); return }
      const bytes = await fetchContent(listing, key, (f) => setPct(Math.floor(f * 100)))
      if (how === 'open') openOrDownload(bytes, listing)
      else saveAs(bytes, listing)
      setSaved('done')
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(undefined)
    }
  }
  const working = pct != null && pct < 100 ? `Downloading… ${pct}%` : 'Downloading…'

  return (
    <div className="panel file-view">
      <div className="file-view-art" style={{ background: toneFor(`${listing.id}f`) }} aria-hidden="true">
        <span className="ext" style={{ fontSize: 22, padding: '10px 16px' }}>.{formatOf(listing.meta.mime).toLowerCase()}</span>
        <span className="mono" style={{ fontSize: 12, color: 'var(--text-2)' }}>{formatSize(listing.meta.size)}</span>
        <CoverImage listing={listing} className="ic-cover-img" eager />
      </div>
      <div className="file-view-body">
        {!unlocked && (
          <>
            <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ flex: 'none', width: 40, height: 40, borderRadius: 12, background: 'var(--gold-bg)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="lock" size={20} color="#B07A00" /></span>
              <span style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 700 }}>Unlock this file</span>
            </span>
            <span style={{ fontSize: 14, lineHeight: 1.5, color: 'var(--text-3)' }}>
              {listing.access.model === 'buy' ? 'Buy once and download it on any device with this wallet' : 'Pay once to download it'} for <Price sats={listing.access.priceSats} />.
            </span>
            <PayPanel listing={listing} onUnlocked={(k) => { setKey(k); engaged() }} />
          </>
        )}
        {unlocked && (
          <>
            <span style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 700 }}>{free ? 'Free download' : 'Yours to download'}</span>
            <span style={{ fontSize: 14, lineHeight: 1.5, color: 'var(--text-3)' }}>
              Saved as <span className="mono">{downloadName(listing)}</span>. The file is checked against its on-chain record before it reaches you.
            </span>
            {sample
              ? <span className="pill" role="status">Sample listing: no file attached</span>
              : (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                  <button type="button" className="btn btn-gold btn-lg" disabled={busy != null} onClick={() => { void get('save') }}>
                    {busy === 'save' ? working : `Download · ${formatSize(listing.meta.size)}`}
                  </button>
                  {canOpen && <button type="button" className="btn btn-lg" disabled={busy != null} onClick={() => { void get('open') }}>{busy === 'open' ? (pct != null && pct < 100 ? `Opening… ${pct}%` : 'Opening…') : 'Open in a new tab'}</button>}
                  <SaveOffline listing={listing} contentKey={key} />
                </div>
                )}
            <span role="status" aria-live="polite" style={{ fontSize: 13, color: error != null ? 'var(--danger, #B42318)' : 'var(--text-3)' }}>
              {error ?? (saved === 'done' ? 'Done. Check your downloads folder.' : saved === 'started' ? 'Download started. Your browser shows its progress; keep this tab open until it finishes.' : '')}
            </span>
          </>
        )}
      </div>
    </div>
  )
}
