/**
 * FocusLinks Recovery Vault Card — FL-branded printable PNG backup for the
 * sign-in credential pair.
 *
 * Two artifacts are produced:
 *
 * 1. `buildVaultCardPng` — a 1000×620 "vault card" carrying the recovery QR
 *    (`FLVAULT1|<id>|<email>|<recoveryCode>`, error correction level H) with an
 *    FL monogram stamped over its centre, plus the human-readable column:
 *    display name, membership id, email, user id, the 12-hex *fingerprint* of
 *    the credential hash (never the hash itself) and the recovery code.
 *
 * 2. `buildHashQrPng` — a plain 320px QR (`FLHASH1|<id>|<sha256hex64>`). The
 *    third segment is sha256 of the credential hash: a one-way commitment that
 *    lets the sign-in screen match a scanned card to the stored credential
 *    without ever printing the raw bcrypt hash on paper.
 *
 * Security posture (mirrors `../auth/passwords`): the recovery code is shown
 * exactly once — when this card is generated — and the DB stores only
 * `{ algo:'sha256', salt, hash }`. Anyone with the card can recover access, so
 * the footer says to keep it private. All hashing reuses the WebCrypto
 * `sha256Hex` helper from `../auth/keys`.
 *
 * Browser-only: every canvas entry point throws a typed {@link VaultCardError}
 * when there is no DOM (Node, SSR) instead of leaking raw DOM exceptions.
 */

import QRCode from 'qrcode';
import { RECOVERY_CODE_PATTERN } from '../auth/passwords';
import { sha256Hex } from '../auth/keys';

/* --------------------------------- contracts ------------------------------- */

/** Version prefix of the recovery-card QR payload. */
export const VAULT_QR_PREFIX = 'FLVAULT1';
/** Version prefix of the credential-commitment (hash) QR payload. */
export const HASH_QR_PREFIX = 'FLHASH1';

const VAULT_QR_SEGMENT_COUNT = 4; // FLVAULT1 | id | email | code
const HASH_QR_SEGMENT_COUNT = 3; // FLHASH1  | id | sha256 hex

/** Card/doc id carried in both payloads: `doc-` + 8 lowercase hex chars. */
const VAULT_ID_PATTERN = /^doc-[0-9a-f]{8}$/;
/** Third FLHASH1 segment: full sha256 hex of the credential hash. */
const HASH_HEX_PATTERN = /^[0-9a-f]{64}$/;

/** Raw payload for `encodeVaultQr` — the code may be sloppy (see canonicalization). */
export interface VaultQrPayload {
  id: string;
  email: string;
  code: string;
}

/** Raw payload for `encodeHashQr` — the credential hash, e.g. `credential.hash`. */
export interface HashQrPayload {
  id: string;
  credentialHash: string;
}

/** Strict decode result of a `FLVAULT1` payload; `code` is canonical uppercase. */
export interface DecodedVaultQr {
  id: string;
  email: string;
  code: string;
}

/** Strict decode result of a `FLHASH1` payload; `hash` is lowercase hex64. */
export interface DecodedHashQr {
  id: string;
  hash: string;
}

/** Typed failure for every canvas / payload operation in this module. */
export type VaultCardErrorCode =
  | 'CANVAS_UNAVAILABLE'
  | 'QR_RENDER_FAILED'
  | 'INVALID_INPUT'
  | 'EXPORT_FAILED';

export class VaultCardError extends Error {
  readonly code: VaultCardErrorCode;

  constructor(code: VaultCardErrorCode, message: string) {
    super(message);
    this.name = 'VaultCardError';
    this.code = code;
    // Keep `instanceof` intact when the class is down-levelled.
    Object.setPrototypeOf(this, VaultCardError.prototype);
  }
}

/* --------------------------- recovery code handling ------------------------ */

