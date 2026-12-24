"""Infrastructure rules: pure functions without I/O.

Every rule gets counts per minute (:class:`MinuteBucket`) or samples ``(at, value)`` and
the effective :class:`~.settings.InfraSettings` and returns what it found together with
the values it compared, so the API and the events can show the reasoning.
Thresholds and their origin: :mod:`.settings`; documentation: docs/DATENMODELL.md,
"Infrastruktur".
"""

from __future__ import annotations

import math
from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass
from typing import Any

from .settings import InfraSettings

MINUTE_MS = 60_000
#: Request outcomes that are no failed send: answered, or an end device that slept.
NOT_FAILED = frozenset({"ok", "expired"})
#: Z-Stack status labels that point to the host: INVALIDPARAMETER and APS_DUPLICATE_ENTRY.
REJECTION_LABEL = "zstack:0x02"
DUPLICATE_LABEL = "zstack:0xb8"


@dataclass(slots=True)
class MinuteBucket:
    """What happened in one minute of one instance (counts only, no values)."""

    frames: int = 0
    sends: int = 0
    failed: int = 0
    srsp_timeouts: int = 0
    rejections: int = 0
    duplicates: int = 0
    batches: int = 0


def minute_of(at: int) -> int:
    """Index of the minute containing ``at``."""
    return at // MINUTE_MS


def _sum(buckets: Mapping[int, MinuteBucket], first: int, last: int, name: str) -> int:
    """Sum of one counter over the minutes ``first..last`` (inclusive)."""
    return sum(getattr(b, name) for m, b in buckets.items() if first <= m <= last)


def percentile(values: Sequence[float], q: float) -> float | None:
    """Nearest-rank percentile of ``values`` (``q`` in 0..1); ``None`` without values."""
    if not values:
        return None
    ordered = sorted(values)
    rank = max(1, math.ceil(q * len(ordered)))
    return float(ordered[min(rank, len(ordered)) - 1])


# -- coordinator hangs although reachable ---------------------------------


#: Failures of the end-to-end test that point at the coordinator, not at the device or
#: its route (no single device errors): no answer at all, or the radio busy.
E2E_HANG_CODES = frozenset({"timeout", "not_sent", "channel_access_failure"})


def coordinator_hang(
    buckets: Mapping[int, MinuteBucket],
    now: int,
    s: InfraSettings,
    e2e: Mapping[str, Any] | None = None,
) -> dict[str, Any]:
    """Several independent signs that the coordinator hangs.

    ``met`` when (a) at least ``hang_failed_pct`` % of at least ``hang_min_sends`` sends
    failed in the window, or SRSP timeouts pile up (``hang_srsp_timeouts``), **and** (b)
    the frame rate in the window is below ``hang_frame_rate_pct`` % of the mean rate of
    the ``hang_baseline_min`` minutes before. Without a known earlier frame rate (b)
    cannot be judged and the rule does not fire: a connection or ``last_seen`` alone is
    never enough (Z. 278-282).

    ``e2e`` is the last end-to-end test (``{at, ok}``) as an independent size:
    one that failed inside the window counts for (a) like failing sends; one that
    succeeded inside the window shows the path answered and keeps the rule off.
    """
    current = minute_of(now)
    first = current - s.hang_window_min + 1
    base_first = first - s.hang_baseline_min
    sends = _sum(buckets, first, current, "sends")
    failed = _sum(buckets, first, current, "failed")
    srsp = _sum(buckets, first, current, "srsp_timeouts")
    frames = _sum(buckets, first, current, "frames")
    baseline_frames = _sum(buckets, base_first, first - 1, "frames")
    rate = frames / s.hang_window_min
    baseline = baseline_frames / s.hang_baseline_min
    failed_pct = 100 * failed / sends if sends else None
    sends_fail = (
        sends >= s.hang_min_sends and failed_pct is not None and (failed_pct >= s.hang_failed_pct)
    )
    srsp_pile = srsp >= s.hang_srsp_timeouts
    known_rate = baseline_frames >= s.hang_baseline_min_frames
    rate_pct = 100 * rate / baseline if baseline > 0 else None
    rate_low = known_rate and rate_pct is not None and rate_pct < s.hang_frame_rate_pct
    e2e_at = e2e.get("at") if e2e else None
    recent_e2e = isinstance(e2e_at, int) and first * MINUTE_MS <= e2e_at <= now
    e2e_failed = bool(
        recent_e2e and e2e and e2e.get("ok") is False and e2e.get("code") in E2E_HANG_CODES
    )
    e2e_ok = bool(recent_e2e and e2e and e2e.get("ok") is True)
    return {
        "met": bool((sends_fail or srsp_pile or e2e_failed) and rate_low and not e2e_ok),
        "signals": {
            "sends_failing": sends_fail,
            "srsp_timeouts_piling": srsp_pile,
            "frame_rate_low": rate_low,
            "e2e_failed": e2e_failed,
            "e2e_answered": e2e_ok,
        },
        "values": {
            "sends": sends,
            "failed": failed,
            "failed_pct": round(failed_pct, 1) if failed_pct is not None else None,
            "srsp_timeouts": srsp,
            "frames_per_min": round(rate, 2),
            "baseline_frames_per_min": round(baseline, 2) if known_rate else None,
            "frame_rate_pct": round(rate_pct, 1) if rate_pct is not None and known_rate else None,
        },
        "reference": {
            "window_min": s.hang_window_min,
            "min_sends": s.hang_min_sends,
            "failed_pct": s.hang_failed_pct,
            "srsp_timeouts": s.hang_srsp_timeouts,
            "frame_rate_pct": s.hang_frame_rate_pct,
            "baseline_min": s.hang_baseline_min,
            "baseline_min_frames": s.hang_baseline_min_frames,
        },
        "window": {"from": first * MINUTE_MS, "to": now},
    }


