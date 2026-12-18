/**
 * MD5 and SHA-1 of a file, fed a piece at a time (spec §11.6). Lists of known
 * illegal files are published as MD5, SHA-1 or SHA-256 values, so the publish
 * page works out all three before it writes anything to the blockchain. These
 * two are for matching against such lists only: neither is used for security.
 */
const rotl = (x: number, n: number): number => (x << n) | (x >>> (32 - n))

abstract class Blocks {
  protected buf = new Uint8Array(64)
  protected fill = 0
  protected length = 0
  protected abstract block (b: Uint8Array, at: number): void
  protected abstract finish (bits: [number, number]): Uint8Array

  update (data: Uint8Array): this {
    this.length += data.length
    let i = 0
    if (this.fill > 0) {
      const take = Math.min(64 - this.fill, data.length)
      this.buf.set(data.subarray(0, take), this.fill); this.fill += take; i = take
      if (this.fill < 64) return this
      this.block(this.buf, 0); this.fill = 0
    }
    for (; i + 64 <= data.length; i += 64) this.block(data, i)
    if (i < data.length) { this.buf.set(data.subarray(i), 0); this.fill = data.length - i }
    return this
  }

  hex (): string {
    const bits: [number, number] = [Math.floor(this.length / 0x20000000), (this.length << 3) >>> 0]
    const pad = new Uint8Array((this.fill < 56 ? 56 : 120) - this.fill); pad[0] = 0x80
    this.update(pad)
    return Array.from(this.finish(bits), (b) => b.toString(16).padStart(2, '0')).join('')
  }
}

const K_MD5 = Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32) >>> 0)
const S_MD5 = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21]

export class Md5 extends Blocks {
  private h = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476]
  protected block (b: Uint8Array, at: number): void {
    const m = new Array<number>(16)
    for (let i = 0; i < 16; i++) m[i] = b[at + i * 4] | (b[at + i * 4 + 1] << 8) | (b[at + i * 4 + 2] << 16) | (b[at + i * 4 + 3] << 24)
    let [a, bb, c, d] = this.h
    for (let i = 0; i < 64; i++) {
      let f: number, g: number
      if (i < 16) { f = (bb & c) | (~bb & d); g = i } else if (i < 32) { f = (d & bb) | (~d & c); g = (5 * i + 1) % 16 } else if (i < 48) { f = bb ^ c ^ d; g = (3 * i + 5) % 16 } else { f = c ^ (bb | ~d); g = (7 * i) % 16 }
      const t = d; d = c; c = bb
      bb = (bb + rotl((a + f + K_MD5[i] + m[g]) | 0, S_MD5[(i >> 4) * 4 + (i % 4)])) | 0
      a = t
    }
    this.h = [(this.h[0] + a) | 0, (this.h[1] + bb) | 0, (this.h[2] + c) | 0, (this.h[3] + d) | 0]
  }

  protected finish (bits: [number, number]): Uint8Array {
    const tail = new Uint8Array(8); new DataView(tail.buffer).setUint32(0, bits[1], true); new DataView(tail.buffer).setUint32(4, bits[0], true)
    this.update(tail)
    const out = new Uint8Array(16); const v = new DataView(out.buffer)
    this.h.forEach((x, i) => v.setUint32(i * 4, x >>> 0, true))
    return out
  }
}

export class Sha1 extends Blocks {
  private h = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476, 0xc3d2e1f0]
  private w = new Array<number>(80)
  protected block (b: Uint8Array, at: number): void {
    const w = this.w
    for (let i = 0; i < 16; i++) w[i] = (b[at + i * 4] << 24) | (b[at + i * 4 + 1] << 16) | (b[at + i * 4 + 2] << 8) | b[at + i * 4 + 3]
    for (let i = 16; i < 80; i++) w[i] = rotl(w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16], 1)
    let [a, bb, c, d, e] = this.h
    for (let i = 0; i < 80; i++) {
      const [f, k] = i < 20 ? [(bb & c) | (~bb & d), 0x5a827999] : i < 40 ? [bb ^ c ^ d, 0x6ed9eba1] : i < 60 ? [(bb & c) | (bb & d) | (c & d), 0x8f1bbcdc] : [bb ^ c ^ d, 0xca62c1d6]
      const t = (rotl(a, 5) + f + e + k + w[i]) | 0
      e = d; d = c; c = rotl(bb, 30); bb = a; a = t
    }
    this.h = [(this.h[0] + a) | 0, (this.h[1] + bb) | 0, (this.h[2] + c) | 0, (this.h[3] + d) | 0, (this.h[4] + e) | 0]
  }

  protected finish (bits: [number, number]): Uint8Array {
    const tail = new Uint8Array(8); new DataView(tail.buffer).setUint32(0, bits[0]); new DataView(tail.buffer).setUint32(4, bits[1])
    this.update(tail)
    const out = new Uint8Array(20); const v = new DataView(out.buffer)
    this.h.forEach((x, i) => v.setUint32(i * 4, x >>> 0))
    return out
  }
}

/** A line from a hash list: the kind is told by its length. Anything else is not a hash. */
export function hashKind (hex: string): 'md5' | 'sha1' | 'sha256' | undefined {
  if (!/^[0-9a-f]+$/.test(hex)) return undefined
  return hex.length === 32 ? 'md5' : hex.length === 40 ? 'sha1' : hex.length === 64 ? 'sha256' : undefined
}

/** Pull every MD5, SHA-1 or SHA-256 value out of pasted text (one per line, or a CSV with other columns). */
export function parseHashList (text: string): string[] {
  const out = new Set<string>()
  for (const token of text.toLowerCase().split(/[^0-9a-f]+/)) if (hashKind(token) != null) out.add(token)
  return [...out]
}
