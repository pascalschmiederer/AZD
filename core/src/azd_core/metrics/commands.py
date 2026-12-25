"""API commands ``stats/summary`` (key metrics of a period) and ``stats/series``
(response time per time slice for charts); docs/API.md."""

from __future__ import annotations

import asyncio
from collections.abc import Mapping
from dataclasses import replace
from functools import partial
from typing import TYPE_CHECKING, Any

from ..api import (
    ApiInputError,
    ApiNotFoundError,
    ApiUnavailableError,
    command,
)
from ..model import ModelError, ObservationKind, Resolution, StatsQuery
from ..params import bool_param, instance_param, optional_ieee, period_range
from ..storage import StorageError
from .compute import gap_ranges, summarize
from .series import DEFAULT_POINTS, MAX_POINTS, SeriesBuilder, gap_list, overall_state

if TYPE_CHECKING:
    from ..runtime import Core

#: Longest free range (``from``/``to``): the 5-minute values reach 35 days at most.
MAX_RANGE_MS = 35 * 86_400_000


def _range(params: Mapping[str, Any], now: int) -> tuple[int, int, str | None]:
    return period_range(params, now, MAX_RANGE_MS)


def _target(core: Core, params: Mapping[str, Any]) -> tuple[str, str | None]:
    """Validated ``instance_id`` and normalized optional ``ieee``."""
    return instance_param(core.config, params), optional_ieee(params)


def _known_devices(core: Core, instance_id: str) -> set[str]:
    """Devices seen by the collector or listed in the Zigbee2MQTT inventory."""
    return {key.ieee for key in core.identities.devices(instance_id)} | {
        d["ieee"]
        for d in core.bridge_mirror(instance_id).devices.values()
        if d.get("type") != "Coordinator"
    }


def without_devices(result: Mapping[str, Any], hidden: set[str]) -> dict[str, Any]:
    """A statistics answer without the series of ``hidden`` devices."""
    if not hidden:
        return dict(result)
    return {**result, "series": [s for s in result["series"] if s["ieee"] not in hidden]}


def _capabilities(core: Core, instance_id: str) -> tuple[dict[str, str], Any]:
    """Capability states and ingest counters of the instance from ``system/status``."""
    status = next((i for i in core.status()["instances"] if i["id"] == instance_id), None)
    capabilities = {c["name"]: c["state"] for c in (status or {}).get("capabilities") or []}
    return capabilities, (status or {}).get("ingest")


async def _summary(core: Core, params: Mapping[str, Any]) -> dict[str, Any]:
    instance_id, ieee = _target(core, params)
    with_devices = bool_param(params, "include_devices", default=True)
    start, end, period = _range(params, core.services.clock.now_ms())
    if not core.storage_is_ready:
        raise ApiUnavailableError("storage is not ready yet")
    try:
        query = StatsQuery(instance_id, start, end, ieee=ieee, summary_only=True)
        result = await core.services.storage.query_stats(query)
    except ModelError as err:
        raise ApiInputError(str(err)) from err
    except StorageError as err:
        raise ApiUnavailableError(str(err)) from err
    capabilities, ingest = _capabilities(core, instance_id)
    known = _known_devices(core, instance_id)
    if ieee is not None:
        if ieee not in known and not result["series"]:
            raise ApiNotFoundError(f"unknown device {ieee}")
        known = {ieee}
    else:
        # Asked for by address a hidden device still answers.
        hidden = core.hidden_devices(instance_id)
        known -= hidden
        result = without_devices(result, hidden)
    # Missing reports and "stable since" come from the diagnosis engine; both
    # need the present, so only for periods ending now.
    now = core.services.clock.now_ms()
    live = end >= now - 60_000
    report_status = (
        core.diagnosis.report_status(instance_id, sorted(known), now)
        if live and with_devices
        else None
    )
    stable = None
    if live and ieee is None:
        stable = await core.diagnosis.stable_since(
            instance_id,
            now,
            gap_ranges(result, retention=False),
            core.config.metrics.stable_min_history_min * 60_000,
        )
    # Off the event loop: about 0.1 s for 1 500 devices on a fast machine.
    out = await asyncio.to_thread(
        partial(
            summarize,
            result,
            settings=core.config.metrics,
            capabilities=capabilities,
            ingest=ingest,
            devices=sorted(known),
            with_devices=with_devices,
            report_status=report_status,
            stable=stable,
        )
    )
    out["period"] = period
    return out


async def _series(core: Core, params: Mapping[str, Any]) -> dict[str, Any]:
    instance_id, ieee = _target(core, params)
    points = params.get("max_points", DEFAULT_POINTS)
    if isinstance(points, bool) or not isinstance(points, int) or not 1 <= points <= MAX_POINTS:
        raise ApiInputError(f"max_points must be a whole number from 1 to {MAX_POINTS}")
    start, end, period = _range(params, core.services.clock.now_ms())
    if not core.storage_is_ready:
        raise ApiUnavailableError("storage is not ready yet")
    if ieee is not None and ieee not in _known_devices(core, instance_id):
        probe = await core.services.storage.query_stats(
            StatsQuery(instance_id, start, end, ieee=ieee, summary_only=True)
        )
        if not probe["series"]:
            raise ApiNotFoundError(f"unknown device {ieee}")
    try:
        # The storage sums all devices per slice (in SQL for SQLite) and chooses the
        # resolution like for stats/summary: 5-minute values up to 2 days unless they
        # were deleted further back than the hourly ones (choose_resolution).
        rtt = StatsQuery(
            instance_id,
            start,
            end,
            ieee=ieee,
            kind=ObservationKind.ROUND_TRIP_TIME,
            max_slices=points,
        )
        first = await core.services.storage.query_stats(rtt)
        outcome = replace(
            rtt,
            kind=ObservationKind.REQUEST_OUTCOME,
            resolution=Resolution(first["resolution"]),
        )
        second = await core.services.storage.query_stats(outcome)
    except ModelError as err:
        raise ApiInputError(str(err)) from err
    except StorageError as err:
        raise ApiUnavailableError(str(err)) from err
    width = int(first["slice_ms"])
    builder = SeriesBuilder(first["start"], first["end"], width)
    builder.add_series(first["series"])
    builder.add_series(second["series"])
    capabilities, _ingest = _capabilities(core, instance_id)
    slices = builder.points(core.config.metrics.min_samples, gap_list(first))
    state, reason = overall_state(slices, capabilities.get("round_trips"))
    return {
        "instance_id": instance_id,
        "ieee": ieee,
        "period": period,
        "requested_start": first["requested_start"],
        "requested_end": first["requested_end"],
        "start": first["start"],
        "end": first["end"],
        "resolution": first["resolution"],
        "bucket_ms": first["bucket_ms"],
        "point_ms": width,
        "complete": first["complete"] and not builder.partial,
        "gaps": first["gaps"],
        "unit": "ms",
        "provenance": ["measured"],
        "min_samples": core.config.metrics.min_samples,
        "devices": builder.devices,
        "state": state,
        "reason": reason,
        "points": slices,
    }


def register_metrics_commands(core: Core) -> None:
    """Register ``stats/summary`` and ``stats/series`` (read, no effect on the network)."""
    core.api.register_all(
        command(
            "stats/summary",
            "read",
            "Key metrics per device for a period (median, p95, losses by kind).",
            partial(_summary, core),
        ),
        command(
            "stats/series",
            "read",
            "Response time median and p95 per time slice for charts (at most 500 points).",
            partial(_series, core),
        ),
    )
