/**
 * Anti-tempmail gate — client-side pre-check for registrations.
 *
 * The canonical blocklist lives in the FocusLinks-DBv2 repo
 * (`taxonomy/disposable-email-domains.json`); this directory bundles a synced
 * copy (see scripts/sync-db-to-app.sh). The same rules run again as a hard
 * gate inside the DB's `tools/ingest-registration.js`, so even a tampered
 * client cannot land a disposable-provider account in the database.
 *
 * Matching: exact domain (subdomain-tolerant — foo.mailinator.com matches
 * mailinator.com) plus service-name patterns against the full domain.
 */

import blocklist from './disposable-domains.json';

const EMAIL_RE = /^[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)+$/;

const EXACT_DOMAINS = new Set(
  blocklist.domains.map((d) => d.toLowerCase()),
);

const PATTERNS: RegExp[] = blocklist.patterns.map((p) => new RegExp(p, 'i'));

/** RFC-lite shape check (same tolerance level the DB ingest applies). */
export function isValidEmail(email: string): boolean {
  const value = email.trim();
  return value.length <= 254 && EMAIL_RE.test(value);
}

/** Lowercased domain of an email, or null when the address is malformed. */
export function emailDomain(email: string): string | null {
  const at = email.trim().toLowerCase().lastIndexOf('@');
  if (at < 0) return null;
  return email.slice(at + 1) || null;
}

/** True when `domain` is a known disposable provider (or a subdomain of one). */
export function isDisposableDomain(domain: string): boolean {
  const value = domain.trim().toLowerCase().replace(/\.$/, '');
  if (!value) return false;
  if (EXACT_DOMAINS.has(value)) return true;
  const labels = value.split('.');
  for (let i = 1; i < labels.length; i++) {
    if (EXACT_DOMAINS.has(labels.slice(i).join('.'))) return true;
  }
  return PATTERNS.some((re) => re.test(value));
}

/** Convenience check used by the signup flow: false on malformed input. */
export function isDisposableEmail(email: string): boolean {
  const domain = emailDomain(email);
  return domain !== null && isDisposableDomain(domain);
}
