/**
 * Local session persistence for FocusLinks auth (`focuslinks-session-v1`).
 *
 * The session carries the authenticated identity — never the raw email and
 * never the password. Sessions expire after 7 days; expired sessions are
 * cleared on load. All localStorage access is wrapped in try/catch so private
 * browsing / storage-full modes degrade gracefully.
 */

export interface AuthSessionUser {
  /** Profile id (e.g. 'doc-sirenjeev', or a freshly registered 'doc-…'). */
  id: string;
  displayName: string;
  /** null until a membership id is issued (pending registrations keep it). */
  membershipId: string | null;
  /** Ecosystem role id (src/data/ecosystem.ts) or null. */
  roleId: string | null;
  avatar: string | null;
  /** true while the registration awaits a maintainer merge into the DB. */
  pending: boolean;
  loginAt: number;
  expiresAt: number;
}

const SESSION_KEY = 'focuslinks-session-v1';

/** 7-day sliding expiry, refreshed on every save. */
export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function loadSession(): AuthSessionUser | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthSessionUser;
    if (!parsed || typeof parsed !== 'object') return null;
    if (!parsed.id || typeof parsed.displayName !== 'string' || typeof parsed.expiresAt !== 'number') {
      return null;
    }
    if (Date.now() >= parsed.expiresAt) {
      clearSession();
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

/** Stamp login/expiry times, persist, and return the full session user. */
export function saveSession(user: Omit<AuthSessionUser, 'loginAt' | 'expiresAt'>): AuthSessionUser {
  const full: AuthSessionUser = {
    ...user,
    loginAt: Date.now(),
    expiresAt: Date.now() + SESSION_TTL_MS,
  };
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify(full));
  } catch {
    /* storage unavailable — session lives in memory only */
  }
  return full;
}

export function clearSession(): void {
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch {
    /* ignore */
  }
}
