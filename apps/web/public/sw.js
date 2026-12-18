/* BSV Zone service worker (spec §13.8): keeps the app shell available offline.
 * Pages: network first, cached copy when offline. Build assets: cache first.
 * Never caches API calls, wallet traffic or file downloads: purchased files
 * live in the encrypted offline library (IndexedDB), not in this cache. */
const VERSION = 'bsvzone-v6'
/** Only these app-shell pages are kept for offline use; other pages are never cached, so a page rendered for one wallet is never replayed for another. */
const SHELL = ['/', '/library', '/vault']

/* ---------- Streaming playback and downloads (spec §6.1) ----------
 * A player's <video src="/stream/<id>"> lands here, and so does a download
 * link to /stream/<id>?dl=<name>, which the browser writes straight to disk. The page registers each
 * session with the content key and the storage host's URLs; this worker
 * answers the browser's byte-range requests by fetching only the sealed
 * chunks that cover the range and decrypting them with WebCrypto. Keys live
 * only in memory. A free file has no key: its session carries the sha256 of
 * each part (from the on-chain list) and every part read from the host is
 * checked against it before it is passed on. If the browser stopped this worker mid-film, the session is
 * gone: the worker asks the page for it again (the page is the source of truth).
 *
 * Messages: page → worker {type:'bsvzone-stream-open', session} (+ a port for
 * the ack) and {type:'bsvzone-stream-close', id}; worker → page
 * {type:'bsvzone-stream-need', id} (+ a port for the reply).
 */
const OVERHEAD = 48 // 32-byte IV + 16-byte tag per chunk
const SESSION_IDLE_MS = 6 * 60 * 60 * 1000
const CACHE_CHUNKS = 12
const CHUNK_ROUNDS = 3
const MAX_WINDOW = 32 << 20 // open-ended ranges are answered in windows of at most this
const sessions = new Map()

self.addEventListener('message', (event) => {
  const msg = event.data
  if (msg?.type === 'bsvzone-stream-open' && isSession(msg.session)) {
    sessions.set(msg.session.id, prepare(msg.session))
    event.ports[0]?.postMessage({ ok: true })
  } else if (msg?.type === 'bsvzone-stream-close' && typeof msg.id === 'string') {
    sessions.delete(msg.id)
  }
})

function isSession (s) {
  if (s == null) return false
  const web = (u) => typeof u === 'string' && /^https?:\/\//.test(u)
  // Where the stored bytes are: on storage hosts (urls), or on-chain in one data output per transaction (chain).
  const hosted = Array.isArray(s.urls) && s.urls.length > 0 && s.urls.every(web)
  const onChain = s.chain != null && web(s.chain.api) && web(s.chain.explorer) && Number.isSafeInteger(s.chain.pieceBytes) && s.chain.pieceBytes >= 65536 &&
    Array.isArray(s.chain.txids) && s.chain.txids.length > 0 && s.chain.txids.every((t) => typeof t === 'string' && /^[0-9a-f]{64}$/.test(t))
  return typeof s.id === 'string' && /^[A-Za-z0-9-]{16,64}$/.test(s.id) && (hosted || onChain) && Number.isSafeInteger(s.size) && s.size >= 0 &&
    Number.isSafeInteger(s.chunkSize) && s.chunkSize >= 65536 && typeof s.mime === 'string' &&
    (s.key != null
      ? Array.isArray(s.key) && s.key.length === 32
      // A free file: on a storage host its parts are checked against on-chain hashes; on-chain, against their transaction ids.
      : onChain || (s.hashes instanceof Uint8Array && s.hashes.length === Math.max(1, Math.ceil(s.size / s.chunkSize)) * 32))
}

function prepare (s) {
  // `overhead`: bytes a sealed chunk adds on the host. A free file is stored as it is, so none.
  return { ...s, key: s.key == null ? null : Uint8Array.from(s.key), overhead: s.key == null ? 0 : OVERHEAD, host: 0, cache: new Map(), inflight: new Map(), used: Date.now() }
}

/** The session for a request: in memory, or asked of the page that made the request. */
async function sessionFor (id, clientId) {
  const now = Date.now()
  for (const [k, v] of sessions) if (now - v.used > SESSION_IDLE_MS) sessions.delete(k)
  const hit = sessions.get(id)
  if (hit != null) { hit.used = now; return hit }
  // A download is a navigation: it has no page of its own yet, so every open window is asked.
  const own = clientId ? [await self.clients.get(clientId)].filter(Boolean) : []
  const candidates = own.length > 0 ? own : await self.clients.matchAll({ type: 'window' })
  for (const client of candidates) {
    const session = await new Promise((resolve) => {
      const ch = new MessageChannel()
      const timer = setTimeout(() => resolve(null), 3000)
      ch.port1.onmessage = (e) => { clearTimeout(timer); resolve(e.data) }
      client.postMessage({ type: 'bsvzone-stream-need', id }, [ch.port2])
    })
    if (isSession(session) && session.id === id) {
      const s = prepare(session)
      sessions.set(id, s)
      return s
    }
  }
  return null
}

