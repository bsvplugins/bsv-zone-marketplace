'use client'

import { shareLink, engaged } from '@/lib/share-link'
import { captureReferral, withReferral } from '@/lib/referral'
import { toast } from '@/lib/toast'
import { haptic } from '@/lib/player'
import { useEffect, useRef, useState } from 'react'
import { SOCIAL_FEES, TIP_NOTE_MAX_CHARS, formatBsv, socialSplit } from '@bsvzone/shared'
import { env } from '@/lib/env'
import { Price } from '@/lib/rates'
import { toggleSavedItem, useIsSaved } from '@/lib/saved-items'
import { postSocial } from '@/lib/lazy'
import { useWallet } from '@/lib/wallet'
import { Icon } from './Icon'
import { PromoteButton } from './PromoteButton'
import { RemoveListingButton } from './RemoveListingButton'
import type { ContentKind } from '@bsvzone/shared'
import { useBrowserValue } from '@/lib/stored'
import { SITE } from '@/lib/brand'

interface Props { id: string, title: string, kind: string, href: string, creatorKey: string, /** The creator and payees: they can pay to promote the listing. */ ownerKeys?: string[], /** The listing's referral reward in basis points, if it offers one. */ referralBps?: number }

/**
 * Tip, Share and Save on a listing (audit phase 2: these were placeholders).
 * Tip is an on-chain social action paid straight to the creator (spec §13.6),
 * so it needs the overlay; Share uses the device share sheet or copies the link;
 * Save keeps the item in this browser's "Saved for later" list.
 */
export function ListingActions ({ id, title, kind, href, creatorKey, referralBps, ownerKeys }: Props) {
  return (
    <>
      <TipButton listingId={id} creatorKey={creatorKey} />
      <ReferralCapture id={id} />
      <ShareButton title={title} href={href} referralBps={referralBps} />
      <EmbedButton id={id} title={title} referralBps={referralBps} />
      <SaveButton id={id} title={title} kind={kind} href={href} />
      <PromoteButton listingId={id} title={title} kind={kind as ContentKind} ownerKeys={ownerKeys ?? [creatorKey]} />
      <RemoveListingButton listingId={id} title={title} creatorKey={creatorKey} />
    </>
  )
}

const PRESETS = [100, 1000, 10000]

function TipButton ({ listingId, creatorKey }: { listingId: string, creatorKey: string }) {
  const { wallet, status } = useWallet()
  // The full-screen player's Tip button opens this page at #tip: start open then, until the visitor closes it.
  const fromHash = useBrowserValue(() => window.location.hash === '#tip', false)
  const [chosen, setChosen] = useState<boolean>()
  const open = chosen ?? fromHash
  const setOpen = (next: boolean | ((was: boolean) => boolean)): void => { setChosen(typeof next === 'function' ? next(open) : next) }
  const [sats, setSats] = useState(1000)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean, text: string }>()
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => { if (fromHash) box.current?.scrollIntoView({ block: 'center' }) }, [fromHash])

  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent | KeyboardEvent): void => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !box.current?.contains(e.target as Node)) setChosen(false)
    }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', close)
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', close) }
  }, [open])

  // Tips are read from the overlay, so creators can only collect them when it's on.
  if (!env.useOverlay || !/^0[23][0-9a-f]{64}$/i.test(creatorKey)) return null

  const send = async (): Promise<void> => {
    if (wallet == null) return
    setBusy(true)
    setMsg(undefined)
    try {
      await postSocial(wallet, { type: 'tip', target: listingId, recipientKey: creatorKey, body: note, tipSats: sats - SOCIAL_FEES.tip })
      setMsg({ ok: true, text: `Sent ${formatBsv(sats)} to the creator.` })
      setNote('')
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'The tip was not sent.' })
    } finally {
      setBusy(false)
    }
  }
  const split = socialSplit(sats)

  return (
    <div ref={box} style={{ position: 'relative' }}>
      <button type="button" className="btn" aria-expanded={open} onClick={() => setOpen((o) => !o)}><Icon name="tip" size={18} color="#F0B93A" />Tip creator</button>
      {open && (
        <div role="dialog" aria-label="Tip the creator" className="menu" style={{ width: 300, padding: 16, gap: 12, right: 'auto', left: 0 }}>
          <strong>Tip the creator</strong>
          <div style={{ display: 'flex', gap: 8 }}>
            {PRESETS.map((p) => <button key={p} type="button" className={sats === p ? 'quick on' : 'quick'} style={{ flex: 1 }} aria-pressed={sats === p} onClick={() => setSats(p)}>{p.toLocaleString('en-US')}</button>)}
          </div>
          <span className="hint"><Price sats={sats} /> · {split.platformSats > 0 ? `${split.creatorSats.toLocaleString('en-US')} sats to the creator, ${split.platformSats} to BSV Zone` : 'all of it to the creator'}</span>
          <label className="sr-only" htmlFor={`tip-${listingId}`}>Note (optional)</label>
          <input id={`tip-${listingId}`} className="input" maxLength={TIP_NOTE_MAX_CHARS} placeholder="Add a note (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
          <button type="button" className="btn btn-gold" disabled={status !== 'connected' || busy} onClick={() => { void send() }}>
            {status !== 'connected' ? 'Connect wallet to tip' : busy ? 'Sending…' : `Send ${sats.toLocaleString('en-US')} sats`}
          </button>
          {msg != null && <p className={msg.ok ? 'success' : 'error'} role="status" style={{ margin: 0 }}>{msg.text}</p>}
        </div>
      )}
    </div>
  )
}

