import type { Metadata, Viewport } from 'next'
import { Suspense, type ReactNode } from 'react'
import { connection } from 'next/server'
import { CommandPalette } from '@/components/CommandPalette'
import { MobileNav } from '@/components/MobileNav'
import { ServiceWorker } from '@/components/ServiceWorker'
import { SiteHeader } from '@/components/SiteHeader'
import { Sidebar } from '@/components/Sidebar'
import { RatesProvider } from '@/lib/rates'
import { WalletProvider } from '@/lib/wallet'
import { SPLASH_SIZES } from '@/lib/splash'
import { PlayerProvider } from '@/lib/player'
import { MiniPlayer } from '@/components/MiniPlayer'
import { MeteredHost } from '@/components/MeteredHost'
import { Toaster } from '@/components/Toaster'
import { WalletApproval } from '@/components/WalletApproval'
import { LongPressMenu } from '@/components/LongPressMenu'
import { AppGestures } from '@/components/AppGestures'
import { InstallPrompt } from '@/components/InstallPrompt'
import { PrivacyNotice } from '@/components/PrivacyNotice'
import { indexable, siteUrl } from '@/lib/site'
import { SITE, brand } from '@/lib/brand'
import { SiteThemeStyle } from '@/components/SiteTheme'
// Fonts are served from this site (no third-party font requests).
import '@fontsource-variable/inter'
import '@fontsource-variable/jetbrains-mono'
import './globals.css'

// Icons, manifest and social cards from the brand kit (design/brand, v1.1).
export const metadata: Metadata = {
  metadataBase: siteUrl(),
  title: { default: `${SITE} · ${brand.tagline}`, template: `%s · ${SITE}` },
  description: 'Videos, music, ebooks and files on Bitcoin SV. Publish, sell and share, and pay creators directly in satoshis.',
  applicationName: SITE,
  manifest: '/manifest.json',
  // Search engines are invited in only on the live mainnet site (lib/site.ts).
  ...(indexable() ? {} : { robots: { index: false, follow: false } }),
  appleWebApp: { capable: true, title: SITE, statusBarStyle: 'default' },
  icons: {
    icon: [
      { url: '/favicon/favicon.ico', sizes: '48x48' },
      { url: '/favicon/favicon.svg', type: 'image/svg+xml' },
      { url: '/favicon/favicon-32x32.png', type: 'image/png', sizes: '32x32' },
      { url: '/favicon/favicon-16x16.png', type: 'image/png', sizes: '16x16' }
    ],
    apple: '/app-icons/apple-touch-icon.png',
    other: [{ rel: 'mask-icon', url: '/favicon/safari-pinned-tab.svg', color: '#3B5BF6' }]
  },
  other: { 'msapplication-config': '/web/browserconfig.xml', 'msapplication-TileColor': '#3B5BF6' },
  openGraph: {
    siteName: SITE,
    type: 'website',
    url: '/',
    title: SITE,
    description: 'Videos, music, ebooks and files on Bitcoin SV.',
    images: [{ url: '/social/og-image.png', width: 1200, height: 630, alt: `${SITE}: videos, music, ebooks and files on Bitcoin SV` }]
  },
  twitter: { card: 'summary_large_image', title: SITE, description: 'Videos, music, ebooks and files on Bitcoin SV.', images: ['/social/twitter-card.png'] }
}

// viewport-fit=cover: installed on a phone, the app uses the whole screen; CSS keeps content clear of the notch and home indicator.
export const viewport: Viewport = { themeColor: '#3B5BF6', viewportFit: 'cover', width: 'device-width', initialScale: 1 }

export default async function RootLayout ({ children }: { children: ReactNode }) {
  // Render per request, so each page carries the CSP nonce set in proxy.ts.
  await connection()
  return (
    <html lang="en">
      <head>
        {SPLASH_SIZES.map((s) => (
          <link key={`${s.w}x${s.h}`} rel="apple-touch-startup-image" href={`/pwa-splash/${s.w}x${s.h}`}
            media={`(device-width: ${s.cw}px) and (device-height: ${s.ch}px) and (-webkit-device-pixel-ratio: ${s.r}) and (orientation: portrait)`} />
        ))}
        <SiteThemeStyle />
      </head>
      <body>
        <WalletProvider>
          <RatesProvider>
            <PlayerProvider>
            <a href="#content" className="skip-link">Skip to content</a>
            <SiteHeader />
            <div className="app-shell">
              <Suspense><Sidebar /></Suspense>
              <main id="content" className="app-content">{children}</main>
            </div>
            <ServiceWorker />
            <CommandPalette />
            <MeteredHost />
            <MiniPlayer />
            <MobileNav />
            <Toaster />
            <WalletApproval />
            <LongPressMenu />
            <AppGestures />
            <InstallPrompt />
            <PrivacyNotice />
            </PlayerProvider>
          </RatesProvider>
        </WalletProvider>
      </body>
    </html>
  )
}
