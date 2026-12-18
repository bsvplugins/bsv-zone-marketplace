import { Icon } from './Icon'

/** Shown next to creators moderators have verified (spec §13.11). */
export function VerifiedBadge ({ size = 18 }: { size?: number }) {
  return (
    <span className="verified-badge" style={{ width: size, height: size }} title="Verified creator" role="img" aria-label="Verified creator">
      <Icon name="check" size={Math.round(size * 0.66)} strokeWidth={3} />
    </span>
  )
}
