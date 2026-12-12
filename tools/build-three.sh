#!/usr/bin/env bash
# Reconstruiește web/vendor/three.bundle.min.js (doar clasele three.js folosite de harta 3D + OrbitControls).
set -euo pipefail
cd "$(dirname "$0")"
npm i --no-save three esbuild >/dev/null
npx esbuild three-entry.js --bundle --format=esm --minify --outfile=../web/vendor/three.bundle.min.js
