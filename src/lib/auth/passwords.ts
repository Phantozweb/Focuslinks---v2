/**
 * Password policy + bcrypt wrappers.
 *
 * `bcryptjs@3` is imported dynamically so its pure-JS bcrypt implementation
 * stays out of the initial bundle — only the login/registration submit paths
 * pay for it. All hashes are bcrypt cost-12, matching the FocusLinks-DBv2
 * credential schema (`credential.algo === 'bcrypt'`).
 *
 * Recovery codes — the "lost device" path — live here too. A code is shown
 * once at registration and stored in FocusLinks-DBv2 ONLY as
 * `{ algo: 'sha256', salt, hash }` with `hash = sha256(salt + code)`: the
 * plaintext code never leaves the device, so it can never be read back.
 * Hashing reuses the WebCrypto sha256 helper from `./keys` (same primitive
 * the email keying uses).
 */

import { sha256Hex } from './keys';

export const BCRYPT_COST = 12;

type BcryptModule = typeof import('bcryptjs');

let bcryptPromise: Promise<BcryptModule> | null = null;

function loadBcrypt(): Promise<BcryptModule> {
  if (!bcryptPromise) {
    bcryptPromise = import('bcryptjs');
  }
  return bcryptPromise;
}

/**
 * Policy check — min 8 chars, at least one letter and one digit.
 * Returns a user-safe issue message, or null when the password is acceptable.
 */
export function passwordIssue(pw: string): string | null {
  if (pw.length < 8) return 'Password must be at least 8 characters long.';
  if (!/[A-Za-z]/.test(pw)) return 'Password must include at least one letter.';
  if (!/\d/.test(pw)) return 'Password must include at least one digit.';
  return null;
}

/** bcrypt hash at the DB cost factor (12). */
export async function hashPassword(pw: string): Promise<string> {
  const bcrypt = await loadBcrypt();
  return bcrypt.hash(pw, BCRYPT_COST);
}

/** Constant-time-ish bcrypt verification against a stored DB hash. */
export async function verifyPassword(pw: string, hash: string): Promise<boolean> {
  const bcrypt = await loadBcrypt();
  try {
    return await bcrypt.compare(pw, hash);
  } catch {
    return false;
  }
}

/* ------------------------------ recovery codes ----------------------------- */

/**
 * Recovery record — the exact shape stored on the DB user file (A2 contract).
 * `hash` is always sha256(salt + code) over the canonical code format.
 */
export interface RecoveryRecord {
  algo: 'sha256';
  /** 12 lowercase hex chars (6 random bytes). */
  salt: string;
  /** 64 lowercase hex chars — sha256(salt + code); the code is NOT recoverable. */
  hash: string;
}

/** 32 chars — uppercase A-Z0-9 minus the ambiguous 0/O/1/I. 32 divides 256, so byte modulo stays unbiased. */
const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const RECOVERY_PREFIX = 'FL';
const RECOVERY_GROUP_LENGTH = 4;
const RECOVERY_GROUP_COUNT = 3;
const RECOVERY_SALT_HEX_LENGTH = 12;

/** Match a canonical code: FL-XXXX-XXXX-XXXX with no ambiguous characters. */
export const RECOVERY_CODE_PATTERN = /^FL-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/;

const RECOVERY_GROUP_PATTERN = new RegExp(`^[${RECOVERY_ALPHABET}]{${RECOVERY_GROUP_LENGTH}}$`);

function randomHexChars(hexLength: number): string {
  const odd = hexLength % 2 === 1;
  const bytes = new Uint8Array(Math.ceil(hexLength / 2));
  crypto.getRandomValues(bytes);
  let hex = '';
  for (const byte of bytes) {
    hex += byte.toString(16).padStart(2, '0');
  }
  return odd ? hex.slice(0, hexLength) : hex;
}

/**
 * Generate one recovery code: 12 unambiguous characters in 3 groups of 4
 * (`FL-XXXX-XXXX-XXXX`). 32^12 = 2^60 combinations — infeasible to guess
 * online, and the DB stores only the salted sha256.
 */
