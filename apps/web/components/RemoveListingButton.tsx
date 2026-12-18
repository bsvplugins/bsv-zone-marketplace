'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { useWallet } from '@/lib/wallet'
import { toast } from '@/lib/toast'
import { Icon } from './Icon'

/**
 * "Remove listing", shown only to the wallet that published it. Removing spends the listing's token, which
 * cannot be undone, so it asks first and says plainly what happens to people who already bought.
 */
export function RemoveListingButton ({ listingId, title, creatorKey }: { listingId: string, title: string, creatorKey: string }) {
  const { wallet, authFetch, identityKey } = useWallet()
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState<string>()
  const [error, setError] = useState<string>()
  if (identityKey == null || identityKey !== creatorKey) return null

  const remove = async (): Promise<void> => {
    if (wallet == null || authFetch == null || busy != null) return
    setError(undefined); setBusy('Starting…')
    try {
      // Loaded on demand: the BSV library is not part of the listing page until it is needed.
      const { removeListing } = await import('@/lib/remove-listing')
      await removeListing(wallet, authFetch, listingId, setBusy)
      toast('Listing removed')
      router.push(`/creator/${creatorKey}`)
      router.refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(undefined)
    }
  }

  return (
    <>
      <button type="button" className="btn" onClick={() => { setError(undefined); setOpen(true) }}><Icon name="close" size={18} />Remove listing</button>
      {open && (
        <div role="dialog" aria-modal="true" aria-labelledby="remove-listing-title" className="modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget && busy == null) setOpen(false) }}>
          <div className="panel" style={{ maxWidth: 480, width: 'calc(100% - 32px)', display: 'flex', flexDirection: 'column', gap: 14 }}>
            <h2 id="remove-listing-title" style={{ fontSize: 22 }}>Remove this listing?</h2>
            <p style={{ fontSize: 15, lineHeight: 1.5 }}><strong>{title}</strong> will disappear from BSV Zone and nobody new will be able to buy it.</p>
            <ul style={{ margin: 0, paddingLeft: 20, fontSize: 14, lineHeight: 1.6, color: 'var(--text-3)' }}>
              <li>This cannot be undone. To sell it again you would publish it again.</li>
              <li>People who already bought it keep their copy.</li>
              <li>The file itself stays on the BSV blockchain, as all published data does.</li>
              <li>Your wallet will ask you to approve one small transaction.</li>
            </ul>
            <p role="status" aria-live="polite" style={{ minHeight: 20, fontSize: 14, color: error != null ? 'var(--danger, #B42318)' : 'var(--text-3)' }}>{error ?? busy ?? ''}</p>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
              <button type="button" className="btn" disabled={busy != null} onClick={() => setOpen(false)}>Keep it</button>
              <button type="button" className="btn btn-danger" disabled={busy != null} onClick={() => { void remove() }}>{busy != null ? 'Removing…' : 'Remove listing'}</button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
