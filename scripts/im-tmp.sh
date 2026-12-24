#!/usr/bin/env bash
# Was: Befehle in tmp/ starten. Warum: Laufzeit- und Testdateien im Repository halten.
set -euo pipefail

if (( $# == 0 )); then
    printf 'Verwendung: bash scripts/im-tmp.sh BEFEHL [ARGUMENTE ...]\n' >&2
    exit 2
fi

skript_verzeichnis="$(CDPATH= cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
repo_wurzel="$(CDPATH= cd -- "$skript_verzeichnis/.." && pwd -P)"
tmp_verzeichnis="$repo_wurzel/tmp"

if [[ -L "$tmp_verzeichnis" ]]; then
    printf 'Fehler: tmp/ darf kein Symlink sein.\n' >&2
    exit 1
fi

mkdir -p -- "$tmp_verzeichnis"
cd -- "$tmp_verzeichnis"

export TMPDIR="$PWD"
export TMP="$PWD"
export TEMP="$PWD"
export XDG_CACHE_HOME="$PWD/cache"

exec "$@"
