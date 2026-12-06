/**
 * FocusLinks auth context — the single identity-set point for the app.
 *
 * Real credential checks only:
 *   login    → sha256(email) lookup in FocusLinks-DBv2 → bcrypt cost-12 verify
 *   register → collision checks → bcrypt cost-12 hash → local pending record
 *
 * No OAuth, no Google, no fabricated identities, no setTimeout "verification".
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  getCollection,
  getUserBySha,
  getUsersIndex,
  getManifest,
  clearDbCache,
  type UserRecord,
} from '../db/client';
import { emailSha } from './keys';
import { hashPassword, passwordIssue, verifyPassword, BCRYPT_COST } from './passwords';
import { recordFailure, resetFailures, getBackoffMs } from './throttle';
import {
  clearSession,
  loadSession,
  saveSession,
  type AuthSessionUser,
} from './session';
import {
  addPendingRegistration,
  exportPendingRegistration,
  findPendingRegistrationByEmailSha,
  removePendingRegistrationByEmailSha,
  listPendingRegistrations,
  type PendingRegistrationRecord,
} from './pending';
import type { DirectoryMembers } from '../db/hydrate';

/* ------------------------------- errors ------------------------------ */

export type AuthErrorCode =
  | 'invalid_credentials'
  | 'throttled'
  | 'invalid_input'
  | 'email_invalid'
  | 'password_weak'
  | 'email_taken'
  | 'membership_id_taken'
  | 'network';

/** User-safe generic message — never reveals whether an email exists. */
export const GENERIC_LOGIN_ERROR = 'Invalid email or password.';

export class AuthError extends Error {
  readonly code: AuthErrorCode;
  readonly retryAfterMs?: number;

  constructor(code: AuthErrorCode, message: string, retryAfterMs?: number) {
    super(message);
    this.name = 'AuthError';
    this.code = code;
    this.retryAfterMs = retryAfterMs;
  }
}

/* ------------------------------- types ------------------------------- */

export type AuthStatus = 'loading' | 'authenticated' | 'anonymous';

export interface RegisterPayload {
  displayName: string;
  email: string;
  password: string;
  roleId?: string | null;
  /** Optional explicit FL-XXXX-OD; a unique one is generated when absent. */
  membershipId?: string | null;
  avatar?: string | null;
}

