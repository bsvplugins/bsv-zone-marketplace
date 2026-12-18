/**
 * An independent marketplace's look (spec §13.22): logo, favicon, colours, fonts, button
 * shape and its own CSS, set in its site admin and applied on every page without a rebuild.
 * Pure: the server turns it into a <style> block, and the admin uses the same code for its preview.
 */
export type FontChoice = 'inter' | 'system' | 'serif' | 'rounded' | 'mono' | 'custom'
export type ButtonShape = 'rounded' | 'pill' | 'square'

export interface SiteColors {
  /** Page background. */
  background: string
  /** Cards, panels and inputs. */
  surface: string
  text: string
  muted: string
  border: string
  /** Main buttons (Buy, Connect, Save). */
  button: string
  buttonText: string
  /** Links, focus rings and highlights. */
  accent: string
  /** Section colours: the banners, dots and badges of Videos, Music, Ebooks and Files. */
  video: string
  music: string
  ebook: string
  file: string
}

export interface SiteTheme {
  colors: Partial<SiteColors>
  headingFont: FontChoice
  bodyFont: FontChoice
  /** An uploaded font file (asset name), used where a font is set to 'custom'. */
  customFont?: string
  buttonShape: ButtonShape
  /** Uploaded images (asset names). */
  logo?: string
  /** The logo already shows the site's name, so the name isn't written next to it. */
  logoHasName: boolean
  /** Logo height in the header, in pixels. */
  logoHeight: number
  favicon?: string
  /** Artwork on the home page banner of each section: BSV Zone's default, none, or an uploaded image. */
  heroArt: Partial<Record<HeroSection, HeroArt>>
  /** Extra CSS of the operator's own. */
  customCss: string
}

export type HeroSection = 'video' | 'music' | 'ebook' | 'file'
export type HeroArt = { mode: 'default' } | { mode: 'none' } | { mode: 'image', image: string }
export const HERO_LABELS: Record<HeroSection, string> = { video: 'Videos banner', music: 'Music banner', ebook: 'Ebooks banner', file: 'Files banner' }
const HERO_SELECTOR: Record<HeroSection, string> = {
  video: '.hf-signal:not(.hf-signal-music):not(.hf-signal-ebooks):not(.hf-signal-files)', music: '.hf-signal-music', ebook: '.hf-signal-ebooks', file: '.hf-signal-files'
}

export const DEFAULT_COLORS: SiteColors = {
  background: '#F4F5F7', surface: '#FFFFFF', text: '#111318', muted: '#5A5E69', border: '#E3E5EA', button: '#F0B93A', buttonText: '#111318', accent: '#3B5BF6',
  video: '#3B5BF6', music: '#F07A3A', ebook: '#7C4DF0', file: '#3FA672'
}
export const COLOR_LABELS: Record<keyof SiteColors, string> = {
  background: 'Page background', surface: 'Cards and panels', text: 'Text', muted: 'Secondary text', border: 'Borders', button: 'Main buttons', buttonText: 'Main button text', accent: 'Links and highlights',
  video: 'Videos section', music: 'Music section', ebook: 'Ebooks section', file: 'Files section'
}
export const FONT_LABELS: Record<FontChoice, string> = { inter: 'Inter (default)', system: 'Device default (system)', serif: 'Serif', rounded: 'Rounded', mono: 'Monospace', custom: 'Your uploaded font' }
export const DEFAULT_THEME: SiteTheme = { colors: {}, headingFont: 'inter', bodyFont: 'inter', buttonShape: 'rounded', logoHasName: false, logoHeight: 32, heroArt: {}, customCss: '' }

export const MAX_CUSTOM_CSS = 20_000
export const MAX_ASSET_BYTES = 2 * 1024 * 1024
/** File types an admin can upload, by extension, with the type they are served as. */
export const ASSET_TYPES: Record<string, string> = {
  png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', svg: 'image/svg+xml', ico: 'image/x-icon',
  woff2: 'font/woff2', woff: 'font/woff', ttf: 'font/ttf', otf: 'font/otf'
}
export const isAssetName = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{64}\.(png|jpg|webp|svg|ico|woff2|woff|ttf|otf)$/.test(v)
export const assetUrl = (name: string): string => `/site/assets/${name}`
const isHex = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v)
const FONTS: FontChoice[] = ['inter', 'system', 'serif', 'rounded', 'mono', 'custom']

