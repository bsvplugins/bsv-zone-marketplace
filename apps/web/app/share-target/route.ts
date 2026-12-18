/** Fallback for the share target when the service worker isn't running yet: open Publish. */
export function POST (request: Request): Response {
  return Response.redirect(new URL('/publish', request.url), 303)
}
