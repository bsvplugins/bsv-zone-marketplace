'use client'

import { useEffect, useState } from 'react'
import { shortKey } from '@bsvzone/shared'
import { AUDIT_LABELS, useAdmin, type AuditEntry } from '@/lib/admin'

const PAGE = 50

/** Every moderator action, newest first: who did what to whom, and why. */
export function AdminAudit ({ onOpenMember }: { onOpenMember: (key: string) => void }) {
  const api = useAdmin()
  const [offset, setOffset] = useState(0)
  const [data, setData] = useState<{ entries: AuditEntry[], total: number }>()
  const [error, setError] = useState<string>()
  useEffect(() => {
    let live = true
    api<{ entries: AuditEntry[], total: number }>(`/admin/audit?limit=${PAGE}&offset=${offset}`).then((d) => { if (live) setData(d) }).catch((e: Error) => { if (live) setError(e.message) })
    return () => { live = false }
  }, [api, offset])
  if (error != null) return <p className="error" role="alert">{error}</p>
  if (data == null) return <p className="muted" role="status">Loading…</p>
  return (
    <div className="adm-stack">
      <div className="adm-table-wrap panel adm-card-flush">
        <table className="adm-table">
          <thead><tr><th scope="col">When</th><th scope="col">Moderator</th><th scope="col">Action</th><th scope="col">Target</th><th scope="col">Note</th></tr></thead>
          <tbody>
            {data.entries.length === 0 && <tr><td colSpan={5} className="muted">No moderator actions yet.</td></tr>}
            {data.entries.map((e) => (
              <tr key={e.id}>
                <td className="muted adm-nowrap">{new Date(e.at).toLocaleString()}</td>
                <td>{e.actorHandle != null ? `@${e.actorHandle}` : <span className="mono">{shortKey(e.actorKey, 6, 4)}</span>}</td>
                <td><span className={`adm-badge${e.action === 'suspend' || e.action === 'takedown' ? ' suspended' : e.action === 'verify' ? ' verified' : ''}`}>{AUDIT_LABELS[e.action] ?? e.action}</span></td>
                <td>{e.targetType === 'member' ? <button type="button" className="linklike mono adm-nowrap" onClick={() => onOpenMember(e.target)}>{shortKey(e.target, 6, 4)}</button> : <span className="mono muted adm-nowrap">{e.targetType} {e.target.length > 16 ? shortKey(e.target, 8, 4) : e.target}</span>}</td>
                <td className="muted">{e.note ?? ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="adm-pager">
        <span className="muted">{data.total === 0 ? 'None' : `${offset + 1}–${Math.min(offset + PAGE, data.total)} of ${data.total.toLocaleString()}`}</span>
        <button type="button" className="btn" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - PAGE))}>Newer</button>
        <button type="button" className="btn" disabled={offset + PAGE >= data.total} onClick={() => setOffset(offset + PAGE)}>Older</button>
      </div>
    </div>
  )
}
