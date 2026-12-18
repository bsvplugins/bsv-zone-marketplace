import { brand } from '@/lib/brand'
import { siteTheme } from '@/lib/site-store'
import { themeCss } from '@/lib/site-theme'

/**
 * An independent marketplace's branding (spec §13.22), from its site admin: its colours, fonts, logo,
 * buttons and custom CSS as one <style> block, and its browser-tab icon. Nothing on bsv.zone.
 */
export async function SiteThemeStyle () {
  if (!brand.operator) return null
  const t = await siteTheme()
  // A logo given in the site settings (NEXT_PUBLIC_LOGO_URL) shows until one is uploaded.
  const envLogo = t?.logo == null && brand.logoUrl !== '' ? '.op-logo { display: block !important; height: 32px; } .op-tile { display: none !important; }' : ''
  const css = [t != null ? themeCss(t) : '', envLogo].filter((x) => x !== '').join('\n')
  return (
    <>
      {css !== '' && <style id="site-theme" dangerouslySetInnerHTML={{ __html: css }} />}
      {t?.favicon != null && <link rel="icon" href="/site/favicon" />}
    </>
  )
}
