/**
 * Where an MP4, MOV or M4A file keeps its index (the 'moov' box). A player
 * needs the index before it can show a frame. With the index first, playback
 * starts after the first request; with it last, the player has to jump to the
 * end of the file and back before it can start, which viewers feel as a slow
 * start on every play.
 */
export type Mp4Layout = 'index-first' | 'index-last' | 'unknown'

/** File types built from MP4 boxes. */
export function isMp4Family (mime: string | undefined): boolean {
  return mime === 'video/mp4' || mime === 'audio/mp4' || mime === 'video/quicktime' || mime === 'audio/x-m4a' || mime === 'video/x-m4v'
}

/**
 * Walks the top-level boxes of a file of `size` bytes, reading only each
 * box's 16-byte header through `read(offset, length)`.
 */
export async function mp4Layout (size: number, read: (offset: number, length: number) => Promise<Uint8Array>): Promise<Mp4Layout> {
  let offset = 0
  let sawData = false
  for (let boxes = 0; boxes < 2000 && offset + 8 <= size; boxes++) {
    const head = await read(offset, Math.min(16, size - offset))
    if (head.length < 8) return 'unknown'
    const view = new DataView(head.buffer, head.byteOffset, head.byteLength)
    const type = String.fromCharCode(head[4], head[5], head[6], head[7])
    if (!/^[\x20-\x7e]{4}$/.test(type)) return 'unknown'
    let length = view.getUint32(0, false)
    if (length === 1) {
      if (head.length < 16) return 'unknown'
      length = view.getUint32(8, false) * 2 ** 32 + view.getUint32(12, false)
    } else if (length === 0) length = size - offset // "to the end of the file"
    if (type === 'moov') return sawData ? 'index-last' : 'index-first'
    if (type === 'mdat') sawData = true
    if (length < 8) return 'unknown'
    offset += length
  }
  return 'unknown'
}
