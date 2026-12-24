#!/usr/bin/env bash
# Was: Alle Qualitätsprüfungen ausführen: Core, HA-Integration, Sammler (Node-Container),
#      Oberfläche (frontend-pruefen.sh) und den Ende-zu-Ende-Test des Sammlers
#      (Wegwerf-Broker im Container). Ohne Docker werden die Container-Schritte mit
#      einem Hinweis übersprungen.
# Warum: Ein Befehl für lokale Prüfung und spätere CI; alles läuft in tmp/.
set -euo pipefail
repo_wurzel="$(CDPATH= cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)"
bash "$repo_wurzel/scripts/im-tmp.sh" bash -c '
    set -euo pipefail
    export PYTHONPYCACHEPREFIX="$PWD/cache/pycache"
    if [[ ! -x venv/bin/python ]]; then
        echo "Fehler: tmp/venv fehlt. Zuerst bash scripts/entwicklung-einrichten.sh ausführen." >&2
        exit 2
    fi
    tmp_dir="$PWD"
    # Leftovers of earlier test runs (tests/test_safe_delete.py, tests/test_im_tmp.py keep
    # their folders on purpose). Only older than 60 min, so a parallel run keeps its own
    # (Nutzerentscheidung vom 2026-12-23: Testreste immer mit aufräumen).
    find "$tmp_dir" -mindepth 1 -maxdepth 1 -type d \
        \( -name "safe-delete-test-*" -o -name "starter-test-*" -o -name "starter-pruefung-*" \) \
        -mmin +60 -exec rm -r -- {} +
    cd ../core
    # Python files outside the core package. Internal tools are missing from the public
    # export (scripts/oeffentliche-dateien.txt); only the files present are checked.
    python_pfade=(src)
    for pfad in ../tests/core ../tests/azd_testing ../tests/e2e ../tests/data \
        ../scripts/version.py ../scripts/rauchtest.py ../scripts/realdaten-aufzeichnen.py \
        ../scripts/lasttest.py ../scripts/testdaten-erzeugen.py ../scripts/export-github.py \
        ../scripts/release-veroeffentlichen.py ../scripts/matrix-pruefen.py \
        ../scripts/aufgabennummern-pruefen.py; do
        if [[ -e "$pfad" ]]; then python_pfade+=("$pfad"); fi
    done
    echo "== ruff format";  "$tmp_dir"/venv/bin/ruff format --config pyproject.toml --check "${python_pfade[@]}"
    echo "== ruff check";   "$tmp_dir"/venv/bin/ruff check --config pyproject.toml "${python_pfade[@]}"
    echo "== mypy";         "$tmp_dir"/venv/bin/mypy "${python_pfade[@]}"
    echo "== Versionsabgleich"; "$tmp_dir"/venv/bin/python ../scripts/version.py check
    # The function matrix is internal (output/); the public export has neither it nor the check.
    if [[ -f ../scripts/matrix-pruefen.py && -f ../output/FUNKTIONSMATRIX.md ]]; then
        echo "== Funktionsmatrix"; "$tmp_dir"/venv/bin/python ../scripts/matrix-pruefen.py
    else
        echo "== Funktionsmatrix: übersprungen (nur im internen Repository)"
    fi
    # Task and requirement ids (T-nnn, Ann.n, F-/K-/Z-nnn, Vnn, Gn) in user docs and code
    # comments: a grep over comments and docstrings, see the script for the scope.
    echo "== Aufgabennummern"; "$tmp_dir"/venv/bin/python ../scripts/aufgabennummern-pruefen.py
    echo "== pytest";       "$tmp_dir"/venv/bin/pytest -o cache_dir="$tmp_dir/cache/pytest" --basetemp="$tmp_dir/pytest-tmp"
    echo "== Datenkatalog: pytest"; "$tmp_dir"/venv/bin/pytest -c pyproject.toml -o cache_dir="$tmp_dir/cache/pytest-data" --basetemp="$tmp_dir/pytest-tmp-data" ../tests/data
    cd ..
    if [[ ! -x "$tmp_dir"/venv/bin/hass ]]; then
        echo "Fehler: HA-Testumgebung fehlt. Zuerst bash scripts/entwicklung-einrichten.sh ausführen." >&2
        exit 2
    fi
    echo "== HA: ruff format"; "$tmp_dir"/venv/bin/ruff format --check custom_components/azd tests/ha
    echo "== HA: ruff check";  "$tmp_dir"/venv/bin/ruff check custom_components/azd tests/ha
    echo "== HA: mypy";        "$tmp_dir"/venv/bin/mypy custom_components/azd tests/ha
    echo "== HA: Manifest";    "$tmp_dir"/venv/bin/python scripts/ha-pruefen.py
    echo "== HA: pytest";      (cd tests/ha && "$tmp_dir"/venv/bin/pytest -p no:warnings --basetemp="$tmp_dir/pytest-tmp-ha")
'
# Sammler und Oberfläche werden nur in Containern gebaut und geprüft. Ohne Docker
# werden diese Schritte deutlich sichtbar übersprungen statt mit einem Fehler abzubrechen.
if ! command -v docker >/dev/null 2>&1 || ! docker info >/dev/null 2>&1; then
    echo "== Sammler und Oberfläche: ÜBERSPRUNGEN – Docker ist nicht verfügbar." >&2
    echo "   Sammler-Prüfung, Laden wie Zigbee2MQTT, Ende-zu-Ende-Test, Installation gegen Zigbee2MQTT," >&2
    echo "   externe Broker und Zigbee2MQTT in Docker (HA-Test) und" >&2
    echo "   Frontend-Prüfung (Lint, Typen, Unit- und Browser-Tests, Bundle-Abgleich) liefen NICHT." >&2
    # In CI oder vor einem Release: AZD_SAMMLER_PFLICHT=1 macht das Fehlen zum Fehler.
    [[ "${AZD_SAMMLER_PFLICHT:-0}" == "1" ]] && exit 1
    exit 0
fi
bash "$repo_wurzel/scripts/sammler-pruefen.sh"
echo "== Sammler: Ende-zu-Ende-Test"
bash "$repo_wurzel/scripts/sammler-e2e.sh"
# Sammler-Installation aus der Oberfläche gegen ein echtes Wegwerf-Zigbee2MQTT ohne Funk.
bash "$repo_wurzel/scripts/sammler-installation-pruefen.sh"
# Home Assistant mit echter MQTT-Integration gegen Zigbee2MQTT in Docker und einen zweiten Broker.
bash "$repo_wurzel/scripts/extern-mqtt-pruefen.sh"
# Oberfläche: Lint, Typen, Unit-Tests, Abgleich der eingecheckten Bundles, Browser-Tests (Node- und Playwright-Container).
bash "$repo_wurzel/scripts/frontend-pruefen.sh"
