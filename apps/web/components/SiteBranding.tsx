'use client'

import { useState } from 'react'
import type { WalletInterface } from '@bsv/sdk'
import { SITE } from '@/lib/brand'
import { fileBase64, signedSiteRequest } from '@/lib/site-admin-client'
import {
  COLOR_LABELS, DEFAULT_COLORS, DEFAULT_THEME, FONT_LABELS, HERO_LABELS, MAX_ASSET_BYTES, MAX_CUSTOM_CSS, assetUrl, contrastWarnings, themeCss,
  type ButtonShape, type FontChoice, type HeroSection, type SiteColors, type SiteTheme
} from '@/lib/site-theme'

const IMAGE_EXT: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/svg+xml': 'svg', 'image/x-icon': 'ico', 'image/vnd.microsoft.icon': 'ico' }
const fontExt = (name: string): string | undefined => { const e = name.split('.').pop()?.toLowerCase(); return e != null && ['woff2', 'woff', 'ttf', 'otf'].includes(e) ? e : undefined }

/**
 * Branding for an independent marketplace (spec §13.22): logo, favicon, colours, fonts, button shape
 * and its own CSS. Uploaded files and the theme are signed by an admin wallet and kept on this site's
 * server; the whole site takes the new look as soon as it is saved, without a rebuild.
 */
