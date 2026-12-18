'use client'

import { useCallback, useEffect, useState } from 'react'
import { SOCIAL_FEES, SOCIAL_FEE_THRESHOLD_SATS, shortKey, socialSplit } from '@bsvzone/shared'
import { apiAuthed, apiGet } from '@/lib/api'
import { env, wocNetwork } from '@/lib/env'
import { postSocial, readSocial, withdrawSocial, type SocialItem } from '@/lib/lazy'
import { afterLoad } from '@/lib/when-ready'
import { useWallet } from '@/lib/wallet'

interface Comment { id: string; authorKey: string; body: string; createdAt?: string; paidSats?: number; platformSats?: number; item?: SocialItem }

/**
 * Comments and likes. With the overlay on (NEXT_PUBLIC_USE_OVERLAY=1) they are
 * on-chain paid actions (spec §13.6): each costs a few sats paid straight to the
 * creator, and the author can withdraw it. Otherwise they go to the API,
 * signed in with BRC-104.
 */
/** `off`: comments are turned off (listings made for kids, spec §11.3); likes stay. */
export function Comments ({ listingId, creatorKey, off = false }: { listingId: string, creatorKey: string, off?: boolean }) {
  const { authFetch, wallet, identityKey, status } = useWallet()
  const onChain = env.useOverlay
  const [comments, setComments] = useState<Comment[]>([])
  const [likes, setLikes] = useState<SocialItem[]>([])
  const [text, setText] = useState('')
  const [tip, setTip] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()

  const load = useCallback(async () => {
    if (!onChain) {
      apiGet<Comment[]>(`/listings/${encodeURIComponent(listingId)}/comments`).then(setComments).catch(() => setComments([]))
      return
    }
    // Count only actions that pay this listing's creator.
    const [c, l] = await Promise.all([
      readSocial({ type: 'comment', target: listingId }),
      readSocial({ type: 'like', target: listingId })
    ])
    setComments(c.filter((x) => x.recipientKey === creatorKey).map((x) => ({ id: x.id, authorKey: x.authorKey, body: x.body, paidSats: x.paidSats, platformSats: x.platformSats, item: x })))
    setLikes(l.filter((x) => x.recipientKey === creatorKey))
  }, [onChain, listingId, creatorKey])

  // Loads once the page has settled (see when-ready.ts); state is set when the request returns.
  useEffect(() => afterLoad(() => { void load().catch(() => {}) }), [load])

  const myLike = likes.find((l) => l.authorKey === identityKey)

  const run = async (fn: () => Promise<void>, failMsg: string): Promise<void> => {
    setBusy(true)
    setError(undefined)
    try { await fn() } catch (e) { setError(`${failMsg} ${(e as Error).message ?? ''}`.trim()) } finally { setBusy(false) }
  }

  const post = async (): Promise<void> => {
    if (text.trim() === '') return
    if (!onChain) {
      if (authFetch == null) return
      const { status: code, data } = await apiAuthed<Comment>(authFetch, `/listings/${encodeURIComponent(listingId)}/comments`, { method: 'POST', body: { body: text } })
      if (code === 201) { setComments((c) => [...c, data]); setText(''); setError(undefined) } else setError('Could not post your comment.')
      return
    }
    if (wallet == null) return
    await run(async () => {
      const item = await postSocial(wallet, { type: 'comment', target: listingId, recipientKey: creatorKey, body: text, tipSats: tip })
      setComments((c) => [...c, { id: item.id, authorKey: item.authorKey, body: item.body, paidSats: item.paidSats, platformSats: item.platformSats, item }])
      setText('')
      setTip(0)
    }, 'Could not post your comment.')
  }

  const toggleLike = async (): Promise<void> => {
    if (wallet == null) return
    await run(async () => {
      if (myLike != null) {
        await withdrawSocial(wallet, myLike)
        setLikes((l) => l.filter((x) => x.id !== myLike.id))
      } else {
        const item = await postSocial(wallet, { type: 'like', target: listingId, recipientKey: creatorKey })
        setLikes((l) => [...l, item])
      }
    }, 'Could not update your like.')
  }

  const remove = async (c: Comment): Promise<void> => {
    if (wallet == null || c.item == null) return
    await run(async () => {
      await withdrawSocial(wallet, c.item as SocialItem)
      setComments((all) => all.filter((x) => x.id !== c.id))
    }, 'Could not delete your comment.')
  }

  const connected = status === 'connected'
  const commentCost = SOCIAL_FEES.comment + Math.max(0, tip)

  return (
    <section className="section">
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, flexWrap: 'wrap' }}>
        <h2 style={{ fontSize: 20 }}>Comments</h2>
        <span className="muted" style={{ fontSize: 13 }}>
          {off ? 'Turned off' : onChain ? `On chain · each comment pays the creator ${SOCIAL_FEES.comment} sats` : 'Signed with each viewer’s identity key'}
        </span>
        {onChain && (
          <button type="button" className="btn btn-light" style={{ marginLeft: 'auto' }} disabled={!connected || busy} onClick={() => { void toggleLike() }} aria-pressed={myLike != null}>
            {myLike != null ? '♥ Liked' : '♡ Like'} · {likes.length}
          </button>
        )}
      </div>
      {off ? <p className="muted" style={{ margin: 0 }}>Comments are turned off on listings made for kids.</p> : <>
      <div className="field">
        <label htmlFor="comment">Add a comment</label>
        <textarea id="comment" className="textarea" rows={2} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} placeholder="Say something to the creator…" />
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
          {onChain && (
            <label className="muted" style={{ fontSize: 13, display: 'flex', gap: 6, alignItems: 'center' }}>
              Add a tip (sats)
              <input className="input" type="number" min={0} step={100} value={tip} onChange={(e) => setTip(Math.max(0, Number(e.target.value) || 0))} style={{ width: 110 }} />
            </label>
          )}
          <button type="button" className="btn btn-light" disabled={!connected || busy || text.trim() === ''} onClick={() => { void post() }}>
            {!connected ? 'Connect wallet to comment' : onChain ? `Sign & pay ${commentCost} sats` : 'Sign & post'}
          </button>
        </div>
        {onChain && commentCost >= SOCIAL_FEE_THRESHOLD_SATS && (
          <span className="hint" style={{ textAlign: 'right' }}>
            {socialSplit(commentCost).creatorSats} sats to the creator, {socialSplit(commentCost).platformSats} sats BSV Zone fee (1% on {SOCIAL_FEE_THRESHOLD_SATS}+ sats)
          </span>
        )}
        {error != null && <p className="error" role="alert">{error}</p>}
      </div>
      {comments.length === 0 && <p className="muted" style={{ fontSize: 14 }}>No comments yet.</p>}
      {comments.map((c) => (
        <div key={c.id} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span style={{ fontSize: 13 }}>
            <strong className="mono">{shortKey(c.authorKey, 6, 4)}</strong>
            {c.createdAt != null && <span className="muted"> · {new Date(c.createdAt).toLocaleDateString()}</span>}
            {c.paidSats != null && c.paidSats + (c.platformSats ?? 0) > SOCIAL_FEES.comment && <span className="muted"> · tipped {c.paidSats + (c.platformSats ?? 0) - SOCIAL_FEES.comment} sats</span>}
            {c.item != null && <a className="muted" href={`https://${wocNetwork === 'main' ? '' : 'test.'}whatsonchain.com/tx/${c.id.split('.')[0]}`} target="_blank" rel="noreferrer"> · on chain</a>}
            {c.item != null && c.authorKey === identityKey && (
              <button type="button" className="linklike" style={{ marginLeft: 8, fontSize: 12 }} disabled={busy} onClick={() => { void remove(c) }}>Delete</button>
            )}
          </span>
          <span style={{ fontSize: 14, lineHeight: 1.6, color: 'var(--text-2)', whiteSpace: 'pre-wrap' }}>{c.body}</span>
        </div>
      ))}
      </>}
    </section>
  )
}
