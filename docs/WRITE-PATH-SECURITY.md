# Write-path security — the exposed trigger token and how it is contained

FocusLinks' write bridge ships its `repository_dispatch` trigger token inside
the public client bundle (GitHub Pages cannot keep a secret, and the app's
"public-DB loophole" needs a browser-callable trigger). **Anyone can extract
the token and pull the trigger.** The blast radius is contained in three
layers; this document explains what an attacker CAN and CANNOT do.

## What the token allows an attacker to do

| Capability | Containment |
| --- | --- |
| Trigger any ingest event | Only via `repository_dispatch` — the workflows validate everything before committing |
| Flood the write queue | **Rate guard** (`tools/guard-rate.js`, runs before every tool): 60 events / 10 min, 600 / day; excess runs fail in seconds with no commit |
| Forge content under someone's identity (posts, comments, profile edits, consults, circles, image uploads) | **Blocked by device write-signatures** for every account with a registered key (see below) |
| Register spam accounts | Anti-tempmail domain blocklist + sha256-email uniqueness; low-value noise |
| Reset someone's password | **Impossible without their recovery code** — the reset requires `sha256(salt + code)` to match the stored digest, and every reset rotates the salt (replay-proof) |
| Read emails / passwords | Never transits — envelopes carry only sha256 email keys and bcrypt hashes |

## Device write keys (trusted writes)

Every account can carry a `writePubKey` (ECDSA P-256 public half) in its user
record. When present, the ingest tools **require a signature** over the
canonical event bytes (`requireWriteSig` in `tools/lib/dbkit.js`) made by the
matching device key:

- **Signup** mints a device keypair in the browser (WebCrypto) and registers
  the public half. The private half never leaves the device (localStorage).
- **Password reset** auto-enrolls the resetting device's key in the same
  commit (the device just proved ownership via the recovery code).
- **New devices** activate with one recovery-code paste (`writekey_enroll`,
  proof-gated, code NOT consumed — activation is idempotent per key).
- The browser signs every identity-bearing event: `profile_update`,
  `post_create/delete/comment/engagement`, `circle_*`, `thread_post`,
  `circle_message`, `consult_*`, `media_upload`.
- Records **without** a key (seed/legacy) are accepted unsigned during the
  migration window.

Canonicalization (`canonicalize` in dbkit.js, mirrored byte-for-byte in
`src/lib/auth/writeKey.ts`) is the signature contract; changing it on either
side invalidates every signature.

## If the token is abused or you want to rotate it

1. GitHub → Settings → Developer settings → Personal access tokens → delete
   the current `VITE_DB_WRITE_TOKEN` token (kills all writes instantly).
2. Create a fine-grained PAT scoped to ONLY `FocusLinks-DBv2` and
   `FocusLinks-Encrypt-DB` (Contents: read & write is enough for dispatches).
3. Update the Actions secret `VITE_DB_WRITE_TOKEN` on Focuslinks---v2 and
   re-run the deploy workflow.

The ingest tools re-validate every envelope (formats, bounds, uniqueness,
tempmail blocklist), so even signed dispatches can only produce well-shaped
data.
