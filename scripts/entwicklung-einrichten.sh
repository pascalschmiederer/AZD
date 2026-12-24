#!/usr/bin/env bash
# Was: Python-Entwicklungsumgebung für den Core unter tmp/venv einrichten.
# Warum: Abhängigkeiten und Caches bleiben im repo-lokalen tmp/ (AGENTS.md).
set -euo pipefail
repo_wurzel="$(CDPATH= cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)"
exec bash "$repo_wurzel/scripts/im-tmp.sh" bash -c '
    set -euo pipefail
    export PIP_CACHE_DIR="$PWD/cache/pip" PYTHONPYCACHEPREFIX="$PWD/cache/pycache"
    if [[ ! -x venv/bin/python ]]; then python3.14 -m venv venv; fi
    venv/bin/python -m pip install --quiet --upgrade pip
    venv/bin/python -m pip install --quiet --editable "../core[dev]"
    venv/bin/python -m pip install --quiet -r ../tests/ha/requirements.txt
    # Left over from the removed standalone package; harmless when absent.
    venv/bin/python -m pip uninstall --quiet --yes azd-standalone 2>/dev/null || true
    venv/bin/python -c "import azd_core; print(\"azd_core\", azd_core.__version__, \"eingerichtet\")"
'
