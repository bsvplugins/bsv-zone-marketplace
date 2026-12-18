import { brand } from '@/lib/brand'
import { checkAdmin, setHidden } from '@/lib/site-store'

export const dynamic = 'force-dynamic'

/** Replace the list of listings this site does not show. Signed by an admin wallet. */
export async function PUT (req: Request): Promise<Response> {
  if (!brand.operator) return new Response('Not found', { status: 404 })
  const text = await req.text()
  const denied = await checkAdmin(req, '/site/hidden', text)
  if (denied != null) return Response.json({ error: denied }, { status: 403 })
  let ids: unknown
  try { ids = (JSON.parse(text) as { hidden?: unknown }).hidden } catch { return Response.json({ error: 'Not JSON' }, { status: 400 }) }
  const problem = await setHidden(ids)
  if (problem != null) return Response.json({ error: problem }, { status: 400 })
  return Response.json({ ok: true })
}