/** Remembers who referred this visitor (the ?ref= in the address) so a later purchase can reward them. */
function ReferralCapture ({ id }: { id: string }) {
  useEffect(() => { captureReferral(id) }, [id])
  return null
}

/**
 * Share. When the listing offers a referral reward and the sharer's wallet is
 * connected, the link carries their public identity key, so they're paid the
 * reward in the sale transaction when someone buys through it (spec §13.12).
 */
function ShareButton ({ title, href, referralBps = 0 }: { title: string, href: string, referralBps?: number }) {
  const { identityKey } = useWallet()
  const earns = referralBps > 0 && identityKey != null
  return (
    <button type="button" className="btn" title={referralBps > 0 && !earns ? `Connect a wallet to earn ${referralBps / 100}% when someone buys through your link` : undefined} onClick={() => { void shareLink(title, earns ? withReferral(href, identityKey) : href) }}>
      <Icon name="share" size={18} />{referralBps > 0 ? `Share · earn ${referralBps / 100}%` : 'Share'}
    </button>
  )
}

/** Copies an iframe snippet for the listing's embed card (/embed/<id>), for creators' own sites and blogs. */
function EmbedButton ({ id, title, referralBps = 0 }: { id: string, title: string, referralBps?: number }) {
  const { identityKey } = useWallet()
  const copy = async (): Promise<void> => {
    const safe = title.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string))
    const src = `${window.location.origin}/embed/${encodeURIComponent(id)}`
    const code = `<iframe src="${referralBps > 0 ? withReferral(src, identityKey ?? undefined) : src}" title="${safe} on ${SITE.replace(/[<>"&]/g, "")}" width="480" height="270" style="border:0;border-radius:16px;max-width:100%" loading="lazy"></iframe>`
    try { await navigator.clipboard.writeText(code); toast('Embed code copied. Paste it into your site.') } catch { toast('Could not copy the embed code.') }
  }
  return (
    <button type="button" className="btn" onClick={() => { void copy() }}>
      <Icon name="code" size={18} />Embed
    </button>
  )
}

function SaveButton ({ id, title, kind, href }: { id: string, title: string, kind: string, href: string }) {
  const saved = useIsSaved(id)
  return (
    <button type="button" className={saved ? 'btn btn-saved' : 'btn'} aria-pressed={saved} onClick={() => {
      const on = toggleSavedItem({ id, title, kind, href })
      haptic()
      if (on) engaged()
      toast(on ? 'Saved for later' : 'Removed from saved', { label: 'Undo', run: () => { toggleSavedItem({ id, title, kind, href }) } })
    }}>
      <Icon name="bookmark" size={18} />{saved ? 'Saved' : 'Save'}
    </button>
  )
}
