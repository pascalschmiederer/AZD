"""Consistency checks for the ZeroStack diagnostics catalog in data/zerostack/.

Runs offline. The anchor checks against the source files use the local snapshot under
tmp/zerostack/<commit>/sources and are skipped when it is missing.
"""

from __future__ import annotations

import hashlib
import json
import re
from collections import Counter
from pathlib import Path
from typing import Any

import jsonschema
import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]
DATA_DIR = REPO_ROOT / "data" / "zerostack"
CATALOG_PATH = DATA_DIR / "zerostack-katalog.json"
SCHEMA_PATH = DATA_DIR / "zerostack-katalog.schema.json"
MANIFEST_PATH = DATA_DIR / "source-manifest.json"
CATALOG_SOURCE = "diagnostics/diagnosticsCatalog.json"

ENTRY_SECTIONS = ("status_namespaces", "status_codes", "fault_patterns", "heuristics")
FIRMWARE_SECTIONS = ("families", "releases", "changes")
TABLE_ANCHOR = re.compile(r'^(\d+):"([A-Z_]+)"$')

# User decision of 2026-12-22: kept only as excluded reference entries.
EXCLUDED_BY_DECISION = {
    # OTA
    "heuristic.field_finding.RULE_A_OTA_64B",
    "heuristic.wire_fault.ota-fault",
    # Green Power
    "heuristic.field_finding.RULE_E_GP_PROXY",
    "heuristic.wire_fault.gp-security-failed",
    "heuristic.wire_fault.gp-pairing-mismatch",
    "heuristic.wire_fault.gp-commissioning-only",
    # NVRAM restore
    "heuristic.field_finding.RULE_B_BROWNFIELD_RESTORE",
    "heuristic.field_finding.RULE_C_NVRAM_AUDIT",
    "heuristic.wire_fault.channel-mask-mismatch",
    # Date heuristic for firmware detection
    "heuristic.firmware_fingerprint.zerostack-revision-date",
}


def _load(path: Path) -> Any:
    return json.loads(path.read_text(encoding="utf-8"))


@pytest.fixture(scope="module")
def catalog() -> dict[str, Any]:
    data: dict[str, Any] = _load(CATALOG_PATH)
    return data


@pytest.fixture(scope="module")
def manifest() -> dict[str, Any]:
    data: dict[str, Any] = _load(MANIFEST_PATH)
    return data


@pytest.fixture(scope="module")
def snapshot(manifest: dict[str, Any]) -> Path:
    path = REPO_ROOT / "tmp" / "zerostack" / str(manifest["commit"]) / "sources"
    if not path.is_dir():
        pytest.skip("local source snapshot missing")
    return path


def _entries(catalog: dict[str, Any]) -> list[dict[str, Any]]:
    entries: list[dict[str, Any]] = []
    for section in ENTRY_SECTIONS:
        entries.extend(catalog[section])
    for section in FIRMWARE_SECTIONS:
        entries.extend(catalog["firmware"][section])
    return entries


def _all_sources(node: Any) -> list[dict[str, Any]]:
    """Collect every evidence object (lists under a "sources" key) recursively."""
    found: list[dict[str, Any]] = []
    if isinstance(node, dict):
        for key, value in node.items():
            if key == "sources" and isinstance(value, list):
                found.extend(value)
            else:
                found.extend(_all_sources(value))
    elif isinstance(node, list):
        for item in node:
            found.extend(_all_sources(item))
    return found


def test_schema_validation(catalog: dict[str, Any]) -> None:
    schema = _load(SCHEMA_PATH)
    jsonschema.Draft202012Validator.check_schema(schema)
    jsonschema.Draft202012Validator(schema).validate(catalog)


def test_ids_unique(catalog: dict[str, Any]) -> None:
    counts = Counter(entry["id"] for entry in _entries(catalog))
    duplicates = [entry_id for entry_id, n in counts.items() if n > 1]
    assert not duplicates


def test_namespaces_not_mixed(catalog: dict[str, Any]) -> None:
    namespaces = {ns["id"]: ns for ns in catalog["status_namespaces"]}
    layer_prefixes = [ns["name_prefix"] for ns in namespaces.values() if ns["name_prefix"]]
    per_space: dict[str, Counter[int]] = {}
    for code in catalog["status_codes"]:
        ns = namespaces[code["namespace"]]
        assert code["id"] == f"status.{code['namespace']}.{code['hex']}"
        assert code["hex"] == f"0x{code['value']:02X}"
        prefix = ns["name_prefix"]
        if prefix:
            assert code["name"].startswith(prefix), code["id"]
        else:
            assert not any(code["name"].startswith(p) for p in layer_prefixes), code["id"]
        if ns["value_space"] == "zigbee_spec":
            # Log-text values must carry the warning not to count them as Z-Stack values.
            assert "counting_note" in code, code["id"]
        per_space.setdefault(ns["value_space"], Counter())[code["value"]] += 1
    # Within one value space a number has exactly one meaning; across spaces it may repeat.
    for space, counter in per_space.items():
        assert all(n == 1 for n in counter.values()), space