const chunkCount = (s) => Math.max(1, Math.ceil(s.size / s.chunkSize))
const plainLen = (s, i) => Math.max(0, Math.min(s.chunkSize, s.size - i * s.chunkSize))

/** Decrypted chunk i: from the small cache, an in-flight fetch, or the host. */
function chunk (s, i) {
  const cached = s.cache.get(i)
  if (cached != null) { s.cache.delete(i); s.cache.set(i, cached); return Promise.resolve(cached) }
  let p = s.inflight.get(i)
  if (p == null) {
    p = fetchChunk(s, i).then((plain) => {
      s.cache.set(i, plain)
      while (s.cache.size > CACHE_CHUNKS) s.cache.delete(s.cache.keys().next().value)
      return plain
    }).finally(() => s.inflight.delete(i))
    s.inflight.set(i, p)
  }
  return p
}

/** One chunk from a storage host: every host is tried, then all of them again after a pause, before giving up. */
async function fetchChunk (s, i) {
  const start = i * (s.chunkSize + s.overhead)
  const len = plainLen(s, i) + s.overhead
  if (s.chain != null) {
    const stored = await chainRange(s, start, len)
    return s.key == null ? stored : await openChunk(s.key, i, stored)
  }
  let lastError
  for (let round = 0; round < CHUNK_ROUNDS; round++) {
    if (round > 0) await new Promise((resolve) => setTimeout(resolve, 500 * round))
    for (let attempt = 0; attempt < s.urls.length; attempt++) {
      const at = (s.host + attempt) % s.urls.length
      try {
        const res = await fetch(s.urls[at], { headers: { Range: `bytes=${start}-${start + len - 1}` }, credentials: 'omit', mode: 'cors' })
        if (res.status !== 206 && !(res.status === 200 && start === 0)) throw new Error(`host answered ${res.status}`)
        let stored = new Uint8Array(await res.arrayBuffer())
        if (res.status === 200) stored = stored.subarray(0, len)
        if (stored.length !== len) throw new Error('short chunk')
        s.host = at
        return s.key == null ? await checkChunk(s.hashes, i, stored) : await openChunk(s.key, i, stored)
      } catch (e) { lastError = e }
    }
  }
  throw lastError ?? new Error('no storage host answered')
}

/* ---------- Files stored on-chain (spec §4.7) ----------
 * The stored bytes are cut into pieces of `pieceBytes`, each the single data output of its own transaction.
 * A piece is fetched as its whole transaction, from the BSV Zone API or else a block explorer, and is used
 * only if the bytes hash to the transaction id the listing names: neither source can alter it.
 */
const PIECES_KEPT = 4

/** Bytes [start, start + len) of the stored file, joined from the pieces that hold them. */
async function chainRange (s, start, len) {
  const out = new Uint8Array(len)
  let at = start
  while (at < start + len) {
    const p = Math.floor(at / s.chain.pieceBytes)
    const piece = await chainPiece(s, p)
    const from = at - p * s.chain.pieceBytes
    const n = Math.min(piece.length - from, start + len - at)
    if (n <= 0) throw new Error('a piece of the file is shorter than the listing says')
    out.set(piece.subarray(from, from + n), at - start)
    at += n
  }
  return out
}

function chainPiece (s, p) {
  if (s.pieces == null) { s.pieces = new Map(); s.piecesInflight = new Map() }
  const hit = s.pieces.get(p)
  if (hit != null) { s.pieces.delete(p); s.pieces.set(p, hit); return Promise.resolve(hit) }
  let pending = s.piecesInflight.get(p)
  if (pending == null) {
    pending = fetchPiece(s, p).then((data) => {
      s.pieces.set(p, data)
      while (s.pieces.size > PIECES_KEPT) s.pieces.delete(s.pieces.keys().next().value)
      return data
    }).finally(() => s.piecesInflight.delete(p))
    s.piecesInflight.set(p, pending)
  }
  return pending
}

