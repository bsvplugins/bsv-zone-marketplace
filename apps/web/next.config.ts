import type { NextConfig } from 'next'

const isDev = process.env.NODE_ENV !== 'production'

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Don't advertise the framework and version.
  poweredByHeader: false,
  async headers () {
    return [
      // Also set outside the CSP (which proxy.ts skips for prefetches), so BSV Zone can never be framed.
      // The one exception is /embed/<id>, the script-free card made for other sites' iframes.
      { source: '/((?!embed/).*)', headers: [{ key: 'X-Frame-Options', value: 'DENY' }] },
      {
        source: '/(.*)',
        headers: [
          // Content-Security-Policy is set per request with a nonce in proxy.ts.
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
          // Another site that opens BSV Zone in a window can't reach into it. Popups the site opens itself keep working.
          { key: 'Cross-Origin-Opener-Policy', value: 'same-origin-allow-popups' },
          ...(isDev ? [] : [{ key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' }])
        ]
      },
      // Wallet-only and personal pages never belong in search results; search result pages are followed but not indexed.
      ...['/vault', '/library', '/saved', '/publish', '/studio', '/moderation', '/admin', '/connect', '/presales/new', '/share-target'].map((p) => ({
        source: `${p}/:path*`,
        headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }]
      })),
      { source: '/search', headers: [{ key: 'X-Robots-Tag', value: 'noindex, follow' }] }
    ]
  }
}

export default nextConfig
