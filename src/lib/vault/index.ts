/**
 * FocusLinks Recovery Vault — barrel re-exports.
 *
 * Printable PNG credential backup: the branded vault card (`FLVAULT1` QR with
 * FL monogram + human-readable column) and the plain hash-commitment QR
 * (`FLHASH1`). Crypto primitives come from `../auth/{keys,passwords}`.
 */
export {
  VAULT_QR_PREFIX,
  HASH_QR_PREFIX,
  encodeVaultQr,
  decodeVaultQr,
  encodeHashQr,
  decodeHashQr,
  vaultFingerprint,
  vaultCardFileName,
  hashQrFileName,
  buildVaultCardPng,
  buildHashQrPng,
  downloadDataUrl,
  VaultCardError,
} from './vaultCard';
export type {
  VaultCardInfo,
  VaultQrPayload,
  HashQrPayload,
  DecodedVaultQr,
  DecodedHashQr,
  VaultCardErrorCode,
} from './vaultCard';