async function fetchPiece (s, p) {
  const txid = s.chain.txids[p]
  if (txid == null) throw new Error('no such piece')
  const sources = [
    async () => { const res = await fetch(`${s.chain.api}/txs/${txid}`, { credentials: 'omit', mode: 'cors' }); if (!res.ok) throw new Error(`BSV Zone answered ${res.status}`); return new Uint8Array(await res.arrayBuffer()) },
    async () => { const res = await fetch(`${s.chain.explorer}/tx/${txid}/hex`, { credentials: 'omit', mode: 'cors' }); if (!res.ok) throw new Error(`the explorer answered ${res.status}`); return fromHex((await res.text()).trim()) }
  ]
  let lastError
  for (let round = 0; round < CHUNK_ROUNDS; round++) {
    if (round > 0) await new Promise((resolve) => setTimeout(resolve, 600 * round))
    for (const source of sources) {
      try {
        const raw = await source()
        if (await txidOf(raw) !== txid) throw new Error('the transaction does not match its id')
        return dataOutput(raw, 0)
      } catch (e) { lastError = e }
    }
  }
  throw lastError ?? new Error('the piece could not be fetched')
}

function fromHex (hex) {
  if (hex.length % 2 !== 0 || /[^0-9a-f]/i.test(hex)) throw new Error('not hex')
  const out = new Uint8Array(hex.length / 2)
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.substr(i * 2, 2), 16)
  return out
}

/** A transaction's id: its bytes hashed twice with SHA-256, shown back to front. */
async function txidOf (raw) {
  const twice = new Uint8Array(await crypto.subtle.digest('SHA-256', await crypto.subtle.digest('SHA-256', raw)))
  let hex = ''
  for (let i = twice.length - 1; i >= 0; i--) hex += twice[i].toString(16).padStart(2, '0')
  return hex
}

/** The data carried by output `vout` of a raw transaction: `OP_FALSE OP_RETURN <one push>`. */
function dataOutput (raw, vout) {
  const view = new DataView(raw.buffer, raw.byteOffset, raw.byteLength)
  let at = 4
  const varint = () => {
    const first = raw[at++]
    if (first < 0xfd) return first
    if (first === 0xfd) { const v = view.getUint16(at, true); at += 2; return v }
    if (first === 0xfe) { const v = view.getUint32(at, true); at += 4; return v }
    const v = Number(view.getBigUint64(at, true)); at += 8; return v
  }
  const inputs = varint()
  for (let i = 0; i < inputs; i++) { at += 36; const script = varint(); at += script + 4 }
  const outputs = varint()
  for (let i = 0; i < outputs; i++) {
    at += 8
    const length = varint()
    if (i === vout) {
      const end = at + length
      if (end > raw.length || raw[at] !== 0x00 || raw[at + 1] !== 0x6a) throw new Error('not a data output')
      at += 2
      const op = raw[at++]
      let size
      if (op < 0x4c) size = op
      else if (op === 0x4c) size = raw[at++]
      else if (op === 0x4d) { size = view.getUint16(at, true); at += 2 } else if (op === 0x4e) { size = view.getUint32(at, true); at += 4 } else throw new Error('not a data output')
      if (at + size !== end) throw new Error('not a data output')
      return raw.subarray(at, end)
    }
    at += length
  }
  throw new Error('no such output')
}

/** A part of a free file: returned only if its sha256 is the one the on-chain list gives for part i. */
async function checkChunk (hashes, i, stored) {
  const got = new Uint8Array(await crypto.subtle.digest('SHA-256', stored))
  for (let b = 0; b < 32; b++) if (got[b] !== hashes[i * 32 + b]) throw new Error('part does not match its on-chain hash')
  return stored
}

/** sha256(key ‖ uint32be(i)) as the AES key; IV ‖ ciphertext ‖ tag as SymmetricKey writes it. */
async function openChunk (contentKey, i, sealed) {
  const material = new Uint8Array(contentKey.length + 4)
  material.set(contentKey)
  new DataView(material.buffer).setUint32(contentKey.length, i >>> 0, false)
  const raw = await crypto.subtle.digest('SHA-256', material)
  const key = await crypto.subtle.importKey('raw', raw, { name: 'AES-GCM' }, false, ['decrypt'])
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: sealed.subarray(0, 32), tagLength: 128 }, key, sealed.subarray(32))
  return new Uint8Array(plain)
}

function parseRange (header, size) {
  if (header == null) return null
  const m = /^bytes=(\d*)-(\d*)$/.exec(header.trim())
  if (m == null || (m[1] === '' && m[2] === '')) return undefined
  let start, end
  if (m[1] === '') { start = Math.max(0, size - Number(m[2])); end = size - 1 } // suffix range: last N bytes
  else { start = Number(m[1]); end = m[2] === '' ? Math.min(size - 1, start + MAX_WINDOW - 1) : Math.min(size - 1, Number(m[2])) }
  if (!Number.isSafeInteger(start) || start >= size || end < start) return undefined
  return { start, end }
}

