"""ZeroStack events of the collector contract v1: ``zerostack``, ``zs_link``,
``zs_topology`` and ``zs_duplicates`` (docs/SAMMLER_VERTRAG.md).

Kept apart from ``ingest/contract.py`` so the contract stays small; the contract
dispatches these four types here. Every field is checked; a broken event raises
``ValueError`` and is counted as invalid by the contract.
"""

from __future__ import annotations

import re
from collections.abc import Mapping
from dataclasses import dataclass
from typing import Any

from ..model import normalize_ieee
from ..model.common import validate_epoch_ms

#: Event types handled here.
KINDS = frozenset({"zerostack", "zs_link", "zs_topology", "zs_duplicates"})
DETECTED = frozenset({"unknown", "yes", "no", "unavailable"})
STATES = frozenset({"off", "starting", "on", "unsupported", "refused", "error"})
COUNT_MAX = 2**31 - 1
MAX_TOPOLOGY = 1024
MAX_DUPLICATES = 32
_CODE = re.compile(r"[a-z0-9_]{1,32}")


@dataclass(frozen=True, slots=True)
class ZeroStackEvent:
    """One validated ZeroStack event; ``data`` holds the checked fields only."""

    kind: str
    t: int
    data: Mapping[str, Any]


def _int(raw: Mapping[str, Any], key: str, low: int, high: int, *, required: bool = True) -> int:
    value = raw.get(key)
    if value is None and not required:
        return 0
    if not isinstance(value, int) or isinstance(value, bool) or not low <= value <= high:
        raise ValueError(f"{key} out of range")
    return value


def _opt(raw: Mapping[str, Any], key: str, low: int, high: int) -> int | None:
    return None if raw.get(key) is None else _int(raw, key, low, high)


def _ieee(value: object) -> str:
    if not isinstance(value, str) or not value.startswith("0x"):
        raise ValueError("ieee must start with 0x")
    return normalize_ieee(value)


def _status(raw: Mapping[str, Any]) -> dict[str, Any]:
    detected, state = raw.get("detected"), raw.get("state")
    if detected not in DETECTED or state not in STATES:
        raise ValueError("unknown detected or state")
    telemetry = raw.get("telemetry")
    if not isinstance(telemetry, bool):
        raise ValueError("telemetry must be a boolean")
    error = raw.get("check_error")
    if error is not None and (not isinstance(error, str) or len(error) > 200):
        raise ValueError("check_error must be short text")
    checked_at, topo_at = raw.get("checked_at"), raw.get("topo_at")
    return {
        "detected": detected,
        "checked_at": validate_epoch_ms(checked_at) if checked_at is not None else None,
        "check_error": error,
        "telemetry": telemetry,
        "topo_interval": _int(raw, "topo_interval", 60, 3600),
        "state": state,
        "have": _opt(raw, "have", 0, 255),
        "features": _opt(raw, "features", 0, 0xFFFF_FFFF),
        "nodes": _opt(raw, "nodes", 0, 0xFFFF),
        "topo_at": validate_epoch_ms(topo_at) if topo_at is not None else None,
        "topo_n": _opt(raw, "topo_n", 0, 0xFFFF),
        "topo_off": raw.get("topo_off") is True,
        "dup_off": raw.get("dup_off") is True,
        # Optional (older collectors do not send them): why a reading
        # failed, how often in a row, and when a paused reading is tried again.
        "topo_error": _code(raw, "topo_error"),
        "dup_error": _code(raw, "dup_error"),
        "topo_fails": _opt(raw, "topo_fails", 1, COUNT_MAX),
        "dup_fails": _opt(raw, "dup_fails", 1, COUNT_MAX),
        "topo_retry_at": _epoch(raw, "topo_retry_at"),
        "dup_retry_at": _epoch(raw, "dup_retry_at"),
    }


def _code(raw: Mapping[str, Any], key: str) -> str | None:
    value = raw.get(key)
    if value is None:
        return None
    if not isinstance(value, str) or _CODE.fullmatch(value) is None:
        raise ValueError(f"{key} must be a short code")
    return value


def _epoch(raw: Mapping[str, Any], key: str) -> int | None:
    value = raw.get(key)
    return None if value is None else validate_epoch_ms(value)


