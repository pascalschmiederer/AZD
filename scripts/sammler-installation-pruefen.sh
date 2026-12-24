#!/usr/bin/env bash
# Was: Prüft die Sammler-Installation aus der Oberfläche gegen ein echtes, frisches
#      Zigbee2MQTT 2.x im Container: eigenes Docker-Netz, Wegwerf-Broker (mosquitto),
#      Zigbee2MQTT ohne Funk (tests/e2e/z2m_fake_adapter.cjs ersetzt nur den Adapter) und
#      der Core im Produktivmodus (tests/e2e/sammler_installation_z2m.py):
#      1. externe Erweiterungen erlaubt: installieren, bytegleich, Meldung des Sammlers,
#         erneut installieren, Ablehnungstext von Zigbee2MQTT, entfernen;
#      2. advanced.enable_external_js: false: Grund angezeigt, nichts gesendet.
# Warum: Die Installation muss gegen ein echtes Zigbee2MQTT belegt sein, aber nie gegen
#        das produktive. Alles läuft lokal; Container, Netz und Daten (anonyme Volumes)
#        werden am Ende entfernt, auf dem Host entstehen keine Dateien.
# Voraussetzung: Docker, tmp/venv (scripts/entwicklung-einrichten.sh).
# Aufruf: bash scripts/sammler-installation-pruefen.sh [Z2M-Image]
#         (Standard koenkk/zigbee2mqtt:2.14.4, die geprüfte Version)
set -euo pipefail
repo="$(CDPATH= cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)"
image="${1:-koenkk/zigbee2mqtt:2.14.4}"
tag="azd-t025-$$"
cleanup() {
    docker rm -f -v "$tag-z2m" "$tag-broker" >/dev/null 2>&1 || true
    docker network rm "$tag" >/dev/null 2>&1 || true
}
trap cleanup EXIT

docker network create "$tag" >/dev/null
# Only reachable from this machine; anonymous access is fine for a throwaway broker.
docker run -d --name "$tag-broker" --network "$tag" -p 127.0.0.1::1883 \
    eclipse-mosquitto:2 mosquitto -c /mosquitto-no-auth.conf >/dev/null
port="$(docker port "$tag-broker" 1883/tcp | head -1 | sed 's/.*://')"

start_z2m() {
    local external_js="$1"
    docker rm -f -v "$tag-z2m" >/dev/null 2>&1 || true
    # Data in an anonymous volume (removed with the container); the configuration is
    # written at start. No serial device: the preloaded test adapter has no radio.
    local config
    config="$(printf '%s\n' \
        "homeassistant:" "  enabled: false" \
        "frontend:" "  enabled: false" \
        "mqtt:" "  base_topic: zigbee2mqtt" "  server: mqtt://$tag-broker:1883" \
        "serial:" "  port: /dev/null" "  adapter: zstack" \
        "advanced:" "  log_level: info" "  enable_external_js: $external_js" \
        "  network_key: GENERATE" "  pan_id: GENERATE" "  ext_pan_id: GENERATE" \
        "availability:" "  enabled: false")"
    docker run -d --name "$tag-z2m" --network "$tag" --mount type=volume,dst=/app/data \
        -v "$repo/tests/e2e/z2m_fake_adapter.cjs:/azd/z2m_fake_adapter.cjs:ro" \
        -e AZD_Z2M_CONFIG="$config" -e NODE_OPTIONS="--require /azd/z2m_fake_adapter.cjs" \
        --entrypoint sh "$image" \
        -c 'printf "%s\n" "$AZD_Z2M_CONFIG" > /app/data/configuration.yaml && exec /sbin/tini -- node index.js' \
        >/dev/null
}

run_check() {
    local expect="$1"
    PYTHONPATH="$repo/core/src" PYTHONPYCACHEPREFIX="$repo/tmp/cache/pycache" \
        bash "$repo/scripts/im-tmp.sh" "$repo/tmp/venv/bin/python" -B "$repo/tests/e2e/sammler_installation_z2m.py" \
        --port "$port" --expect "$expect" || {
        status=$?
        echo "== Log von Zigbee2MQTT (letzte 40 Zeilen)" >&2
        docker logs --tail 40 "$tag-z2m" >&2 || true
        return "$status"
    }
}

echo "== Sammler-Installation: Zigbee2MQTT ($image) mit externen Erweiterungen"
start_z2m true
run_check enabled
echo "== Sammler-Installation: Zigbee2MQTT mit advanced.enable_external_js: false"
start_z2m false
run_check disabled
echo "== Sammler-Installation gegen echtes Zigbee2MQTT bestanden"