/** A body that decrypts the chunks under [start, end] one after another, prefetching the next. */
function body (s, start, end) {
  let pos = start
  return new ReadableStream({
    async pull (controller) {
      try {
        if (pos > end) { controller.close(); return }
        const i = Math.floor(pos / s.chunkSize)
        const plain = await chunk(s, i)
        if (i + 1 < chunkCount(s) && (i + 1) * s.chunkSize <= end) chunk(s, i + 1).catch(() => {})
        const from = pos - i * s.chunkSize
        const to = Math.min(plain.length, end - i * s.chunkSize + 1)
        controller.enqueue(plain.slice(from, to))
        pos += to - from
      } catch (e) { controller.error(e) }
    }
  }, { highWaterMark: 1 })
}

/** A safe file name for a download header: letters, digits, spaces and . _ - only. */
function downloadName (raw) {
  const name = String(raw).replace(/[^\p{L}\p{N} ._-]+/gu, '').trim().slice(0, 120)
  return name === '' ? 'download' : name
}

async function serveStream (event, id, dl) {
  const s = await sessionFor(id, event.clientId || event.resultingClientId)
  if (s == null) return new Response('This stream has ended. Reload the page to play again.', { status: 404 })
  const headers = { 'content-type': s.mime, 'accept-ranges': 'bytes', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }
  // A download is always saved, never shown on the BSV Zone origin, whatever its type.
  if (dl != null) {
    const name = downloadName(dl)
    headers['content-type'] = 'application/octet-stream'
    headers['content-disposition'] = `attachment; filename="${name.replace(/[^\x20-\x7e]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(name)}`
  }
  if (s.size === 0) return new Response(new Uint8Array(0), { status: 200, headers: { ...headers, 'content-length': '0' } })
  const range = parseRange(event.request.headers.get('range'), s.size)
  if (range === undefined) return new Response(null, { status: 416, headers: { ...headers, 'content-range': `bytes */${s.size}` } })
  if (range === null) return new Response(body(s, 0, s.size - 1), { status: 200, headers: { ...headers, 'content-length': String(s.size) } })
  return new Response(body(s, range.start, range.end), {
    status: 206,
    headers: { ...headers, 'content-length': String(range.end - range.start + 1), 'content-range': `bytes ${range.start}-${range.end}/${s.size}` }
  })
}

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url)
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return
  const m = /^\/stream\/([A-Za-z0-9-]{16,64})$/.exec(url.pathname)
  if (m != null) event.respondWith(serveStream(event, m[1], url.searchParams.get('dl')))
})

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  )
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin || url.pathname.startsWith('/stream/')) return

  if (url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/pwa-icon/') || url.pathname.startsWith('/pwa-splash/')) {
    event.respondWith(caches.match(req).then((hit) => hit ?? fetch(req).then((res) => {
      const copy = res.clone()
      caches.open(VERSION).then((c) => c.put(req, copy))
      return res
    })))
    return
  }

  if (req.mode === 'navigate') {
    const shell = SHELL.includes(url.pathname) && url.search === ''
    event.respondWith(fetch(req).then((res) => {
      if (shell && res.ok && !/no-store/.test(res.headers.get('cache-control') ?? '')) {
        const copy = res.clone()
        caches.open(VERSION).then((c) => c.put(url.pathname, copy))
      }
      return res
    }).catch(async () => (shell ? await caches.match(url.pathname) : undefined) ?? (await caches.match('/library')) ?? Response.error()))
  }
})

/* Web Push (spec §13.9): sales, earnings and pre-sale news. */
self.addEventListener('push', (event) => {
  let msg = { title: 'BSV Zone', body: '', url: '/' }
  try { msg = { ...msg, ...event.data.json() } } catch { /* plain text or empty */ }
  event.waitUntil(self.registration.showNotification(msg.title, {
    body: msg.body, tag: msg.tag, icon: '/pwa-icon/192', badge: '/pwa-icon/192', data: { url: msg.url }
  }))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  // Notifications only ever open BSV Zone pages: an absolute URL to another site falls back to the home page.
  let target = new URL(event.notification.data?.url ?? '/', self.location.origin)
  if (target.origin !== self.location.origin) target = new URL('/', self.location.origin)
  const url = target.toString()
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((wins) => {
    for (const w of wins) if ('focus' in w) { w.navigate(url); return w.focus() }
    return self.clients.openWindow(url)
  }))
})

/* Share to BSV Zone: the phone's share sheet posts a file here; keep it and open Publish. */
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url)
  if (event.request.method !== 'POST' || url.pathname !== '/share-target') return
  event.respondWith((async () => {
    const form = await event.request.formData()
    const file = form.get('file')
    const cache = await caches.open('bsvzone-share')
    if (file instanceof File) {
      await cache.put('/shared-file', new Response(file, { headers: { 'content-type': file.type || 'application/octet-stream', 'x-name': encodeURIComponent(file.name) } }))
    }
    const title = String(form.get('title') ?? '')
    return Response.redirect(`/publish?shared=1${title !== '' ? `&title=${encodeURIComponent(title)}` : ''}`, 303)
  })())
})
