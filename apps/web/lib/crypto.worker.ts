/// <reference lib="webworker" />
import { jsCrypto, loadWasmCrypto, toHex, type FastCrypto } from '@bsvzone/shared'
import { openWith, prepareUploadWith, sha256FileWith } from './crypto-core'
import type { WorkerRequest, WorkerResponse } from './crypto-protocol'

/**
 * Runs hashing and encryption off the page's main thread, on the Rust module
 * (or the JS fallback if WebAssembly won't load), so big files never freeze
 * the UI. Buffers move in and out by transfer, not copy.
 */
declare const self: DedicatedWorkerGlobalScope

let engine: Promise<FastCrypto> | undefined
const getEngine = (): Promise<FastCrypto> => {
  engine ??= loadWasmCrypto(fetch('/wasm/bsvzone-crypto.wasm')).catch(() => jsCrypto)
  return engine
}

const reply = (msg: WorkerResponse, transfer: Transferable[] = []): void => { self.postMessage(msg, transfer) }

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const req = event.data
  try {
    const fc = await getEngine()
    switch (req.op) {
      case 'engine':
        reply({ id: req.id, ok: true, result: fc.engine })
        break
      case 'prepare': {
        const r = await prepareUploadWith(fc, req.file, req.opts, (p) => reply({ id: req.id, progress: p.fraction, step: p.step }))
        reply({ id: req.id, ok: true, result: r }, [r.payload.buffer as ArrayBuffer])
        break
      }
      case 'open': {
        const plain = openWith(fc, req.key, req.payload, req.opts)
        reply({ id: req.id, ok: true, result: plain }, [plain.buffer as ArrayBuffer])
        break
      }
      case 'seal': {
        const sealed = fc.seal(Uint8Array.from(req.key), req.data)
        reply({ id: req.id, ok: true, result: sealed }, [sealed.buffer as ArrayBuffer])
        break
      }
      case 'hashFile':
        reply({ id: req.id, ok: true, result: await sha256FileWith(fc, req.file, (f) => reply({ id: req.id, progress: f })) })
        break
      case 'hashBytes':
        reply({ id: req.id, ok: true, result: toHex(fc.sha256(req.data)) })
        break
    }
  } catch (e) {
    reply({ id: req.id, ok: false, error: e instanceof Error ? e.message : String(e) })
  }
}
