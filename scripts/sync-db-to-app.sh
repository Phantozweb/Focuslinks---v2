#!/usr/bin/env bash
# Sync the FocusLinks-DBv2 repo into the app's bundled mirror (public/db).
# The DB repo is the single source of truth; this makes the app work offline
# and guarantees identical data between dev, preview and production builds.
#
# Usage: bash scripts/sync-db-to-app.sh
set -euo pipefail

APP_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DB_ROOT="$(cd "${APP_ROOT}/.." && pwd)/FocusLinks-DBv2"

if [ ! -d "${DB_ROOT}" ]; then
  echo "FocusLinks-DBv2 repo not found at ${DB_ROOT}" >&2
  echo "Clone it first: git clone https://github.com/Phantozweb/FocusLinks-DBv2.git" >&2
  exit 1
fi

DEST="${APP_ROOT}/public/db"
mkdir -p "${DEST}"

rsync -a --delete \
  --exclude '.git*' \
  --exclude 'tools/' \
  --exclude '.github/' \
  --exclude 'node_modules/' \
  --exclude 'package.json' \
  --exclude 'package-lock.json' \
  --exclude 'README.md' \
  --exclude 'LICENSE' \
  "${DB_ROOT}/" "${DEST}/"

# keep the FocusCast catalog at its established app path (focuscast.ts reads it)
mkdir -p "${APP_ROOT}/public/data"
cp "${DEST}/community/podcasts.json" "${APP_ROOT}/public/data/focuscast-catalog.json"

# anti-tempmail blocklist — canonical copy lives in the DB taxonomy; the app
# bundles it for the instant signup pre-check (src/lib/auth/tempmail.ts)
python3 - "$DEST/taxonomy/disposable-email-domains.json" "${APP_ROOT}/src/lib/auth/disposable-domains.json" <<'PYEOF'
import json, sys
src, dst = sys.argv[1], sys.argv[2]
t = json.load(open(src))
out = {
    "schema": "focuslinks.disposable-domains/1",
    "syncedFrom": "FocusLinks-DBv2/taxonomy/disposable-email-domains.json",
    "updated": t.get("updated"),
    "domains": t["domains"],
    "patterns": t["patterns"],
}
with open(dst, "w") as f:
    json.dump(out, f, indent=2)
    f.write("\n")
PYEOF

echo "synced FocusLinks-DBv2 ($(cat "${DEST}/db.manifest.json" | grep -o '"version": "[^"]*"' | head -1)) -> public/db"
