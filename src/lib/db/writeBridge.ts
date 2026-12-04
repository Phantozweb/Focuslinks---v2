/**
 * Write bridge — the public-DB loophole, used deliberately.
 *
 * A GitHub Pages app cannot write to a repository, but it CAN trigger the
 * FocusLinks-DBv2 `Ingest registration` GitHub Actions workflow through the
 * `repository_dispatch` API using a PAT supplied via an env var. The Action
 * re-validates the envelope (anti-tempmail blocklist, bcrypt cost-12 format,
 * uniqueness) and commits the new user into `users/` with its own token —
 * the PAT only ever pulls the trigger.
 *
 * Privacy-preserving envelope: the raw email and the plaintext password never
 * leave the device. Only the domain (for the tempmail gate), the sha256
 * email key and the pre-computed bcrypt hash transit. If no PAT is
 * configured the caller falls back to the exportable pending registration.
 *
 * Env (build-time, Vite):
 *   VITE_DB_WRITE_TOKEN — PAT scoped to FocusLinks-DBv2 (Contents: Read/Write)
 *   VITE_DB_REPO        — defaults to Phantozweb/FocusLinks-DBv2
 */

import type { UserCredential } from './client';

const DB_REPO: string = import.meta.env.VITE_DB_REPO ?? 'Phantozweb/FocusLinks-DBv2';
const WRITE_TOKEN: string | undefined = import.meta.env.VITE_DB_WRITE_TOKEN;

/** Envelope the DB repo's tools/ingest-registration.js validates and commits. */
export interface RegistrationDispatch {
  id: string;
  /** Domain ONLY — the full address never leaves the device. */
  emailDomain: string;
  /** sha256(lower(email)) — matches the DB index key. */
  emailSha: string;
  displayName: string;
  roleId: string | null;
  membershipId: string | null;
  avatar: string | null;
  credential: UserCredential;
  /** One-way recovery-code record (salted sha256 of the code) — optional. */
  recovery?: { algo: 'sha256'; salt: string; hash: string };
  createdAt: string;
}

export type DispatchResult = 'dispatched' | 'unconfigured' | 'failed';

/** PAT with surrounding whitespace tolerated (copied from GitHub settings). */
function writeToken(): string | null {
  const token = typeof WRITE_TOKEN === 'string' ? WRITE_TOKEN.trim() : '';
  return token.length > 0 ? token : null;
}

export function dbWriteConfigured(): boolean {
  return writeToken() !== null;
}

/** All event types the DBv2 ingest workflow routes (see .github/workflows/db-ingest.yml). */
export type DbEventType =
  | 'registration'
  | 'profile_update'
  | 'analytics_event'
  | 'post_create'
  | 'post_delete'
  | 'password_reset'
  | 'circle_join'
  | 'circle_leave'
  | 'circle_create'
  | 'thread_post'
  | 'circle_message';

/** Trigger the DB ingest workflow. Never throws — callers get a result. */
async function dispatch(
  eventType: DbEventType,
  payload: Record<string, unknown>,
  /** keepalive lets pagehide-triggered flushes survive tab unload. */
  options: { keepalive?: boolean } = {},
): Promise<DispatchResult> {
  const token = writeToken();
  if (!token) return 'unconfigured';
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 10_000);
  try {
    const response = await fetch(`https://api.github.com/repos/${DB_REPO}/dispatches`, {
      method: 'POST',
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        'X-GitHub-Api-Version': '2022-11-28',
      },
      body: JSON.stringify({
        event_type: eventType,
        client_payload: { v: 1, source: 'focuslinks-web', ...payload },
      }),
      signal: controller.signal,
      keepalive: options.keepalive === true,
    });
    // 204 = dispatch accepted. Anything else (bad token, rate limit, repo
    // moved) is reported so callers can fall back.
    return response.status === 204 ? 'dispatched' : 'failed';
  } catch {
    return 'failed';
  } finally {
    window.clearTimeout(timeout);
  }
}