# -- mass outage ------------------------------------------------------------


#: Power sources for which Zigbee2MQTT checks the availability actively (pings).
_MAINS = "Mains (single phase)"
#: Margin on top of the active availability timeout and jitter of Zigbee2MQTT: one ping
#: and the publication of the offline state.
ACTIVE_WINDOW_MARGIN_S = 60


def active_availability(device: Mapping[str, Any]) -> bool:
    """Whether Zigbee2MQTT checks ``device`` actively (a ``bridge/devices`` entry).

    Same rule as Zigbee2MQTT: a router that is not battery powered, or a mains powered
    device. Battery devices are checked passively (hours) and say nothing about a mass
    outage within minutes (measurement 1).
    """
    kind, power = device.get("type"), device.get("power_source")
    return (kind == "Router" and power != "Battery") or power == _MAINS


def mass_outage_window_s(s: InfraSettings, active_timeout_s: int | None) -> int:
    """Effective window: the setting, at least the active timeout of Zigbee2MQTT.

    ``active_timeout_s`` is the active availability timeout plus its maximum jitter
    from ``bridge/info`` (``None`` when unknown). A silent coordinator makes the devices
    go offline spread over this time, so a shorter window would never fire.
    """
    if active_timeout_s is None:
        return s.mass_outage_window_s
    return max(s.mass_outage_window_s, active_timeout_s + ACTIVE_WINDOW_MARGIN_S)


def mass_outage(
    offline_since: Mapping[str, int],
    devices: int,
    now: int,
    s: InfraSettings,
    window_s: int | None = None,
) -> dict[str, Any]:
    """Many devices offline together.

    ``devices`` is the number of devices with active availability (the reference) and
    ``offline_since`` maps those of them that went offline (seen live as a change from
    online) to that time. ``met`` when at least ``mass_outage_min_devices`` devices and
    at least ``mass_outage_pct`` % of ``devices`` went offline within ``window_s``
    (default: ``mass_outage_window_s``) of each other; the densest such group counts.
    """
    window_s = s.mass_outage_window_s if window_s is None else window_s
    window = window_s * 1000
    times = sorted(offline_since.items(), key=lambda item: item[1])
    best: list[str] = []
    low = 0
    for high in range(len(times)):
        while times[high][1] - times[low][1] > window:
            low += 1
        if high - low + 1 > len(best):
            best = [ieee for ieee, _ in times[low : high + 1]]
    needed = max(s.mass_outage_min_devices, math.ceil(s.mass_outage_pct * devices / 100))
    share = 100 * len(best) / devices if devices else None
    first = min((offline_since[i] for i in best), default=None)
    return {
        "met": bool(devices) and len(best) >= needed,
        "devices": sorted(best),
        "values": {
            "offline_together": len(best),
            "devices": devices,
            "share_pct": round(share, 1) if share is not None else None,
            "needed": needed,
            "first_offline": first,
            "window_s": window_s,
        },
        "reference": {
            "pct": s.mass_outage_pct,
            "min_devices": s.mass_outage_min_devices,
            "window_s": s.mass_outage_window_s,
            "basis": "active_availability",
        },
    }


# -- host and transport -----------------------------------------------------


def host_transport(
    buckets: Mapping[int, MinuteBucket], now: int, s: InfraSettings
) -> dict[str, Any]:
    """Piled-up parameter rejections or APS duplicates: host or integration."""
    current = minute_of(now)
    first = current - s.host_window_min + 1
    rejections = _sum(buckets, first, current, "rejections")
    duplicates = _sum(buckets, first, current, "duplicates")
    signals = {
        "invalid_parameter": rejections >= s.host_rejections_min,
        "aps_duplicates": duplicates >= s.host_duplicates_min,
    }
    return {
        "met": any(signals.values()),
        "signals": signals,
        "values": {"invalid_parameter": rejections, "aps_duplicates": duplicates},
        "reference": {
            "window_min": s.host_window_min,
            "rejections_min": s.host_rejections_min,
            "duplicates_min": s.host_duplicates_min,
        },
        "window": {"from": first * MINUTE_MS, "to": now},
    }


# -- network-wide flags ----------------------------------------------


