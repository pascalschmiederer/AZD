#!/usr/bin/env bash
# Was: Den Sammler azd_collector im Node-Container prüfen und bauen
#      (Abhängigkeiten, Typprüfung, Tests, Build nach tmp/z2m/azd_collector.cjs) und den
#      Build so laden wie Zigbee2MQTT, auf jeder Node-Hauptversion, die Zigbee2MQTT 2.x
#      unterstützt (22.2 als älteste, aktuelle 22, 24).
# Warum: Node läuft nur im Container (Nutzerentscheidung); Abhängigkeiten und
#        Caches liegen unter tmp/, im Projekt nur der Verweis z2m_extension/node_modules.
#        Danach wird geprüft, dass das im Core ausgelieferte Bundle
#        core/src/azd_core/bundles/azd_collector.cjs (Installation aus der Oberfläche)
#        bytegleich mit dem Build ist.
# Aufruf: bash scripts/sammler-pruefen.sh [--lock | --build]
#   --lock   package-lock.json neu erzeugen und danach normal prüfen
#   --build  normal prüfen und danach das ausgelieferte Bundle durch den Build ersetzen
set -euo pipefail
repo="$(CDPATH= cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)"
image="node:22-alpine"
# Zigbee2MQTT 2.14 verlangt Node ^22.2.0 || ^24.
load_images=(node:22.2-alpine node:22-alpine node:24-alpine)
build="$repo/tmp/z2m"
mkdir -p "$build/node_modules" "$repo/tmp/npm-cache"
link="$repo/z2m_extension/node_modules"
if [[ -e "$link" && ! -L "$link" ]]; then
    echo "Fehler: $link ist kein Verweis; bitte prüfen und entfernen." >&2
    exit 2
fi
[[ -L "$link" ]] || ln -s ../tmp/z2m/node_modules "$link"

node_run() {
    docker run --rm -u "$(id -u):$(id -g)" -v "$repo":/repo -w "$1" \
        -e HOME=/repo/tmp -e npm_config_cache=/repo/tmp/npm-cache -e npm_config_update_notifier=false \
        -e AZD_BUILD_OUT=/repo/tmp/z2m/azd_collector.cjs "${3:-$image}" sh -c "$2"
}

cp "$repo/z2m_extension/package.json" "$build/package.json"
if [[ "${1:-}" == "--lock" ]]; then
    echo "== Sammler: Abhängigkeiten auflösen"
    node_run /repo/tmp/z2m "npm install --no-audit --no-fund --ignore-scripts=false"
    cp "$build/package-lock.json" "$repo/z2m_extension/package-lock.json"
elif ! cmp -s "$repo/z2m_extension/package-lock.json" "$build/package-lock.json"; then
    echo "== Sammler: Abhängigkeiten installieren"
    cp "$repo/z2m_extension/package-lock.json" "$build/package-lock.json"
    node_run /repo/tmp/z2m "npm ci --no-audit --no-fund"
fi
echo "== Sammler: Format und Lint"; node_run /repo/z2m_extension "npx --no-install biome check src test"
echo "== Sammler: Typprüfung"; node_run /repo/z2m_extension "npx --no-install tsc -p tsconfig.json"
echo "== Sammler: Tests";      node_run /repo/z2m_extension "npm test --silent"
echo "== Sammler: Build";      node_run /repo/z2m_extension "npm run build --silent"
echo "== Sammler: Laden wie Zigbee2MQTT"
for load_image in "${load_images[@]}"; do
    # Ohne Warnung auf stderr: eine Modulwarnung wäre im Zigbee2MQTT-Log ein Befund.
    if ! node_run /tmp "node /repo/z2m_extension/test/load.mjs /repo/tmp/z2m/azd_collector.cjs" "$load_image" \
        2>"$build/load.err"; then
        echo "Fehler: Laden mit $load_image gescheitert: $(cat "$build/load.err")" >&2
        exit 1
    fi
    errors="$(grep -v -e '^Unable to find image' -e ': Pulling from ' -e ': Pull complete' -e ': Already exists' \
        -e '^Digest: ' -e '^Status: Downloaded' -e ': Pulling fs layer' -e ': Waiting' -e ': Verifying' \
        -e ': Download complete' "$build/load.err" || true)"
    if [[ -n "$errors" ]]; then
        echo "Fehler: Laden mit $load_image schreibt auf stderr: $errors" >&2
        exit 1
    fi
done
shipped="$repo/core/src/azd_core/bundles/azd_collector.cjs"
if [[ "${1:-}" == "--build" ]]; then
    echo "== Sammler: ausgeliefertes Bundle übernehmen"
    cp -- "$build/azd_collector.cjs" "$shipped"
elif ! cmp -s "$build/azd_collector.cjs" "$shipped"; then
    echo "Fehler: core/src/azd_core/bundles/azd_collector.cjs passt nicht zum Quelltext. Neu übernehmen: bash scripts/sammler-pruefen.sh --build" >&2
    exit 1
fi
echo "== Sammler: ausgeliefertes Bundle stimmt mit dem Build überein"