/** Trigger the DB ingest workflow. Never throws — callers get a result. */
export async function dispatchRegistration(payload: RegistrationDispatch): Promise<DispatchResult> {
  return dispatch('registration', { registration: payload });
}

/* ----------------------------- profile updates ----------------------------- */

/**
 * My Profile section save. `patch` must only contain whitelisted editable
 * fields (see profiles.ts profilePatchFromDoctorProfile) — the ingest tool
 * enforces the same whitelist and rejects credential/email-shaped fields.
 */
export async function dispatchProfileUpdate(
  id: string,
  patch: Record<string, unknown>,
): Promise<DispatchResult> {
  return dispatch('profile_update', { profileUpdate: { id, patch } });
}

/* ------------------------------ analytics --------------------------------- */

export interface AnalyticsDispatchEvent {
  id: string;
  day: string;
  metric: string;
  delta: number;
}

/** Batch of clamped tracking events (1–50 per dispatch, tool validates). */
export async function dispatchAnalyticsEvents(
  events: AnalyticsDispatchEvent[],
): Promise<DispatchResult> {
  if (events.length === 0) return 'dispatched';
  // keepalive: the flush loop also fires on pagehide — batches are ≤50 small
  // events, far under the 64 KB keepalive body cap.
  return dispatch('analytics_event', { analyticsEvents: events }, { keepalive: true });
}

/* -------------------------------- posts ----------------------------------- */

export interface PostDispatch {
  id?: string;
  authorId: string;
  kind: 'pearl' | 'media' | 'case' | 'poll' | 'article';
  pearlHeadline?: string | null;
  title?: string | null;
  content: string;
  images?: string[];
  tags?: string[];
  clinicalData?: Record<string, unknown> | null;
  createdAt?: string;
}

export async function dispatchPostCreate(post: PostDispatch): Promise<DispatchResult> {
  return dispatch('post_create', { post });
}

export async function dispatchPostDelete(postId: string, authorId: string): Promise<DispatchResult> {
  return dispatch('post_delete', { postDelete: { postId, authorId } });
}

/** One-way credential rotation: proof = sha256(salt + recoveryCode) matching the stored recovery record. */
export type PasswordResetPayload = {
  proof: string;
  credential: { algo: 'bcrypt'; cost: number; hash: string };
  recovery: { algo: 'sha256'; salt: string; hash: string };
};

export async function dispatchPasswordReset(id: string, payload: PasswordResetPayload): Promise<DispatchResult> {
  return dispatch('password_reset', { passwordReset: { id, ...payload } });
}

/* ------------------------------- circles ---------------------------------- */

/**
 * Subspecialty circles. `id` is always the acting user's id; circle ids in
 * `circleJoin`/`circleLeave` are the DB-assigned grp- ids (optimistic local
 * `cir-local-` ids are session-only and never dispatched). Thread and message
 * ids are client-generated (`th-<12hex>` / `msg-<12hex>`) so the optimistic
 * rows and the committed DB rows share one identity.
 */
export async function dispatchCircleJoin(id: string, circleId: string): Promise<DispatchResult> {
  return dispatch('circle_join', { circleJoin: { id, circleId } });
}

export async function dispatchCircleLeave(id: string, circleId: string): Promise<DispatchResult> {
  return dispatch('circle_leave', { circleLeave: { id, circleId } });
}

export async function dispatchCircleCreate(
  id: string,
  circle: { name: string; description: string; specialtyTag?: string },
): Promise<DispatchResult> {
  return dispatch('circle_create', { circleCreate: { id, circle } });
}

export async function dispatchThreadPost(
  id: string,
  circleId: string,
  thread: { id: string; title: string; body: string; tags?: string[] },
): Promise<DispatchResult> {
  return dispatch('thread_post', { threadPost: { id, circleId, thread } });
}

export async function dispatchCircleMessage(
  id: string,
  threadId: string,
  message: { id: string; body: string },
): Promise<DispatchResult> {
  return dispatch('circle_message', { circleMessage: { id, threadId, message } });
}
