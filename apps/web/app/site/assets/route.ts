import { brand } from '@/lib/brand'
import { checkAdmin, saveAsset } from '@/lib/site-store'

export const dynamic = 'force-dynamic'

/** Upload a logo, favicon or font (up to 2 MB, sent as base64). Signed by an admin wallet. */
export async function PUT (req: Request): Promise<Response> {
  if (!brand.operator) return new Response('Not found', { status: 404 })
  const text = await req.text()
  if (text.length > 3_000_000) return Response.json({ error: 'Files can be up to 2 MB' }, { status: 413 })
  const denied = await checkAdmin(req, '/site/assets', text)
  if (denied != null) return Response.json({ error: denied }, { status: 403 })
  let body: { ext?: unknown, data?: unknown }
  try { body = JSON.parse(text) as typeof body } catch { return Response.json({ error: 'Not JSON' }, { status: 400 }) }
  const r = await saveAsset(body.ext, body.data)
  return 'error' in r ? Response.json(r, { status: 400 }) : Response.json(r, { status: 201 })
}
