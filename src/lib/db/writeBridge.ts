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
 *   VITE_DB_WRITE_TOKEN — PAT scoped to FocusLinks-DBv2 and (same repo scope)
 *                         the private FocusLinks-Encrypt-DB vault below
 *   VITE_DB_REPO        — defaults to Phantozweb/FocusLinks-DBv2
 */

import type { UserCredential } from './client';
import { sha256Hex } from '../auth/keys';
import { signEvent, type WritePubKeyJwk } from '../auth/writeKey';

const DB_REPO: string = import.meta.env.VITE_DB_REPO ?? 'Phantozweb/FocusLinks-DBv2';
const WRITE_TOKEN: string | undefined = import.meta.env.VITE_DB_WRITE_TOKEN;

/**
 * Private vault repo. Same PAT works — it carries repo scope beyond DBv2.
 * The split is deliberate: the PUBLIC DBv2 envelopes NEVER receive an email
 * or raw identity (only the domain, for the tempmail gate, and sha256 email
 * keys), while anything containing the plaintext email (encrypted-DB backups,
 * verify requests) is dispatched ONLY to this private vault repo.
 */
const VAULT_REPO = 'Phantozweb/FocusLinks-Encrypt-DB';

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
  /** PUBLIC half of the signup device's ECDSA write key — enables trusted writes. */
  writePubKey?: WritePubKeyJwk;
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
  | 'circle_message'
  | 'post_comment'
  | 'post_engagement'
  | 'consult_question'
  | 'consult_answer'
  | 'writekey_enroll'
  | 'media_upload';

