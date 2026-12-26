"""Was: Manifest, hacs.json und Übersetzungen der HA-Integration prüfen.

Warum: hassfest und die Marketplace-Prüfung laufen nur in deren eigenen Repositories bzw. in
CI; dieses Skript prüft lokal die Regeln, die uns betreffen. Exitcode 0 = in Ordnung.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
INTEGRATION = ROOT / "custom_components" / "azd"
REQUIRED_MANIFEST = (
    "domain", "name", "codeowners", "config_flow", "documentation",
    "integration_type", "iot_class", "issue_tracker", "requirements", "version",
)
HACS_KEYS = {"name", "homeassistant", "zip_release", "filename", "render_readme", "hacs"}


def _keys(data: Any, prefix: str = "") -> set[str]:
    if not isinstance(data, dict):
        return {prefix}
    result: set[str] = set()
    for key, value in data.items():
        result |= _keys(value, f"{prefix}.{key}" if prefix else key)
    return result


def check(root: Path = ROOT) -> list[str]:
    """Return every problem found."""
    problems: list[str] = []
    integration = root / "custom_components" / "azd"
    manifest = json.loads((integration / "manifest.json").read_text(encoding="utf-8"))
    for key in REQUIRED_MANIFEST:
        if key not in manifest:
            problems.append(f"manifest.json: {key} fehlt")
    if manifest.get("domain") != integration.name:
        problems.append("manifest.json: domain passt nicht zum Ordnernamen")
    rest = [k for k in manifest if k not in ("domain", "name")]
    if list(manifest)[:2] != ["domain", "name"] or rest != sorted(rest):
        problems.append("manifest.json: Reihenfolge domain, name, dann alphabetisch (hassfest)")
    version = (root / "VERSION").read_text(encoding="utf-8").strip()
    if manifest.get("version") != version:
        problems.append(f"manifest.json: version {manifest.get('version')} statt {version}")
    for topic in manifest.get("mqtt", []):
        if "#" in topic[:-1] or not topic.endswith("bridge/info"):
            problems.append(f"manifest.json: mqtt-Topic {topic!r} unerwartet")
    hacs = json.loads((root / "hacs.json").read_text(encoding="utf-8"))
    if unknown := set(hacs) - HACS_KEYS:
        problems.append(f"hacs.json: unbekannte Schlüssel {sorted(unknown)}")
    if "version" in hacs:
        problems.append("hacs.json: keine version eintragen (Version kommt aus dem Release-Tag)")
    if hacs.get("zip_release") is not True or hacs.get("filename") != "azd.zip":
        problems.append("hacs.json: zip_release mit filename azd.zip erwartet")
    strings = json.loads((integration / "strings.json").read_text(encoding="utf-8"))
    for lang in ("en", "de"):
        path = integration / "translations" / f"{lang}.json"
        data = json.loads(path.read_text(encoding="utf-8"))
        if _keys(data) != _keys(strings):
            diff = sorted(_keys(data) ^ _keys(strings))
            problems.append(f"translations/{lang}.json: Schlüssel weichen ab: {diff}")
    english = json.loads((integration / "translations" / "en.json").read_text(encoding="utf-8"))
    if english != strings:
        problems.append("translations/en.json muss strings.json entsprechen")
    return problems


def main() -> int:
    """Print problems; exit code 1 if any."""
    problems = check()
    for problem in problems:
        print(f"Fehler: {problem}", file=sys.stderr)
    if not problems:
        print("Manifest, hacs.json und Übersetzungen in Ordnung")
    return 1 if problems else 0


if __name__ == "__main__":
    raise SystemExit(main())
