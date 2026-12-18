'use client'

import Link from 'next/link'
import { useState } from 'react'
import type { Listing } from '@bsvzone/shared'
import { KIND_LABELS, findBySha256, listingTxid, shortKey } from '@bsvzone/shared'
import { Icon } from '@/components/Icon'
import { apiGet } from '@/lib/api'
import { formatSize } from '@/lib/format'
import { sha256OfFile } from '@/lib/fast-crypto'
import { sampleListings } from '@/lib/sample-data'
import { SITE } from '@/lib/brand'

/** Verify a file (spec §13.2): fingerprinted in the browser, never uploaded. */
export default function VerifyPage () {
  const [file, setFile] = useState<File>()
  const [hash, setHash] = useState<string>()
  const [matches, setMatches] = useState<Listing[]>()
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState(0)
  const [over, setOver] = useState(false)
  const [error, setError] = useState<string>()

  const check = async (f?: File): Promise<void> => {
    if (f == null) return
    setFile(f); setHash(undefined); setMatches(undefined); setError(undefined); setProgress(0); setBusy(true)
    try {
      // Read in chunks so a multi-gigabyte video never has to fit in memory at once.
      const h = await sha256OfFile(f, setProgress)
      setHash(h)
      const fromApi = await apiGet<Listing[]>(`/listings/by-hash/${h}`).catch(() => [] as Listing[])
      const all = [...fromApi, ...findBySha256(sampleListings, h)]
      setMatches(all.filter((l, i) => all.findIndex((x) => x.id === l.id) === i))
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="container" style={{ maxWidth: 860, display: 'flex', flexDirection: 'column', gap: 24 }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <span className="pill pill-teal" style={{ alignSelf: 'flex-start' }}>Proof on Bitcoin SV</span>
        <h1 style={{ fontSize: 40, letterSpacing: '-0.02em' }}>Verify a file</h1>
        <p style={{ margin: 0, fontSize: 16, lineHeight: 1.6, color: 'var(--text-3)' }}>
          Check whether a file is exactly what a creator published on {SITE}. Its fingerprint (SHA-256) is worked out here in your browser. The file itself is never uploaded.
        </p>
      </div>

      <div className="dropzone" data-over={over}
        onDragOver={(e) => { e.preventDefault(); setOver(true) }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); void check(e.dataTransfer.files[0]) }}>
        <span style={{ width: 56, height: 56, borderRadius: 16, background: 'var(--teal-bg)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="check" size={26} color="#5EEAD4" /></span>
        <span style={{ fontFamily: 'var(--font-display)', fontSize: 20, fontWeight: 600 }}>{file != null ? file.name : 'Drop a file to verify'}</span>
        <span className="muted" style={{ fontSize: 14 }}>{file != null ? formatSize(file.size) : 'Any video, audio, ebook, file or app download'}</span>
        <label className="btn btn-light" style={{ cursor: 'pointer' }}>Choose file<input type="file" className="sr-only" onChange={(e) => { void check(e.target.files?.[0]) }} /></label>
      </div>

      {busy && <p className="hint" role="status">{progress < 1 ? `Fingerprinting… ${Math.round(progress * 100)}%` : 'Looking it up…'}</p>}
      {error != null && <p className="error" role="alert">{error}</p>}

      {hash != null && (
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <span className="facet-legend" style={{ marginBottom: 0 }}>SHA-256 FINGERPRINT</span>
          <span className="mono" style={{ fontSize: 13, wordBreak: 'break-all', color: 'var(--text-2)' }}>{hash}</span>
        </div>
      )}

      {matches != null && matches.length === 0 && (
        <div className="notice" role="status">
          <Icon name="warn" size={18} color="#F0B93A" />
          <span>No {SITE} listing has this exact fingerprint. The file may have been changed, re-encoded or never published here. Even a one-byte change gives a different fingerprint.</span>
        </div>
      )}

      {matches != null && matches.length > 1 && (
        <div className="notice" role="status">
          <Icon name="warn" size={18} color="#F0B93A" />
          <span>{matches.length} listings declare this fingerprint. The earliest is listed first; check the creator before relying on one.</span>
        </div>
      )}

      {matches != null && [...matches].sort((a, b) => (a.createdAt ?? '').localeCompare(b.createdAt ?? '')).map((l) => {
        const txid = listingTxid(l.id)
        return (
          <div key={l.id} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14, borderColor: 'var(--teal-border)' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, color: 'var(--teal-ink)', fontWeight: 700 }}><Icon name="check" size={18} strokeWidth={2.6} />Fingerprint matches</span>
            <span className="muted" style={{ fontSize: 13 }}>The creator declared this fingerprint when publishing{l.encrypted ? '; the file is encrypted, so only buyers can check it against the content' : ''}.</span>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 700 }}>{l.meta.title}</span>
              <span className="muted" style={{ fontSize: 14 }}>{KIND_LABELS[l.kind]}{l.meta.category != null ? ` · ${l.meta.category}` : ''}</span>
            </div>
            <dl className="dl" style={{ fontSize: 14 }}>
              <dt>Published by</dt><dd>{l.creatorHandle != null ? `@${l.creatorHandle}` : 'No handle set'} <span className="mono muted">{shortKey(l.creatorKey, 8, 6)}</span></dd>
              <dt>Published</dt><dd>{l.createdAt != null ? new Date(l.createdAt).toLocaleString() : '—'}</dd>
              <dt>Listing</dt><dd className="mono">{l.id}</dd>
            </dl>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
              <Link href={`/certificate/${encodeURIComponent(l.id)}`} className="btn btn-gold">View proof of creation</Link>
              <Link href={`/${l.kind === 'ebook' ? 'book' : 'watch'}/${encodeURIComponent(l.id)}`} className="btn">Open listing</Link>
              {txid != null && <a href={`https://whatsonchain.com/tx/${txid}`} target="_blank" rel="noreferrer" className="btn">View on explorer</a>}
            </div>
          </div>
        )
      })}
    </div>
  )
}
