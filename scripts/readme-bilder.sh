#!/usr/bin/env bash
# Erzeugt die Bilder der README (docs/bilder/*-de.png, *-en.png) aus dem Test-Harness mit
# erfundenen Daten. Braucht Docker; baut das Harness nach tmp/frontend/readme-build.
set -euo pipefail
repo="$(cd "$(dirname "$0")/.." && pwd)"
node_image="node:22-alpine"
playwright_image="mcr.microsoft.com/playwright:v1.66.1-noble"
mkdir -p "$repo/docs/bilder" "$repo/tmp/frontend/home"
docker run --rm -u "$(id -u):$(id -g)" -v "$repo":/repo -w /repo/frontend "$node_image" \
    node build.mjs --out ../tmp/frontend/readme-build --harness
docker run --rm -u "$(id -u):$(id -g)" -v "$repo":/repo -w /repo/frontend \
    -e HOME=/repo/tmp/frontend/home -e CI=1 -e AZD_HARNESS_BUILD=/repo/tmp/frontend/readme-build \
    --ipc=host "$playwright_image" \
    sh -c "npx --no-install playwright test -c test/readme/playwright.config.ts"
echo "Bilder liegen in docs/bilder/."