/** A theme as submitted, checked and cleaned; or an error message. */
export function cleanTheme (raw: unknown): SiteTheme | string {
  if (typeof raw !== 'object' || raw == null) return 'Not a theme'
  const t = raw as Record<string, unknown>
  const colors: Partial<SiteColors> = {}
  const c = (typeof t.colors === 'object' && t.colors != null ? t.colors : {}) as Record<string, unknown>
  for (const k of Object.keys(DEFAULT_COLORS) as Array<keyof SiteColors>) {
    if (c[k] == null || c[k] === '') continue
    if (!isHex(c[k])) return `${COLOR_LABELS[k]} must be a colour like #1A2B3C`
    colors[k] = (c[k] as string).toUpperCase()
  }
  const font = (v: unknown): FontChoice | undefined => FONTS.includes(v as FontChoice) ? v as FontChoice : undefined
  const headingFont = font(t.headingFont ?? 'inter'); const bodyFont = font(t.bodyFont ?? 'inter')
  if (headingFont == null || bodyFont == null) return 'Choose a font from the list'
  for (const k of ['logo', 'favicon', 'customFont'] as const) if (t[k] != null && t[k] !== '' && !isAssetName(t[k])) return `Unknown ${k} file`
  if ((headingFont === 'custom' || bodyFont === 'custom') && !isAssetName(t.customFont)) return 'Upload a font file to use your own font'
  const shape = t.buttonShape ?? 'rounded'
  if (shape !== 'rounded' && shape !== 'pill' && shape !== 'square') return 'Choose a button shape'
  const height = Number(t.logoHeight ?? 32)
  if (!Number.isInteger(height) || height < 20 || height > 64) return 'Logo height must be 20 to 64 pixels'
  const heroArt: Partial<Record<HeroSection, HeroArt>> = {}
  const h = (typeof t.heroArt === 'object' && t.heroArt != null ? t.heroArt : {}) as Record<string, { mode?: unknown, image?: unknown }>
  for (const k of Object.keys(HERO_LABELS) as HeroSection[]) {
    const a = h[k]
    if (a == null || a.mode === 'default') continue
    if (a.mode === 'none') heroArt[k] = { mode: 'none' }
    else if (a.mode === 'image' && isAssetName(a.image) && /\.(png|jpg|webp|svg)$/.test(a.image)) heroArt[k] = { mode: 'image', image: a.image }
    else return `Choose artwork for the ${HERO_LABELS[k].toLowerCase()}`
  }
  const css = typeof t.customCss === 'string' ? t.customCss : ''
  if (css.length > MAX_CUSTOM_CSS) return `Custom CSS can be up to ${MAX_CUSTOM_CSS.toLocaleString('en-US')} characters`
  return {
    colors,
    headingFont,
    bodyFont,
    ...(isAssetName(t.customFont) ? { customFont: t.customFont } : {}),
    buttonShape: shape,
    ...(isAssetName(t.logo) ? { logo: t.logo } : {}),
    logoHasName: t.logoHasName === true,
    logoHeight: height,
    ...(isAssetName(t.favicon) ? { favicon: t.favicon } : {}),
    heroArt,
    // No '<' at all, so the CSS can never close its <style> tag.
    customCss: css.replace(/</g, '')
  }
}

const STACKS: Record<Exclude<FontChoice, 'custom'>, string> = {
  inter: "'Inter Variable', 'Inter', system-ui, -apple-system, 'Segoe UI', sans-serif",
  system: "system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",
  serif: "'Iowan Old Style', 'Palatino Linotype', Palatino, Georgia, 'Times New Roman', serif",
  rounded: "ui-rounded, 'SF Pro Rounded', 'Hiragino Maru Gothic ProN', Quicksand, 'Nunito', system-ui, sans-serif",
  mono: "'JetBrains Mono Variable', 'JetBrains Mono', ui-monospace, Menlo, monospace"
}
const stack = (f: FontChoice): string => f === 'custom' ? `'Site Font', ${STACKS.system}` : STACKS[f]
const fontFormat: Record<string, string> = { woff2: 'woff2', woff: 'woff', ttf: 'truetype', otf: 'opentype' }

/** Relative luminance (WCAG) of a #RRGGBB colour. */
export function luminance (hex: string): number {
  const ch = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2]
}
/** WCAG contrast ratio between two colours (1 to 21). Text needs 4.5 or more. */
export function contrast (a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}

/** Pairs that should stay readable, with their contrast, for the admin to warn about. */
export function contrastWarnings (t: SiteTheme): string[] {
  const c = { ...DEFAULT_COLORS, ...t.colors }
  const checks: Array<[string, string, string]> = [['Text on the page background', c.text, c.background], ['Text on cards', c.text, c.surface], ['Secondary text on the page background', c.muted, c.background], ['Main button text on the button', c.buttonText, c.button], ['Links on the page background', c.accent, c.background]]
  return checks.filter(([, a, b]) => contrast(a, b) < (a === c.accent ? 3 : 4.5)).map(([label, a, b]) => `${label} is hard to read (contrast ${contrast(a, b).toFixed(1)}:1, aim for ${a === c.accent ? 3 : 4.5}:1 or more)`)
}