def test_table_anchors_match_entry(catalog: dict[str, Any]) -> None:
    """Anchors of the form N:"NAME" (analyzer status table) must match value and name."""
    checked = 0
    for code in catalog["status_codes"]:
        for source in code["sources"]:
            match = TABLE_ANCHOR.match(source["anchor"])
            if match:
                assert int(match.group(1)) == code["value"], code["id"]
                assert match.group(2) == code["name"], code["id"]
                checked += 1
    assert checked > 0


def test_texts_and_sources_present(catalog: dict[str, Any]) -> None:
    for entry in _entries(catalog):
        for field in ("title", "explanation"):
            text = entry[field]
            assert text["de"].strip(), (entry["id"], field)
            assert text["en"].strip(), (entry["id"], field)
            assert text["de"] != text["en"], (entry["id"], field)
        assert entry["sources"], entry["id"]
    for heuristic in catalog["heuristics"]:
        assert heuristic["classification"] == "heuristic"
        assert heuristic["origin"]["marker"]


def test_excluded_by_decision(catalog: dict[str, Any]) -> None:
    by_id = {h["id"]: h for h in catalog["heuristics"]}
    assert set(by_id) >= EXCLUDED_BY_DECISION
    for heuristic_id in EXCLUDED_BY_DECISION:
        heuristic = by_id[heuristic_id]
        assert heuristic["integration_scope"] == "excluded_by_decision", heuristic_id
        assert heuristic["exclusion_reason"]["de"].strip(), heuristic_id
        assert heuristic["exclusion_reason"]["en"].strip(), heuristic_id
    others = {h_id for h_id, h in by_id.items() if h["integration_scope"] == "excluded_by_decision"}
    assert others == EXCLUDED_BY_DECISION


def test_sources_point_to_manifest(catalog: dict[str, Any], manifest: dict[str, Any]) -> None:
    assert catalog["source"]["commit"] == manifest["commit"]
    paths = {item["path"] for item in manifest["files"]}
    sources = _all_sources(catalog)
    assert sources
    for source in sources:
        assert source["path"] in paths, source
    for heuristic in catalog["heuristics"]:
        assert heuristic["origin"]["path"] in paths


def test_references_resolve(catalog: dict[str, Any]) -> None:
    status_ids = {code["id"] for code in catalog["status_codes"]}
    heuristic_ids = {h["id"] for h in catalog["heuristics"]}
    firmware = catalog["firmware"]
    firmware_ids = {f["id"] for f in firmware["families"]} | {r["id"] for r in firmware["releases"]}
    for release in firmware["releases"]:
        assert release["family"] in firmware_ids
    for item in [*catalog["fault_patterns"], *catalog["heuristics"], *firmware["changes"]]:
        assert set(item["related_status_codes"]) <= status_ids, item["id"]
    for item in [*catalog["fault_patterns"], *firmware["changes"]]:
        assert set(item["related_heuristics"]) <= heuristic_ids, item["id"]
    for code in catalog["status_codes"]:
        for note in code.get("value_space_notes", []):
            assert set(note["related_status_codes"]) <= status_ids, code["id"]
    for change in firmware["changes"]:
        assert change["applies_from"] in firmware_ids
    for fault in catalog["fault_patterns"]:
        for statement in fault["applicability"]:
            assert statement["firmware_ref"] in firmware_ids, fault["id"]


def test_license_files_unchanged(manifest: dict[str, Any]) -> None:
    hashes = {item["path"]: item["sha256"] for item in manifest["files"]}
    for name in ("LICENSE", "NOTICE"):
        path = DATA_DIR / name
        assert path.is_file(), name
        assert hashlib.sha256(path.read_bytes()).hexdigest() == hashes[name], name


def _signature_block(lines: list[str], signature: str) -> tuple[int, int]:
    """Return the 1-based line range of the first `"<signature>": {` block."""
    head = f'    "{signature}": {{'
    start = next(i for i, line in enumerate(lines) if line == head)
    end = next(i for i in range(start + 1, len(lines)) if lines[i].startswith("    }"))
    return start + 1, end + 1


def test_json_pointer_anchors(catalog: dict[str, Any], snapshot: Path) -> None:
    raw = (snapshot / CATALOG_SOURCE).read_text(encoding="utf-8")
    data = json.loads(raw)
    lines = raw.split("\n")
    checked = 0
    for source in _all_sources(catalog):
        anchor = source["anchor"]
        if not anchor.startswith("/"):
            continue
        assert source["path"] == CATALOG_SOURCE, source
        parts = anchor.strip("/").split("/")
        node: Any = data
        for part in parts:
            assert part in node, source
            node = node[part]
        assert parts[0] == "signatures", source
        first, last = _signature_block(lines, parts[1])
        if len(parts) == 2:
            assert source["line"] == first, source
        else:
            assert first < source["line"] <= last, source
            assert lines[source["line"] - 1].strip().startswith(f'"{parts[2]}":'), source
        checked += 1
    assert checked > 0


def test_text_and_offset_anchors(catalog: dict[str, Any], snapshot: Path) -> None:
    texts: dict[str, str] = {}
    for source in _all_sources(catalog):
        anchor = source["anchor"]
        if anchor.startswith("/"):
            continue
        path = source["path"]
        if path not in texts:
            texts[path] = (snapshot / path).read_text(encoding="utf-8")
        full = texts[path]
        assert anchor in full.split("\n")[source["line"] - 1], source
        if "offset" in source:
            assert full[source["offset"] : source["offset"] + len(anchor)] == anchor, source
