// Payment, social and offline code needs the BSV library, which is most of a megabyte. Pages that only
// show a listing shouldn't make every visitor download it, so components call these stand-ins: each
// loads the real module the first time it is called (a click on Buy, the comments list coming into view)
// and then passes the call straight through. Same names, same arguments, same results as the real ones.
//
// A failed chunk download rejects like any other network error, so callers' existing error handling
// shows it; the next call tries the download again.

type Purchase = typeof import('./purchase')
type Social = typeof import('./social')
type Offline = typeof import('./offline')

// `import()` caches a module once it has loaded and retries after a failure, so no cache is kept here.
const purchase = async (): Promise<Purchase> => await import('./purchase')
const social = async (): Promise<Social> => await import('./social')
const offline = async (): Promise<Offline> => await import('./offline')

/** Start the download early (on hover, or when a pay panel appears) so the click doesn't wait for it. */
export const warmPurchase = (): void => { void purchase().catch(() => {}) }

export const createIntent: Purchase['createIntent'] = async (...a) => await (await purchase()).createIntent(...a)
export const storeLicenceToken: Purchase['storeLicenceToken'] = async (...a) => await (await purchase()).storeLicenceToken(...a)
export const payIntent: Purchase['payIntent'] = async (...a) => await (await purchase()).payIntent(...a)
export const verifyPurchase: Purchase['verifyPurchase'] = async (...a) => await (await purchase()).verifyPurchase(...a)
export const claimEarnings: Purchase['claimEarnings'] = async (...a) => await (await purchase()).claimEarnings(...a)
export const unlockContentKey: Purchase['unlockContentKey'] = async (...a) => await (await purchase()).unlockContentKey(...a)
export const storeReceipt: Purchase['storeReceipt'] = async (...a) => await (await purchase()).storeReceipt(...a)
export const listReceipts: Purchase['listReceipts'] = async (...a) => await (await purchase()).listReceipts(...a)
export const fetchContent: Purchase['fetchContent'] = async (...a) => await (await purchase()).fetchContent(...a)
export const fetchSegment: Purchase['fetchSegment'] = async (...a) => await (await purchase()).fetchSegment(...a)

export type { SocialItem } from './social'
export const postSocial: Social['postSocial'] = async (...a) => await (await social()).postSocial(...a)
export const readSocial: Social['readSocial'] = async (...a) => await (await social()).readSocial(...a)
export const withdrawSocial: Social['withdrawSocial'] = async (...a) => await (await social()).withdrawSocial(...a)
export const claimSocialPayments: Social['claimSocialPayments'] = async (...a) => await (await social()).claimSocialPayments(...a)

export const listOffline: Offline['listOffline'] = async (...a) => await (await offline()).listOffline(...a)
export const isOffline: Offline['isOffline'] = async (...a) => await (await offline()).isOffline(...a)
export const removeOffline: Offline['removeOffline'] = async (...a) => await (await offline()).removeOffline(...a)
export const saveOffline: Offline['saveOffline'] = async (...a) => await (await offline()).saveOffline(...a)
export const openOffline: Offline['openOffline'] = async (...a) => await (await offline()).openOffline(...a)
export const saveOfflineBook: Offline['saveOfflineBook'] = async (...a) => await (await offline()).saveOfflineBook(...a)
export const openOfflineBook: Offline['openOfflineBook'] = async (...a) => await (await offline()).openOfflineBook(...a)
