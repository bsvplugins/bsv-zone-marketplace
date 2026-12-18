'use client'

import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { Suspense, useEffect, useState } from 'react'
import type { EarningsItem, Listing, ReceiptFields } from '@bsvzone/shared'
import { shortKey } from '@bsvzone/shared'
import { Icon } from '@/components/Icon'
import { ModerationNotices } from '@/components/ModerationNotices'
import { LicenceManager } from '@/components/LicenceManager'
import { apiAuthed, apiGet } from '@/lib/api'
import { extFromMime, formatSize } from '@/lib/format'
import { claimEarnings, listReceipts } from '@/lib/lazy'
import { env } from '@/lib/env'
import { claimSocialPayments } from '@/lib/lazy'
import { Price } from '@/lib/rates'
import { listShares, sendShare, type ShareMessage } from '@/lib/share'
import { useWallet } from '@/lib/wallet'
import { PledgeList } from '@/components/PledgeList'

type Folder = 'published' | 'earnings' | 'licences' | 'pledges' | 'purchases' | 'shared'
const folders: Array<{ id: Folder; label: string }> = [
  { id: 'published', label: 'Published' },
  { id: 'earnings', label: 'Earnings' },
  { id: 'licences', label: 'Licences' },
  { id: 'pledges', label: 'Pledges' },
  { id: 'purchases', label: 'Purchases' },
  { id: 'shared', label: 'Shared with me' }
]

