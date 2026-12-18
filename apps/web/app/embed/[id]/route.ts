import { ACCESS_LABELS, formatBsv, hasPreviewClip, isMature } from '@bsvzone/shared'
import { coverSrc } from '@/lib/cover'
import { env } from '@/lib/env'
import { coverFor } from '@/lib/format'
import { getListing } from '@/lib/listings'
import { absolute, listingPath } from '@/lib/site'
import { SITE } from '@/lib/brand'

const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string))

const VERB: Record<string, string> = { video: 'Watch', audio: 'Listen', ebook: 'Read', file: 'Get' }
const KIND: Record<string, string> = { video: 'Video', audio: 'Audio', ebook: 'Ebook', file: 'File' }

/**
 * Embeddable card for a listing (GET /embed/<id>): cover, title, creator, price
 * and a button that opens the listing on BSV Zone, where the wallet lives.
 * Video and audio that have a free part (a free listing, or the free opening of
 * a pay-as-you-go one) also get a player for it, using the browser's own
 * controls. Plain HTML with no scripts, so it is safe and light inside another
 * site's iframe. proxy.ts and next.config.ts allow framing for /embed only.
 */
export async function GET (req: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await params
  const listing = await getListing(decodeURIComponent(id)).catch(() => undefined)
  const headers = { 'Content-Type': 'text/html; charset=utf-8', 'X-Robots-Tag': 'noindex', 'Cache-Control': 'public, max-age=300' }
  const page = (body: string): string => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${esc(SITE)}</title><style>
*{box-sizing:border-box}html,body{height:100%;margin:0}
body{font:15px/1.4 Inter,system-ui,-apple-system,"Segoe UI",sans-serif;color:#fff;background:#111318}
a{color:inherit;text-decoration:none}
.card{position:relative;display:flex;flex-direction:column;justify-content:flex-end;height:100%;min-height:180px;padding:16px;overflow:hidden;background-size:cover;background-position:center}
.card:before{content:"";position:absolute;inset:0;background:linear-gradient(180deg,#11131833 0%,#111318cc 62%,#111318f2 100%)}
.card>*{position:relative}
.kind{align-self:flex-start;margin-bottom:auto;padding:4px 10px;border-radius:999px;background:#111318b3;font-size:12px;font-weight:600;letter-spacing:.04em;text-transform:uppercase}
h1{margin:0 0 2px;font-size:20px;line-height:1.2;font-weight:700;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.by{color:#C9CCD4;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.row{display:flex;align-items:center;gap:12px;margin-top:12px;flex-wrap:wrap}
.btn{display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:0 18px;border-radius:999px;background:#F0B93A;color:#111318;font-weight:700}
.btn:hover{background:#F5C962}
.price{font-family:"JetBrains Mono",ui-monospace,monospace;font-size:13px;color:#fff}
.brand{margin-left:auto;font-size:12px;color:#C9CCD4;font-weight:600}
.play{display:flex;flex-direction:column;height:100%;min-height:180px;background:#111318}
.play video{flex:1 1 auto;min-height:0;width:100%;background:#000;object-fit:contain}
.play .art{flex:1 1 auto;min-height:60px;background-size:cover;background-position:center}
.play audio{width:100%;height:44px;background:#111318}
.play .info{display:flex;align-items:center;gap:12px;padding:10px 14px;flex-wrap:wrap}
.play .info h1{flex:1 1 140px;min-width:0;font-size:15px;margin:0;-webkit-line-clamp:1}
.play .btn{min-height:40px;padding:0 14px;font-size:14px}
.none{display:flex;align-items:center;justify-content:center;height:100%;padding:16px;text-align:center;color:#C9CCD4}
</style></head><body>${body}</body></html>`

  // 18+ listings are not embedded on other sites, where there is no age check (spec §11.3).
  if (listing != null && isMature(listing)) return new Response(page(`<div class="none"><a href="${esc(absolute(listingPath(listing)))}" target="_blank" rel="noopener">This listing is rated 18+ and can only be opened on ${esc(SITE)}Zone.</a></div>`), { status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } })
  if (listing == null || listing.held === true) return new Response(page(`<div class="none"><a href="${esc(absolute('/'))}" target="_blank" rel="noopener">This listing is no longer available on ${esc(SITE)}.</a></div>`), { status: 404, headers })

  // An embed can carry the sharer's referral key through to the listing (spec §13.12).
  const ref = new URL(req.url).searchParams.get('ref')
  const url = esc(absolute(listingPath(listing)) + (ref != null && /^0[23][0-9a-f]{64}$/.test(ref) ? `?ref=${ref}` : ''))
  const cover = coverSrc(listing)
  const [c1, c2] = coverFor(listing.id)
  const background = cover != null ? `background-image:url('${esc(cover)}')` : `background-image:linear-gradient(135deg,${c1},${c2})`
  const free = listing.access.priceSats === 0
  const price = free ? 'Free' : `${formatBsv(listing.access.priceSats)}${listing.access.model === 'metered' ? ' per part' : listing.access.model === 'chapter' ? ' a chapter' : ''}`
  const handle = listing.creatorHandle ?? listing.creatorKey.slice(0, 8)
  const verb = VERB[listing.kind] ?? 'Open'
  const preview = listing.access.preview != null || listing.access.model === 'metered' || listing.access.model === 'chapter' || hasPreviewClip(listing) ? ' · free preview' : ''
  // What can be played here without paying: the API serves only bytes the creator published in the clear.
  const playable = (listing.kind === 'video' || listing.kind === 'audio') && listing.sha256 !== '' && ((listing.access.model === 'metered' && (listing.access.metered?.freeSegments ?? 0) > 0) || (free && !listing.encrypted && listing.storage.mode !== 'segments') || (hasPreviewClip(listing) && listing.storage.mode !== 'segments'))
  if (playable) {
    const src = esc(`${env.apiUrl}/previews/${encodeURIComponent(listing.id)}`)
    const label = esc(`${free ? '' : 'Free preview of '}${listing.meta.title}`)
    const player = listing.kind === 'video'
      ? `<video controls playsinline preload="none"${cover != null ? ` poster="${esc(cover)}"` : ''} src="${src}" aria-label="${label}"></video>`
      : `<div class="art" style="${background}"></div><audio controls preload="none" src="${src}" aria-label="${label}"></audio>`
    return new Response(page(`<div class="play">${player}
<div class="info"><h1>${esc(listing.meta.title)}</h1><a class="btn" href="${url}" target="_blank" rel="noopener">${free ? `${verb} on ${esc(SITE)}` : `${listing.kind === 'video' ? 'Keep watching' : 'Keep listening'} · ${esc(price)}`}</a></div>
</div>`), { headers })
  }
  return new Response(page(`<a class="card" style="${background}" href="${url}" target="_blank" rel="noopener" aria-label="${esc(`${verb} ${listing.meta.title} on ${SITE}`)}">
<span class="kind">${esc(KIND[listing.kind] ?? listing.kind)}</span>
<h1>${esc(listing.meta.title)}</h1>
<span class="by">@${esc(handle)} · ${esc(ACCESS_LABELS[listing.access.model] ?? '')}${preview}</span>
<span class="row"><span class="btn">${free ? verb : `${verb} · ${esc(price)}`}</span><span class="brand">${esc(SITE)}</span></span>
</a>`), { headers })
}