/** The CSS for a theme: the site's design tokens overridden, plus the logo, fonts, buttons and custom CSS. */
export function themeCss (t: SiteTheme, scope = ':root'): string {
  const c = t.colors
  const v: string[] = []
  const set = (name: string, value: string | undefined): void => { if (value != null) v.push(`${name}: ${value};`) }
  set('--bg', c.background)
  set('--surface', c.surface)
  if (c.surface != null) { set('--surface-2', `color-mix(in srgb, ${c.surface} 92%, ${c.text ?? DEFAULT_COLORS.text})`); set('--surface-3', `color-mix(in srgb, ${c.surface} 86%, ${c.text ?? DEFAULT_COLORS.text})`) }
  set('--text', c.text); set('--ink', c.text)
  if (c.text != null) { set('--text-2', `color-mix(in srgb, ${c.text} 88%, ${c.background ?? DEFAULT_COLORS.background})`); set('--text-3', `color-mix(in srgb, ${c.text} 76%, ${c.background ?? DEFAULT_COLORS.background})`) }
  set('--muted', c.muted)
  if (c.border != null) { set('--border', c.border); set('--border-soft', `color-mix(in srgb, ${c.border} 60%, ${c.surface ?? DEFAULT_COLORS.surface})`); set('--border-strong', `color-mix(in srgb, ${c.border} 80%, ${c.text ?? DEFAULT_COLORS.text})`) }
  if (c.button != null) {
    set('--gold', c.button); set('--gold-hover', `color-mix(in srgb, ${c.button} 85%, #FFFFFF)`)
    set('--gold-bg', `color-mix(in srgb, ${c.button} 14%, #FFFFFF)`); set('--gold-border', `color-mix(in srgb, ${c.button} 45%, #FFFFFF)`); set('--gold-ink', `color-mix(in srgb, ${c.button} 55%, #000000)`)
  }
  set('--on-accent', c.buttonText)
  if (c.accent != null) {
    set('--zone', c.accent); set('--zone-deep', `color-mix(in srgb, ${c.accent} 82%, #000000)`); set('--zone-ink', `color-mix(in srgb, ${c.accent} 82%, #000000)`)
    set('--zone-bg', `color-mix(in srgb, ${c.accent} 10%, #FFFFFF)`); set('--zone-border', `color-mix(in srgb, ${c.accent} 30%, #FFFFFF)`)
  }
  for (const k of ['video', 'music', 'ebook', 'file'] as const) {
    const col = c[k]
    if (col == null) continue
    set(`--c-${k}`, col); set(`--c-${k}-deep`, `color-mix(in srgb, ${col} 80%, #000000)`)
    set(`--c-${k}-ink`, luminance(col) > 0.4 ? '#111318' : '#FFFFFF')
  }
  if (t.headingFont !== 'inter') set('--font-display', stack(t.headingFont))
  if (t.bodyFont !== 'inter') set('--font-body', stack(t.bodyFont))
  if (t.logo != null) set('--site-logo', `url('${assetUrl(t.logo)}')`)
  const out: string[] = []
  // In the admin's preview the rules apply inside the preview only, and the custom CSS is left out.
  const sel = (rule: string): string => scope === ':root' ? rule : rule.replace(/^([^{]+)\{/, (_m, sels: string) => `${sels.split(',').map((x) => `${scope} ${x.trim()}`).join(', ')} {`)
  if (t.customFont != null) out.push(`@font-face { font-family: 'Site Font'; src: url('${assetUrl(t.customFont)}') format('${fontFormat[t.customFont.split('.')[1]] ?? 'woff2'}'); font-display: swap; }`)
  if (v.length > 0) out.push(`${scope} { ${v.join(' ')} }`)
  if (t.buttonShape === 'pill') out.push(sel('.btn { border-radius: 999px; }'))
  if (t.buttonShape === 'square') out.push(sel('.btn { border-radius: 4px; }'))
  if (t.logo != null) {
    out.push(sel(`.op-logo { display: block !important; height: ${t.logoHeight}px; }`), sel('.op-tile { display: none !important; }'))
    if (t.logoHasName) out.push(sel('.op-name { display: none !important; }'))
  }
  for (const [k, a] of Object.entries(t.heroArt ?? {}) as Array<[HeroSection, HeroArt]>) {
    if (a.mode === 'none') out.push(sel(`${HERO_SELECTOR[k]} { display: none !important; }`))
    if (a.mode === 'image') out.push(sel(`${HERO_SELECTOR[k]} { background: url('${assetUrl(a.image)}') center / cover no-repeat !important; }`), sel(`${HERO_SELECTOR[k]} > * { display: none !important; }`))
  }
  if (scope === ':root' && t.customCss.trim() !== '') out.push(t.customCss.replace(/</g, ''))
  return out.join('\n')
}
