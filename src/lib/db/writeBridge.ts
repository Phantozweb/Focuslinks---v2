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
  createdAt: string;
}

export type DispatchResult = 'dispatched' | 'unconfigured' | 'failed';

export function dbWriteConfigured(): boolean {
  return typeof WRITE_TOKEN === 'string' && WRITE_TOKEN.length > 0;
}

/** Trigger the DB ingest workflow. Never throws — callers get a result. */
export async function dispatchRegistration(payload: RegistrationDispatch): Promise<DispatchResult> {
  if (!dbWriteConfigured()) return 'unconfigured';
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 10_000);
  try {
    const response = await fetch(`https://api.github.com/repos/${DB_REPO}/dispatches`, {
      method: 'POST',
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${WRITE_TOKEN}`,
        'Content-Type': 'application/json',
        'X-GitHub-Api-Version': '2022-11-28',
      },
      body: JSON.stringify({
        event_type: 'registration',
        client_payload: { v: 1, source: 'focuslinks-web', registration: payload },
      }),
      signal: controller.signal,
    });
    // 204 = dispatch accepted. Anything else (bad token, rate limit, repo
    // moved) falls back to the exportable registration flow.
    return response.status === 204 ? 'dispatched' : 'failed';
  } catch {
    return 'failed';
  } finally {
    window.clearTimeout(timeout);
  }
}
