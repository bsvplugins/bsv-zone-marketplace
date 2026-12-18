import { ProtoWallet, Utils, type WalletInterface, type WalletProtocol } from '@bsv/sdk'

/** Bump when the Terms change; users then sign again. */
export const TERMS_VERSION = '2026-12-17'
/** Youngest age at which someone may create a profile, publish, sell or buy. */
export const MINIMUM_AGE = 18

/** The statement each user signs with their wallet (spec §3.2). Have a lawyer review the full Terms before launch. */
export const TERMS_STATEMENT =
  'I accept the BSV Zone Terms. I am 18 or over. I am solely responsible for everything I publish and buy on BSV Zone, ' +
  'including having the rights to it, and for complying with the laws where I live.'

export const TERMS_PROTOCOL: WalletProtocol = [2, 'bsvzone terms']

/** Exact bytes that get signed: the statement bound to the account and the Terms version. */
export function termsMessage (identityKey: string, version = TERMS_VERSION): number[] {
  return Utils.toArray(`BSV Zone Terms ${version}\nAccount: ${identityKey}\n\n${TERMS_STATEMENT}`, 'utf8')
}

/**
 * Sign the Terms with the user's wallet. Signed for the public "anyone"
 * counterparty so anyone holding the user's identity key can verify it.
 */
export async function signTerms (wallet: WalletInterface, identityKey: string, originator?: string): Promise<{ version: string; signature: string }> {
  const { signature } = await wallet.createSignature({
    data: termsMessage(identityKey),
    protocolID: TERMS_PROTOCOL,
    keyID: TERMS_VERSION,
    counterparty: 'anyone'
  }, originator)
  return { version: TERMS_VERSION, signature: Utils.toBase64(signature) }
}

/** Check a Terms signature against the signer's identity key. */
export async function verifyTerms (identityKey: string, version: string, signatureB64: string): Promise<boolean> {
  try {
    const { valid } = await new ProtoWallet('anyone').verifySignature({
      data: termsMessage(identityKey, version),
      signature: Utils.toArray(signatureB64, 'base64'),
      protocolID: TERMS_PROTOCOL,
      keyID: version,
      counterparty: identityKey
    })
    return valid
  } catch {
    return false
  }
}
