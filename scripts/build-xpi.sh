#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DIST_DIR="$ROOT_DIR/dist"
OUT_FILE="$DIST_DIR/ua-rotator-24h.xpi"

mkdir -p "$DIST_DIR"

# Régénère les profils pour garantir la cohérence avec data/catalog.js
node "$ROOT_DIR/scripts/generate-profiles.mjs"

rm -f "$OUT_FILE"

cd "$ROOT_DIR"
zip -r -9 "$OUT_FILE" \
  manifest.json \
  background.js \
  data/ \
  profiles/ \
  popup/ \
  icons/ \
  -x "*.DS_Store"

echo "✓ Extension packagée : $OUT_FILE"