function Vault () {
  const params = useSearchParams()
  const folder = (params.get('folder') ?? 'published') as Folder
  const { wallet, identityKey, status, authFetch } = useWallet()
  const [earnings, setEarnings] = useState<EarningsItem[]>([])
  const [claiming, setClaiming] = useState<string>()
  const [published, setPublished] = useState<Listing[]>([])
  const [receipts, setReceipts] = useState<ReceiptFields[]>([])
  const [shares, setShares] = useState<Array<{ messageId: string; sender: string; share: ShareMessage }>>([])
  const [error, setError] = useState<string>()
  const [shareFor, setShareFor] = useState<Listing>()
  const [recipient, setRecipient] = useState('')
  const [sent, setSent] = useState<string>()
  const [social, setSocial] = useState<string>()

  useEffect(() => {
    if (wallet == null || identityKey == null) return
    const run = async (): Promise<void> => {
      if (folder === 'published') setPublished(await apiGet<Listing[]>(`/listings?creator=${identityKey}`))
      if (folder === 'purchases') {
        const mine = await listReceipts(wallet)
        // A wallet restored on a new device has no receipt tokens yet: fill in from the purchases the API recorded for this account.
        if (authFetch != null) {
          const have = new Set(mine.map((r) => r.paymentTxid))
          const recorded = (await apiAuthed<Array<{ paymentTxid: string, listingId?: string, expiresAt: number }>>(authFetch, '/purchases').catch(() => undefined))?.data
          for (const p of Array.isArray(recorded) ? recorded : []) {
            if (p.listingId != null && !have.has(p.paymentTxid)) mine.push({ listingId: p.listingId, paymentTxid: p.paymentTxid, model: p.expiresAt === 0 ? 'buy' : 'rent', expiresAt: p.expiresAt })
          }
        }
        setReceipts(mine)
      }
      if (folder === 'earnings' && authFetch != null) setEarnings((await apiAuthed<EarningsItem[]>(authFetch, '/earnings')).data ?? [])
      if (folder === 'shared') setShares(await listShares(wallet))
    }
    run().then(() => setError(undefined), (e: unknown) => setError(e instanceof Error ? e.message : String(e)))
  }, [folder, wallet, identityKey, authFetch])

  const claim = async (item: EarningsItem): Promise<void> => {
    if (wallet == null || authFetch == null) return
    const id = `${item.paymentTxid}:${item.outputIndex}`
    setClaiming(id)
    try {
      await claimEarnings(wallet, authFetch, item)
      setEarnings((list) => list.filter((e) => `${e.paymentTxid}:${e.outputIndex}` !== id))
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setClaiming(undefined)
    }
  }

  const collectSocial = async (): Promise<void> => {
    if (wallet == null || identityKey == null) return
    setSocial('Looking for comment, like and follow payments…')
    try {
      const { claimed, sats } = await claimSocialPayments(wallet, identityKey)
      setSocial(claimed === 0 ? 'Nothing new to collect.' : `Collected ${claimed} payment${claimed === 1 ? '' : 's'} (${sats} sats).`)
    } catch (e) {
      setSocial(undefined)
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  const send = async (): Promise<void> => {
    if (wallet == null || shareFor == null) return
    try {
      // TODO(M7): include the content key for files the sender owns or has unlocked.
      await sendShare(wallet, recipient, { listingId: shareFor.id, title: shareFor.meta.title })
      setSent(`Sent to ${shortKey(recipient, 6, 4)}`)
      setRecipient('')
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  if (status !== 'connected') {
    return (
      <div className="container">
        <div className="panel" style={{ maxWidth: 560, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <h1 style={{ fontSize: 28 }}>Your vault</h1>
          <p className="muted" style={{ margin: 0, lineHeight: 1.6 }}>Your published files, purchases and shares live with your wallet. Connect it to open your vault.</p>
          <Link href="/connect" className="btn btn-gold" style={{ alignSelf: 'flex-start' }}>Connect wallet</Link>
        </div>
      </div>
    )
  }

  return (
    <div className="shell">
      <div className="main" style={{ gap: 18 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: 12 }}>
          <div>
            <span className="muted" style={{ fontSize: 13 }}>Library</span>
            <h1 style={{ fontSize: 30 }}>{folders.find((f) => f.id === folder)?.label}</h1>
          </div>
          <Link href="/publish" className="btn btn-gold" style={{ marginLeft: 'auto' }}><Icon name="plus" size={18} strokeWidth={2.4} />Upload</Link>
        </div>
        <nav aria-label="Library folders" className="tab-strip scroll-x">
          {folders.map((f) => (
            <Link key={f.id} href={`/vault?folder=${f.id}`} className={folder === f.id ? 'tab-link on' : 'tab-link'} aria-current={folder === f.id ? 'page' : undefined}>{f.label}</Link>
          ))}
        </nav>
        {error != null && <p className="error" role="alert">{error}</p>}
        <ModerationNotices />

        {folder === 'published' && (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th scope="col">NAME</th><th scope="col">SIZE</th><th scope="col">ACCESS</th><th scope="col">PRICE</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>
                {published.length === 0 && <tr><td colSpan={5} className="muted">Nothing published yet. <Link href="/publish">Publish a file</Link></td></tr>}
                {published.map((l) => (
                  <tr key={l.id}>
                    <td><span style={{ display: 'flex', alignItems: 'center', gap: 12 }}><span className="ext">{extFromMime(l.meta.mime)}</span><span style={{ display: 'flex', flexDirection: 'column' }}><strong style={{ fontWeight: 600 }}>{l.meta.title}</strong><span className="mono muted" style={{ fontSize: 12 }}>{l.id}</span></span></span></td>
                    <td className="mono">{formatSize(l.meta.size)}</td>
                    <td><span className={l.encrypted ? 'pill pill-gold' : 'pill pill-teal'}>{l.encrypted ? 'Paid · encrypted' : 'Public'}</span></td>
                    <td><Price sats={l.access.priceSats} /></td>
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}><Link href={`/certificate/${encodeURIComponent(l.id)}`} className="btn" style={{ minHeight: 40, marginRight: 8 }}>Certificate</Link><button type="button" className="btn btn-icon" aria-label={`Share ${l.meta.title}`} onClick={() => { setShareFor(l); setSent(undefined) }}><Icon name="share" size={16} /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {folder === 'earnings' && (
          <div className="section" style={{ gap: 12 }}>
            <p className="muted" style={{ margin: 0, fontSize: 14, lineHeight: 1.6 }}>
              Your share of each sale was paid straight to a fresh address only your wallet can spend. Collect adds it to your wallet balance.
            </p>
            <div className="list">
              {earnings.length === 0 && <div className="list-row muted">No sales waiting to be collected.</div>}
              {earnings.map((e) => {
                const id = `${e.paymentTxid}:${e.outputIndex}`
                return (
                  <div key={id} className="list-row">
                    <span className="ext">{e.role === 'platform' ? 'FEE' : e.role === 'seller' ? 'RESALE' : e.role === 'referrer' ? 'REFERRAL' : e.role === 'operator' ? 'MARKETPLACE' : 'SALE'}</span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <strong style={{ fontWeight: 600 }}>{e.listingId}</strong>
                      <div className="mono muted" style={{ fontSize: 12 }}>tx {shortKey(e.paymentTxid, 8, 8)} · output {e.outputIndex}</div>
                    </div>
                    <Price sats={e.satoshis} />
                    <button type="button" className="btn btn-gold" disabled={claiming != null} onClick={() => { void claim(e) }}>{claiming === id ? 'Collecting…' : 'Collect'}</button>
                  </div>
                )
              })}
            </div>
            {env.useOverlay && (
              <div className="list-row" style={{ flexWrap: 'wrap' }}>
                <span className="ext">SOCIAL</span>
                <div style={{ flex: 1, minWidth: 200 }}>
                  <strong style={{ fontWeight: 600 }}>Comments, likes, follows and tips</strong>
                  <div className="muted" style={{ fontSize: 12 }}>{social ?? 'Paid to you on chain. Collect finds them on the overlay and adds them to your wallet.'}</div>
                </div>
                <button type="button" className="btn btn-gold" disabled={status !== 'connected'} onClick={() => { void collectSocial() }}>Collect</button>
              </div>
            )}
          </div>
        )}

        {folder === 'licences' && <LicenceManager />}

        {folder === 'pledges' && <PledgeList />}

        {folder === 'purchases' && (
          <div className="list">
            {receipts.length === 0 && <div className="list-row muted">No purchases yet. What you buy is listed here.</div>}
            {receipts.map((r) => (
              <div key={r.paymentTxid} className="list-row">
                <span className="ext">RCPT</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <Link href={`/watch/${encodeURIComponent(r.listingId)}`} style={{ fontWeight: 600 }}>{r.listingId}</Link>
                  <div className="mono muted" style={{ fontSize: 12 }}>payment {shortKey(r.paymentTxid, 8, 8)}</div>
                </div>
                <span className="pill">{r.expiresAt === 0 ? 'Owned' : `Until ${new Date(r.expiresAt * 1000).toLocaleDateString()}`}</span>
              </div>
            ))}
          </div>
        )}

        {folder === 'shared' && (
          <div className="list">
            {shares.length === 0 && <div className="list-row muted">Nothing shared with you yet.</div>}
            {shares.map((s) => (
              <div key={s.messageId} className="list-row">
                <span className="ext">SHR</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <strong style={{ fontWeight: 600 }}>{s.share.title}</strong>
                  <div className="mono muted" style={{ fontSize: 12 }}>from {shortKey(s.sender, 6, 4)}</div>
                </div>
                <Link href={`/watch/${encodeURIComponent(s.share.listingId)}`} className="btn">Open</Link>
              </div>
            ))}
          </div>
        )}
      </div>

      {shareFor != null && (
        <aside aria-label="Share file" className="sidebar" style={{ borderRight: 0, borderLeft: '1px solid var(--border-soft)', maxWidth: 380, flexBasis: 320, background: '#0F1218', padding: 24, gap: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <h2 style={{ fontSize: 20 }}>Share</h2>
            <button type="button" className="btn btn-icon" aria-label="Close" onClick={() => setShareFor(undefined)}><Icon name="close" size={16} /></button>
          </div>
          <div className="card" style={{ padding: 12 }}><strong style={{ fontWeight: 600 }}>{shareFor.meta.title}</strong></div>
          <div className="field">
            <label htmlFor="to">Send privately to an identity key</label>
            <input id="to" className="input mono" placeholder="02… or 03…" value={recipient} onChange={(e) => setRecipient(e.target.value.trim())} />
            <button type="button" className="btn" disabled={!/^0[23][0-9a-f]{64}$/i.test(recipient)} onClick={() => { void send() }}>Send encrypted message</button>
            <span className="hint">Delivered to their wallet’s MessageBox inbox, encrypted to their identity key.</span>
            {sent != null && <p className="success" role="status">{sent}</p>}
          </div>
        </aside>
      )}
    </div>
  )
}

export default function VaultPage () {
  return <Suspense><Vault /></Suspense>
}