export interface AuthContextValue {
  status: AuthStatus;
  user: AuthSessionUser | null;
  login(email: string, password: string): Promise<AuthSessionUser>;
  register(payload: RegisterPayload): Promise<AuthSessionUser>;
  logout(): void;
  /** Re-read the user record from the DB (e.g. after a maintainer merge). */
  refreshFromDb(): Promise<AuthSessionUser | null>;
  exportPendingRegistration(record: PendingRegistrationRecord): void;
  listPendingRegistrations(): PendingRegistrationRecord[];
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MEMBERSHIP_ID_PATTERN = /^FL-\d{4,5}-OD$/;
const MEMBERSHIP_ID_GENERATION_ATTEMPTS = 64;

const AuthContext = createContext<AuthContextValue | null>(null);

/* ----------------------------- generators ---------------------------- */

function randomHex(byteCount: number): string {
  const bytes = new Uint8Array(byteCount);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function generateProfileId(takenIds: Set<string>): string {
  for (let attempt = 0; attempt < MEMBERSHIP_ID_GENERATION_ATTEMPTS; attempt++) {
    const id = `doc-${randomHex(4)}`;
    if (!takenIds.has(id)) return id;
  }
  throw new AuthError('invalid_input', 'Could not generate a free profile id. Please try again.');
}

function generateMembershipId(taken: Set<string>): string {
  for (let attempt = 0; attempt < MEMBERSHIP_ID_GENERATION_ATTEMPTS; attempt++) {
    const digits = new Uint32Array(1);
    crypto.getRandomValues(digits);
    const id = `FL-${(digits[0] % 10000).toString().padStart(4, '0')}-OD`;
    if (!taken.has(id)) return id;
  }
  throw new AuthError('invalid_input', 'Could not generate a free membership ID. Please try again.');
}

function throttleMessage(backoffMs: number): string {
  const seconds = Math.max(1, Math.ceil(backoffMs / 1000));
  return `Too many failed attempts. Try again in ${seconds}s.`;
}

/* ------------------------------ provider ----------------------------- */

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [user, setUser] = useState<AuthSessionUser | null>(null);
  const userRef = useRef<AuthSessionUser | null>(null);
  userRef.current = user;

  // Hydrate the persisted session on mount. The deferred resolution keeps at
  // least one 'loading' frame so consumers can gate their rendering.
  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      const session = loadSession();
      if (session) {
        setUser(session);
        setStatus('authenticated');
      } else {
        setUser(null);
        setStatus('anonymous');
      }
    }, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);

  const login = useCallback(async (email: string, password: string): Promise<AuthSessionUser> => {
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      throw new AuthError('invalid_credentials', GENERIC_LOGIN_ERROR);
    }

    const sha = await emailSha(trimmedEmail);

    const backoff = getBackoffMs(sha);
    if (backoff > 0) {
      throw new AuthError('throttled', throttleMessage(backoff), backoff);
    }

    let record: UserRecord | null = null;
    try {
      record = await getUserBySha(sha);
    } catch {
      throw new AuthError(
        'network',
        'Could not reach FocusLinks right now. Check your connection and try again.',
      );
    }

    if (!record) {
      // The write bridge may have committed this credential seconds ago — the
      // CDN can still serve a pre-ingest index for a few minutes. Drop every
      // DB cache (memory + localStorage) and re-read the manifest fresh once
      // before giving up, so cross-device sign-in works right after merge.
      clearDbCache();
      try {
        await getManifest({ fresh: true });
        record = await getUserBySha(sha);
      } catch {
        /* fall through with the original miss */
      }
    }

    if (!record) {
      recordFailure(sha);
      throw new AuthError('invalid_credentials', GENERIC_LOGIN_ERROR);
    }

    const passwordOk = await verifyPassword(password, record.credential.hash);
    if (!passwordOk) {
      recordFailure(sha);
      throw new AuthError('invalid_credentials', GENERIC_LOGIN_ERROR);
    }

    resetFailures(sha);
    // the account is now live in the DB — a leftover pending registration for
    // this email would only block re-registration on this device
    removePendingRegistrationByEmailSha(sha);

    const sessionUser = saveSession({
      id: record.id,
      displayName: record.displayName,
      membershipId: record.membershipId,
      roleId: record.roleId,
      avatar: record.avatar,
      pending: false,
    });
    setUser(sessionUser);
    setStatus('authenticated');
    return sessionUser;
  }, []);

  const register = useCallback(async (payload: RegisterPayload): Promise<AuthSessionUser> => {
    const displayName = payload.displayName.trim();
    const email = payload.email.trim();
    const password = payload.password;

    if (!displayName) {
      throw new AuthError('invalid_input', 'Please enter your full professional name.');
    }
    if (!EMAIL_PATTERN.test(email)) {
      throw new AuthError('email_invalid', 'Please enter a valid email address.');
    }
    const pwIssue = passwordIssue(password);
    if (pwIssue) {
      throw new AuthError('password_weak', pwIssue);
    }

    const sha = await emailSha(email);

    // Email collision checks — DB index and locally pending registrations.
    let index: Record<string, { id: string; file: string }>;
    try {
      index = await getUsersIndex();
    } catch {
      throw new AuthError(
        'network',
        'Could not reach FocusLinks right now. Check your connection and try again.',
      );
    }
    if (index[sha]) {
      throw new AuthError('email_taken', 'An account with this email already exists. Try signing in instead.');
    }
    if (findPendingRegistrationByEmailSha(sha)) {
      throw new AuthError(
        'email_taken',
        'A pending registration for this email already exists on this device. Try signing in.',
      );
    }

    // Directory — for membership-id / profile-id uniqueness.
    let members: DirectoryMembers['members'];
    try {
      const directory = await getCollection<DirectoryMembers>('directory/members.json');
      members = directory.members;
    } catch {
      throw new AuthError(
        'network',
        'Could not reach the member directory. Check your connection and try again.',
      );
    }

    const takenMembershipIds = new Set<string>([
      ...members.map((m) => m.membershipId).filter((v): v is string => Boolean(v)),
      // Locally pending registrations are not in the directory yet — include
      // them so generated IDs never collide with a signup in flight.
      ...listPendingRegistrations().map((r) => r.membershipId).filter((v): v is string => Boolean(v)),
    ]);
    const takenProfileIds = new Set<string>([
      ...members.map((m) => m.id),
      ...Object.values(index).map((entry) => entry.id),
      ...listPendingRegistrations().map((r) => r.id),
    ]);

    let membershipId: string;
    const requestedId = payload.membershipId?.trim().toUpperCase() ?? '';
    if (requestedId) {
      if (!MEMBERSHIP_ID_PATTERN.test(requestedId)) {
        throw new AuthError('membership_id_taken', 'Membership IDs look like FL-1234-OD. Leave the field blank to auto-generate one.');
      }
      if (takenMembershipIds.has(requestedId)) {
        throw new AuthError('membership_id_taken', 'That membership ID is already assigned. Leave the field blank to auto-generate one.');
      }
      membershipId = requestedId;
    } else {
      membershipId = generateMembershipId(takenMembershipIds);
    }

    const profileId = generateProfileId(takenProfileIds);
    const hash = await hashPassword(password);

    const record: PendingRegistrationRecord = {
      id: profileId,
      email,
      displayName,
      roleId: payload.roleId ?? null,
      membershipId,
      avatar: payload.avatar ?? null,
      emailSha: sha,
      credential: {
        algo: 'bcrypt',
        cost: BCRYPT_COST,
        hash,
        rotatedAt: new Date().toISOString(),
      },
      createdAt: new Date().toISOString(),
    };

    addPendingRegistration(record);

    // The local session starts immediately (pending maintainer merge).
    const sessionUser = saveSession({
      id: record.id,
      displayName: record.displayName,
      membershipId: record.membershipId,
      roleId: record.roleId,
      avatar: record.avatar,
      pending: true,
    });
    setUser(sessionUser);
    setStatus('authenticated');
    return sessionUser;
  }, []);

  const logout = useCallback((): void => {
    clearSession();
    setUser(null);
    setStatus('anonymous');
  }, []);

  const refreshFromDb = useCallback(async (): Promise<AuthSessionUser | null> => {
    const current = userRef.current;
    if (!current) return null;
    try {
      const index = await getUsersIndex();
      const entry = Object.values(index).find((e) => e.id === current.id);
      if (!entry) return current; // still pending a maintainer merge
      const record = await getCollection<UserRecord>(`users/${entry.file}`);
      const updated = saveSession({
        id: record.id,
        displayName: record.displayName,
        membershipId: record.membershipId,
        roleId: record.roleId,
        avatar: record.avatar,
        pending: false,
      });
      setUser(updated);
      setStatus('authenticated');
      return updated;
    } catch {
      return current;
    }
  }, []);

  const exportRegistration = useCallback((record: PendingRegistrationRecord): void => {
    exportPendingRegistration(record);
  }, []);

  const listRegistrations = useCallback((): PendingRegistrationRecord[] => listPendingRegistrations(), []);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      login,
      register,
      logout,
      refreshFromDb,
      exportPendingRegistration: exportRegistration,
      listPendingRegistrations: listRegistrations,
    }),
    [status, user, login, register, logout, refreshFromDb, exportRegistration, listRegistrations],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
