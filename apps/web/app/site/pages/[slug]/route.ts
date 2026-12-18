import { brand } from '@/lib/brand'
import { checkAdmin, deletePage, savePage } from '@/lib/site-store'
import type { SitePage } from '@/lib/site-pages'

export const dynamic = 'force-dynamic'

/** Add or change one of the site's own pages. Signed by an admin wallet (lib/site-store.ts checkAdmin). */
export async function PUT (req: Request, ctx: { params: Promise<{ slug: string }> }): Promise<Response> {
  if (!brand.operator) return new Response('Not found', { status: 404 })
  const { slug } = await ctx.params
  const text = await req.text()
  const denied = await checkAdmin(req, `/site/pages/${slug}`, text)
  if (denied != null) return Response.json({ error: denied }, { status: 403 })
  let body: Partial<SitePage>
  try { body = JSON.parse(text) as Partial<SitePage> } catch { return Response.json({ error: 'Not JSON' }, { status: 400 }) }
  const problem = await savePage({ slug, title: String(body.title ?? ''), body: String(body.body ?? ''), footer: body.footer === true, updatedAt: '' })
  if (problem != null) return Response.json({ error: problem }, { status: 400 })
  return Response.json({ ok: true })
}

export async function DELETE (req: Request, ctx: { params: Promise<{ slug: string }> }): Promise<Response> {
  if (!brand.operator) return new Response('Not found', { status: 404 })
  const { slug } = await ctx.params
  const denied = await checkAdmin(req, `/site/pages/${slug}`, '')
  if (denied != null) return Response.json({ error: denied }, { status: 403 })
  return await deletePage(slug) ? new Response(null, { status: 204 }) : Response.json({ error: 'No such page' }, { status: 404 })
}
