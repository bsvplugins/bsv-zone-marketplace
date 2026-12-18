/**
 * Runs once when the website's server starts. The site's server asks the BSV Zone API for data on behalf
 * of every visitor; here it adds a token to those requests so the API can tell them from one very busy
 * visitor and not rate-limit them (see INTERNAL_API_TOKEN in the API). The token is read on the server
 * only and never reaches a browser: requests made from a visitor's browser are unchanged.
 */
export async function register (): Promise<void> {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return
  const token = process.env.INTERNAL_API_TOKEN ?? ''
  const api = (process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000').replace(/\/$/, '')
  if (token.length < 16) return
  const inner = globalThis.fetch
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    if (!url.startsWith(`${api}/`)) return await inner(input, init)
    const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined))
    headers.set('x-bsvzone-internal', token)
    return await inner(input, { ...init, headers })
  }) as typeof fetch
}
