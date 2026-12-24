#!/usr/bin/env bash
# Was: Den Core ohne Home Assistant starten (python -m azd_core), Argumente werden durchgereicht.
# Warum: Start mit tmp/ als Arbeitsverzeichnis und Bytecode-Cache unter tmp/ (AGENTS.md).
set -euo pipefail
repo_wurzel="$(CDPATH= cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)"
exec bash "$repo_wurzel/scripts/im-tmp.sh" bash -c '
    set -euo pipefail
    export PYTHONPYCACHEPREFIX="$PWD/cache/pycache"
    if [[ ! -x venv/bin/python ]]; then
        echo "Fehler: tmp/venv fehlt. Zuerst bash scripts/entwicklung-einrichten.sh ausführen." >&2
        exit 2
    fi
    exec venv/bin/python -m azd_core "$@"
' azd-core-starten "$@"
