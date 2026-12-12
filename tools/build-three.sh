#!/usr/bin/env bash
# Reconstruiește web/vendor/three.bundle.min.js (harta 3D) și three.site.min.js (iPhone-ul 3D de pe site).
set -euo pipefail
cd "$(dirname "$0")"
npm i --no-save three esbuild >/dev/null
npx esbuild three-entry.js --bundle --format=esm --minify --outfile=../web/vendor/three.bundle.min.js
npx esbuild three-site-entry.js --bundle --format=esm --minify --outfile=../web/vendor/three.site.min.js