export function SiteBranding ({ wallet, identityKey, saved, onSaved }: { wallet: WalletInterface, identityKey: string, saved?: SiteTheme, onSaved: () => Promise<void> }) {
  const [t, setT] = useState<SiteTheme>(saved ?? DEFAULT_THEME)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean, text: string }>()
  const set = (patch: Partial<SiteTheme>): void => { setT({ ...t, ...patch }); setMsg(undefined) }
  const color = (k: keyof SiteColors): string => t.colors[k] ?? DEFAULT_COLORS[k]
  const setColor = (k: keyof SiteColors, v: string | undefined): void => { const colors = { ...t.colors }; if (v == null) delete colors[k]; else colors[k] = v.toUpperCase(); set({ colors }) }

  const upload = async (file: File | undefined, ext: string | undefined, apply: (name: string) => Partial<SiteTheme>): Promise<void> => {
    if (file == null) return
    if (ext == null) { setMsg({ ok: false, text: 'That type of file can’t be used here' }); return }
    if (file.size > MAX_ASSET_BYTES) { setMsg({ ok: false, text: 'Files can be up to 2 MB' }); return }
    setBusy(true); setMsg(undefined)
    try {
      const { name } = await signedSiteRequest<{ name: string }>(wallet, identityKey, 'PUT', '/site/assets', { ext, data: await fileBase64(file) })
      setT((cur) => ({ ...cur, ...apply(name) }))
      setMsg({ ok: true, text: 'Uploaded. Save to use it on the site.' })
    } catch (e) { setMsg({ ok: false, text: (e as Error).message }) } finally { setBusy(false) }
  }
  const save = async (): Promise<void> => {
    setBusy(true); setMsg(undefined)
    try { await signedSiteRequest(wallet, identityKey, 'PUT', '/site/theme', t); setMsg({ ok: true, text: 'Saved. Reloading to show the new look…' }); window.setTimeout(() => { void onSaved().finally(() => window.location.reload()) }, 800) } catch (e) { setMsg({ ok: false, text: (e as Error).message }) } finally { setBusy(false) }
  }
  const warnings = contrastWarnings(t)
  const row: React.CSSProperties = { display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }

  return (
    <section className="panel" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div>
        <h2 style={{ margin: 0 }}>Branding</h2>
        <p className="muted" style={{ margin: '6px 0 0' }}>Your logo, colours, fonts and buttons. Changes show on every page once you save. The site name, tagline and contact email are set in your site settings (.env).</p>
      </div>

      <style dangerouslySetInnerHTML={{ __html: themeCss(t, '.theme-preview') }} />
      <div className="theme-preview" aria-label="Preview" style={{ background: 'var(--bg)', color: 'var(--text)', fontFamily: 'var(--font-body)', border: '1px solid var(--border)', borderRadius: 14, padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={row}>
          {t.logo != null ? <img src={assetUrl(t.logo)} alt="" style={{ height: t.logoHeight, width: 'auto' }} /> : <span style={{ width: t.logoHeight, height: t.logoHeight, borderRadius: 10, background: 'var(--zone)', color: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700 }}>{SITE.charAt(0).toUpperCase()}</span>}
          {!(t.logo != null && t.logoHasName) && <strong style={{ fontFamily: 'var(--font-display)', fontSize: 20 }}>{SITE}</strong>}
        </div>
        <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, padding: 14 }}>
          <h3 style={{ fontFamily: 'var(--font-display)', margin: '0 0 6px' }}>A listing title</h3>
          <p style={{ margin: '0 0 10px', color: 'var(--muted)' }}>Secondary text, like a creator’s name. <a href="#preview" onClick={(e) => e.preventDefault()} style={{ color: 'var(--zone-ink)' }}>A link</a></p>
          <div style={row}><button type="button" className="btn btn-gold">Buy · $2.50</button><button type="button" className="btn">Follow</button></div>
        </div>
      </div>
      {warnings.length > 0 && <ul className="notice" role="status" style={{ margin: 0, paddingLeft: 28 }}>{warnings.map((w) => <li key={w}>{w}</li>)}</ul>}

      <fieldset style={{ border: 0, padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <legend style={{ fontWeight: 700, marginBottom: 8 }}>Logo and icon</legend>
        <div style={row}>
          <label className="btn">Upload logo<input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" hidden disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; void upload(f, f != null ? IMAGE_EXT[f.type] : undefined, (logo) => ({ logo })); e.target.value = '' }} /></label>
          {t.logo != null && <button type="button" className="btn" onClick={() => set({ logo: undefined, logoHasName: false })}>Remove logo</button>}
          <span className="hint">PNG, JPEG, WebP or SVG, up to 2 MB. Without one, the header shows a tile with your initial.</span>
        </div>
        {t.logo != null && (
          <div style={row}>
            <label style={row}><input type="checkbox" checked={t.logoHasName} onChange={(e) => set({ logoHasName: e.target.checked })} /> My logo already shows the name</label>
            <label style={row}>Height <input type="range" min={20} max={64} value={t.logoHeight} onChange={(e) => set({ logoHeight: Number(e.target.value) })} /> <span className="mono">{t.logoHeight}px</span></label>
          </div>
        )}
        <div style={row}>
          <label className="btn">Upload browser icon<input type="file" accept="image/png,image/x-icon,image/vnd.microsoft.icon,image/svg+xml" hidden disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; void upload(f, f != null ? IMAGE_EXT[f.type] : undefined, (favicon) => ({ favicon })); e.target.value = '' }} /></label>
          {t.favicon != null && <><img src={assetUrl(t.favicon)} alt="" width={24} height={24} /><button type="button" className="btn" onClick={() => set({ favicon: undefined })}>Remove icon</button></>}
          <span className="hint">Square PNG, ICO or SVG, shown in browser tabs.</span>
        </div>
      </fieldset>

      <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
        <legend style={{ fontWeight: 700, marginBottom: 8 }}>Colours</legend>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: 10 }}>
          {(Object.keys(DEFAULT_COLORS) as Array<keyof SiteColors>).map((k) => (
            <div key={k} style={row}>
              <input type="color" value={color(k)} onChange={(e) => setColor(k, e.target.value)} aria-label={COLOR_LABELS[k]} style={{ width: 40, height: 32, padding: 0, border: '1px solid var(--border)', borderRadius: 8, background: 'none' }} />
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                <span>{COLOR_LABELS[k]}</span>
                <span className="mono muted" style={{ fontSize: 12 }}>{color(k)}{t.colors[k] != null && <> · <button type="button" className="linklike" onClick={() => setColor(k, undefined)}>reset</button></>}</span>
              </div>
            </div>
          ))}
        </div>
        <button type="button" className="btn" style={{ marginTop: 10 }} onClick={() => set({ colors: {} })}>Reset all colours</button>
      </fieldset>

      <fieldset style={{ border: 0, padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <legend style={{ fontWeight: 700, marginBottom: 8 }}>Fonts and buttons</legend>
        <div style={row}>
          <label className="field" style={{ minWidth: 200 }}><span>Headings</span><select className="input" value={t.headingFont} onChange={(e) => set({ headingFont: e.target.value as FontChoice })}>{(Object.keys(FONT_LABELS) as FontChoice[]).filter((f) => f !== 'custom' || t.customFont != null).map((f) => <option key={f} value={f}>{FONT_LABELS[f]}</option>)}</select></label>
          <label className="field" style={{ minWidth: 200 }}><span>Body text</span><select className="input" value={t.bodyFont} onChange={(e) => set({ bodyFont: e.target.value as FontChoice })}>{(Object.keys(FONT_LABELS) as FontChoice[]).filter((f) => f !== 'custom' || t.customFont != null).map((f) => <option key={f} value={f}>{FONT_LABELS[f]}</option>)}</select></label>
        </div>
        <div style={row}>
          <label className="btn">Upload a font<input type="file" accept=".woff2,.woff,.ttf,.otf" hidden disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; void upload(f, f != null ? fontExt(f.name) : undefined, (customFont) => ({ customFont, headingFont: 'custom' })); e.target.value = '' }} /></label>
          {t.customFont != null && <button type="button" className="btn" onClick={() => set({ customFont: undefined, headingFont: t.headingFont === 'custom' ? 'inter' : t.headingFont, bodyFont: t.bodyFont === 'custom' ? 'inter' : t.bodyFont })}>Remove font</button>}
          <span className="hint">WOFF2, WOFF, TTF or OTF. It is served from your own site, never from a font service. Make sure its licence lets you use it on the web.</span>
        </div>
        <div style={row} role="radiogroup" aria-label="Button shape">
          <span>Button shape</span>
          {(['rounded', 'pill', 'square'] as ButtonShape[]).map((s) => <label key={s} style={row}><input type="radio" name="shape" checked={t.buttonShape === s} onChange={() => set({ buttonShape: s })} /> {s === 'rounded' ? 'Rounded' : s === 'pill' ? 'Pill' : 'Square'}</label>)}
        </div>
      </fieldset>

      <fieldset style={{ border: 0, padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <legend style={{ fontWeight: 700, marginBottom: 8 }}>Home page banners</legend>
        <span className="hint">Each section’s banner on the home page has artwork on its right. Keep it, remove it, or use your own image (wide images work best). Banner colours are the section colours above.</span>
        {(Object.keys(HERO_LABELS) as HeroSection[]).map((k) => {
          const a = t.heroArt[k] ?? { mode: 'default' as const }
          const setArt = (next: SiteTheme['heroArt'][HeroSection]): void => { const heroArt = { ...t.heroArt }; if (next == null || next.mode === 'default') delete heroArt[k]; else heroArt[k] = next; set({ heroArt }) }
          return (
            <div key={k} style={row}>
              <span style={{ minWidth: 130 }}>{HERO_LABELS[k]}</span>
              <select className="input" style={{ width: 'auto' }} value={a.mode} aria-label={`${HERO_LABELS[k]} artwork`} onChange={(e) => { const m = e.target.value; if (m === 'none') setArt({ mode: 'none' }); else if (m === 'default') setArt(undefined) }}>
                <option value="default">Default artwork</option>
                <option value="none">No artwork</option>
                {a.mode === 'image' && <option value="image">Your image</option>}
              </select>
              <label className="btn">Upload image<input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" hidden disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; void upload(f, f != null ? IMAGE_EXT[f.type] : undefined, (image) => ({ heroArt: { ...t.heroArt, [k]: { mode: 'image', image } } })); e.target.value = '' }} /></label>
              {a.mode === 'image' && <img src={assetUrl(a.image)} alt="" style={{ height: 36, width: 'auto', borderRadius: 6 }} />}
            </div>
          )
        })}
      </fieldset>

      <fieldset style={{ border: 0, padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
        <legend style={{ fontWeight: 700, marginBottom: 8 }}>Custom CSS (advanced)</legend>
        <textarea className="textarea mono" rows={8} maxLength={MAX_CUSTOM_CSS} value={t.customCss} onChange={(e) => set({ customCss: e.target.value })} placeholder={'.header { box-shadow: none; }\n.card { border-radius: 4px; }'} aria-label="Custom CSS" />
        <span className="hint">Added after everything else, so it can change any part of the site. Not shown in the preview above.</span>
      </fieldset>

      {msg != null && <p className={msg.ok ? 'success' : 'error'} role="status" style={{ margin: 0 }}>{msg.text}</p>}
      <div style={row}>
        <button type="button" className="btn btn-gold" disabled={busy} onClick={() => { void save() }}>Save branding</button>
        <button type="button" className="btn" disabled={busy} onClick={() => { setT(saved ?? DEFAULT_THEME); setMsg(undefined) }}>Undo changes</button>
        <button type="button" className="btn" disabled={busy} onClick={() => { setT(DEFAULT_THEME); setMsg({ ok: true, text: 'Back to the default look. Save to apply it.' }) }}>Start from the default</button>
      </div>
    </section>
  )
}
