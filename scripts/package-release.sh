#!/usr/bin/env bash
set -euo pipefail

# ContextLens Release Packager
# Bundles a clean .zip ready for GitHub Releases or Chrome Web Store upload.

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

VERSION="$(node -e "console.log(JSON.parse(require('fs').readFileSync('manifest.json','utf8')).version)")"
OUT_DIR="$ROOT_DIR/dist"
OUT_ZIP="$OUT_DIR/contextlens-v${VERSION}.zip"

mkdir -p "$OUT_DIR"
rm -f "$OUT_ZIP"

zip -r "$OUT_ZIP" \
  manifest.json \
  src \
  assets \
  LICENSE \
  README.md \
  README.vi.md \
  -x "*.DS_Store*"

echo " Packaged release successfully: $OUT_ZIP"
