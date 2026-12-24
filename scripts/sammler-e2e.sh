#!/usr/bin/env bash
# Was: Ende-zu-Ende-Test des Sammlers: Wegwerf-Broker (mosquitto-Container), der gebaute
#      Sammler tmp/z2m/azd_collector.cjs im Node-Testrahmen (Container) und der Core wie
#      im Produktivmodus mit dem MQTT-Client der Tests (tests/e2e/mqtt_client.py).
# Warum: Prüft die Kette Sammler -> MQTT -> MQTT-Client -> Vertrag -> Normalisierer
#        ohne Hardware
#        und ohne das System des Nutzers. Alles läuft lokal und wird entfernt.
# Voraussetzung: Docker, tmp/venv (scripts/entwicklung-einrichten.sh) und
#        scripts/sammler-pruefen.sh (Node-Abhängigkeiten unter tmp/z2m).
set -euo pipefail
repo="$(CDPATH= cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)"
tag="azd-e2e-$$"
work="$repo/tmp/e2e/$tag"
if [[ ! -f "$repo/tmp/z2m/azd_collector.cjs" ]]; then
    echo "Fehler: tmp/z2m/azd_collector.cjs fehlt. Zuerst bash scripts/sammler-pruefen.sh ausführen." >&2
    exit 2
fi
mkdir -p "$work"
cleanup() {
    docker rm -f -v "$tag-broker" >/dev/null 2>&1 || true
    docker network rm "$tag" >/dev/null 2>&1 || true
    [[ -n "${py_pid:-}" ]] && kill "$py_pid" 2>/dev/null || true
}
trap cleanup EXIT

docker network create "$tag" >/dev/null
# Only reachable from this machine; anonymous access is fine for a throwaway broker.
docker run -d --name "$tag-broker" --network "$tag" -p 127.0.0.1::1883 \
    eclipse-mosquitto:2 mosquitto -c /mosquitto-no-auth.conf >/dev/null
port="$(docker port "$tag-broker" 1883/tcp | head -1 | sed 's/.*://')"

export PYTHONPATH="$repo/core/src" PYTHONPYCACHEPREFIX="$repo/tmp/cache/pycache"
"$repo/tmp/venv/bin/python" -B "$repo/tests/e2e/sammler_e2e.py" --port "$port" --ready "$work/ready" &
py_pid=$!
for _ in $(seq 100); do
    [[ -f "$work/ready" ]] && break
    kill -0 "$py_pid" 2>/dev/null || break
    sleep 0.1
done
[[ -f "$work/ready" ]] || { echo "Fehler: Python-Client hat den Broker nicht abonniert." >&2; exit 1; }

docker run --rm -u "$(id -u):$(id -g)" --network "$tag" -v "$repo":/repo -w /repo/z2m_extension \
    -e HOME=/repo/tmp -e AZD_E2E_BROKER="mqtt://$tag-broker:1883" node:22-alpine \
    node --experimental-strip-types --no-warnings=ExperimentalWarning test/e2e/harness.ts
status=0
wait "$py_pid" || status=$?
py_pid=""
exit "$status"
