'use client'

import dynamic from 'next/dynamic'
import { usePlayer } from '@/lib/player'

// The pay-as-you-go engine (and the payment code it needs) loads only once something is playing that way.
const MeteredPlayer = dynamic(async () => (await import('./MeteredPlayer')).MeteredPlayer, { ssr: false })

/** Root layout: keeps pay-as-you-go audio playing, and paying, while people browse (spec §7.2b). */
export function MeteredHost () {
  const { metered } = usePlayer()
  if (metered == null) return null
  return <MeteredPlayer key={metered.id} listing={metered} hosted />
}
