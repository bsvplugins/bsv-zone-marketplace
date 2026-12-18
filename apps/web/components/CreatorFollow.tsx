'use client'

import { FollowButton } from './FollowButton'

/** Follow on a creator page (client). Shows nothing until the overlay is on, as FollowButton does. */
export function CreatorFollow ({ creatorKey }: { creatorKey: string }) {
  return <div style={{ display: 'flex', gap: 10 }}><FollowButton creatorKey={creatorKey} /></div>
}
