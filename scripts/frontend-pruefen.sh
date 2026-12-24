#!/usr/bin/env bash
# Was: Das gemeinsame Frontend (frontend/) im Node-Container prüfen und bauen:
#      Abhängigkeiten, Format und Lint, Typprüfung, Unit-Tests, Build. Ohne Option wird
#      zusätzlich geprüft, dass die eingecheckten Bundles (HA-Panel, Lovelace-Karte) zum
#      Quelltext passen; Browser-Tests laufen im Playwright-Container.
# Warum: Node läuft nur im Container (Nutzerentscheidung); Abhängigkeiten, Caches,
#        Berichte und Screenshots liegen unter tmp/frontend, im Projekt nur der Verweis
#        frontend/node_modules.
# Aufruf: bash scripts/frontend-pruefen.sh [--lock | --build | --ohne-browser]
#   --lock          package-lock.json neu erzeugen und danach normal prüfen
#   --build         nur bauen: eingecheckte Bundles neu schreiben (nach Quelltext-Änderungen)
#   --ohne-browser  Browser-Tests (Playwright) auslassen
set -euo pipefail
repo="$(CDPATH= cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)"
image="node:22-alpine"
playwright_image="mcr.microsoft.com/playwright:v1.66.1-noble"
work="$repo/tmp/frontend"
mkdir -p "$work/node_modules" "$repo/tmp/npm-cache"
link="$repo/frontend/node_modules"
if [[ -e "$link" && ! -L "$link" ]]; then
    echo "Fehler: $link ist kein Verweis; bitte prüfen und entfernen." >&2
    exit 2
fi
[[ -L "$link" ]] || ln -s ../tmp/frontend/node_modules "$link"

node_run() {
    docker run --rm -u "$(id -u):$(id -g)" -v "$repo":/repo -w "$1" \
        -e HOME=/repo/tmp -e npm_config_cache=/repo/tmp/npm-cache -e npm_config_update_notifier=false \
        "$image" sh -c "$2"
}

cp "$repo/frontend/package.json" "$work/package.json"
if [[ "${1:-}" == "--lock" ]]; then
    echo "== Frontend: Abhängigkeiten auflösen"
    rm -f -- "$work/package-lock.json"
    node_run /repo/tmp/frontend "npm install --no-audit --no-fund"
    cp "$work/package-lock.json" "$repo/frontend/package-lock.json"
elif ! cmp -s "$repo/frontend/package-lock.json" "$work/package-lock.json"; then
    echo "== Frontend: Abhängigkeiten installieren"
    cp "$repo/frontend/package-lock.json" "$work/package-lock.json"
    node_run /repo/tmp/frontend "npm ci --no-audit --no-fund"
fi

if [[ "${1:-}" == "--build" ]]; then
    echo "== Frontend: Build (eingecheckte Bundles)"
    node_run /repo/frontend "node build.mjs"
    exit 0
fi

echo "== Frontend: Format und Lint"; node_run /repo/frontend "npx --no-install biome check src test build.mjs"
echo "== Frontend: Typprüfung";      node_run /repo/frontend "npx --no-install tsc -p tsconfig.json"
echo "== Frontend: Unit-Tests";      node_run /repo/frontend "npm test --silent"
echo "== Frontend: Build und Abgleich der eingecheckten Bundles"
node_run /repo/frontend "node build.mjs --out /repo/tmp/frontend/build --harness"
for pair in "azd-panel.js:custom_components/azd/frontend/azd-panel.js" \
            "azd-card.js:custom_components/azd/frontend/azd-card.js"; do
    built="$work/build/${pair%%:*}"
    committed="$repo/${pair#*:}"
    if ! cmp -s "$built" "$committed"; then
        echo "Fehler: ${pair#*:} passt nicht zum Quelltext. Neu bauen: bash scripts/frontend-pruefen.sh --build" >&2
        exit 1
    fi
done

if [[ "${1:-}" == "--ohne-browser" ]]; then
    echo "== Frontend: Browser-Tests ÜBERSPRUNGEN (--ohne-browser)" >&2
    exit 0
fi
echo "== Frontend: Browser-Tests (Chromium, Firefox, WebKit)"
# Only loopback inside the container; reports and screenshots go to tmp/frontend.
docker run --rm -u "$(id -u):$(id -g)" -v "$repo":/repo -w /repo/frontend \
    -e HOME=/repo/tmp/frontend/home -e CI=1 --ipc=host "$playwright_image" \
    sh -c "npx --no-install playwright test -c test/browser/playwright.config.ts"