/**
 * Canonical form gate: `FL` + 12 unambiguous chars (no 0/O/1/I). Tolerates
 * missing dashes and lowercase input, then re-dashes into groups of 4 and
 * confirms the result against the shared RECOVERY_CODE_PATTERN from
 * `../auth/passwords` so both sides can never drift apart.
 */
const CODE_COMPACT_PATTERN = /^FL[A-HJ-NP-Z2-9]{12}$/;

function canonicalRecoveryCode(raw: string): string | null {
  const compact = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!CODE_COMPACT_PATTERN.test(compact)) return null;
  const canonical = `FL-${compact.slice(2, 6)}-${compact.slice(6, 10)}-${compact.slice(10, 14)}`;
  return RECOVERY_CODE_PATTERN.test(canonical) ? canonical : null;
}

function requireVaultId(id: unknown, what: string): string {
  const trimmed = typeof id === 'string' ? id.trim() : '';
  if (!VAULT_ID_PATTERN.test(trimmed)) {
    throw new VaultCardError('INVALID_INPUT', `${what} must look like doc-xxxxxxxx (8 lowercase hex chars), got "${trimmed}".`);
  }
  return trimmed;
}

function errText(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/* ------------------------------ payload codecs ----------------------------- */

/**
 * Build the `FLVAULT1|<id>|<email>|<code>` QR text. Trims id/email, uppercases
 * and canonicalizes the code (dashes re-inserted). Throws {@link VaultCardError}
 * (`INVALID_INPUT`) for a malformed id, empty email or impossible code.
 */
export function encodeVaultQr(payload: VaultQrPayload): string {
  if (!payload || typeof payload !== 'object') {
    throw new VaultCardError('INVALID_INPUT', 'vault QR payload must be an object { id, email, code }');
  }
  const id = requireVaultId(payload.id, 'vault card id');
  const rawEmail = typeof payload.email === 'string' ? payload.email.trim() : '';
  if (!rawEmail) throw new VaultCardError('INVALID_INPUT', 'vault QR payload requires a non-empty email');
  // QR byte mode has no ECI segment; escape anything outside printable ASCII
  // (also removes `|`, keeping the payload at exactly 4 segments) — decode
  // reverses this with decodeURIComponent.
  const email = escapeEmailSegment(rawEmail);
  const code = canonicalRecoveryCode(typeof payload.code === 'string' ? payload.code : '');
  if (!code) {
    throw new VaultCardError('INVALID_INPUT', 'recovery code does not match the FL-XXXX-XXXX-XXXX format');
  }
  return `${VAULT_QR_PREFIX}|${id}|${email}|${code}`;
}

/**
 * Strictly parse a scanned `FLVAULT1` payload: exact case-sensitive prefix,
 * exactly 4 segments, id `doc-[0-9a-f]{8}`, non-empty email, and a code that
 * matches RECOVERY_CODE_PATTERN after tolerating missing dashes / lowercase.
 * Returns the canonical uppercase code, or null for anything else.
 */
export function decodeVaultQr(text: string): DecodedVaultQr | null {
  const trimmed = typeof text === 'string' ? text.trim() : '';
  if (!trimmed.startsWith(`${VAULT_QR_PREFIX}|`)) return null;
  const segments = trimmed.split('|');
  if (segments.length !== VAULT_QR_SEGMENT_COUNT) return null;
  const id = segments[1].trim();
  const email = unescapeEmailSegment(segments[2].trim());
  const code = canonicalRecoveryCode(segments[3]);
  if (!VAULT_ID_PATTERN.test(id) || !email || !code) return null;
  return { id, email, code };
}

/** Percent-escape anything outside printable ASCII so scanners stay byte-safe. */
function escapeEmailSegment(email: string): string {
  return email.replace(/[^ -~]/g, (ch) => encodeURIComponent(ch));
}

/** Reverse {@link escapeEmailSegment}; rejects internal whitespace artifacts. */
function unescapeEmailSegment(email: string): string {
  let out = email;
  try {
    out = /%[0-9A-Fa-f]{2}/.test(email) ? decodeURIComponent(email) : email;
  } catch {
    return '';
  }
  if (/\s/.test(out.slice(1).replace(/@/, ''))) return '';
  return out;
}

/**
 * Build the `FLHASH1|<id>|<sha256hex64>` QR text. The third segment is the
 * sha256 of `credentialHash` (async — hashing runs through WebCrypto), so the
 * raw bcrypt hash never appears in a QR. Throws {@link VaultCardError}
 * (`INVALID_INPUT`) for a malformed id or empty hash.
 */
export async function encodeHashQr(payload: HashQrPayload): Promise<string> {
  if (!payload || typeof payload !== 'object') {
    throw new VaultCardError('INVALID_INPUT', 'hash QR payload must be an object { id, credentialHash }');
  }
  const id = requireVaultId(payload.id, 'vault card id');
  const credentialHash = typeof payload.credentialHash === 'string' ? payload.credentialHash.trim() : '';
  if (!credentialHash) throw new VaultCardError('INVALID_INPUT', 'hash QR payload requires the credential hash');
  const commitment = await sha256Hex(credentialHash);
  return `${HASH_QR_PREFIX}|${id}|${commitment}`;
}

/**
 * Strictly parse a scanned `FLHASH1` payload: exact case-sensitive prefix,
 * exactly 3 segments, id `doc-[0-9a-f]{8}`, third segment 64 hex chars
 * (uppercased scans are lowercased). Returns null for anything else.
 */
export function decodeHashQr(text: string): DecodedHashQr | null {
  const trimmed = typeof text === 'string' ? text.trim() : '';
  if (!trimmed.startsWith(`${HASH_QR_PREFIX}|`)) return null;
  const segments = trimmed.split('|');
  if (segments.length !== HASH_QR_SEGMENT_COUNT) return null;
  const id = segments[1].trim();
  const hash = segments[2].trim().toLowerCase();
  if (!VAULT_ID_PATTERN.test(id) || !HASH_HEX_PATTERN.test(hash)) return null;
  return { id, hash };
}

/* ------------------------------- fingerprint ------------------------------- */

const FINGERPRINT_HEX_LENGTH = 12;

/** Insert a space every 4 chars: `abcd1234ef56` → `abcd 1234 ef56`. */
function groupHex(hex: string): string {
  return hex.replace(/(.{4})(?=.)/g, '$1 ');
}

/**
 * Human-comparable credential fingerprint: the first 12 hex chars of
 * sha256(credentialHash), grouped `XXXX XXXX XXXX`. This is a booking/
 * spot-check aid printed on the card — it is NOT the credential hash and
 * leaks nothing usable.
 */
export async function vaultFingerprint(credentialHash: string): Promise<string> {
  const commitment = await sha256Hex(typeof credentialHash === 'string' ? credentialHash : '');
  return groupHex(commitment.slice(0, FINGERPRINT_HEX_LENGTH));
}

/* --------------------------------- filenames ------------------------------- */

/** `focuslinks-recovery-card-<id>.png` */
export function vaultCardFileName(id: string): string {
  return `focuslinks-recovery-card-${requireVaultId(id, 'vault card id')}.png`;
}

/** `focuslinks-backup-qr-<id>.png` */
export function hashQrFileName(id: string): string {
  return `focuslinks-backup-qr-${requireVaultId(id, 'vault card id')}.png`;
}

/* ------------------------------- card builder ------------------------------ */

/** Everything printed on the vault card — shape mirrors the Settings/Onboarding call sites. */
export interface VaultCardInfo {
  id: string;
  displayName: string;
  email: string;
  membershipId: string;
  /** The stored credential record's hash; only its 12-hex sha256 fingerprint is ever rendered. */
  credential: { hash: string };
  /** Salt of the recovery record this code is (about to be) registered under. */
  recovery: { salt: string };
  /** Plaintext recovery code — printed once, on this card only. */
  code: string;
  /** Card generation timestamp; defaults to `new Date()`. */
  generatedAt?: Date;
}

const CARD_W = 1000;
const CARD_H = 620;
const CARD_RADIUS = 28;
const HEADER_H = 84;
const ACCENT_H = 8;

const MARGIN_X = 70;
const QR_SIZE = 360; // ~360px, ECC H
const QR_Y = 140;
const RIGHT_X = MARGIN_X + QR_SIZE + 50; // 480
const RIGHT_END = CARD_W - MARGIN_X; // 930
const RIGHT_MAX_W = RIGHT_END - RIGHT_X; // 450
const GRID2_X = RIGHT_X + 240; // membership | user id mini-grid
const GRID1_MAX_W = GRID2_X - RIGHT_X - 20;
const GRID2_MAX_W = RIGHT_END - GRID2_X;
const DIVIDER_Y = 520;

const INDIGO = '#4f46e5';
const EMERALD = '#10b981';
const INK = '#1e293b';
const SLATE = '#475569';
const MUTED = '#64748b';
const FAINT = '#94a3b8';
const HAIRLINE = '#e2e8f0';

const MONO_FONT = 'bold 28px ui-monospace, Menlo, Consolas, "Liberation Mono", monospace';
const MONO_ID_FONT = '15px ui-monospace, Menlo, Consolas, "Liberation Mono", monospace';
const MONO_TAG_FONT = '12px ui-monospace, Menlo, Consolas, "Liberation Mono", monospace';

/* FL monogram over the QR centre. The white patch starts at ~20% of the QR
 * width (72px, the quiet-zone-safe floor at ECC H) and grows just enough to
 * contain the pinned 64px glyphs; at worst ≈130×72px ≈ 7% of the symbol area,
 * far inside the 30% recovery budget of level H. */
const MONOGRAM_FONT = 'bold 64px system-ui';
const MONOGRAM_LETTER_SPACING = 3;
const MONOGRAM_DOT_DIAMETER = 12;
const MONOGRAM_DOT_GAP = 8;
const MONOGRAM_MIN_SIDE = 72;
const MONOGRAM_PAD_X = 14;
const MONOGRAM_PAD_Y = 12;

const HEADER_TITLE = 'FocusLinks · Recovery Card';
const FOOTER_NOTICE =
  'Keep private. Scan on the sign-in screen to recover access. FocusLinks cannot read this card for you.';

function traceRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  tl: number,
  tr: number,
  br: number,
  bl: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + tl, y);
  ctx.lineTo(x + w - tr, y);
  ctx.arcTo(x + w, y, x + w, y + tr, tr);
  ctx.lineTo(x + w, y + h - br);
  ctx.arcTo(x + w, y + h, x + w - br, y + h, br);
  ctx.lineTo(x + bl, y + h);
  ctx.arcTo(x, y + h, x, y + h - bl, bl);
  ctx.lineTo(x, y + tl);
  ctx.arcTo(x, y, x + tl, y, tl);
  ctx.closePath();
}

