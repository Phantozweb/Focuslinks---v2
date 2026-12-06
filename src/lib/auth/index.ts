/**
 * FocusLinks auth — barrel re-exports.
 *
 * The DB (`src/lib/db/**`) is read-only; everything identity-related lives here.
 */
export { AuthProvider, useAuth, AuthError, GENERIC_LOGIN_ERROR } from './AuthContext';
export type { AuthContextValue, AuthStatus, AuthErrorCode, RegisterPayload } from './AuthContext';
export { emailSha, sha256Hex } from './keys';
export { loadSession, saveSession, clearSession, SESSION_TTL_MS } from './session';
export type { AuthSessionUser } from './session';
export { getBackoffMs, recordFailure, resetFailures } from './throttle';
export { passwordIssue, hashPassword, verifyPassword, BCRYPT_COST } from './passwords';
export { ensureDeviceKey, needsActivation, fetchRecordWritePubKey, devicePubKey } from './writeKey';
export type { WritePubKeyJwk } from './writeKey';
export {
  generateRecoveryCode,
  recoveryRecord,
  recoveryProof,
  verifyRecoveryCode,
  parseRecoveryRecord,
  RECOVERY_CODE_PATTERN,
} from './passwords';
export type { RecoveryRecord } from './passwords';
export {
  listPendingRegistrations,
  addPendingRegistration,
  findPendingRegistrationByEmailSha,
  exportPendingRegistration,
} from './pending';
export type { PendingRegistrationRecord } from './pending';
export { isValidEmail, emailDomain, isDisposableDomain, isDisposableEmail } from './tempmail';
