/**
 * Subtitles (spec §13.15): one optional WebVTT file per video, public and
 * stored fully on-chain in one data output, like cover art. A listing's
 * `meta.subtitles` names it as `<txid>.<vout>`; `meta.subtitlesLang` is its
 * language tag (e.g. "en"). Viewers choose whether to show them.
 */

/** Largest subtitle file the publisher will store (bytes). A feature film's subtitles are about 100 KB. */
export const SUBTITLES_MAX_BYTES = 200 * 1024

/** Languages offered on the publish form: tag and name. */
export const SUBTITLE_LANGUAGES: Array<[string, string]> = [
  ['en', 'English'], ['es', 'Spanish'], ['fr', 'French'], ['de', 'German'], ['pt', 'Portuguese'], ['it', 'Italian'], ['nl', 'Dutch'],
  ['ja', 'Japanese'], ['ko', 'Korean'], ['zh', 'Chinese'], ['hi', 'Hindi'], ['ar', 'Arabic'], ['ru', 'Russian'], ['id', 'Indonesian'], ['tr', 'Turkish']
]

export const isSubtitleLang = (v: unknown): v is string => typeof v === 'string' && /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})?$/.test(v)

/** True if the text is a WebVTT file: the signature line, then cues. */
export function isVtt (text: string): boolean {
  return /^﻿?WEBVTT(?:[ \t][^\r\n]*)?(?:\r?\n|$)/.test(text)
}

/**
 * Turn SubRip (.srt) text into WebVTT. Cue numbers are dropped and the comma
 * in timestamps becomes a full stop; the cue text is kept as written.
 */
export function srtToVtt (srt: string): string {
  const blocks = srt.replace(/^﻿/, '').replace(/\r\n?/g, '\n').trim().split(/\n{2,}/)
  const cues: string[] = []
  for (const block of blocks) {
    const lines = block.split('\n')
    const at = lines.findIndex((l) => /-->/.test(l))
    if (at < 0) continue
    const timing = lines[at].replace(/(\d{1,2}:\d{2}:\d{2}),(\d{1,3})/g, '$1.$2').trim()
    if (!/^\d{1,2}:\d{2}:\d{2}\.\d{1,3}\s+-->\s+\d{1,2}:\d{2}:\d{2}\.\d{1,3}/.test(timing)) continue
    const text = lines.slice(at + 1).join('\n').trim()
    if (text !== '') cues.push(`${timing}\n${text}`)
  }
  return `WEBVTT\n\n${cues.join('\n\n')}\n`
}

/**
 * Subtitle text ready to store, from a .vtt or .srt file's text. Throws with a
 * message for the publisher if it is neither, has no cues, or is too large.
 */
export function prepareSubtitles (text: string): string {
  const vtt = isVtt(text) ? text.replace(/^﻿/, '').replace(/\r\n?/g, '\n') : srtToVtt(text)
  if (!/\d{2}:\d{2}[.:]\d{2,3}\s+-->\s+/.test(vtt)) throw new Error('That file has no subtitles in it. Use a .vtt or .srt file.')
  if (new TextEncoder().encode(vtt).length > SUBTITLES_MAX_BYTES) throw new Error('Subtitles must be under 200 KB')
  return vtt
}
