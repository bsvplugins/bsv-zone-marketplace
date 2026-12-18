'use client'

import type { PublishProgress } from '@/lib/publish'
import { formatSize } from '@/lib/format'

const STATE_LABEL = {
  sending: undefined,
  'waiting-for-network': 'You’re offline. Waiting for the connection to come back…',
  retrying: 'The connection dropped. Retrying on the link you already paid for…',
  checking: 'Checking whether the storage host received the file…'
} as const

/** Live upload figures: bytes sent, speed, time left, and what happens on a dropped connection (spec §4.6). */
export function UploadProgress ({ progress, onPause }: { progress: PublishProgress, onPause?: () => void }) {
  const t = progress.transfer
  if (t == null) return null
  const fraction = t.total > 0 ? Math.min(1, t.sent / t.total) : 0
  const left = t.rate > 0 && t.state === 'sending' ? (t.total - t.sent) / t.rate : undefined
  const note = STATE_LABEL[t.state]
  return (
    <div className="upload-progress" role="status" aria-live="polite">
      <div className="up-row">
        <strong>{t.parts > 1 ? `Uploading part ${t.part} of ${t.parts}` : 'Uploading'}</strong>
        <span className="mono">{Math.round(fraction * 100)}%</span>
      </div>
      <div className="up-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(fraction * 100)}>
        <span style={{ width: `${fraction * 100}%` }} data-state={t.state} />
      </div>
      <div className="up-row up-meta">
        <span className="mono">{formatSize(t.sent)} of {formatSize(t.total)}{t.rate > 0 && t.state === 'sending' ? ` · ${formatSize(t.rate)}/s` : ''}</span>
        {left != null && <span>{timeLeft(left)}</span>}
      </div>
      {note != null && <p className="hint">{note}{t.attempt > 1 ? ` (try ${t.attempt})` : ''}</p>}
      {onPause != null && <button type="button" className="btn btn-ghost up-pause" onClick={onPause}>Pause, finish later</button>}
    </div>
  )
}

function timeLeft (s: number): string {
  if (s < 60) return 'under a minute left'
  if (s < 3600) return `about ${Math.round(s / 60)} min left`
  return `about ${(s / 3600).toFixed(1)} h left`
}
