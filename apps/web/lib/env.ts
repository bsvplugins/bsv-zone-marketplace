export type Network = 'mainnet' | 'testnet'

export const env = {
  network: (process.env.NEXT_PUBLIC_BSV_NETWORK ?? 'testnet') as Network,
  originator: process.env.NEXT_PUBLIC_APP_ORIGINATOR ?? 'bsv.zone',
  apiUrl: process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000',
  /** Platform owner identity key (public). Falls back to the API's /platform. */
  platformKey: process.env.NEXT_PUBLIC_PLATFORM_IDENTITY_KEY ?? '',
  /** Moderator identity keys (public); defaults to the platform key. Only shows the Moderation page link. */
  // With no moderator list set, the platform owner's key is the only moderator, as on the API. The deploy passes an
  // empty string when the list is unset, so this must fall back on empty, not just on missing.
  // The platform owner is always a moderator; NEXT_PUBLIC_MODERATOR_KEYS adds to it. Moderators added in Admin come from the API (lib/moderators.ts).
  moderatorKeys: [...new Set(`${process.env.NEXT_PUBLIC_PLATFORM_IDENTITY_KEY ?? ''},${process.env.NEXT_PUBLIC_MODERATOR_KEYS ?? ''}`.split(',').map((k) => k.trim()).filter(Boolean))],
  useOverlay: process.env.NEXT_PUBLIC_USE_OVERLAY === '1',
  /** Our own overlay host (https URL), asked directly alongside SHIP/SLAP discovery. */
  overlayUrl: (process.env.NEXT_PUBLIC_OVERLAY_URL ?? '').replace(/\/$/, ''),
  /**
   * Set only on an independent marketplace's copy of this site (spec §13.22): its approved operator ID. Its sales
   * then go through the BSV Zone key service with the operator's fee added. Empty on bsv.zone itself.
   */
  operatorId: (process.env.NEXT_PUBLIC_OPERATOR_ID ?? '').trim()
}

/** WhatsOnChain network segment. */
export const wocNetwork = env.network === 'mainnet' ? 'main' : 'test'
