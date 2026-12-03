/**
 * Cryptographic key derivation helpers for FocusLinks auth.
 *
 * The database stores ONLY sha256(lowercased email) — never raw emails.
 * Login lookups hash the email client-side before touching the DB.
 *
 * Primary implementation: WebCrypto (`crypto.subtle.digest('SHA-256', …)`).
 * A compact pure-JS fallback covers non-secure contexts (e.g. plain-HTTP LAN
 * previews) where `crypto.subtle` is unavailable; both are verified against
 * standard test vectors.
 */

const HEX_PADDING = '0123456789abcdef';

/** Pure-JS SHA-256 (UTF-8 input → lowercase hex). Non-secure-context fallback only. */
function sha256SyncFallback(text: string): string {
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);

  const message = Array.from(new TextEncoder().encode(text));
  const H = [
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ];

  const messageLength = message.length;
  const bitLengthHi = Math.floor(messageLength / 0x20000000);
  const bitLengthLo = (messageLength << 3) >>> 0;

  message.push(0x80);
  while (message.length % 64 !== 56) message.push(0);
  message.push(
    (bitLengthHi >>> 24) & 0xff, (bitLengthHi >>> 16) & 0xff, (bitLengthHi >>> 8) & 0xff, bitLengthHi & 0xff,
    (bitLengthLo >>> 24) & 0xff, (bitLengthLo >>> 16) & 0xff, (bitLengthLo >>> 8) & 0xff, bitLengthLo & 0xff,
  );

  const w = new Uint32Array(64);
  const rotr = (x: number, n: number) => ((x >>> n) | (x << (32 - n))) >>> 0;

  for (let offset = 0; offset < message.length; offset += 64) {
    for (let i = 0; i < 16; i++) {
      const j = offset + i * 4;
      w[i] = ((message[j] << 24) | (message[j + 1] << 16) | (message[j + 2] << 8) | message[j + 3]) >>> 0;
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e;
      e = (d + temp1) >>> 0;
      d = c; c = b; b = a;
      a = (temp1 + temp2) >>> 0;
    }

    H[0] = (H[0] + a) >>> 0;
    H[1] = (H[1] + b) >>> 0;
    H[2] = (H[2] + c) >>> 0;
    H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0;
    H[5] = (H[5] + f) >>> 0;
    H[6] = (H[6] + g) >>> 0;
    H[7] = (H[7] + h) >>> 0;
  }

  let hex = '';
  for (const word of H) {
    for (let shift = 28; shift >= 0; shift -= 4) {
      hex += HEX_PADDING[(word >>> shift) & 0xf];
    }
  }
  return hex;
}

function subtleAvailable(): boolean {
  try {
    return typeof crypto !== 'undefined' && !!crypto.subtle && typeof crypto.subtle.digest === 'function';
  } catch {
    return false;
  }
}

/** sha256 of the UTF-8 text, as lowercase hex. */
export async function sha256Hex(text: string): Promise<string> {
  if (subtleAvailable()) {
    const data = new TextEncoder().encode(text);
    const digest = await crypto.subtle.digest('SHA-256', data);
    const bytes = new Uint8Array(digest);
    let hex = '';
    for (const byte of bytes) {
      hex += HEX_PADDING[(byte >>> 4) & 0xf] + HEX_PADDING[byte & 0xf];
    }
    return hex;
  }
  return sha256SyncFallback(text);
}

/**
 * The DB lookup key for an email: sha256 of the trimmed, lowercased email.
 * Raw emails never leave the form field — only this hash is used for lookups.
 */
export function emailSha(email: string): Promise<string> {
  return sha256Hex(email.trim().toLowerCase());
}
