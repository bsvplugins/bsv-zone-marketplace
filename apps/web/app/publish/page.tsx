'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { autoCover, coverFromImage } from '@/lib/artwork'
import { listingPath } from '@/lib/site'
import type { AccessModel, ContentKind, Payee, PresaleView } from '@bsvzone/shared'
import { OFFERED_AUDIENCES, ADULTS_ONLY_RULE, AUDIENCE_HELP, AUDIENCE_LABELS, CHILD_SAFETY_PATH, CHILD_SAFETY_POLICY_VERSION, type Audience, CATEGORIES, GENRES, DEFAULT_GIFTS_PER_LICENCE, MAX_GIFTS_PER_LICENCE, KIND_LABELS, FILE_TX_BYTES, MAX_FILE_BYTES, bsvToSats, formatBsv, fullMeteredPrice, meteredTerms, chapterTerms, isEpub, readEpub, DETECT_HEAD_BYTES, SHORTS_CATEGORY, SHORTS_HEIGHT, SHORTS_MAX_SECONDS, SHORTS_WIDTH, shortsProblem, PREVIEW_MIME, PREVIEW_SECONDS, detectFileType, isMp4Family, mp4Layout, type Mp4Layout, type DetectedFile, type EpubBook, shortKey, splitPrice, validatePayees, ANYONE_IDENTITY_KEY, MAX_REFERRAL_BPS, SUBTITLE_LANGUAGES, prepareSubtitles } from '@bsvzone/shared'
import { Icon } from '@/components/Icon'
import { apiGet } from '@/lib/api'
import { StickyActionBar } from '@/components/StickyActionBar'
import { TeamSplitEditor } from '@/components/TeamSplitEditor'
import { formatDuration, formatSize } from '@/lib/format'
import { isFragmentedMp4, mediaDuration, videoSize } from '@/lib/media'
import { makePreviewClip } from '@/lib/preview-clip'
import { estimateFee, fetchFeeRate } from '@/lib/funded-upload'
import { Price } from '@/lib/rates'
import { NeedsRepayment, publishFile, resumePublish, type PublishProgress, type RunOptions } from '@/lib/publish'
import { deleteJob, jobProgress, listJobs, type UploadJob } from '@/lib/upload-jobs'
import { UploadProgress } from '@/components/UploadProgress'
import { useWallet } from '@/lib/wallet'
import { useBrowserValue } from '@/lib/stored'

const models: Array<{ id: AccessModel; title: string; note: string }> = [
  { id: 'free', title: 'Free', note: 'Anyone can view. Good for previews and promos.' },
  { id: 'ppv', title: 'Pay per view', note: 'Viewers pay to unlock for a set time.' },
  { id: 'buy', title: 'Buy to own', note: 'One payment, kept forever in their wallet.' },
  { id: 'rent', title: 'Rent', note: 'Time-limited key, then access ends.' },
  { id: 'metered', title: 'Pay as you go', note: 'Video and audio: viewers pay per minute they play.' },
  { id: 'chapter', title: 'Pay per chapter', note: 'EPUB ebooks: readers pay for each chapter they open.' }
]

const stepLabels: Record<PublishProgress['step'], string> = {
  hashing: 'Hashing file…',
  encrypting: 'Encrypting…',
  storing: 'Writing to BSV, approve in your wallet…',
  listing: 'Creating listing token, approve in your wallet…',
  broadcasting: 'Broadcasting to the BSV Zone overlay…',
  escrowing: 'Escrowing the content key…',
  done: 'Published'
}

/** Sections a file may be listed in: where it was detected, as a plain download, and audio or video for containers that hold either. */
function kindChoices (d: DetectedFile | undefined): ContentKind[] {
  if (d == null) return ['file']
  const either = (d.kind === 'video' || d.kind === 'audio') && /\/(mp4|webm|ogg|x-matroska)$/.test(d.mime)
  return [...new Set<ContentKind>([d.kind, ...(either ? ['video', 'audio'] as ContentKind[] : []), 'file'])]
}
const DETECTED_BY: Record<DetectedFile['by'], string> = { contents: 'worked out from the file itself', name: 'worked out from the file name', browser: 'as reported by your device', unknown: 'type not recognised, so it is listed as a file' }

