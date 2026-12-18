import type { WalletProtocol } from '@bsv/sdk'

/** Field 0 of every BSV Zone PushDrop token. */
export const PROTOCOL_TAG = 'bsvzone'
export const LISTING_VERSION = 1
export const RECEIPT_TAG = 'bsvzone-receipt'

/** Overlay topic manager that admits BSV Zone listing tokens. */
export const LISTING_TOPIC = 'tm_bsvzone_content'
/** Overlay lookup service that indexes BSV Zone listings. */
export const LISTING_LOOKUP_SERVICE = 'ls_bsvzone_content'

/** Wallet basket holding a buyer's purchase receipts. */
export const RECEIPT_BASKET = 'bsvzone-purchases'
/** Wallet basket holding a creator's own listing tokens. */
export const LISTING_BASKET = 'bsvzone-listings'

/** BRC-43 protocol IDs (security level 2 = counterparty-specific keys). */
export const LISTING_PROTOCOL: WalletProtocol = [2, 'bsvzone listing']
export const RECEIPT_PROTOCOL: WalletProtocol = [2, 'bsvzone receipt']
export const CONTENT_KEY_PROTOCOL: WalletProtocol = [2, 'bsvzone content key']
/** Wraps a creator's own content key while an upload is saved on their device for resuming (spec §4.6). */
export const UPLOAD_RESUME_PROTOCOL: WalletProtocol = [2, 'bsvzone upload resume']

/** MessageBox box for private file shares. Never use the reserved `notifications` box. */
export const SHARE_MESSAGE_BOX = 'bsvzone_share'

/** Largest data chunk written into one OP_FALSE OP_RETURN output. */
export const DATA_CHUNK_BYTES = 512 * 1024
/** Files above this size default to UHRP storage instead of data outputs. */
export const ONCHAIN_MAX_BYTES = 10 * 1024 * 1024
/**
 * Large files on-chain (spec §4.7): the stored bytes are cut into pieces of this size, one data output and one
 * transaction each. Two megabytes keeps each transaction quick to send, retry and fetch, far under the
 * network's 100 MB transaction limit.
 */
export const FILE_TX_BYTES = 2 * 1024 * 1024
/** The largest file the publish page will store. The whole file passes through the browser's memory. */
export const MAX_FILE_BYTES = 1024 * 1024 * 1024
/** Network fee used when the live rate cannot be read: 100 satoshis per 1,000 bytes. */
export const DEFAULT_FEE_SATS_PER_KB = 100

export const SATS_PER_BSV = 100_000_000

/** Platform fee: 1% of every sale, paid to the platform owner's wallet. */
export const PLATFORM_FEE_BPS = 100
/** How long a buyer has to pay a purchase intent. */
export const INTENT_TTL_SECONDS = 15 * 60

export const FIAT_CODES = ['USD', 'EUR', 'GBP', 'JPY', 'AUD'] as const