export function generateRecoveryCode(): string {
  const bytes = new Uint8Array(RECOVERY_GROUP_LENGTH * RECOVERY_GROUP_COUNT);
  crypto.getRandomValues(bytes);
  const groups: string[] = [];
  for (let g = 0; g < RECOVERY_GROUP_COUNT; g++) {
    let group = '';
    for (let i = 0; i < RECOVERY_GROUP_LENGTH; i++) {
      const byte = bytes[g * RECOVERY_GROUP_LENGTH + i];
      group += RECOVERY_ALPHABET[byte % RECOVERY_ALPHABET.length];
    }
    groups.push(group);
  }
  return `${RECOVERY_PREFIX}-${groups.join('-')}`;
}

/**
 * Normalize whatever the user typed (extra spaces, missing/lowercase dashes)
 * into the canonical `FL-XXXX-XXXX-XXXX` form, or null when the input cannot
 * possibly be a valid code. Keeps hashing deterministic across devices.
 */
function canonicalRecoveryCode(code: string): string | null {
  const compact = code.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const expectedLength = RECOVERY_PREFIX.length + RECOVERY_GROUP_LENGTH * RECOVERY_GROUP_COUNT;
  if (!compact.startsWith(RECOVERY_PREFIX) || compact.length !== expectedLength) return null;
  const body = compact.slice(RECOVERY_PREFIX.length);
  const groups: string[] = [];
  for (let g = 0; g < RECOVERY_GROUP_COUNT; g++) {
    const group = body.slice(g * RECOVERY_GROUP_LENGTH, (g + 1) * RECOVERY_GROUP_LENGTH);
    if (!RECOVERY_GROUP_PATTERN.test(group)) return null;
    groups.push(group);
  }
  return `${RECOVERY_PREFIX}-${groups.join('-')}`;
}

/**
 * Build the DB-side recovery record for a freshly generated code: random salt
 * + sha256(salt + code). The code itself is never sent or stored anywhere.
 */
export async function recoveryRecord(code: string): Promise<RecoveryRecord> {
  const canonical = canonicalRecoveryCode(code);
  if (!canonical) {
    throw new Error('recoveryRecord: code does not match the FL-XXXX-XXXX-XXXX format');
  }
  const salt = randomHexChars(RECOVERY_SALT_HEX_LENGTH);
  const hash = await sha256Hex(salt + canonical);
  return { algo: 'sha256', salt, hash };
}

/**
 * sha256(salt + code) for a user-entered code against a stored salt — this is
 * the `proof` string carried by the password-reset dispatch. Returns null for
 * malformed input (nothing to hash against).
 */
export async function recoveryProof(code: string, salt: string): Promise<string | null> {
  const canonical = canonicalRecoveryCode(code);
  if (!canonical) return null;
  return sha256Hex(salt + canonical);
}

/** Verify a user-entered code against a stored recovery record (plain === compare — acceptable here). */
export async function verifyRecoveryCode(code: string, record: RecoveryRecord): Promise<boolean> {
  if (!record || record.algo !== 'sha256' || typeof record.salt !== 'string' || typeof record.hash !== 'string') {
    return false;
  }
  const proof = await recoveryProof(code, record.salt);
  return proof !== null && proof === record.hash.toLowerCase();
}

/**
 * Parse + validate the `recovery` block as stored on a DB user record. The
 * field is optional on records created before recovery codes existed, so any
 * shape drift (old records, tampered files) degrades to "no recovery on file".
 */
export function parseRecoveryRecord(value: unknown): RecoveryRecord | null {
  if (!value || typeof value !== 'object') return null;
  const candidate = value as { algo?: unknown; salt?: unknown; hash?: unknown };
  if (candidate.algo !== 'sha256' || typeof candidate.salt !== 'string' || typeof candidate.hash !== 'string') {
    return null;
  }
  if (!/^[0-9a-f]{12}$/.test(candidate.salt) || !/^[0-9a-f]{64}$/.test(candidate.hash)) return null;
  return { algo: 'sha256', salt: candidate.salt, hash: candidate.hash };
}
