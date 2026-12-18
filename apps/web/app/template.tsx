import type { ReactNode } from 'react'

/**
 * Re-mounts on every navigation, so each new page can ease in (design:
 * Phone app). Phones only, and off for people who reduce motion (globals.css).
 */
export default function Template ({ children }: { children: ReactNode }) {
  return <div className="page-enter">{children}</div>
}
