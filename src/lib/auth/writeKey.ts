/**
 * Device write key — the client half of FocusLinks' trusted-write path.
 *
 * The dispatch trigger token ships inside the public client bundle (the app's
 * documented "public-DB loophole"), so ANYONE can pull the ingest workflows'
 * trigger. Identity-bearing events therefore carry an ECDSA P-256 / SHA-256
 * signature made by the account's DEVICE KEY:
 *
 *   - The private half never leaves the device (localStorage, generated here).
 *   - The public half is registered server-side at signup, on password reset
 *     (ride-along in the reset envelope), or via writekey_enroll — a
 *     recovery-proof-gated dispatch used to activate a NEW device.
 *   - The ingest tools verify every identity-bearing write against the stored
 *     public key (tools/lib/dbkit.js requireWriteSig), so a stolen trigger
 *     token can no longer forge content under a protected identity.
 *
 * `canonicalize` MUST stay byte-identical to the server copy in dbkit.js —
 * it is the contract the signature is computed over.
 */

export interface WritePubKeyJwk {
  kty: 'EC';
  crv: 'P-256';
  x: string;
  y: string;
}

export interface SigBlock {
  alg: 'ECDSA-P256-SHA256';
  by: string;
  sig: string;
}

const KEY_STORAGE = 'focuslinks-writekey-v1';
const SIG_ALG = { name: 'ECDSA' as const, hash: 'SHA-256' as const };

interface StoredDeviceKey {
  pub: WritePubKeyJwk;
  priv: JsonWebKey;
}

/** Deterministic JSON canonicalization — byte-identical to dbkit.js. */
export function canonicalize(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) return `[${(value as unknown[]).map((v) => canonicalize(v)).join(',')}]`;
  const keys = Object.keys(value as Record<string, unknown>).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalize((value as Record<string, unknown>)[k])}`).join(',')}}`;
}

function readStored(): StoredDeviceKey | null {
  try {
    const raw = localStorage.getItem(KEY_STORAGE);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredDeviceKey;
    if (parsed?.pub?.kty === 'EC' && parsed.pub.crv === 'P-256' && parsed.priv?.d) return parsed;
    return null;
  } catch {
    return null;
  }
}

function store(key: StoredDeviceKey): void {
  localStorage.setItem(KEY_STORAGE, JSON.stringify(key));
}

/** The device's public write key, or null when this device has none yet. */
export function devicePubKey(): WritePubKeyJwk | null {
  return readStored()?.pub ?? null;
}

/** Generate (once) and cache this device's ECDSA P-256 write keypair. */
export async function ensureDeviceKey(): Promise<WritePubKeyJwk> {
  const existing = readStored();
  if (existing) return existing.pub;
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const priv = await crypto.subtle.exportKey('jwk', pair.privateKey);
  const pub = await crypto.subtle.exportKey('jwk', pair.publicKey);
  const stored: StoredDeviceKey = { pub: { kty: 'EC', crv: 'P-256', x: pub.x ?? '', y: pub.y ?? '' }, priv };
  store(stored);
  return stored.pub;
}

/**
 * Does this device hold the key the account's record expects?
 * `recordKey` is the writePubKey stored on the user record (null → legacy
 * account, nothing required). A mismatch means a NEWER activation happened
 * elsewhere and this device must re-activate with the recovery code.
 */
export function needsActivation(recordKey?: WritePubKeyJwk | null): boolean {
  if (!recordKey) return false; // legacy account — unsigned writes accepted
  const local = readStored();
  return !local || local.pub.x !== recordKey.x || local.pub.y !== recordKey.y;
}

/** Sign the envelope's canonical bytes; returns the full envelope with `sig`. */
export async function signEvent<T extends Record<string, unknown>>(
  envelope: T,
  userId: string,
): Promise<T & { sig: SigBlock }> {
  const stored = readStored();
  if (!stored) throw new Error('device write key missing — activate this device first');
  // JSON round-trip drops `undefined` values so the canonical bytes match the
  // server's parse of the same payload.
  const normalized = JSON.parse(JSON.stringify(envelope)) as Record<string, unknown>;
  const { sig: _omit, ...unsigned } = normalized;
  const data = new TextEncoder().encode(canonicalize(unsigned));
  const key = await crypto.subtle.importKey('jwk', stored.priv, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const raw = await crypto.subtle.sign(SIG_ALG, key, data);
  // ArrayBuffer → base64 (standard alphabet, padded — node reads it back).
  let binary = '';
  const bytes = new Uint8Array(raw);
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
  return { ...envelope, sig: { alg: 'ECDSA-P256-SHA256', by: userId, sig: btoa(binary) } };
}

/**
 * Fetch the writePubKey currently registered for an account (public record,
 * fresh raw fetch — activation state can change from another device).
 */
export async function fetchRecordWritePubKey(id: string): Promise<WritePubKeyJwk | null> {
  const { DB_RAW_BASE } = await import('../db/config');
  const index = await fetch(`${DB_RAW_BASE}users/index.json`, { cache: 'no-store' }).then((r) => r.json());
  const entry = Object.values(index as Record<string, { id: string; file: string }>).find((e) => e?.id === id);
  if (!entry) throw new Error(`account ${id} is not a registered user`);
  const record = await fetch(`${DB_RAW_BASE}users/${entry.file}`, { cache: 'no-store' }).then((r) => r.json());
  const k = record?.writePubKey;
  if (!k) return null;
  return { kty: 'EC', crv: 'P-256', x: String(k.x ?? ''), y: String(k.y ?? '') };
}

/**
 * Activate THIS device for an account: verify the recovery code against the
 * record's stored digest, then dispatch `writekey_enroll` with the device's
 * public half. The recovery code is NOT consumed (no rotation) — activation
 * is idempotent per key. Returns null on success, else a user-facing error.
 */
/** Structural type for writeBridge.dispatchWriteKeyEnroll (avoids an import cycle). */
export type EnrollDispatcher = (
  payload: { proof: string; writePubKey: WritePubKeyJwk },
) => Promise<'dispatched' | 'unconfigured' | 'failed'>;

export async function activateDevice(
  id: string,
  recoveryCode: string,
  dispatchEnroll: EnrollDispatcher,
): Promise<string | null> {
  const { DB_RAW_BASE } = await import('../db/config');
  const code = recoveryCode.trim().toUpperCase();
  if (!/^FL-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(code)) {
    return 'That does not look like a recovery code (format FL-XXXX-XXXX-XXXX).';
  }
  const index = await fetch(`${DB_RAW_BASE}users/index.json`, { cache: 'no-store' }).then((r) => r.json());
  const entry = Object.values(index as Record<string, { id: string; file: string }>).find((e) => e?.id === id);
  if (!entry) return 'This account is not registered yet.';
  const user = await fetch(`${DB_RAW_BASE}users/${entry.file}`, { cache: 'no-store' }).then((r) => r.json());
  if (!user?.recovery?.salt || !user?.recovery?.hash) {
    return 'This account has no recovery code on file yet — set one from Settings first.';
  }
  const { recoveryProof } = await import('./passwords');
  const proof = await recoveryProof(code, String(user.recovery.salt));
  if (!proof || proof !== String(user.recovery.hash).toLowerCase()) {
    return 'That recovery code does not match this account.';
  }
  const pub = await ensureDeviceKey();
  const result = await dispatchEnroll({ proof, writePubKey: pub });
  if (result !== 'dispatched') {
    return 'The activation request could not be submitted. Check your connection and try again.';
  }
  return null;
}
