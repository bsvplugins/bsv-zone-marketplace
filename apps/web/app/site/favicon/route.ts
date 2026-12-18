import { brand } from '@/lib/brand'
import { assetBytes, siteTheme } from '@/lib/site-store'
import { ASSET_TYPES } from '@/lib/site-theme'

export const dynamic = 'force-dynamic'

/** The uploaded browser-tab icon. The page only links here once one is uploaded. */
export async function GET (req: Request): Promise<Response> {
  if (!brand.operator) return new Response('Not found', { status: 404 })
  const name = (await siteTheme())?.favicon
  const bytes = name != null ? await assetBytes(name) : undefined
  if (name == null || bytes == null) return new Response('Not found', { status: 404 })
  const etag = `"${name.slice(0, 32)}"`
  if (req.headers.get('if-none-match') === etag) return new Response(null, { status: 304, headers: { ETag: etag } })
  return new Response(new Uint8Array(bytes), { headers: { 'Content-Type': ASSET_TYPES[name.split('.')[1]], 'Cache-Control': 'no-cache', ETag: etag, 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox" } })
}