/** Trigger a repository_dispatch on one repo. Never throws — callers get a result. */
async function dispatchToRepo(
  repo: string,
  eventType: string,
  payload: Record<string, unknown>,
  /** keepalive lets pagehide-triggered flushes survive tab unload. */
  options: { keepalive?: boolean } = {},
): Promise<DispatchResult> {
  // NOTE: `payload` must be a COMPLETE envelope ({ v: 1, source: 'focuslinks-web',
  // …event…, sig? }) — dispatch() builds and signs it. The vault helpers below
  // construct their own envelopes directly.
  const token = writeToken();
  if (!token) return 'unconfigured';
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 10_000);
  try {
    const response = await fetch(`https://api.github.com/repos/${repo}/dispatches`, {
      method: 'POST',
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        'X-GitHub-Api-Version': '2022-11-28',
      },
      body: JSON.stringify({
        event_type: eventType,
        client_payload: payload,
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
async function dispatch(
  eventType: DbEventType,
  payload: Record<string, unknown>,
  options: { keepalive?: boolean; signAs?: string } = {},
): Promise<DispatchResult> {
  let envelope: Record<string, unknown> = { v: 1, source: 'focuslinks-web', ...payload };
  if (options.signAs) {
    // Identity-bearing writes carry the device write-signature when the
    // account is signature-protected; the ingest tool verifies it (and
    // ignores absence for legacy accounts).
    envelope = await signEvent(envelope, options.signAs);
  }
  return dispatchToRepo(DB_REPO, eventType, envelope, options);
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
  return dispatch('profile_update', { profileUpdate: { id, patch } }, { signAs: id });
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
  /** Exact card category (slit-lamp | oct | topography | poll | pearl | grand-rounds | article | media) so the DB round-trip loses nothing. */
  cardCategory?: string | null;
  /** Poll payload — options and multi-choice flag survive the round-trip. */
  poll?: { options: { id: string; text: string }[]; multipleChoice: boolean } | null;
  /** Long-form article payload — sections/citations/abstract survive the round-trip. */
  article?: {
    subtitle?: string | null;
    abstract?: string | null;
    readTimeMinutes?: number | null;
    sections?: { heading: string; body: string }[] | null;
    citations?: string[] | null;
    peerReviewed?: boolean;
  } | null;
  createdAt?: string;
}

export async function dispatchPostCreate(post: PostDispatch): Promise<DispatchResult> {
  return dispatch('post_create', { post }, { signAs: post.authorId });
}

export async function dispatchPostDelete(postId: string, authorId: string): Promise<DispatchResult> {
  return dispatch('post_delete', { postDelete: { postId, authorId } }, { signAs: authorId });
}

/** Append a comment row to a post (ingest re-validates; notify fires server-side). */
export async function dispatchPostComment(
  postId: string,
  authorId: string,
  comment: { id: string; content: string; createdAt: string },
): Promise<DispatchResult> {
  return dispatch('post_comment', { postComment: { postId, authorId, comment } }, { signAs: authorId });
}

/** Aggregate like/repost delta on a post (author-gated server-side, clamped ≥0). */
export type PostEngagementAction = 'like' | 'unlike' | 'repost' | 'unrepost';
export async function dispatchPostEngagement(
  postId: string,
  authorId: string,
  action: PostEngagementAction,
): Promise<DispatchResult> {
  return dispatch('post_engagement', { postEngagement: { postId, authorId, action } }, { signAs: authorId });
}

/** Deliver a consult question to its hub's network feed. */
export async function dispatchConsultQuestion(
  authorId: string,
  question: { id: string; topicId: string; topicName: string; title: string; content: string; tags: string[]; createdAt: string },
): Promise<DispatchResult> {
  return dispatch('consult_question', { consultQuestion: { authorId, question } }, { signAs: authorId });
}

/** Answer a consult question (peer response, delivered network-wide). */
export async function dispatchConsultAnswer(
  questionId: string,
  authorId: string,
  answer: { id: string; content: string; pearls?: string[]; createdAt: string },
): Promise<DispatchResult> {
  return dispatch('consult_answer', { consultAnswer: { questionId, authorId, answer } }, { signAs: authorId });
}

/** One-way credential rotation: proof = sha256(salt + recoveryCode) matching the stored recovery record. */
export type PasswordResetPayload = {
  proof: string;
  credential: { algo: 'bcrypt'; cost: number; hash: string };
  recovery: { algo: 'sha256'; salt: string; hash: string };
  /** The resetting device's public write half — auto-activates that device. */
  writePubKey?: WritePubKeyJwk;
};

/**
 * Optional private-vault card backup: with it the vault also re-renders the
 * two QR card PNGs, so a saved Recovery Card never outlives the rotation.
 * The code transits ONLY inside qrVaultText (compact FLVAULT1 string) — the
 * vault tool refuses plaintext `code` fields, same policy as registration.
 */
export type PasswordResetVaultBackup = {
  email: string;
  recoveryCode: string;
};

export async function dispatchPasswordReset(
  id: string,
  payload: PasswordResetPayload,
  backup?: PasswordResetVaultBackup,
): Promise<DispatchResult> {
  // Mirror the rotation to the PRIVATE vault so its backup copy of the
  // credential + recovery record never goes stale (the public DB below is
  // the login source of truth — its result gates the UI; the vault mirror
  // is fire-and-forget and must never block the reset).
  if (backup) {
    const email = backup.email.trim();
    const code = backup.recoveryCode.trim().toUpperCase();
    const hashText = await sha256Hex(payload.credential.hash);
    void dispatchToRepo(VAULT_REPO, 'vault_password_reset', {
      vaultPasswordReset: {
        id,
        email,
        ...payload,
        qrVaultText: `FLVAULT1|${id}|${email}|${code}`,
        qrHashText: `FLHASH1|${id}|${hashText}`,
      },
    });
  }
  return dispatch('password_reset', { passwordReset: { id, ...payload } });
}

/**
 * Device activation / re-key: registers the acting device's PUBLIC write half
 * behind a recovery-code proof (writekey_enroll event). The code is NOT
 * consumed — activation is idempotent per key.
 */
export async function dispatchWriteKeyEnroll(
  id: string,
  payload: { proof: string; writePubKey: WritePubKeyJwk },
): Promise<DispatchResult> {
  return dispatch('writekey_enroll', { writeKeyEnroll: { id, ...payload } });
}

/** One chunk of a media_upload (see src/lib/db/mediaUpload.ts) — signed. */
export interface MediaChunkPayload {
  id: string;
  kind: 'avatar' | 'post' | 'banner';
  part: { uploadId: string; index: number; total: number; dataB64: string };
  meta: { mime: 'image/jpeg' | 'image/png' | 'image/webp'; bytes: number; sha1: string };
}
export async function dispatchMediaChunk(payload: MediaChunkPayload, userId: string): Promise<DispatchResult> {
  return dispatch('media_upload', { mediaUpload: payload }, { signAs: userId });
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
  return dispatch('circle_join', { circleJoin: { id, circleId } }, { signAs: id });
}

export async function dispatchCircleLeave(id: string, circleId: string): Promise<DispatchResult> {
  return dispatch('circle_leave', { circleLeave: { id, circleId } }, { signAs: id });
}

export async function dispatchCircleCreate(
  id: string,
  circle: { name: string; description: string; specialtyTag?: string },
): Promise<DispatchResult> {
  return dispatch('circle_create', { circleCreate: { id, circle } }, { signAs: id });
}

export async function dispatchThreadPost(
  id: string,
  circleId: string,
  thread: { id: string; title: string; body: string; tags?: string[] },
): Promise<DispatchResult> {
  return dispatch('thread_post', { threadPost: { id, circleId, thread } }, { signAs: id });
}

export async function dispatchCircleMessage(
  id: string,
  threadId: string,
  message: { id: string; body: string },
): Promise<DispatchResult> {
  return dispatch('circle_message', { circleMessage: { id, threadId, message } }, { signAs: id });
}

/* --------------------------- private vault repo --------------------------- */

/**
 * JSON length of a dispatch inner payload; +∞ when it cannot be serialized
 * (circular/unserializable input) so it always trips the size guard. Never
 * throws — callers keep the plain DispatchResult contract.
 */
function serializedLength(value: unknown): number {
  // Count UTF-8 bytes, not UTF-16 units — non-ASCII names/emails undercount.
  try {
    return JSON.stringify(value)?.length ?? Number.POSITIVE_INFINITY;
  } catch {
    return Number.POSITIVE_INFINITY;
  }
}

/**
 * Dispatch input limits: GitHub rejects oversized `repository_dispatch`
 * bodies, so a payload whose JSON form exceeds this can never be accepted.
 * The vault QR card/hash PNG dataURLs are small (a few KB each), but a
 * corrupted or oversized image must not produce a doomed request — the guard
 * fails BEFORE the fetch, leaving the caller with plain 'failed'.
 */
const MAX_DISPATCH_PAYLOAD_CHARS = 60_000;

/**
 * Backup/restore material for one user, committed by the vault workflow into
 * the PRIVATE FocusLinks-Encrypt-DB repo. Unlike RegistrationDispatch this
 * envelope carries the raw email and QR images — it must NEVER be routed to
 * the public DBv2 (see VAULT_REPO above).
 */
export interface VaultBackupPayload {
  id: string;
  displayName: string;
  email: string;
  membershipId: string | null;
  credential: { algo: 'bcrypt'; cost: number; hash: string; rotatedAt?: string };
  recovery: { algo: 'sha256'; salt: string; hash: string; rotatedAt?: string };
  /** Compact QR payload strings — CI renders the PNGs server-side (dataURLs would blow the dispatch size guard). */
  qrVaultText: string;
  qrHashText: string;
  createdAt: string;
}

/** Encrypted-DB backup for one user → private vault (event `vault_backup`). */
export async function dispatchVaultBackup(
  payload: VaultBackupPayload,
  options?: { keepalive?: boolean },
): Promise<DispatchResult> {
  const inner = { vaultBackup: payload };
  if (serializedLength(inner) > MAX_DISPATCH_PAYLOAD_CHARS) return 'failed';
  return dispatchToRepo(VAULT_REPO, 'vault_backup', inner);
}

/**
 * Vault verify request: ask the vault operator to confirm/re-issue the
 * encrypted DB for an account (event `vault_verify_request`). Contains the
 * raw email → dispatched to the private vault repo only.
 */
export async function dispatchVaultVerifyRequest(payload: {
  id?: string;
  email: string;
  reason: string;
  requestedAt: string;
}): Promise<DispatchResult> {
  const inner = { vaultVerifyRequest: payload };
  if (serializedLength(inner) > MAX_DISPATCH_PAYLOAD_CHARS) return 'failed';
  return dispatchToRepo(VAULT_REPO, 'vault_verify_request', inner);
}
