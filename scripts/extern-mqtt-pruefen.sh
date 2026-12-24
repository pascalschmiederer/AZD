#!/usr/bin/env bash
# Was: Prüft AZD in Home Assistant gegen Zigbee2MQTT in Docker auf einem „anderen Rechner“
#      und gegen externe Broker. Aufbau, alles lokal und ohne Funk:
#        Netz A: Broker A (mosquitto, nur 127.0.0.1 veröffentlicht) mit
#                Zigbee2MQTT „zigbee2mqtt“ und Zigbee2MQTT „haus/zigbee“;
#        Netz B: Broker B mit Zigbee2MQTT „extern/z2m“; Broker A hängt zusätzlich in
#                Netz B und spiegelt dessen Themen „extern/z2m/#“ (mosquitto-Bridge).
#      Home Assistant (Test-Harness, echte MQTT-Integration) verbindet sich nur mit
#      Broker A; der Test tests/ha/test_external_mqtt.py prüft Erkennung über bridge/info,
#      manuelle Einrichtung mit anderem Basis-Thema, die Sammler-Installation über den
#      Container und die Grenze „ein Broker je Home Assistant“.
# Warum: Viele Nutzer betreiben Zigbee2MQTT nicht als Add-on, sondern in Docker oder auf
#        einem anderen Rechner, oft mit eigenem Broker. Container, Netze und Daten
#        (anonyme Volumes) werden am Ende entfernt; auf dem Host entstehen keine Dateien.
# Voraussetzung: Docker, tmp/venv (scripts/entwicklung-einrichten.sh).
# Aufruf: bash scripts/extern-mqtt-pruefen.sh [Z2M-Image]
#         (Standard koenkk/zigbee2mqtt:2.14.4, die geprüfte Version)
set -euo pipefail
repo="$(CDPATH= cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)"
image="${1:-koenkk/zigbee2mqtt:2.14.4}"
tag="azd-extern-$$"
containers=("$tag-z2m-1" "$tag-z2m-2" "$tag-z2m-3" "$tag-broker-a" "$tag-broker-b")
cleanup() {
    docker rm -f -v "${containers[@]}" >/dev/null 2>&1 || true
    docker network rm "$tag-a" "$tag-b" >/dev/null 2>&1 || true
}
trap cleanup EXIT

docker network create "$tag-a" >/dev/null
docker network create "$tag-b" >/dev/null

# Broker B: only inside network B (the "other host"); anonymous, throwaway.
docker run -d --name "$tag-broker-b" --network "$tag-b" \
    eclipse-mosquitto:2 mosquitto -c /mosquitto-no-auth.conf >/dev/null

# Broker A: the broker of Home Assistant, reachable only from this machine. The bridge
# mirrors the instance of broker B in both directions (requests and answers).
broker_a_config="$(printf '%s\n' \
    "listener 1883" "allow_anonymous true" \
    "connection broker-b" "address $tag-broker-b:1883" "topic extern/z2m/# both 0")"
docker run -d --name "$tag-broker-a" --network "$tag-a" -p 127.0.0.1::1883 \
    -e AZD_MOSQUITTO_CONFIG="$broker_a_config" --entrypoint sh eclipse-mosquitto:2 \
    -c 'printf "%s\n" "$AZD_MOSQUITTO_CONFIG" > /tmp/azd.conf && exec mosquitto -c /tmp/azd.conf' \
    >/dev/null
docker network connect "$tag-b" "$tag-broker-a"
# Zigbee2MQTT exits if its broker is not listening yet.
for broker in "$tag-broker-a" "$tag-broker-b"; do
    for _ in $(seq 50); do
        docker logs "$broker" 2>&1 | grep -q " running" && break
        sleep 0.2
    done
done
port="$(docker port "$tag-broker-a" 1883/tcp | head -1 | sed 's/.*://')"

start_z2m() {
    local name="$1" network="$2" broker="$3" base="$4"
    # Data in an anonymous volume (removed with the container); the configuration is
    # written at start. No serial device: the preloaded test adapter has no radio.
    local config
    config="$(printf '%s\n' \
        "homeassistant:" "  enabled: false" \
        "frontend:" "  enabled: false" \
        "mqtt:" "  base_topic: $base" "  server: mqtt://$broker:1883" \
        "serial:" "  port: /dev/null" "  adapter: zstack" \
        "advanced:" "  log_level: info" "  enable_external_js: true" \
        "  network_key: GENERATE" "  pan_id: GENERATE" "  ext_pan_id: GENERATE" \
        "availability:" "  enabled: false")"
    docker run -d --name "$name" --network "$network" --mount type=volume,dst=/app/data \
        -v "$repo/tests/e2e/z2m_fake_adapter.cjs:/azd/z2m_fake_adapter.cjs:ro" \
        -e AZD_Z2M_CONFIG="$config" -e NODE_OPTIONS="--require /azd/z2m_fake_adapter.cjs" \
        --entrypoint sh "$image" \
        -c 'printf "%s\n" "$AZD_Z2M_CONFIG" > /app/data/configuration.yaml && exec /sbin/tini -- node index.js' \
        >/dev/null
}

echo "== Extern: Broker A (Port $port), Broker B, drei Zigbee2MQTT ($image)"
start_z2m "$tag-z2m-1" "$tag-a" "$tag-broker-a" zigbee2mqtt
start_z2m "$tag-z2m-2" "$tag-a" "$tag-broker-a" haus/zigbee
start_z2m "$tag-z2m-3" "$tag-b" "$tag-broker-b" extern/z2m

echo "== Extern: HA-Test gegen die Container"
status=0
(cd "$repo/tests/ha" && AZD_EXTERN_BROKER_PORT="$port" PYTHONPYCACHEPREFIX="$repo/tmp/cache/pycache" \
    bash "$repo/scripts/im-tmp.sh" "$repo/tmp/venv/bin/pytest" -p no:warnings \
    --rootdir "$repo/tests/ha" -c "$repo/tests/ha/pytest.ini" \
    --basetemp="$repo/tmp/pytest-tmp-extern" "$repo/tests/ha/test_external_mqtt.py") || status=$?
if (( status != 0 )); then
    for name in "$tag-broker-a" "$tag-z2m-1" "$tag-z2m-2" "$tag-z2m-3"; do
        echo "== Log von $name (letzte 30 Zeilen)" >&2
        docker logs --tail 30 "$name" >&2 || true
    done
    exit "$status"
fi
echo "== Extern: Zigbee2MQTT in Docker und externe Broker bestanden"