/** Draw one character at a time to fake letter-spacing; returns the end x. */
function drawSpacedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  spacing: number,
): number {
  let cursor = x;
  for (const ch of text) {
    ctx.fillText(ch, cursor, y);
    cursor += ctx.measureText(ch).width + spacing;
  }
  return cursor - spacing;
}

function drawLabel(ctx: CanvasRenderingContext2D, text: string, x: number, y: number): void {
  ctx.font = 'bold 11px system-ui';
  ctx.fillStyle = FAINT;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  drawSpacedText(ctx, text.toUpperCase(), x, y, 1.6);
}

function fitTruncated(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let out = text;
  while (out.length > 1 && ctx.measureText(`${out}…`).width > maxWidth) {
    out = out.slice(0, -1);
  }
  return `${out.trimEnd()}…`;
}

/** White patch + "FL" + emerald dot, centred on the QR's module area. */
function drawMonogram(ctx: CanvasRenderingContext2D, cx: number, cy: number): void {
  ctx.font = MONOGRAM_FONT;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const fMetrics = ctx.measureText('F');
  const lMetrics = ctx.measureText('L');
  const capH = fMetrics.actualBoundingBoxAscent || 46;
  const glyphRun =
    fMetrics.width + MONOGRAM_LETTER_SPACING + lMetrics.width + MONOGRAM_DOT_GAP + MONOGRAM_DOT_DIAMETER;
  const boxW = Math.max(MONOGRAM_MIN_SIDE, Math.ceil(glyphRun + MONOGRAM_PAD_X * 2));
  const boxH = Math.max(MONOGRAM_MIN_SIDE, Math.ceil(capH + MONOGRAM_PAD_Y * 2));

  ctx.fillStyle = '#ffffff';
  const radius = Math.min(20, boxH / 4);
  traceRoundedRect(ctx, cx - boxW / 2, cy - boxH / 2, boxW, boxH, radius, radius, radius, radius);
  ctx.fill();

  const baselineY = cy + capH / 2;
  const startX = cx - glyphRun / 2;
  ctx.fillStyle = INDIGO;
  ctx.fillText('F', startX, baselineY);
  ctx.fillText('L', startX + fMetrics.width + MONOGRAM_LETTER_SPACING, baselineY);

  ctx.fillStyle = EMERALD;
  const dotX = startX + fMetrics.width + MONOGRAM_LETTER_SPACING + lMetrics.width + MONOGRAM_DOT_GAP;
  ctx.beginPath();
  ctx.arc(dotX + MONOGRAM_DOT_DIAMETER / 2, baselineY - MONOGRAM_DOT_DIAMETER / 2 - 1, MONOGRAM_DOT_DIAMETER / 2, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * Render the full 1000×620 vault card as a PNG data URL. Browser-only
 * (throws `VaultCardError` with code `CANVAS_UNAVAILABLE` without a DOM).
 */
export async function buildVaultCardPng(info: VaultCardInfo): Promise<string> {
  if (!info || typeof info !== 'object') {
    throw new VaultCardError('INVALID_INPUT', 'vault card info must be an object');
  }
  const id = requireVaultId(info.id, 'vault card id');
  const displayName = typeof info.displayName === 'string' ? info.displayName.trim() : '';
  const membershipId = typeof info.membershipId === 'string' ? info.membershipId.trim() : '';
  const email = typeof info.email === 'string' ? info.email.trim() : '';
  if (!email) throw new VaultCardError('INVALID_INPUT', 'vault card info requires a non-empty email');
  const code = canonicalRecoveryCode(typeof info.code === 'string' ? info.code : '');
  if (!code) {
    throw new VaultCardError('INVALID_INPUT', 'recovery code does not match the FL-XXXX-XXXX-XXXX format');
  }
  const credentialHash = typeof info.credential?.hash === 'string' ? info.credential.hash.trim() : '';
  if (!credentialHash) throw new VaultCardError('INVALID_INPUT', 'vault card info requires credential.hash');
  const salt = typeof info.recovery?.salt === 'string' ? info.recovery.salt.trim() : '';
  if (!/^[0-9a-f]{12}$/.test(salt)) {
    throw new VaultCardError('INVALID_INPUT', 'vault card info requires recovery.salt (12 lowercase hex chars)');
  }
  const generatedAt = info.generatedAt ?? new Date();
  if (!(generatedAt instanceof Date) || Number.isNaN(generatedAt.getTime())) {
    throw new VaultCardError('INVALID_INPUT', 'generatedAt must be a valid Date');
  }

  const fingerprint = await vaultFingerprint(credentialHash);
  const payload = encodeVaultQr({ id, email, code });

  // Pure validation done — only now does this become a browser-only routine.
  if (typeof document === 'undefined') {
    throw new VaultCardError('CANVAS_UNAVAILABLE', 'buildVaultCardPng needs a browser DOM (canvas); no document is available.');
  }

  const canvas = document.createElement('canvas');
  canvas.width = CARD_W;
  canvas.height = CARD_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new VaultCardError('CANVAS_UNAVAILABLE', 'canvas 2d context is unavailable in this browser.');

  // 1. QR on an offscreen canvas (the `qrcode` renderer owns the element), then
  //    blitted 1:1 and centred inside the 360px slot — no resampling, so the
  //    modules stay crisp for print.
  const qrCanvas = document.createElement('canvas');
  try {
    await QRCode.toCanvas(qrCanvas, payload, {
      errorCorrectionLevel: 'H',
      margin: 2,
      width: QR_SIZE,
      color: { dark: INDIGO, light: '#ffffffff' },
    });
  } catch (err) {
    throw new VaultCardError('QR_RENDER_FAILED', `could not render the vault QR: ${errText(err)}`);
  }

  // 2. White card with rounded corners (transparent outside).
  ctx.clearRect(0, 0, CARD_W, CARD_H);
  ctx.fillStyle = '#ffffff';
  traceRoundedRect(ctx, 0, 0, CARD_W, CARD_H, CARD_RADIUS, CARD_RADIUS, CARD_RADIUS, CARD_RADIUS);
  ctx.fill();

  // 3. Brand header: indigo band + emerald accent bar.
  ctx.fillStyle = INDIGO;
  traceRoundedRect(ctx, 0, 0, CARD_W, HEADER_H, CARD_RADIUS, CARD_RADIUS, 0, 0);
  ctx.fill();
  ctx.fillStyle = EMERALD;
  ctx.fillRect(0, HEADER_H, CARD_W, ACCENT_H);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px system-ui';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(HEADER_TITLE, MARGIN_X, HEADER_H / 2 + 2);

  // 4. QR (left column) + FL monogram over its centre.
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(qrCanvas, MARGIN_X + (QR_SIZE - qrCanvas.width) / 2, QR_Y + (QR_SIZE - qrCanvas.height) / 2);
  ctx.imageSmoothingEnabled = true;
  drawMonogram(ctx, MARGIN_X + QR_SIZE / 2, QR_Y + QR_SIZE / 2);

  // 5. Right column: identity block, fingerprint, recovery code.
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  if (displayName) {
    ctx.fillStyle = INK;
    ctx.font = 'bold 30px system-ui';
    ctx.fillText(fitTruncated(ctx, displayName, RIGHT_MAX_W), RIGHT_X, 178);
  }
  ctx.fillStyle = SLATE;
  ctx.font = '18px system-ui';
  ctx.fillText(fitTruncated(ctx, email, RIGHT_MAX_W), RIGHT_X, 212);

  const issuedLabel = generatedAt.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
  drawLabel(ctx, 'Membership', RIGHT_X, 258);
  drawLabel(ctx, 'Issued', GRID2_X, 258);
  if (membershipId) {
    ctx.fillStyle = INK;
    ctx.font = '16px system-ui';
    ctx.fillText(fitTruncated(ctx, membershipId, GRID1_MAX_W), RIGHT_X, 288);
  }
  ctx.fillStyle = INK;
  ctx.font = MONO_ID_FONT;
  ctx.fillText(issuedLabel, GRID2_X, 288);

  drawLabel(ctx, 'Sign-in fingerprint', RIGHT_X, 336);
  ctx.fillStyle = INDIGO;
  ctx.font = MONO_FONT;
  ctx.fillText(fingerprint, RIGHT_X, 372);

  drawLabel(ctx, 'Recovery code', RIGHT_X, 420);
  ctx.fillStyle = INK;
  ctx.font = MONO_FONT;
  ctx.fillText(code, RIGHT_X, 456);

  // 6. Footer: divider, generated date + version tag, keep-private notice.
  ctx.strokeStyle = HAIRLINE;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(MARGIN_X, DIVIDER_Y);
  ctx.lineTo(RIGHT_END, DIVIDER_Y);
  ctx.stroke();

  ctx.fillStyle = FAINT;
  ctx.font = '13px system-ui';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(`Issued ${generatedAt.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })}`, MARGIN_X, 552);
  ctx.font = MONO_TAG_FONT;
  ctx.textAlign = 'right';
  ctx.fillText('FL', RIGHT_END, 552);
  ctx.textAlign = 'left';
  ctx.fillStyle = MUTED;
  ctx.font = '13px system-ui';
  ctx.fillText(FOOTER_NOTICE, MARGIN_X, 582);

  // 7. Export.
  try {
    return canvas.toDataURL('image/png');
  } catch (err) {
    throw new VaultCardError('EXPORT_FAILED', `could not export the vault card PNG: ${errText(err)}`);
  }
}

const HASH_QR_SIZE = 320; // plain QR, ECC M, no monogram

/**
 * Render the plain `FLHASH1` commitment QR (ECC M, no monogram) as a PNG data
 * URL at a fixed ${HASH_QR_SIZE}×${HASH_QR_SIZE}px (the `qrcode` canvas renderer
 * nearest-samples modules at a fractional scale — crisp and scanner-safe).
 * Browser-only — throws `VaultCardError` without a DOM.
 */
export async function buildHashQrPng(id: string, credentialHash: string): Promise<string> {
  // Payload validation + hashing first (works everywhere); DOM afterwards.
  const payload = await encodeHashQr({ id, credentialHash });
  if (typeof document === 'undefined') {
    throw new VaultCardError('CANVAS_UNAVAILABLE', 'buildHashQrPng needs a browser DOM (canvas); no document is available.');
  }
  const canvas = document.createElement('canvas');
  try {
    await QRCode.toCanvas(canvas, payload, {
      errorCorrectionLevel: 'M',
      margin: 2,
      width: HASH_QR_SIZE,
      color: { dark: INDIGO, light: '#ffffffff' },
    });
  } catch (err) {
    throw new VaultCardError('QR_RENDER_FAILED', `could not render the hash QR: ${errText(err)}`);
  }
  try {
    return canvas.toDataURL('image/png');
  } catch (err) {
    throw new VaultCardError('EXPORT_FAILED', `could not export the hash QR PNG: ${errText(err)}`);
  }
}

/* -------------------------------- downloading ------------------------------ */

function dataUrlToBlob(dataUrl: string): Blob | null {
  try {
    const commaIndex = dataUrl.indexOf(',');
    if (!dataUrl.startsWith('data:') || commaIndex < 0) return null;
    const meta = dataUrl.slice(5, commaIndex); // e.g. "image/png;base64"
    const mime = meta.split(';')[0] || 'image/png';
    const binary = atob(dataUrl.slice(commaIndex + 1));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return new Blob([bytes], { type: mime });
  } catch {
    return null;
  }
}

/**
 * Trigger a browser download of a data URL under `filename` (use
 * {@link vaultCardFileName} / {@link hashQrFileName}). Converts to a Blob URL,
 * clicks a detached anchor with `download`, then revokes the object URL after
 * a generous window (Safari/Firefox abort downloads revoked on the next tick).
 * Returns true when the click was dispatched; callers gate any
 * "card downloaded" state on that instead of assuming success.
 */
export function downloadDataUrl(dataUrl: string, filename: string): boolean {
  if (
    typeof document === 'undefined' ||
    typeof atob !== 'function' ||
    typeof Blob === 'undefined' ||
    typeof URL === 'undefined' ||
    typeof URL.createObjectURL !== 'function'
  ) {
    return false;
  }
  try {
    const blob = dataUrlToBlob(dataUrl);
    if (!blob) return false;
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.rel = 'noopener';
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    // Revoke long after the browser has taken ownership of the download.
    window.setTimeout(() => URL.revokeObjectURL(url), 10000);
    return true;
  } catch {
    // Deliberately silent: a failed download must never break the caller.
    return false;
  }
}
