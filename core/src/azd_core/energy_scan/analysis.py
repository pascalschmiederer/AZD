"""Evaluation of stored scans: comparison, quiet channels, recommendation.

Pure functions on scan records. A single scan is a snapshot: it yields the quietest
channels of that moment, never a statement about lasting occupancy. A recommendation
needs several scans spread over windows of the day, and it is only advice:
nothing here or elsewhere in AZD changes the channel.
"""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from typing import Any

CHANNELS = tuple(range(11, 27))
#: Frequency position only, not measured: Wi-Fi channels 1, 6 and 11 (20 MHz wide)
#: cover these Zigbee channels (Zigbee channel k is at 2405 + 5 * (k - 11) MHz).
WIFI_OVERLAP: tuple[dict[str, Any], ...] = (
    {"wifi": 1, "channels": [11, 12, 13, 14]},
    {"wifi": 6, "channels": [16, 17, 18, 19]},
    {"wifi": 11, "channels": [21, 22, 23, 24]},
)
#: Channels named as quietest or recommended.
TOP = 3


def value(scan: Mapping[str, Any], channel: int) -> float | None:
    raw = scan["values"].get(str(channel))
    return float(raw) if isinstance(raw, int | float) and not isinstance(raw, bool) else None


def quietest(scan: Mapping[str, Any]) -> list[int]:
    """The (up to three) channels with the lowest value of one scan; missing ones excluded."""
    present = [(v, c) for c in CHANNELS if (v := value(scan, c)) is not None]
    return [c for _v, c in sorted(present)[:TOP]]


def window(local_hour: int, day_windows: int) -> int:
    """Index of the window of the day (0-based) for a local hour."""
    return min(day_windows - 1, max(0, local_hour) * day_windows // 24)


def compare(a: Mapping[str, Any], b: Mapping[str, Any]) -> list[dict[str, Any]]:
    """Channels present in both, largest difference ``a - b`` (percentage points) first."""
    rows = []
    for channel in CHANNELS:
        va, vb = value(a, channel), value(b, channel)
        if va is None or vb is None:
            continue
        rows.append({"channel": channel, "a": va, "b": vb, "diff": round(va - vb, 1)})
    rows.sort(key=lambda r: (-abs(r["diff"]), r["channel"]))
    return rows


def recommendation(
    scans: Sequence[Mapping[str, Any]], *, min_scans: int, min_windows: int, day_windows: int
) -> dict[str, Any]:
    """Channels with the lowest worst case over several scans, or what is still missing.

    Ranked by the highest value a channel showed in any scan (worst case), then by the
    mean; channels missing in a scan are left out of the ranking. Returns
    ``state = "insufficient"`` with the counts until enough scans exist.
    """
    windows = sorted({window(int(s.get("local_hour", 0)), day_windows) for s in scans})
    result: dict[str, Any] = {
        "scans": len(scans),
        "required_scans": min_scans,
        "windows": len(windows),
        "required_windows": min_windows,
        "day_windows": day_windows,
        "channels": [],
        "basis": None,
        "automatic_change": False,
    }
    if len(scans) < min_scans or len(windows) < min_windows:
        result["state"] = "insufficient"
        return result
    ranked = []
    for channel in CHANNELS:
        values = [v for s in scans if (v := value(s, channel)) is not None]
        if len(values) == len(scans):
            ranked.append((max(values), sum(values) / len(values), channel))
    ranked.sort()
    result["state"] = "available"
    result["channels"] = [
        {"channel": c, "max": round(worst, 1), "mean": round(mean, 1)}
        for worst, mean, c in ranked[:TOP]
    ]
    result["basis"] = {
        "from": min(int(s["at"]) for s in scans),
        "to": max(int(s["at"]) for s in scans),
        "method": "lowest_max_then_mean",
    }
    return result