def _link(raw: Mapping[str, Any]) -> dict[str, Any]:
    mac = raw.get("mac")
    if not isinstance(mac, list) or len(mac) != 4:
        raise ValueError("mac must hold four counters")
    counts = {
        k: _int(raw, k, 0, COUNT_MAX) for k in ("n", "sent", "fail", "noack", "aps", "rssi_n")
    }
    macs = [_int({"v": v}, "v", 0, COUNT_MAX) for v in mac]
    # Every confirmation counts in ``n``; a sent frame falls in exactly one MAC class and
    # is either acknowledged with a signal value or counted in ``noack``. Without these
    # bounds the history could show more retried frames than sent ones.
    if (
        counts["sent"] > counts["n"]
        or counts["fail"] > counts["n"]
        or counts["noack"] > counts["sent"]
        or sum(macs) != counts["sent"]
        or counts["rssi_n"] > counts["sent"] - counts["noack"]
    ):
        raise ValueError("inconsistent counters")
    rssi_sum = raw.get("rssi_sum")
    if not isinstance(rssi_sum, int) or isinstance(rssi_sum, bool):
        raise ValueError("rssi_sum must be an integer")
    rssi_n = counts["rssi_n"]
    rssi_min = _opt(raw, "rssi_min", -128, 127)
    rssi_last = _opt(raw, "rssi_last", -128, 127)
    if not -128 * rssi_n <= rssi_sum <= 127 * rssi_n:
        raise ValueError("rssi_sum out of range")
    if rssi_n == 0 and (rssi_min is not None or rssi_last is not None):
        raise ValueError("rssi values without acknowledged frames")
    if rssi_min is not None and (
        rssi_min * rssi_n > rssi_sum or (rssi_last is not None and rssi_last < rssi_min)
    ):
        raise ValueError("rssi_min above the mean or the last value")
    return {
        "ieee": _ieee(raw.get("ieee")),
        **counts,
        "mac": macs,
        "rssi_sum": rssi_sum,
        "rssi_min": rssi_min,
        "rssi_last": rssi_last,
    }


def _topology(raw: Mapping[str, Any]) -> dict[str, Any]:
    entries = raw.get("entries")
    if not isinstance(entries, list) or len(entries) > MAX_TOPOLOGY:
        raise ValueError(f"entries must be a list of at most {MAX_TOPOLOGY}")
    rows = []
    for item in entries:
        if not isinstance(item, dict):
            raise ValueError("entry must be an object")
        last_hop = item.get("last_hop")
        if last_hop not in (None, "self"):
            last_hop = _ieee(last_hop)
        rows.append(
            {
                "ieee": _ieee(item.get("ieee")),
                "last_hop": last_hop,
                "rssi": _int(item, "rssi", -128, 127),
                "lqi": _int(item, "lqi", 0, 255),
                "hops": _opt(item, "hops", 0, 255),
                "hops_kind": _opt(item, "hops_kind", 0, 2),
                "age_s": _opt(item, "age_s", 0, 65534),
            }
        )
    return {
        "generation": _int(raw, "generation", 0, 0xFFFF),
        "pages": _int(raw, "pages", 1, 64),
        "entries": rows,
    }


def _duplicates(raw: Mapping[str, Any]) -> dict[str, Any]:
    entries = raw.get("entries")
    if not isinstance(entries, list) or len(entries) > MAX_DUPLICATES:
        raise ValueError(f"entries must be a list of at most {MAX_DUPLICATES}")
    rows = []
    for item in entries:
        if not isinstance(item, dict):
            raise ValueError("entry must be an object")
        rows.append(
            {
                "ieee": _ieee(item.get("ieee")),
                "aps": _int(item, "aps", 0, 255),
                "nwk": _int(item, "nwk", 0, 255),
            }
        )
    return {"overflow": _int(raw, "overflow", 0, 0xFFFF), "entries": rows}


_PARSERS = {
    "zerostack": _status,
    "zs_link": _link,
    "zs_topology": _topology,
    "zs_duplicates": _duplicates,
}


def parse_zerostack_event(kind: str, t: int, raw: Mapping[str, Any]) -> ZeroStackEvent:
    """Validate one ZeroStack event of type ``kind``."""
    return ZeroStackEvent(kind, t, _PARSERS[kind](raw))


__all__ = ["KINDS", "ZeroStackEvent", "parse_zerostack_event"]