def loop_lag_windows(samples: Iterable[tuple[int, float]]) -> list[dict[str, Any]]:
    """Approximate event loop delay of Zigbee2MQTT per minute window.

    The collector sends no loop delay; the processing time of a report includes it. Per
    window the excess of the slowest processing over the fastest one approximates the
    delay a busy loop added (a constant ``debounce`` cancels out). One load peak in a
    window raises exactly that window's value and therefore exactly the maximum.
    """
    per_minute: dict[int, list[float]] = {}
    for at, value in samples:
        per_minute.setdefault(minute_of(at), []).append(value)
    return [
        {"start": m * MINUTE_MS, "lag_ms": max(v) - min(v), "n": len(v)}
        for m, v in sorted(per_minute.items())
        if len(v) >= 2
    ]


def network_flags(
    processing: Sequence[tuple[int, float]],
    transit: Sequence[tuple[int, float]],
    now: int,
    s: InfraSettings,
) -> dict[str, Any]:
    """``bridge_late``, ``bridge_busy`` and ``mqtt_slow`` over the flag window.

    ``processing``: Zigbee2MQTT processing times (collector, ``state_published``);
    ``transit``: estimated MQTT transit of the collector batches (see the monitor).
    Flags concern the whole instance and are never a fault of a device.
    """
    since = now - s.flags_window_min * MINUTE_MS
    proc = [v for at, v in processing if since <= at <= now]
    trans = [v for at, v in transit if since <= at <= now]
    windows = loop_lag_windows((at, v) for at, v in processing if since <= at <= now)
    lags = [w["lag_ms"] for w in windows]
    proc_p95 = percentile(proc, 0.95)
    lag_p99 = percentile(lags, 0.99)
    trans_p95 = percentile(trans, 0.95)
    flags = []
    enough_proc = len(proc) >= s.bridge_late_min_samples
    if enough_proc and proc_p95 is not None and proc_p95 >= s.bridge_late_p95_ms:
        flags.append("bridge_late")
    if lag_p99 is not None and lag_p99 >= s.bridge_busy_p99_ms:
        flags.append("bridge_busy")
    enough_trans = len(trans) >= s.mqtt_slow_min_samples
    if enough_trans and trans_p95 is not None and trans_p95 >= s.mqtt_slow_p95_ms:
        flags.append("mqtt_slow")
    return {
        "flags": flags,
        "values": {
            "z2m_processing": {
                "n": len(proc),
                "p50": percentile(proc, 0.5),
                "p95": proc_p95,
                "max": max(proc) if proc else None,
            },
            "loop_lag": {
                "windows": len(windows),
                "p50": percentile(lags, 0.5),
                "p99": lag_p99,
                "max": max(lags) if lags else None,
                "estimated": True,
                "method": "max_minus_min_processing_per_minute",
            },
            "mqtt_transit": {
                "n": len(trans),
                "p50": percentile(trans, 0.5),
                "p95": trans_p95,
                "max": max(trans) if trans else None,
                "estimated": True,
            },
        },
        "reference": {
            "window_min": s.flags_window_min,
            "bridge_late_p95_ms": s.bridge_late_p95_ms,
            "bridge_late_min_samples": s.bridge_late_min_samples,
            "bridge_busy_p99_ms": s.bridge_busy_p99_ms,
            "mqtt_slow_p95_ms": s.mqtt_slow_p95_ms,
            "mqtt_slow_min_samples": s.mqtt_slow_min_samples,
        },
    }


# -- path segments end to end ----------------------------------------

#: Segments in path order with the source of their measurement.
SEGMENTS: tuple[tuple[str, str, str], ...] = (
    # (name, provenance, method)
    ("radio", "measured", "collector_request_timer"),
    ("coordinator_queue", "measured", "collector_queue_timer"),
    ("z2m", "measured", "collector_publish_timer"),
    ("mqtt", "estimated", "batch_sent_to_received_minus_minimum"),
    ("azd", "measured", "core_ingest_timer"),
    ("ha", "not_measured", "none"),
)


def segment(
    name: str,
    samples: Sequence[tuple[int, float]],
    now: int,
    window_ms: int,
    *,
    provenance: str,
    method: str,
    disturbed: str | None = None,
) -> dict[str, Any]:
    """One segment of the path with p50/p95 over the window, or why it has none."""
    values = [v for at, v in samples if now - window_ms <= at <= now]
    observed = max((at for at, _ in samples), default=None)
    # Oldest sample still kept: the real start of the coverage when the window is longer.
    oldest = min((at for at, _ in samples), default=None)
    if disturbed is not None:
        state = "disturbed"
    elif provenance == "not_measured":
        state = "not_measured"
    elif not values:
        state = "no_data"
    else:
        state = "ok"
    return {
        "segment": name,
        "state": state,
        "reason": disturbed,
        "n": len(values),
        "p50": percentile(values, 0.5),
        "p95": percentile(values, 0.95),
        "provenance": provenance,
        "method": method,
        "observed_at": observed,
        "oldest_at": oldest,
        "window_ms": window_ms,
    }
