import {
  CONTENT_KEY_PROTOCOL,
  LICENCE_BASKET,
  LICENCE_PROTOCOL,
  LISTING_BASKET,
  LISTING_PROTOCOL,
  PRESALE_PROTOCOL,
  RECEIPT_BASKET,
  RECEIPT_PROTOCOL,
  SOCIAL_BASKET,
  SOCIAL_PROTOCOL
} from '@bsvzone/shared'
import { OFFLINE_PROTOCOL } from '@/lib/offline-protocol'
import { SITE } from '@/lib/brand'

/** Allowance asked for once, so micro-payments (pay as you go, likes, comments) don't prompt each time. */
const ALLOWANCE_SATS = Number(process.env.NEXT_PUBLIC_SPENDING_ALLOWANCE_SATS ?? 50_000)

/**
 * Web app manifest (spec §13.8), served at /manifest.json where BRC-100
 * wallets look for it.
 *
 * - Standard fields make BSV Zone installable as an app.
 * - `babbage.groupPermissions` (BRC-73) lets wallets that support grouped
 *   permissions (Metanet Desktop, BSV Browser, wallet-toolbox based wallets)
 *   ask once on connect for a spending allowance and for BSV Zone's own
 *   protocols and baskets. Wallets that don't support it ignore it and keep
 *   asking per action.
 */
export function GET (): Response {
  const manifest = {
    name: SITE,
    short_name: SITE.slice(0, 12),
    description: 'Watch, listen, read and sell files on Bitcoin SV. Pay creators directly in satoshis.',
    id: '/',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#F4F5F7',
    theme_color: '#3B5BF6',
    categories: ['entertainment', 'books', 'music', 'productivity'],
    icons: [
      { src: '/app-icons/pwa/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/app-icons/pwa/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/app-icons/pwa/icon-maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
      { src: '/app-icons/pwa/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
    ],
    // Long-press the home-screen icon.
    shortcuts: [
      { name: 'Search', short_name: 'Search', url: '/search', icons: [{ src: '/app-icons/pwa/icon-192.png', sizes: '192x192', type: 'image/png' }] },
      { name: 'Library', short_name: 'Library', url: '/vault?folder=purchases', icons: [{ src: '/app-icons/pwa/icon-192.png', sizes: '192x192', type: 'image/png' }] },
      { name: 'Publish', short_name: 'Publish', url: '/publish', icons: [{ src: '/app-icons/pwa/icon-192.png', sizes: '192x192', type: 'image/png' }] },
      { name: 'Earnings', short_name: 'Earnings', url: '/vault?folder=earnings', icons: [{ src: '/app-icons/pwa/icon-192.png', sizes: '192x192', type: 'image/png' }] }
    ],
    // Share a video, track, ebook or file from another app straight into Publish (service worker: /share-target).
    share_target: {
      action: '/share-target',
      method: 'POST',
      enctype: 'multipart/form-data',
      params: { title: 'title', text: 'text', url: 'url', files: [{ name: 'file', accept: ['video/*', 'audio/*', 'image/*', 'application/pdf', 'application/epub+zip', 'application/zip', '*/*'] }] }
    },
    display_override: ['standalone'],
    orientation: 'any',
    babbage: {
      groupPermissions: {
        description: `${SITE} needs these to publish, buy, stream and keep your licences.`,
        spendingAuthorization: {
          amount: ALLOWANCE_SATS,
          description: 'Small payments without a prompt each time: pay as you go segments, likes, comments and follows. Bigger purchases still ask.'
        },
        protocolPermissions: [
          { protocolID: LISTING_PROTOCOL, description: 'Sign the listings you publish' },
          { protocolID: RECEIPT_PROTOCOL, description: 'Keep purchase receipts in your wallet' },
          { protocolID: CONTENT_KEY_PROTOCOL, description: 'Unlock files you bought' },
          { protocolID: LICENCE_PROTOCOL, description: 'Hold licence tokens' },
          { protocolID: SOCIAL_PROTOCOL, description: 'Sign comments, likes and follows' },
          { protocolID: PRESALE_PROTOCOL, description: 'Sign pre-sale pledges and refunds' },
          { protocolID: OFFLINE_PROTOCOL, description: 'Protect files saved for offline use' }
        ],
        basketAccess: [
          { basket: LISTING_BASKET, description: 'Your published listings' },
          { basket: RECEIPT_BASKET, description: 'Your purchase receipts' },
          { basket: LICENCE_BASKET, description: 'Your licences' },
          { basket: SOCIAL_BASKET, description: 'Your comments, likes and follows' }
        ]
      }
    }
  }
  return new Response(JSON.stringify(manifest), { headers: { 'content-type': 'application/manifest+json', 'cache-control': 'public, max-age=3600' } })
}
