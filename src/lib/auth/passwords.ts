/**
 * Password policy + bcrypt wrappers.
 *
 * `bcryptjs@3` is imported dynamically so its pure-JS bcrypt implementation
 * stays out of the initial bundle — only the login/registration submit paths
 * pay for it. All hashes are bcrypt cost-12, matching the FocusLinks-DBv2
 * credential schema (`credential.algo === 'bcrypt'`).
 */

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
