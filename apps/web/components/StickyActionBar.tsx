'use client'

import type { ReactNode } from 'react'

/**
 * Phones and tablets (audit): the main action of a long form stays in reach
 * in a bar above the tab bar. Hidden from 1024 px, where the form's own
 * sticky summary does the job.
 */
export function StickyActionBar ({ detail, children }: { detail?: ReactNode, children: ReactNode }) {
  return (
    <div className="action-bar lt-lg-flex" role="region" aria-label="Actions">
      <div style={{ flex: 1, minWidth: 0, fontSize: 14 }}>{detail}</div>
      {children}
    </div>
  )
}
