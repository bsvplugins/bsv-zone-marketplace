'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import { SITE } from '@/lib/brand'
import { renderMarkdown } from '@/lib/markdown'
import { MAX_PAGE_BODY, STANDARD_PAGES, pagePath, type SiteData, type SitePage } from '@/lib/site-pages'
import { signedSiteRequest } from '@/lib/site-admin-client'
import { SiteBranding } from '@/components/SiteBranding'
import { useWallet } from '@/lib/wallet'

const blank = (slug = '', title = ''): SitePage => ({ slug, title, body: '', footer: true, updatedAt: '' })

/**
 * The admin of an independent marketplace's own site (spec §13.22): write, change and delete its
 * own pages (terms, privacy, legal contacts and any others), and hide listings on this site.
 * Changes are signed by an admin wallet and kept on this site's own server.
 */
export function SiteAdmin () {
  const { status, wallet, identityKey } = useWallet()
  const [data, setData] = useState<SiteData>()
  const [edit, setEdit] = useState<SitePage>()
  const [isNew, setIsNew] = useState(false)
  const [preview, setPreview] = useState(false)
  const [hidden, setHidden] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean, text: string }>()

  const load = useCallback(async () => {
    const d = await fetch('/site/data', { cache: 'no-store' }).then(async (r) => await r.json() as SiteData)
    setData(d); setHidden(d.hidden.join('\n'))
  }, [])
  // Loads once; state is set when the request returns.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load() }, [load])

  const run = async (f: () => Promise<void>, done: string): Promise<void> => {
    if (wallet == null || identityKey == null) return
    setBusy(true); setMsg(undefined)
    try { await f(); setMsg({ ok: true, text: done }); await load() } catch (e) { setMsg({ ok: false, text: (e as Error).message }) } finally { setBusy(false) }
  }

  if (status !== 'connected' || wallet == null || identityKey == null) return <div className="container"><h1>Site admin</h1><p><Link href="/connect">Connect an admin wallet</Link> to manage {SITE}.</p></div>
  if (data == null) return <div className="container"><p className="muted">Loading…</p></div>

  const save = (p: SitePage): void => { void run(async () => { await signedSiteRequest(wallet, identityKey, 'PUT', `/site/pages/${p.slug}`, { title: p.title, body: p.body, footer: p.footer }); setEdit(undefined) }, `Saved ${pagePath(p.slug)}`) }
  const remove = (slug: string): void => { if (window.confirm(`Delete ${pagePath(slug)}? It cannot be undone.`)) void run(async () => { await signedSiteRequest(wallet, identityKey, 'DELETE', `/site/pages/${slug}`) }, 'Page deleted') }
  const missing = STANDARD_PAGES.filter((s) => !data.pages.some((p) => p.slug === s.slug))

  return (
    <div className="container" style={{ display: 'flex', flexDirection: 'column', gap: 20, maxWidth: 900 }}>
      <div>
        <h1>Site admin</h1>
        <p className="muted" style={{ fontSize: 13 }}>Signed in with wallet <span className="mono" data-testid="admin-key" style={{ userSelect: 'all', wordBreak: 'break-all' }}>{identityKey}</span>. Only wallets listed in OPERATOR_ADMIN_KEYS in your site settings can save changes.</p>
        <p className="muted">Your own pages, branding and settings for {SITE}. They are kept on this site’s server and signed by your wallet. Takedowns by BSV Zone moderators apply here automatically.</p>
      </div>
      {msg != null && <p className={msg.ok ? 'success' : 'error'} role="status">{msg.text}</p>}

      {edit == null && (
        <section className="panel" style={{ padding: 20 }}>
          <h2 style={{ marginTop: 0 }}>Pages</h2>
          {missing.length > 0 && <p className="notice" role="status">Not written yet: {missing.map((m) => m.title).join(', ')}. Visitors see a “not published yet” notice at those addresses until you add them.</p>}
          <div className="list">
            {[...data.pages].map((p) => (
              <div key={p.slug} className="list-row" style={{ gap: 10, flexWrap: 'wrap' }}>
                <div style={{ flex: 1, minWidth: 200 }}><strong>{p.title}</strong> <span className="muted mono">{pagePath(p.slug)}</span>{p.footer && <span className="muted"> · in footer</span>}<div className="muted">Updated {p.updatedAt.slice(0, 10)}</div></div>
                <Link className="btn" href={pagePath(p.slug)} target="_blank">View</Link>
                <button type="button" className="btn" disabled={busy} onClick={() => { setEdit(p); setIsNew(false); setPreview(false) }}>Edit</button>
                <button type="button" className="btn" disabled={busy} onClick={() => remove(p.slug)}>Delete</button>
              </div>
            ))}
            {data.pages.length === 0 && <div className="list-row muted">No pages yet.</div>}
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
            {missing.map((m) => <button key={m.slug} type="button" className="btn btn-gold" onClick={() => { setEdit(blank(m.slug, m.title)); setIsNew(true); setPreview(false) }}>Write {m.title.toLowerCase()}</button>)}
            <button type="button" className="btn" onClick={() => { setEdit(blank()); setIsNew(true); setPreview(false) }}>Add another page</button>
          </div>
        </section>
      )}

      {edit != null && (
        <section className="panel" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h2 style={{ margin: 0 }}>{isNew ? 'New page' : `Edit ${pagePath(edit.slug)}`}</h2>
          <div className="field"><label htmlFor="pg-title">Title</label><input id="pg-title" className="input" value={edit.title} maxLength={120} onChange={(e) => setEdit({ ...edit, title: e.target.value })} /></div>
          {isNew && !STANDARD_PAGES.some((s) => s.slug === edit.slug) && <div className="field"><label htmlFor="pg-slug">Address</label><input id="pg-slug" className="input mono" value={edit.slug} maxLength={40} placeholder="about-us" onChange={(e) => setEdit({ ...edit, slug: e.target.value.toLowerCase() })} /><span className="hint">The page will be at /p/{edit.slug !== '' ? edit.slug : '…'}</span></div>}
          <div className="field">
            <label htmlFor="pg-body">Text</label>
            <textarea id="pg-body" className="textarea mono" rows={18} maxLength={MAX_PAGE_BODY} value={edit.body} onChange={(e) => setEdit({ ...edit, body: e.target.value })} />
            <span className="hint"># Heading, ## Subheading, - list item, 1. numbered item, **bold**, *italic*, [link text](https://…). Have a lawyer check your terms, privacy policy and legal notices.</span>
          </div>
          <label style={{ display: 'flex', gap: 8 }}><input type="checkbox" checked={edit.footer} onChange={(e) => setEdit({ ...edit, footer: e.target.checked })} /> Show in the footer of legal pages</label>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn btn-gold" disabled={busy} onClick={() => save(edit)}>Save</button>
            <button type="button" className="btn" onClick={() => setPreview(!preview)}>{preview ? 'Hide preview' : 'Preview'}</button>
            <button type="button" className="btn" onClick={() => setEdit(undefined)}>Cancel</button>
          </div>
          {preview && <article className="legal panel" style={{ padding: 16 }}><h1>{edit.title}</h1><div dangerouslySetInnerHTML={{ __html: renderMarkdown(edit.body) }} /></article>}
        </section>
      )}

      <SiteBranding key={JSON.stringify(data.theme ?? null)} wallet={wallet} identityKey={identityKey} saved={data.theme} onSaved={load} />

      <section className="panel" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <h2 style={{ margin: 0 }}>Hidden on this site</h2>
        <p className="muted" style={{ margin: 0 }}>Listings you choose not to show on {SITE}, on top of everything BSV Zone removes. One listing ID per line (the part after /watch/, /listen/ or /book/ in its address). To report illegal content for removal everywhere, use <Link href="/report">Report</Link>.</p>
        <textarea className="textarea mono" rows={6} value={hidden} onChange={(e) => setHidden(e.target.value)} aria-label="Hidden listing IDs" />
        <button type="button" className="btn" style={{ alignSelf: 'flex-start' }} disabled={busy} onClick={() => { void run(async () => { await signedSiteRequest(wallet, identityKey, 'PUT', '/site/hidden', { hidden: hidden.split(/\s+/).map((s) => s.trim()).filter(Boolean) }) }, 'Hidden listings saved') }}>Save hidden listings</button>
      </section>
    </div>
  )
}
