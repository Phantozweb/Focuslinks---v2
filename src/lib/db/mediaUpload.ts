/**
 * FocusLinks image DB client — chunked uploads over the repository_dispatch
 * write bridge.
 *
 * The dispatch API caps client_payload at ~64KB, so an image travels as N
 * base64 CHUNKS (one dispatch each, sent strictly in order — the ingest
 * workflow's concurrency group serializes runs, so parts accumulate safely
 * across commits). The final file is content-addressed (sha1), which both
 * dedupes uploads and guarantees every avatar/banner version gets a NEW
 * filename — CDN caches can never serve a stale image.
 *
 * The final raw.githubusercontent URL is computed HERE (sha1 is client-side),
 * so callers can reference the image in the same action that uploads it:
 *   https://raw.githubusercontent.com/Phantozweb/FocusLinks-DBv2/refs/heads/main/media/u-<sha8>/….<ext>
 *
 * The account must be device-activated (see src/lib/auth/writeKey.ts) — every
 * chunk is signed with the device write key, exactly like any other
 * identity-bearing write.
 */

import { DB_RAW_BASE } from './config';
import { dispatchMediaChunk } from './writeBridge';

export type MediaKind = 'avatar' | 'post' | 'banner';
export type UploadMime = 'image/jpeg' | 'image/png' | 'image/webp';

/** base64 chars per chunk — far under the ~64KB dispatch cap with envelope overhead. */
const CHUNK_B64_CHARS = 42_000;
/** Longest edges after client-side downscale. */
const MAX_EDGE: Record<MediaKind, number> = { avatar: 320, banner: 1200, post: 1440 };
const JPEG_QUALITY = 0.82;
const MAX_FILE_BYTES = 1_200_000;

const EXT: Record<UploadMime, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

async function sha1Hex(buf: ArrayBuffer): Promise<string> {
  const d = await crypto.subtle.digest('SHA-1', buf);
  return Array.from(new Uint8Array(d)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function sha256HexStr(text: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(d)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    binary += String.fromCharCode(...bytes.subarray(i, i + step));
  }
  return btoa(binary);
}

/** Decode any image source, downscale to the kind's long edge, re-encode. */
async function normalizeToBytes(
  source: Blob,
  kind: MediaKind,
): Promise<{ bytes: Uint8Array; mime: UploadMime }> {
  const bitmap = await createImageBitmap(source);
  const maxEdge = MAX_EDGE[kind];
  const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This browser could not process the image.');
  ctx.fillStyle = '#ffffff'; // flatten transparency before JPEG encoding
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY));
  if (!blob) throw new Error('This browser could not encode the image.');
  const bytes = new Uint8Array(await blob.arrayBuffer());
  if (bytes.length > MAX_FILE_BYTES) throw new Error('The image is too large even after compression — try a smaller one.');
  return { bytes, mime: 'image/jpeg' };
}

export interface UploadProgress {
  part: number;
  total: number;
}

/**
 * Upload image bytes to the image DB and return the committed CDN URL.
 * Chunks are dispatched strictly sequentially (order matters for assembly).
 */
export async function uploadImageBytes(
  bytes: Uint8Array,
  mime: UploadMime,
  kind: MediaKind,
  userId: string,
  onProgress?: (p: UploadProgress) => void,
): Promise<string> {
  const sha1 = await sha1Hex(bytes.buffer as ArrayBuffer);
  const b64 = bytesToBase64(bytes);
  const total = Math.max(1, Math.ceil(b64.length / CHUNK_B64_CHARS));
  const uploadId = `mu-${Array.from(crypto.getRandomValues(new Uint8Array(6))).map((b) => b.toString(16).padStart(2, '0')).join('')}`;
  const userSha8 = (await sha256HexStr(userId)).slice(0, 8);
  const stem = kind === 'avatar' ? `avatar-${sha1.slice(0, 10)}` : sha1.slice(0, 12);
  const finalRel = `media/u-${userSha8}/${stem}.${EXT[mime]}`;

  for (let i = 0; i < total; i += 1) {
    onProgress?.({ part: i + 1, total });
    const result = await dispatchMediaChunk({
      id: userId,
      kind,
      part: { uploadId, index: i, total, dataB64: b64.slice(i * CHUNK_B64_CHARS, (i + 1) * CHUNK_B64_CHARS) },
      meta: { mime, bytes: bytes.length, sha1 },
    }, userId);
    if (result !== 'dispatched') {
      throw new Error(result === 'unconfigured'
        ? 'The sync channel is not available in this session — the image could not be uploaded.'
        : `Chunk ${i + 1}/${total} could not be uploaded. Check your connection and try again.`);
    }
  }
  return `${DB_RAW_BASE}${finalRel}`;
}

/** Pick → normalize → upload. Accepts any File/Blob the browser can decode. */
export async function uploadImageFile(
  file: File | Blob,
  kind: MediaKind,
  userId: string,
  onProgress?: (p: UploadProgress) => void,
): Promise<string> {
  const { bytes, mime } = await normalizeToBytes(file, kind);
  return uploadImageBytes(bytes, mime, kind, userId, onProgress);
}

/** Same pipeline for an image already held as a data: URL (composer drafts). */
export async function uploadDataUrl(
  dataUrl: string,
  kind: MediaKind,
  userId: string,
  onProgress?: (p: UploadProgress) => void,
): Promise<string> {
  const blob = await (await fetch(dataUrl)).blob();
  const { bytes, mime } = await normalizeToBytes(blob, kind);
  return uploadImageBytes(bytes, mime, kind, userId, onProgress);
}
