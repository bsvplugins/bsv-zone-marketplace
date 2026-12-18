/** Reports how much of a download has arrived, from 0 to 1. */
export type FetchProgress = (fraction: number) => void

/** Runs `job` over `items`, at most `limit` at a time, keeping the order of the results. */
export async function pooled<T, R> (items: T[], limit: number, job: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length)
  let next = 0
  const worker = async (): Promise<void> => {
    while (next < items.length) { const i = next++; out[i] = await job(items[i], i) }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
  return out
}

export interface PartOptions {
  /** Bytes per part. */
  partBytes?: number
  /** Parts fetched at once. */
  atOnce?: number
  /** Tries per part, moving to the next host each time. */
  tries?: number
  /** Pause before a retry, multiplied by the attempt number (ms). */
  backoffMs?: number
  onProgress?: FetchProgress
}

/** Which of `urls` answer a one-byte range request for a file of `bytes` bytes. */
export async function rangeHosts (urls: string[], bytes: number): Promise<string[]> {
  const hosts: string[] = []
  for (const url of urls) {
    try {
      const res = await fetch(url, { headers: { Range: 'bytes=0-0' }, credentials: 'omit' })
      await res.body?.cancel()
      // When the host says how big the file is, it must be the size the listing gives.
      const total = /\/(\d+)$/.exec(res.headers.get('content-range') ?? '')?.[1]
      if (res.status === 206 && (total == null || Number(total) === bytes)) hosts.push(url)
    } catch { /* unreachable host: skip it */ }
  }
  return hosts
}

/**
 * A file of `bytes` bytes fetched from `hosts` in parts: several at once, each
 * retried on its own and moved to another host if one stops answering, so a
 * dropped connection costs one part and not the whole file. The caller checks
 * the result against its hash.
 */
export async function downloadInParts (hosts: string[], bytes: number, opts: PartOptions = {}): Promise<Uint8Array> {
  const { partBytes = 4 << 20, atOnce = 4, tries = 4, backoffMs = 400, onProgress } = opts
  if (hosts.length === 0) throw new Error('No storage host to download from')
  const out = new Uint8Array(bytes)
  const starts = Array.from({ length: Math.ceil(bytes / partBytes) }, (_, i) => i * partBytes)
  let done = 0
  let preferred = 0
  await pooled(starts, atOnce, async (start) => {
    const end = Math.min(bytes, start + partBytes) - 1
    let lastError: unknown
    for (let attempt = 0; attempt < tries; attempt++) {
      const at = (preferred + attempt) % hosts.length
      try {
        const res = await fetch(hosts[at], { headers: { Range: `bytes=${start}-${end}` }, credentials: 'omit', signal: AbortSignal.timeout(120_000) })
        if (res.status !== 206) { await res.body?.cancel(); throw new Error(`The storage host answered ${res.status}`) }
        const part = new Uint8Array(await res.arrayBuffer())
        if (part.length !== end - start + 1) throw new Error('The storage host sent a short part')
        out.set(part, start)
        preferred = at
        done += part.length
        onProgress?.(done / bytes)
        return
      } catch (e) {
        lastError = e
        if (attempt + 1 < tries) await new Promise((resolve) => setTimeout(resolve, backoffMs * (attempt + 1)))
      }
    }
    throw lastError instanceof Error ? lastError : new Error('The download failed')
  })
  return out
}
