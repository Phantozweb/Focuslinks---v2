/**
 * Pending registrations (`focuslinks-pending-registrations-v1`).
 *
 * A signup creates a LOCAL pending record (session works immediately,
 * `pending: true`) and lands in the FocusLinks-DBv2 `users/` collection via
 * one of two paths:
 *
 *   1. Write bridge (default when VITE_DB_WRITE_TOKEN is configured):
 *      src/lib/db/writeBridge.ts POSTs a privacy-preserving envelope (domain
 *      + sha256 key + bcrypt hash — never the raw email or password) to the
 *      DB repo's `repository_dispatch` API; the "Ingest registration"
 *      Action validates and commits it.
 *   2. Manual fallback: export the JSON envelope and merge it with the DB
 *      repo's `tools/merge-registration.js`.
 *
 * Envelope shape: `{ "registration": { id, email, password, displayName, … } }`
 * — kept compatible with tools/merge-registration.js (which re-hashes the
 * password server-side). The dispatch envelope strips `email`/`password`.
 */

import type { UserCredential } from '../db/client';

export interface PendingRegistrationRecord {
  /** Profile id — must not collide with directory member ids. */
  id: string;
  /** Raw email — required by tools/merge-registration.js (stored locally only). */
  email: string;
  /** Plain password — the merge tool re-hashes; never leaves the device unencrypted. */
  password: string;
  displayName: string;
  roleId: string | null;
  membershipId: string | null;
  avatar: string | null;
  /** sha256 of the lowercased email (matches the DB index key). */
  emailSha: string;
  /** DB-shaped bcrypt credential, pre-computed client-side at cost 12. */
  credential: UserCredential;
  createdAt: string;
}

const PENDING_KEY = 'focuslinks-pending-registrations-v1';
const MAX_PENDING = 25;

export function listPendingRegistrations(): PendingRegistrationRecord[] {
  try {
    const raw = localStorage.getItem(PENDING_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as PendingRegistrationRecord[];
    return Array.isArray(parsed) ? parsed.filter((r) => r && typeof r.id === 'string') : [];
  } catch {
    return [];
  }
}

export function addPendingRegistration(record: PendingRegistrationRecord): void {
  try {
    const list = listPendingRegistrations();
    list.unshift(record);
    localStorage.setItem(PENDING_KEY, JSON.stringify(list.slice(0, MAX_PENDING)));
  } catch {
    /* best effort — the in-memory copy + export still work */
  }
}

export function findPendingRegistrationByEmailSha(emailSha: string): PendingRegistrationRecord | null {
  return listPendingRegistrations().find((r) => r.emailSha === emailSha) ?? null;
}

/**
 * Download the registration as the exact envelope the DB repo's
 * `tools/merge-registration.js` consumes.
 */
export function exportPendingRegistration(record: PendingRegistrationRecord): void {
  try {
    const payload = { registration: record };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `focuslinks-registration-${record.id}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 2000);
  } catch {
    /* download blocked — the record remains available via listPendingRegistrations() */
  }
}
