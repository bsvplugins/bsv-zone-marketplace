import { brand } from '@/lib/brand'
import { checkAdmin, setTheme } from '@/lib/site-store'

export const dynamic = 'force-dynamic'

/** Save the site's branding: colours, fonts, logo, favicon, buttons and custom CSS. Signed by an admin wallet. */
export async function PUT (req: Request): Promise<Response> {
  if (!brand.operator) return new Response('Not found', { status: 404 })
  const text = await req.text()
  const denied = await checkAdmin(req, '/site/theme', text)
  if (denied != null) return Response.json({ error: denied }, { status: 403 })
  let body: unknown
  try { body = JSON.parse(text) } catch { return Response.json({ error: 'Not JSON' }, { status: 400 }) }
  const problem = await setTheme(body)
  if (problem != null) return Response.json({ error: problem }, { status: 400 })
  return Response.json({ ok: true })
}