export default function PublishPage () {
  const { wallet, authFetch, identityKey, status } = useWallet()
  const [file, setFile] = useState<File>()
  const [over, setOver] = useState(false)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [tags, setTags] = useState('')
  // /publish?category=Podcasts (from a section page) preselects the category, until one is chosen here.
  const fromUrl = useBrowserValue(() => { const wanted = new URLSearchParams(window.location.search).get('category'); return wanted != null && Object.values(CATEGORIES).some((cs) => cs.includes(wanted)) ? wanted : '' }, '')
  const [pickedCategory, setCategory] = useState<string>()
  // What the file is, detected when it is picked; the creator can move it to another section that fits.
  const [detected, setDetected] = useState<DetectedFile>()
  const [kindChoice, setKindChoice] = useState<ContentKind>()
  const kind: ContentKind = kindChoice != null && kindChoices(detected).includes(kindChoice) ? kindChoice : detected?.kind ?? 'file'
  // A category only counts if it belongs to the section the file is in.
  const wantedCategory = pickedCategory ?? fromUrl
  const category = file == null || CATEGORIES[kind].includes(wantedCategory) ? wantedCategory : ''
  const [genre, setGenre] = useState('')
  // A video's own picture size, read when it is picked: a short vertical one is offered to Shorts.
  const [videoDims, setVideoDims] = useState<{ width: number, height: number }>()
  // Shared from another app (manifest share_target → service worker): pick up the file.
  const [shared, setShared] = useState<File>()
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    if (params.get('shared') !== '1' || !('caches' in window)) return
    void (async () => {
      const cache = await caches.open('bsvzone-share')
      const res = await cache.match('/shared-file')
      if (res == null) return
      const blob = await res.blob()
      const name = decodeURIComponent(res.headers.get('x-name') ?? 'shared-file')
      await cache.delete('/shared-file')
      setShared(new File([blob], name, { type: blob.type }))
      const sharedTitle = params.get('title')
      if (sharedTitle != null && sharedTitle !== '') setTitle(sharedTitle)
    })().catch(() => {})
  }, [])
  const genreOptions = useMemo(() => {
    const k = (Object.keys(CATEGORIES) as ContentKind[]).find((x) => CATEGORIES[x].includes(category))
    return k != null ? (GENRES[k][category] ?? []) : []
  }, [category])
  const [replaces, setReplaces] = useState('')
  const [presaleId, setPresaleId] = useState('')
  const [myPresales, setMyPresales] = useState<PresaleView[]>([])
  const [model, setModel] = useState<AccessModel>('buy')
  // Pay per chapter (spec §13.20): the chapters found in an EPUB, and how many leading ones are free.
  const [book, setBook] = useState<EpubBook | { error: string }>()
  const [freeChapters, setFreeChapters] = useState('1')

  // Pre-sales this creator can fulfil (spec §13.7); /publish?presale=<id> preselects one.
  useEffect(() => {
    if (identityKey == null) return
    apiGet<PresaleView[]>(`/presales?creator=${identityKey}`)
      .then((all) => {
        const open = all.filter((p) => p.status === 'open')
        setMyPresales(open)
        const wanted = new URLSearchParams(window.location.search).get('presale')
        if (wanted != null && open.some((p) => p.id === wanted)) setPresaleId(wanted)
      })
      .catch(() => setMyPresales([]))
  }, [identityKey])
  const [price, setPrice] = useState('0.0010')
  const [resaleAllowed, setResaleAllowed] = useState(true)
  const [royalty, setRoyalty] = useState('10')
  const [gifts, setGifts] = useState(String(DEFAULT_GIFTS_PER_LICENCE))
  const [referral, setReferral] = useState('0')
  const [cover, setCover] = useState<Blob>()
  const [coverNote, setCoverNote] = useState<string>()
  // Optional subtitles for videos (spec §13.15): WebVTT text, public and on-chain like the cover.
  const [subtitles, setSubtitles] = useState<{ name: string, text: string }>()
  const [subtitlesLang, setSubtitlesLang] = useState('en')
  const [subtitlesNote, setSubtitlesNote] = useState<string>()
  const coverUrl = useMemo(() => cover == null ? undefined : URL.createObjectURL(cover), [cover])
  useEffect(() => () => { if (coverUrl != null) URL.revokeObjectURL(coverUrl) }, [coverUrl])
  const [duration, setDuration] = useState<number>()
  const [fragmented, setFragmented] = useState<boolean>()
  // Where an MP4 keeps its index: at the end means a slow start for viewers who stream it.
  const [layout, setLayout] = useState<Mp4Layout>()
  // Free preview of a paid track: cut here as soon as the file is picked, so the creator can hear it first.
  const [clip, setClip] = useState<{ wav: Uint8Array, seconds: number, url: string } | 'making' | 'failed'>()
  const [offerPreview, setOfferPreview] = useState(true)
  const pickCount = useRef(0)
  useEffect(() => () => { if (typeof clip === 'object') URL.revokeObjectURL(clip.url) }, [clip])
  // The creator starts as the only payee at 100%, until they edit the split.
  const [editedRows, setRows] = useState<Array<{ identityKey: string; pct: string; label: string }>>()
  const rows = useMemo(() => editedRows ?? (identityKey != null ? [{ identityKey, pct: '100', label: 'Me' }] : []), [editedRows, identityKey])
  const [platformKey, setPlatformKey] = useState<string>()
  const [rights, setRights] = useState(false)
  // Who it is for, and agreement to the Terms and Child Safety Policy: both asked on every publish (spec §11.3).
  const [audience, setAudience] = useState<Audience>()
  const [agreed, setAgreed] = useState(false)
  const [progress, setProgress] = useState<PublishProgress>()
  const [result, setResult] = useState<{ listingId: string, file?: File }>()
  const [error, setError] = useState<string>()
  const [savedJobs, setSavedJobs] = useState<UploadJob[]>([])
  const [repay, setRepay] = useState<{ jobId: string, host: string }>()
  const running = useRef<AbortController | undefined>(undefined)
  const busy = progress != null && progress.step !== 'done'
  const refreshSaved = useCallback(() => {
    void (identityKey == null ? Promise.resolve<UploadJob[]>([]) : listJobs(identityKey)).then(setSavedJobs)
  }, [identityKey])
  useEffect(() => { refreshSaved() }, [refreshSaved])

  /** Runs a publish or resume, turning pauses, expired paid links and errors into messages. */
  const run = async (go: (opts: RunOptions) => Promise<{ listingId: string }>): Promise<void> => {
    setError(undefined)
    setResult(undefined)
    setRepay(undefined)
    const ctrl = new AbortController()
    running.current = ctrl
    try {
      const res = await go({ signal: ctrl.signal, onSaved: refreshSaved })
      setResult({ listingId: res.listingId, file })
    } catch (e) {
      setProgress(undefined)
      if (e instanceof NeedsRepayment) setRepay({ jobId: e.jobId, host: e.host })
      else if (e instanceof DOMException && e.name === 'AbortError') setError('Paused. Everything so far is saved on this device: resume it from the top of this page.')
      else setError(e instanceof Error ? e.message : String(e))
    } finally {
      running.current = undefined
      refreshSaved()
    }
  }

  const resume = (jobId: string, allowRepay = false): void => {
    if (wallet == null || authFetch == null || identityKey == null || busy) return
    void run(async (opts) => await resumePublish(wallet, authFetch, identityKey, jobId, setProgress, { ...opts, allowRepay }))
  }
  const discard = (jobId: string): void => {
    if (!window.confirm('Discard this saved upload? Anything already paid to a storage host for it is not refunded.')) return
    void deleteJob(jobId).then(() => { setRepay(undefined); refreshSaved() })
  }

  useEffect(() => {
    apiGet<{ identityKey: string }>('/platform').then((p) => setPlatformKey(p.identityKey)).catch(() => {})
  }, [])


  const payees: Payee[] = rows.map((r) => ({ identityKey: r.identityKey.trim(), bps: Math.round(Number(r.pct) * 100), label: r.label.trim() || undefined }))
  const payeeError = validatePayees(payees)
  const isMedia = file != null && (file.type.startsWith('video/') || file.type.startsWith('audio/'))
  const metered = model === 'metered'
  const byChapter = model === 'chapter'
  const chapters = book != null && !('error' in book) ? book.chapters : undefined
  const terms = metered && duration != null ? meteredTerms(duration) : byChapter && chapters != null ? chapterTerms(chapters.length, Number(freeChapters) || 0) : undefined
  // Pay as you go: the price box is per minute; each 30-second segment costs half of it.
  const perSegmentSats = terms != null ? Math.max(1, Math.round(bsvToSats(Number(price) || 0) * terms.segmentSeconds / 60)) : 0
  const priceSats = metered ? perSegmentSats * (terms?.batchSegments ?? 1) : bsvToSats(Number(price) || 0)
  // Referral reward (spec §13.12): a share of each referred sale, out of the team's portion. Not offered on pay-as-you-go.
  const referralBps = metered || model === 'free' ? 0 : Math.round(Math.min(Math.max(Number(referral) || 0, 0), MAX_REFERRAL_BPS / 100) * 100)
  const split = useMemo(() => {
    if (payeeError != null || platformKey == null || priceSats <= 0) return undefined
    try { return splitPrice(priceSats, payees, platformKey, referralBps > 0 ? { identityKey: ANYONE_IDENTITY_KEY, bps: referralBps } : undefined) } catch { return undefined }
  }, [payeeError, platformKey, priceSats, payees, referralBps])

  const paid = model !== 'free'
  // A preview clip is offered on paid tracks sold whole. Pay as you go already has a free opening.
  const previewOn = offerPreview && kind === 'audio' && paid && !metered && audience !== 'mature'
  // Every file is written to BSV itself. The network charges by size, so the fee is shown before anything is signed.
  const [feePerKb, setFeePerKb] = useState<number>()
  useEffect(() => { void fetchFeeRate().then(setFeePerKb) }, [])
  const tooBig = file != null && file.size > MAX_FILE_BYTES
  const networkFee = file != null && feePerKb != null && !tooBig ? estimateFee(file.size, feePerKb) + (typeof clip === 'object' && previewOn ? estimateFee(clip.wav.length, feePerKb) : 0) : undefined
  const meteredOk = !metered || (isMedia && terms != null && (file?.type !== 'video/mp4' || fragmented === true))
  const chapterOk = !byChapter || (chapters != null && terms != null)
  // Shorts only take short vertical videos.
  const shortsIssue = file != null && kind === 'video' && category === SHORTS_CATEGORY ? shortsProblem(videoDims?.width, videoDims?.height, duration) : undefined
  const ready = status === 'connected' && file != null && !tooBig && title.trim() !== '' && category !== '' && shortsIssue == null && audience != null && rights && agreed && (!paid || split != null) && meteredOk && chapterOk

  // This exact file was published a moment ago. A second click would publish and charge for it again,
  // so the button locks until another file is chosen or the creator says they do want a second copy.
  const [again, setAgain] = useState(false)
  const justPublished = result != null && result.file != null && result.file === file && !again

  const pick = (picked?: File): void => { if (picked != null) void pickFile(picked) }
  const pickFile = async (picked: File): Promise<void> => {
    // Names and device-reported types are often missing or wrong, so read the start of the file and decide from that.
    const head = new Uint8Array(await picked.slice(0, DETECT_HEAD_BYTES).arrayBuffer().catch(() => new ArrayBuffer(0)))
    const found = detectFileType(picked.name, picked.type, head)
    // Everything below, and the listing itself, goes by the detected type.
    const f = picked.type === found.mime ? picked : new File([picked], picked.name, { type: found.mime, lastModified: picked.lastModified })
    setDetected(found)
    setKindChoice(undefined)
    setAgain(false)
    setFile(f)
    setBook(undefined)
    if (isEpub(f.type)) void f.arrayBuffer().then(async (b) => await readEpub(new Uint8Array(b))).then(setBook).catch((e: unknown) => setBook({ error: e instanceof Error ? e.message : String(e) }))
    else setModel((m) => m === 'chapter' ? 'buy' : m)
    setCover(undefined)
    setCoverNote(undefined)
    void autoCover(f).then(setCover)
    setDuration(undefined)
    setFragmented(undefined)
    setLayout(undefined)
    if (isMp4Family(f.type)) void mp4Layout(f.size, async (at, n) => new Uint8Array(await f.slice(at, at + n).arrayBuffer())).then(setLayout).catch(() => setLayout(undefined))
    const pick = ++pickCount.current
    setVideoDims(undefined)
    setClip(f.type.startsWith('audio/') ? 'making' : undefined)
    if (f.type.startsWith('video/') || f.type.startsWith('audio/')) {
      const length = mediaDuration(f).then((d) => { setDuration(d); return d as number | undefined }).catch(() => { setDuration(undefined); return undefined })
      if (f.type.startsWith('video/')) {
        void Promise.all([length, videoSize(f)]).then(([d, dims]) => {
          if (pick !== pickCount.current) return
          setVideoDims(dims)
          // A short vertical video is a Short. The creator can still choose another category.
          if (fromUrl === '' && shortsProblem(dims?.width, dims?.height, d) == null) { setCategory((c) => c ?? SHORTS_CATEGORY); setGenre('') }
        })
      }
      if (f.type.startsWith('audio/')) {
        void length.then(async (d) => await makePreviewClip(f, d)).catch(() => undefined).then((made) => {
          if (pick !== pickCount.current) return
          setClip(made == null ? 'failed' : { ...made, url: URL.createObjectURL(new Blob([made.wav as BlobPart], { type: PREVIEW_MIME })) })
        })
      }
      if (f.type === 'video/mp4') void f.slice(0, 8 * 1024 * 1024).arrayBuffer().then((b) => setFragmented(isFragmentedMp4(new Uint8Array(b))))
    }
    if (title === '') setTitle(f.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' '))
  }
  // A file shared to BSV Zone from another app arrives after the page loads; picking it fills in the form.
  useEffect(() => {
    if (shared != null) pick(shared)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shared])

  const submit = async (): Promise<void> => {
    if (!ready || justPublished || wallet == null || authFetch == null || identityKey == null || file == null) return
    setAgain(false)
    await run(async (opts) => await publishFile(wallet, authFetch, identityKey, {
        file,
        cover,
        subtitles: subtitles?.text,
        preview: previewOn && typeof clip === 'object' ? { wav: clip.wav, seconds: clip.seconds } : undefined,
        chapters: byChapter ? chapters : undefined,
        kind,
        meta: { title: title.trim(), description: description.trim() || undefined, tags: tags.split(',').map((t) => t.trim()).filter(Boolean), category: category || undefined, genre: genre || undefined, replaces: replaces.trim() || undefined, presaleId: presaleId || undefined, audience, policy: CHILD_SAFETY_POLICY_VERSION, width: kind === 'video' ? videoDims?.width : undefined, height: kind === 'video' ? videoDims?.height : undefined, durationSec: isMedia && duration != null && Number.isFinite(duration) && duration > 0 ? Math.round(duration) : undefined, subtitlesLang: subtitles != null ? subtitlesLang : undefined },
        access: {
          model,
          priceSats: metered ? perSegmentSats : paid ? bsvToSats(Number(price)) : 0,
          metered: terms,
          resale: model === 'buy' || byChapter ? { allowed: resaleAllowed, royaltyBps: Math.round(Math.min(Math.max(Number(royalty) || 0, 0), 50) * 100), giftsPerLicence: Math.round(Math.min(Math.max(Number(gifts) || 0, 0), MAX_GIFTS_PER_LICENCE)) } : undefined,
          referralBps: referralBps > 0 ? referralBps : undefined,
          payees: paid ? payees : [],
          rentSeconds: model === 'ppv' || model === 'rent' ? 30 * 24 * 3600 : undefined
        }
      }, setProgress, opts))
  }

  return (
    <div className="container row-wrap has-action-bar">
      <div style={{ flex: '999 1 600px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 28 }}>
        <h1 style={{ fontSize: 36, letterSpacing: '-0.02em' }}>Publish a file</h1>

        {status !== 'connected' && (
          <div className="notice"><Icon name="wallet" size={18} color="#F0B93A" /><span>Connect your wallet first: it signs and pays for the publish transactions. <Link href="/connect">Connect wallet</Link></span></div>
        )}

        {savedJobs.length > 0 && (
          <section className="panel section resume-panel" aria-label="Unfinished uploads">
            <h2 style={{ fontSize: 18 }}>Unfinished {savedJobs.length === 1 ? 'upload' : 'uploads'}</h2>
            {savedJobs.map((j) => {
              const p = jobProgress(j)
              const expired = repay?.jobId === j.id
              const stage = p.done < p.total ? (p.total > 1 ? `${p.done} of ${p.total} parts stored` : p.paidWaiting ? 'Storage paid, upload not finished' : 'Ready to upload') : j.listing == null ? 'Stored, listing not created yet' : 'Listing created, finishing up'
              return (
                <div key={j.id} className="resume-row">
                  <div style={{ minWidth: 0 }}>
                    <strong className="resume-title">{j.meta.title}</strong>
                    <span className="hint">{formatSize(j.size)} · {stage} · saved {new Date(j.updatedAt).toLocaleString()}</span>
                    {expired && <span className="hint error">The paid upload link at {new URL(repay.host).hostname} expired before the file finished. Uploading again needs a new storage payment, which your wallet will ask you to approve.</span>}
                  </div>
                  <div className="resume-actions">
                    {expired
                      ? <button type="button" className="btn btn-gold" disabled={status !== 'connected' || busy} onClick={() => resume(j.id, true)}>Pay again &amp; upload</button>
                      : <button type="button" className="btn btn-gold" disabled={status !== 'connected' || busy} onClick={() => resume(j.id)}>Resume</button>}
                    <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => discard(j.id)}>Discard</button>
                  </div>
                </div>
              )
            })}
            {status !== 'connected' && <span className="hint">Connect the wallet that started {savedJobs.length === 1 ? 'it' : 'them'} to resume.</span>}
          </section>
        )}
        <div
          className="dropzone"
          data-over={over}
          onDragOver={(e) => { e.preventDefault(); setOver(true) }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); pick(e.dataTransfer.files[0]) }}
        >
          <span style={{ width: 56, height: 56, borderRadius: 16, background: 'var(--gold-bg)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="upload" size={26} color="#F0B93A" /></span>
          <span style={{ fontFamily: 'var(--font-display)', fontSize: 20, fontWeight: 600 }}>{file != null ? file.name : 'Drop a file here, or choose from your device'}</span>
          <span className="muted" style={{ fontSize: 14 }}>
            {file != null ? (tooBig ? `${formatSize(file.size)} · too large: files up to ${formatSize(MAX_FILE_BYTES)} can be published` : `${formatSize(file.size)} · stored on the BSV blockchain`) : 'MP4, MP3, PDF, EPUB, ZIP, images and more'}
          </span>
          <label className="btn btn-light" style={{ cursor: 'pointer' }}>
            Choose file
            <input type="file" className="sr-only" onChange={(e) => pick(e.target.files?.[0])} />
          </label>
        </div>

        {layout === 'index-last' && file != null && file.size > FILE_TX_BYTES && (
          <p className="hint" role="status" style={{ margin: 0 }}>
            This file keeps its index at the end, so it will be slow to start each time someone plays it. You can publish it as it is, or re-save it first with the index at the start, for example: <span className="mono">ffmpeg -i in.mp4 -c copy -movflags +faststart out.mp4</span>
          </p>
        )}

        <section className="panel section">
          <h2 style={{ fontSize: 20 }}>Details</h2>
          <div className="field"><label htmlFor="title">Title</label><input id="title" className="input" value={title} onChange={(e) => setTitle(e.target.value)} /></div>
          <div className="field">
            <label htmlFor="cover">Cover art</label>
            <div className="cover-pick">
              <span className="cover-preview" data-kind={file == null ? 'file' : kind}>
                {coverUrl != null ? <img src={coverUrl} alt="Cover preview" /> : <span className="muted">{file == null ? 'Pick a file first' : 'No cover'}</span>}
              </span>
              <div className="cover-actions">
                <label className="btn btn-ghost" htmlFor="cover">Choose image</label>
                <input id="cover" type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => {
                  const f = e.target.files?.[0]
                  e.target.value = ''
                  if (f == null) return
                  setCoverNote(undefined)
                  coverFromImage(f).then(setCover).catch(() => setCoverNote('That image could not be read. Try a JPEG, PNG or WebP.'))
                }} />
                {cover != null && <button type="button" className="btn btn-ghost" onClick={() => setCover(undefined)}>Remove</button>}
                <p className="hint">Made from your file automatically. It&apos;s public, stored on-chain with the listing (under 200 KB), and shown on store cards and as the player poster.</p>
                {coverNote != null && <p className="hint error">{coverNote}</p>}
              </div>
            </div>
          </div>
          {file != null && kind === 'audio' && paid && !metered && (
            <div className="field">
              <label style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <input type="checkbox" checked={offerPreview && clip !== 'failed' && audience !== 'mature'} disabled={typeof clip !== 'object' || audience === 'mature'} onChange={(e) => setOfferPreview(e.target.checked)} />
                Free {typeof clip === 'object' ? Math.round(clip.seconds) : PREVIEW_SECONDS}-second preview
              </label>
              {clip === 'making' && <span className="hint" role="status">Making the preview…</span>}
              {clip === 'failed' && <span className="hint" role="status">This browser could not make a preview from this file, so the track will be published without one.</span>}
              {typeof clip === 'object' && (
                <>
                  {offerPreview && <audio controls preload="metadata" src={clip.url} style={{ width: '100%', maxWidth: 420 }} aria-label="Preview clip" />}
                  <span className="hint">Anyone can play the start of the track without paying. The clip is public, stored on-chain at reduced quality ({formatSize(clip.wav.length)}), and cannot be removed later. The full track stays encrypted.</span>
                </>
              )}
            </div>
          )}
          {file != null && kind === 'video' && (
            <div className="field">
              <label htmlFor="subs">Subtitles (optional)</label>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
                <label className="btn btn-ghost" htmlFor="subs">{subtitles == null ? 'Choose .vtt or .srt file' : 'Replace file'}</label>
                <input id="subs" type="file" accept=".vtt,.srt,text/vtt" hidden onChange={(e) => {
                  const f = e.target.files?.[0]
                  e.target.value = ''
                  if (f == null) return
                  setSubtitlesNote(undefined)
                  f.text().then((t) => setSubtitles({ name: f.name, text: prepareSubtitles(t) })).catch((err: unknown) => { setSubtitles(undefined); setSubtitlesNote(err instanceof Error ? err.message : 'That file could not be read.') })
                }} />
                {subtitles != null && (
                  <>
                    <span className="mono" style={{ fontSize: 13 }}>{subtitles.name}</span>
                    <select className="input" style={{ width: 'auto' }} aria-label="Subtitle language" value={subtitlesLang} onChange={(e) => setSubtitlesLang(e.target.value)}>
                      {SUBTITLE_LANGUAGES.map(([tag, name]) => <option key={tag} value={tag}>{name}</option>)}
                    </select>
                    <button type="button" className="btn btn-ghost" onClick={() => setSubtitles(undefined)}>Remove</button>
                  </>
                )}
              </div>
              <p className="hint">Viewers can turn them on or off. Like the cover, subtitles are public and stored on-chain with the listing (under 200 KB), even when the video is paid.</p>
              {subtitlesNote != null && <p className="hint error">{subtitlesNote}</p>}
            </div>
          )}
          <div className="field"><label htmlFor="desc">Description</label><textarea id="desc" className="textarea" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} /></div>
          <div className="choice-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
            {file != null && detected != null && (
              <div className="field">
                <label htmlFor="section">Section</label>
                <select id="section" className="select" value={kind} disabled={kindChoices(detected).length === 1} onChange={(e) => { setKindChoice(e.target.value as ContentKind); setCategory(''); setGenre('') }}>
                  {kindChoices(detected).map((k) => <option key={k} value={k}>{KIND_LABELS[k]}</option>)}
                </select>
                <span className="hint" aria-live="polite">{kind === detected.kind ? `Chosen for you, ${DETECTED_BY[detected.by]}.` : `Detected as ${KIND_LABELS[detected.kind]}; you moved it.`}</span>
              </div>
            )}
            <div className="field">
              <label htmlFor="category">Category</label>
              <select id="category" className="select" value={category} onChange={(e) => { setCategory(e.target.value); setGenre('') }}>
                <option value="">Choose a category</option>
                {(file != null ? [kind] : (Object.keys(CATEGORIES) as ContentKind[])).map((k) => (
                  <optgroup key={k} label={KIND_LABELS[k]}>
                    {CATEGORIES[k].map((c) => <option key={c} value={c}>{c}</option>)}
                  </optgroup>
                ))}
              </select>
              {category === SHORTS_CATEGORY
                ? <span className={shortsIssue != null ? 'error' : 'hint'} role={shortsIssue != null ? 'alert' : undefined}>{shortsIssue != null ? `${shortsIssue}. Choose another category, or upload a vertical cut.` : `Shorts are vertical videos up to ${SHORTS_MAX_SECONDS / 60} minutes, shown upright. Best at ${SHORTS_WIDTH} × ${SHORTS_HEIGHT} (9:16).${videoDims != null ? ` Yours is ${videoDims.width} × ${videoDims.height}.` : ''}`}</span>
                : <span className="hint">Helps people find it in search and category filters.</span>}
            </div>
            {genreOptions.length > 0 && (
              <div className="field">
                <label htmlFor="genre">Genre or topic (optional)</label>
                <select id="genre" className="select" value={genre} onChange={(e) => setGenre(e.target.value)}>
                  <option value="">None</option>
                  {genreOptions.map((g) => <option key={g} value={g}>{g}</option>)}
                </select>
                <span className="hint">Shows it on the {category} page under this heading.</span>
              </div>
            )}
            <div className="field" role="radiogroup" aria-labelledby="audience-label" style={{ gridColumn: '1 / -1' }}>
              <span id="audience-label" style={{ fontSize: 14, fontWeight: 600 }}>Who is this for?</span>
              <div className="choice-grid">
                {OFFERED_AUDIENCES.map((a) => (
                  <button key={a} type="button" role="radio" aria-checked={audience === a} className="choice" onClick={() => setAudience(a)}>
                    <strong style={{ fontSize: 15 }}>{AUDIENCE_LABELS[a]}</strong>
                    <small>{AUDIENCE_HELP[a]}</small>
                  </button>
                ))}
              </div>
              <span className="hint">Required. {ADULTS_ONLY_RULE} A wrong rating breaks the <Link href={CHILD_SAFETY_PATH} target="_blank">Child Safety Policy</Link>: moderators can change it, remove the listing or suspend the account.</span>
            </div>
            <div className="field">
              <label htmlFor="replaces">New version of (optional)</label>
              <input id="replaces" className="input mono" style={{ fontSize: 13 }} placeholder="Listing ID it replaces" value={replaces} onChange={(e) => setReplaces(e.target.value)} />
              <span className="hint">Links this upload to the earlier version in its proof-of-creation history.</span>
            </div>
            {myPresales.length > 0 && (
              <div className="field">
                <label htmlFor="presale">Fulfils pre-sale (optional)</label>
                <select id="presale" className="input" value={presaleId} onChange={(e) => { setPresaleId(e.target.value); if (e.target.value !== '') setModel('buy') }}>
                  <option value="">None</option>
                  {myPresales.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
                </select>
                <span className="hint">Publish as Buy to own, then release the pledges from the pre-sale page. Every backer gets a licence.</span>
              </div>
            )}
            <div className="field"><label htmlFor="tags">Tags</label><input id="tags" className="input" placeholder="comma, separated" value={tags} onChange={(e) => setTags(e.target.value)} /><span className="hint">Words people might search for.</span></div>
          </div>
        </section>

        <section className="panel section">
          <h2 style={{ fontSize: 20 }}>How people get access</h2>
          <div className="choice-grid" role="radiogroup" aria-label="Access model">
            {models.map((m) => (
              <button key={m.id} type="button" role="radio" aria-checked={model === m.id} className="choice" onClick={() => setModel(m.id)}>
                <strong>{m.title}</strong><small>{m.note}</small>
              </button>
            ))}
          </div>
          {paid && (
            <div className="choice-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
              <div className="field">
                <label htmlFor="price">{metered ? 'Price per minute (BSV)' : byChapter ? 'Price per chapter (BSV)' : 'Price in BSV'}</label>
                <input id="price" className="input mono" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} />
                <span className="hint">{Number(price) > 0 ? `${bsvToSats(Number(price)).toLocaleString()} satoshis${metered ? ' per minute' : byChapter ? ' per chapter' : ''}` : 'Enter a price'}</span>
              </div>
              {!metered && (
                <div className="field">
                  <label htmlFor="referral">Referral reward %</label>
                  <input id="referral" className="input mono" inputMode="decimal" value={referral} onChange={(e) => setReferral(e.target.value)} />
                  <span className="hint">{referralBps > 0 ? `Anyone who shares this and brings a buyer is paid ${referralBps / 100}% of the price, out of your team’s share.` : '0 = off. Up to 50%: pays people whose share link brings a buyer.'}</span>
                </div>
              )}
            </div>
          )}
          {(model === 'buy' || byChapter) && (
            <div className="card" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: 14 }}>
              <label style={{ flex: '2 1 280px', display: 'flex', gap: 10, alignItems: 'flex-start', fontSize: 14, lineHeight: 1.5, cursor: 'pointer' }}>
                <input type="checkbox" checked={resaleAllowed} onChange={(e) => setResaleAllowed(e.target.checked)} style={{ width: 18, height: 18, marginTop: 2, accentColor: '#F0B93A' }} />
                <span><strong>Buyers can resell, gift or lend their copy.</strong> Each buyer gets a licence token; every resale pays your team a royalty.</span>
              </label>
              {resaleAllowed && (
                <div className="field" style={{ flex: '1 1 160px' }}>
                  <label htmlFor="royalty">Resale royalty %</label>
                  <input id="royalty" className="input mono" inputMode="decimal" value={royalty} onChange={(e) => setRoyalty(e.target.value)} />
                  <span className="hint">0–50%, shared by your team split</span>
                </div>
              )}
              {resaleAllowed && (
                <div className="field" style={{ flex: '1 1 160px' }}>
                  <label htmlFor="gifts">Gifts per licence</label>
                  <input id="gifts" className="input mono" type="number" min={0} max={MAX_GIFTS_PER_LICENCE} value={gifts} onChange={(e) => setGifts(e.target.value)} />
                  <span className="hint">Gifts pay no royalty. 0 turns gifting off.</span>
                </div>
              )}
            </div>
          )}
          {byChapter && (
            <div className={chapterOk ? 'card' : 'notice'} style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 13, lineHeight: 1.55 }}>
              {(file == null || !isEpub(file.type)) && <span>Pay per chapter works for EPUB ebooks. Choose an .epub file above.</span>}
              {file != null && isEpub(file.type) && book == null && <span>Reading the chapters in this book…</span>}
              {book != null && 'error' in book && <span>{book.error}</span>}
              {chapters != null && terms != null && (
                <>
                  <span>
                    {chapters.length} {chapters.length === 1 ? 'chapter' : 'chapters'} found from the book’s contents list. Readers open the first {terms.freeSegments - 1 === 1 ? 'chapter' : `${terms.freeSegments - 1} chapters`} free,
                    then pay {formatBsv(priceSats)} for each one they open: {formatBsv(priceSats * (chapters.length - (terms.freeSegments - 1)))} to read it all.
                  </span>
                  <div className="field" style={{ maxWidth: 220 }}>
                    <label htmlFor="free-chapters">Free chapters at the start</label>
                    <input id="free-chapters" className="input mono" inputMode="numeric" value={freeChapters} onChange={(e) => setFreeChapters(e.target.value.replace(/\D/g, ''))} />
                    <span className="hint">0 to {chapters.length - 1}. Covers and title pages often count as the first chapter.</span>
                  </div>
                  <ol style={{ margin: 0, paddingLeft: 22, maxHeight: 220, overflow: 'auto' }}>
                    {chapters.map((c, i) => <li key={i}>{c.title}{i < terms.freeSegments - 1 ? <span className="muted"> · free</span> : null}</li>)}
                  </ol>
                </>
              )}
            </div>
          )}
          {metered && (
            <div className={meteredOk ? 'card' : 'notice'} style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13, lineHeight: 1.55 }}>
              {!isMedia && <span>Pay as you go works for video and audio files.</span>}
              {isMedia && duration == null && <span>Reading the length of the file…</span>}
              {terms != null && (
                <span>
                  {formatDuration(duration)} split into {terms.segmentCount} parts of {terms.segmentSeconds} s. The first {terms.freeSegments * terms.segmentSeconds / 60} min are free;
                  viewers pay {formatBsv(perSegmentSats * terms.batchSegments)} per {terms.batchSegments * terms.segmentSeconds / 60}-minute block,
                  and {formatBsv(fullMeteredPrice(perSegmentSats, terms))} to play it all.
                </span>
              )}
              {file?.type === 'video/mp4' && fragmented === false && (
                <span>This MP4 is not streamable in parts yet. Export it as a fragmented MP4, for example: <span className="mono">ffmpeg -i in.mp4 -c copy -movflags frag_keyframe+empty_moov+default_base_moof out.mp4</span></span>
              )}
            </div>
          )}
          {paid && (
            <TeamSplitEditor rows={rows} setRows={setRows} error={identityKey != null ? payeeError : undefined}
              note="Every payee is paid directly in the buyer’s transaction, to a fresh address derived from their identity key. They collect it from Vault › Earnings." />
          )}
          <div className="notice">
            <Icon name="warn" size={18} color="#F0B93A" />
            <span>Data written to BSV is permanent and can be read by anyone with the transaction ID. {paid ? 'Paid files are encrypted in your browser before upload.' : 'Free files are stored unencrypted.'} Only publish files you have the rights to.</span>
          </div>
        </section>
      </div>

      <StickyActionBar detail={<>{paid ? <Price sats={priceSats} showFiat={false} /> : 'Free'} <span className="muted">· {models.find((m) => m.id === model)?.title}</span></>}>
        {ready
          ? <button type="button" className="btn btn-gold" disabled={busy || justPublished} onClick={() => { void submit() }}>{justPublished ? 'Published' : 'Publish'}</button>
          : <a href="#publish-summary" className="btn btn-gold">Review &amp; publish</a>}
      </StickyActionBar>
      <aside id="publish-summary" aria-label="Summary" style={{ flex: '1 1 320px', maxWidth: 400, scrollMarginTop: 80 }}>
        <div className="panel" style={{ position: 'sticky', top: 96, display: 'flex', flexDirection: 'column', gap: 16, padding: 24 }}>
          <h2 style={{ fontSize: 20 }}>Summary</h2>
          <dl className="dl" style={{ fontSize: 14 }}>
            <dt>File</dt><dd>{file != null ? formatSize(file.size) : '—'}</dd>
            <dt>Access</dt><dd>{models.find((m) => m.id === model)?.title}</dd>
            <dt>Storage</dt><dd>{file == null ? '—' : 'On-chain (BSV)'}</dd>
            {networkFee != null && <><dt>Network fee</dt><dd><Price sats={networkFee} /><br /><span className="muted" style={{ fontSize: 12 }}>About. Paid once to the network to store the file; BSV Zone takes none of it.</span></dd></>}
            <dt>Encrypted</dt><dd>{paid ? 'Yes' : 'No'}</dd>
            {paid && <><dt>Buyer pays</dt><dd><Price sats={priceSats} /></dd></>}
          </dl>
          {paid && split != null && (
            <div className="card" style={{ padding: 14, background: 'var(--bg)', display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13 }}>
              <span className="muted" style={{ fontWeight: 600, letterSpacing: '0.05em', fontSize: 12 }}>EACH SALE PAYS</span>
              {split.map((l) => (
                <div key={`${l.role}-${l.identityKey}`} style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
                  <span>{l.role === 'platform' ? 'Platform fee (1%)' : l.role === 'referrer' ? `${l.label ?? 'Referral reward'}, only on referred sales` : (l.label ?? shortKey(l.identityKey))}</span>
                  <span className="mono">{l.satoshis.toLocaleString()} sats</span>
                </div>
              ))}
            </div>
          )}
          <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', fontSize: 13, lineHeight: 1.5, color: 'var(--text-2)' }}>
            <input type="checkbox" checked={rights} onChange={(e) => setRights(e.target.checked)} style={{ width: 18, height: 18, accentColor: '#F0B93A' }} />
            I own or have the rights to publish this content
          </label>
          <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', fontSize: 13, lineHeight: 1.5, color: 'var(--text-2)' }}>
            <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} style={{ width: 18, height: 18, accentColor: '#F0B93A', flex: 'none' }} />
            <span>I agree to the <Link href="/terms" target="_blank">Terms</Link> and the <Link href={CHILD_SAFETY_PATH} target="_blank">Child Safety Policy</Link>. This file does not sexualise, endanger, harass or expose a child, is not adults-only content, and its audience rating is accurate. I am responsible for what I publish, and I understand it cannot be erased from the blockchain.</span>
          </label>
          <button type="button" className="btn btn-gold btn-lg" disabled={!ready || busy || justPublished} onClick={() => { void submit() }}>
            <Icon name="wallet" size={20} strokeWidth={2.2} />{justPublished ? 'Published' : 'Sign & publish with wallet'}
          </button>
          {busy && progress?.transfer == null && <p className="hint" role="status">{stepLabels[progress.step]}{progress.detail != null ? ` ${progress.detail}` : ''}</p>}
          {busy && progress?.transfer != null && <UploadProgress progress={progress} onPause={() => running.current?.abort()} />}
          {result != null && (
            <div className="success" role="status">
              <strong className="teal">Published to BSV</strong>
              <div className="mono" style={{ marginTop: 6, wordBreak: 'break-all' }}>{result.listingId}</div>
              <Link href={listingPath({ id: result.listingId, kind })} className="teal" style={{ fontWeight: 600 }}>View listing</Link>
              {justPublished && (
                <p className="hint" style={{ marginTop: 10 }}>
                  This file is live. Choose another file to publish something else, or{' '}
                  <button type="button" className="link-btn" onClick={() => setAgain(true)}>publish this file again as a second listing</button>.
                </p>
              )}
            </div>
          )}
          {error != null && <p className="error" role="alert">{error}</p>}
          <span className="hint">Your wallet shows each transaction for approval before anything is broadcast.</span>
        </div>
      </aside>
    </div>
  )
}
