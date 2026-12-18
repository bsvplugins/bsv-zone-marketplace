import { brand } from '@/lib/brand'
import { assetBytes, checkAdmin, deleteAsset } from '@/lib/site-store'
import { ASSET_TYPES } from '@/lib/site-theme'

export const dynamic = 'force-dynamic'

/**
 * An uploaded file. Named by its hash, so it never changes and can be cached for good. SVGs are served
 * sandboxed, so one opened directly can't run script on this site.
 */
async function serveAsset (name: string): Promise<Response> {
  const bytes = await assetBytes(name)
  if (bytes == null) return new Response('Not found', { status: 404 })
  return new Response(new Uint8Array(bytes), {
    headers: {
      'Content-Type': ASSET_TYPES[name.split('.')[1]] ?? 'application/octet-stream',
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox"
    }
  })
}

export async function GET (_req: Request, ctx: { params: Promise<{ name: string }> }): Promise<Response> {
  if (!brand.operator) return new Response('Not found', { status: 404 })
  return await serveAsset((await ctx.params).name)
}

export async function DELETE (req: Request, ctx: { params: Promise<{ name: string }> }): Promise<Response> {
  if (!brand.operator) return new Response('Not found', { status: 404 })
  const { name } = await ctx.params
  const denied = await checkAdmin(req, `/site/assets/${name}`, '')
  if (denied != null) return Response.json({ error: denied }, { status: 403 })
  const problem = await deleteAsset(name)
  return problem != null ? Response.json({ error: problem }, { status: 400 }) : new Response(null, { status: 204 })
}
