"""Diagnostic values for entities of a home automation system.

Each value is a plain dictionary with the value itself and what an entity needs to
explain it: ``value`` (``None`` when missing, never 0 or healthy),
``state`` and ``reason`` (the metric state, ``ok`` with a value), ``unit``, ``period``
(the evaluated period), ``provenance``, ``start``/``end`` and ``observed_at``, plus
``attributes`` with details. Everything comes from existing read commands of the core
API (called with read permission only), so the values equal what the interface shows
for the same period. Only diagnostic values, never device measurements.
"""

from __future__ import annotations

from collections.abc import Iterable, Mapping
from typing import TYPE_CHECKING, Any

from ..api import ApiRequest
from ..device_status import DEVICE_STATES, OFFLINE, ONLINE, DeviceStatus, device_status
from ..ports import Permission, Principal

if TYPE_CHECKING:
    from ..runtime import Core

#: Period of the metric values: short enough to react within an automation, and cheap
#: (one hour of 5-minute rollups; docs/API.md, ``stats/summary``).
ENTITY_PERIOD = "1h"
#: Number of devices per state, and of all.
DEVICE_COUNT_KEYS = ("devices_total", *(f"devices_{state}" for state in DEVICE_STATES))
PROBLEM_KEYS = ("network_problem", "communication_failure")
#: Values per instance.
NETWORK_KEYS = (
    "network_state",
    "coordinator",
    "conspicuous_devices",
    "response_time",
    "unanswered_requests",
    "retry_rate",
    "bottleneck_routers",
    *DEVICE_COUNT_KEYS,
    *PROBLEM_KEYS,
)
#: Values per chosen device; ``router_uses`` only for routers.
DEVICE_KEYS = ("category", "response_time", "unanswered_requests", "router_uses")
#: Network state from the worst device category or an open infrastructure problem.
NETWORK_STATES = ("ok", "watch", "warning", "critical")
#: The same for a backend that cannot measure answers: ``limited``, never ``ok``.
NETWORK_STATES_WITHOUT_ANSWERS = ("limited", "watch", "warning", "critical")
#: Device categories of the diagnosis engine.
CATEGORIES = ("ok", "watch", "warning", "critical", "insufficient")
#: Categories of an instance whose backend cannot measure answers: ``limited``, never ``ok``.
CATEGORIES_WITHOUT_ANSWERS = ("limited", "watch", "warning", "critical", "insufficient")

#: Internal caller: read permission only, the values never change anything.
_READER = Principal("azd:values", "AZD values", frozenset({Permission.READ}))


def _value(
    value: Any,
    *,
    state: str = "ok",
    reason: str | None = None,
    unit: str | None = None,
    period: str | None = None,
    provenance: Iterable[str] = (),
    start: int | None = None,
    end: int | None = None,
    observed_at: int | None = None,
    attributes: Mapping[str, Any] | None = None,
) -> dict[str, Any]:
    return {
        "value": value,
        "state": state,
        "reason": reason,
        "unit": unit,
        "period": period,
        "provenance": list(provenance),
        "start": start,
        "end": end,
        "observed_at": observed_at,
        "attributes": dict(attributes or {}),
    }


def _missing(state: str, reason: str, **kwargs: Any) -> dict[str, Any]:
    return _value(None, state=state, reason=reason, **kwargs)


async def _call(core: Core, command: str, params: Mapping[str, Any]) -> tuple[Any, str | None]:
    """Result of a read command, or ``None`` and the error code with message."""
    response = await core.api.handle(ApiRequest("values", command, params), _READER)
    if response.ok:
        return response.result, None
    assert response.error is not None
    return None, f"{response.error.code.value}: {response.error.message}"


def _metric_value(
    metric: Mapping[str, Any] | None, field: str, *, period: str, extra: tuple[str, ...]
) -> dict[str, Any]:
    """One field of a ``stats/summary`` metric; missing values stay ``None``."""
    if not metric:
        return _missing("unavailable", "metric not returned", period=period)
    common: dict[str, Any] = {
        "unit": metric.get("unit"),
        "period": period,
        "provenance": metric.get("provenance") or (),
        "start": metric.get("start"),
        "end": metric.get("end"),
        "observed_at": metric.get("end"),
        "attributes": {key: metric.get(key) for key in (*extra, "complete", "incomplete_reason")},
    }
    value = metric.get(field)
    if metric.get("state") != "ok" or value is None:
        state = str(metric.get("state") or "unavailable")
        if state == "ok":
            state = "insufficient_data"
        return _missing(state, str(metric.get("reason") or "no value"), **common)
    return _value(value, **common)


def _summary_values(
    summary: Mapping[str, Any] | None, error: str | None, period: str
) -> dict[str, dict[str, Any]]:
    """``response_time``, ``unanswered_requests`` and ``retry_rate`` of a summary part."""
    if summary is None:
        why = error or "no data"
        return {
            key: _missing("unavailable", why, period=period)
            for key in ("response_time", "unanswered_requests", "retry_rate")
        }
    return {
        "response_time": _metric_value(
            summary.get("response_time"), "p50", period=period, extra=("p95", "max", "n")
        ),
        "unanswered_requests": _metric_value(
            summary.get("unanswered_requests"),
            "share",
            period=period,
            extra=("count", "attempts"),
        ),
        "retry_rate": _metric_value(
            summary.get("retries"), "rate", period=period, extra=("total", "requests", "max")
        ),
    }


def _engine_period(core: Core) -> str:
    return str(core.diagnosis.settings.period)


def network_state_of(counts: Mapping[str, int] | None, incidents: Iterable[str]) -> str | None:
    """Worst device category, ``critical`` with an open infrastructure problem.

    ``None`` without an evaluation or when no device could be rated yet (missing
    data is never "ok").
    """
    if any(True for _ in incidents):
        return "critical"
    if counts is None:
        return None
    for state in ("critical", "warning", "watch"):
        if counts.get(state, 0) > 0:
            return state
    if counts.get("limited", 0) > 0:
        return "limited"
    return "ok" if counts.get("ok", 0) > 0 else None


#: Infrastructure problems that count for the network state (AZD's own capture
#: problems do not: they are no problem of the Zigbee network).
_NETWORK_INCIDENTS = (
    "coordinator_unresponsive",
    "mass_outage",
    "host_transport",
    "z2m_offline",
    "zha_offline",
)


#: Of these, the ones in which nothing gets through at all.
_FAILURE_INCIDENTS = ("coordinator_unresponsive", "z2m_offline", "zha_offline")


def _device_counts(status: DeviceStatus) -> dict[str, dict[str, Any]]:
    """Devices per state with their names; nothing without a present status."""
    if status.reason is not None:
        return {key: _missing("unavailable", status.reason) for key in DEVICE_COUNT_KEYS}
    counts = {state: len(devices) for state, devices in status.devices.items()}
    out = {
        "devices_total": _value(
            sum(counts.values()), provenance=["derived"], attributes={"counts": counts}
        )
    }
    # Nothing known of any device: "0 offline" would claim that all are fine.
    unknown_only = not counts[ONLINE] and not counts[OFFLINE] and counts["unknown"] > 0
    for state, devices in status.devices.items():
        if unknown_only and state in (ONLINE, OFFLINE):
            found = _missing("insufficient_data", "no availability reported for any device")
        else:
            found = _value(
                len(devices), provenance=["derived"], attributes={"devices": list(devices)}
            )
        out[f"devices_{state}"] = found
    return out


def _problems(status: DeviceStatus, incidents: list[str]) -> dict[str, dict[str, Any]]:
    """``network_problem`` and ``communication_failure``; off only with a present status."""
    failures = [kind for kind in incidents if kind in _FAILURE_INCIDENTS]
    if status.all_offline:
        failures.append("all_devices_offline")
    problems = [*incidents, *(kind for kind in failures if kind not in incidents)]
    out = {}
    for key, causes in (("network_problem", problems), ("communication_failure", failures)):
        common: dict[str, Any] = {"provenance": ["derived"], "attributes": {"causes": causes}}
        if causes or status.reason is None:
            out[key] = _value(bool(causes), **common)
        else:
            out[key] = _missing("unavailable", status.reason, **common)
    return out


def _network_state(
    last: Mapping[str, Any] | None, incidents: list[str], engine_period: str
) -> dict[str, dict[str, Any]]:
    """``network_state`` and ``conspicuous_devices`` from the last evaluation."""
    counts = last["counts"] if last else None
    common: dict[str, Any] = {
        "period": engine_period,
        "provenance": ["derived"],
        "observed_at": last["at"] if last else None,
        "attributes": {"counts": dict(counts) if counts else None, "incidents": incidents},
    }
    out: dict[str, dict[str, Any]] = {}
    state = network_state_of(counts, incidents)
    if state is None:
        why = "no evaluation yet" if counts is None else "no device rated yet"
        reason_state = "unavailable" if counts is None else "insufficient_data"
        out["network_state"] = _missing(reason_state, why, **common)
    else:
        out["network_state"] = _value(state, **common)
    if counts is None:
        out["conspicuous_devices"] = _missing("unavailable", "no evaluation yet", **common)
    elif not any(counts.get(k, 0) for k in ("critical", "warning", "watch", "ok", "limited")):
        # Nothing rated yet: "0 conspicuous" would claim a healthy network.
        out["conspicuous_devices"] = _missing("insufficient_data", "no device rated yet", **common)
    else:
        out["conspicuous_devices"] = _value(
            counts.get("critical", 0) + counts.get("warning", 0), **common
        )
    return out


def _coordinator(coordinator: Mapping[str, Any]) -> dict[str, Any]:
    """Whether the coordinator answers (``coordinator_state`` of the monitor).

    ``observed_at`` is the last radio frame seen, not the time of the query.
    """
    common: dict[str, Any] = {
        "provenance": ["derived"],
        "observed_at": coordinator.get("last_frame_at"),
        "attributes": {"type": coordinator.get("type")},
    }
    if coordinator["state"] == "ok":
        return _value(True, **common)
    if coordinator["state"] == "unresponsive":
        return _value(False, reason=coordinator.get("reason"), **common)
    return _missing("unavailable", str(coordinator.get("reason") or "unknown"), **common)


def _bottlenecks(result: Mapping[str, Any] | None, error: str | None) -> dict[str, Any]:
    """Number of bottleneck routers from ``routing/routers``."""
    if result is None or result.get("state") != "ok":
        state = "unavailable" if result is None else str(result.get("state"))
        why = error or str((result or {}).get("reason") or "no data")
        return _missing(state, why, period=ENTITY_PERIOD)
    return _value(
        len(result.get("bottlenecks") or ()),
        period=ENTITY_PERIOD,
        provenance=result.get("provenance") or ("coordinator",),
        start=result.get("start"),
        end=result.get("end"),
        observed_at=result.get("generated_at"),
        attributes={
            "bottlenecks": list(result.get("bottlenecks") or ()),
            "critical_dependencies": len(result.get("critical_dependencies") or ()),
        },
    )


async def network_values(
    core: Core, instance_id: str, keys: Iterable[str] = NETWORK_KEYS
) -> dict[str, dict[str, Any]]:
    """Values of one instance; only ``keys`` are computed (disabled entities cost nothing)."""
    wanted = set(keys) & set(NETWORK_KEYS)
    out: dict[str, dict[str, Any]] = {}
    engine_period = _engine_period(core)
    last = core.diagnosis.last.get(instance_id)
    monitor = core.infrastructure.monitor
    if wanted & {"network_state", "conspicuous_devices"}:
        incidents = [k for k in monitor.state(instance_id).incidents if k in _NETWORK_INCIDENTS]
        out.update(_network_state(last, incidents, engine_period))
    if "coordinator" in wanted:
        out["coordinator"] = _coordinator(monitor.coordinator_state(instance_id))
    if wanted & {"response_time", "unanswered_requests", "retry_rate"}:
        result, error = await _call(
            core,
            "stats/summary",
            {"instance_id": instance_id, "period": ENTITY_PERIOD, "include_devices": False},
        )
        values = _summary_values(result["network"] if result else None, error, ENTITY_PERIOD)
        out.update({key: values[key] for key in values if key in wanted})
    if "bottleneck_routers" in wanted:
        result, error = await _call(
            core, "routing/routers", {"instance_id": instance_id, "period": ENTITY_PERIOD}
        )
        out["bottleneck_routers"] = _bottlenecks(result, error)
    if wanted & {*DEVICE_COUNT_KEYS, *PROBLEM_KEYS}:
        # Last, after every wait: a device that changes meanwhile is not read as before.
        incidents = [k for k in monitor.state(instance_id).incidents if k in _NETWORK_INCIDENTS]
        status = device_status(core, instance_id)
        found = {**_device_counts(status), **_problems(status, incidents)}
        out.update({key: found[key] for key in found if key in wanted})
    return out


async def device_values(
    core: Core,
    instance_id: str,
    ieees: Iterable[str],
    keys: Iterable[str] = DEVICE_KEYS,
) -> dict[str, dict[str, dict[str, Any]]]:
    """Values of chosen devices (IEEE -> key -> value); only ``keys`` are computed."""
    wanted = set(keys) & set(DEVICE_KEYS)
    out: dict[str, dict[str, dict[str, Any]]] = {}
    engine_period = _engine_period(core)
    routers: Mapping[str, Any] | None = None
    routers_error: str | None = None
    if "router_uses" in wanted:
        routers, routers_error = await _call(
            core, "routing/routers", {"instance_id": instance_id, "period": ENTITY_PERIOD}
        )
    for ieee in ieees:
        values: dict[str, dict[str, Any]] = {}
        if "category" in wanted:
            result, error = await _call(
                core, "diagnostics/evaluate", {"instance_id": instance_id, "ieee": ieee}
            )
            rating = (result or {}).get("devices") or []
            if not rating:
                values["category"] = _missing(
                    "unavailable", error or "device not rated", period=engine_period
                )
            else:
                device = rating[0]
                values["category"] = _value(
                    device["category"],
                    period=engine_period,
                    provenance=["derived"],
                    start=device.get("start"),
                    end=device.get("end"),
                    observed_at=result.get("generated_at") if result else None,
                    attributes={
                        "level": device.get("level"),
                        "flags": list(device.get("flags") or ()),
                        "profile": (device.get("profile") or {}).get("id"),
                    },
                )
        if wanted & {"response_time", "unanswered_requests"}:
            result, error = await _call(
                core,
                "stats/summary",
                {"instance_id": instance_id, "period": ENTITY_PERIOD, "ieee": ieee},
            )
            devices = (result or {}).get("devices") or []
            metrics = devices[0]["metrics"] if devices else None
            summary = _summary_values(metrics, error, ENTITY_PERIOD)
            for key in ("response_time", "unanswered_requests"):
                if key in wanted:
                    values[key] = summary[key]
        if "router_uses" in wanted:
            values["router_uses"] = _router_uses(routers, routers_error, ieee)
        out[ieee] = values
    return out


def _router_uses(routers: Mapping[str, Any] | None, error: str | None, ieee: str) -> dict[str, Any]:
    """Devices depending on a router; ``None`` without path data."""
    if routers is None or routers.get("state") != "ok":
        state = "unavailable" if routers is None else str(routers.get("state"))
        why = error or str((routers or {}).get("reason") or "no data")
        return _missing(state, why, period=ENTITY_PERIOD)
    common: dict[str, Any] = {
        "period": ENTITY_PERIOD,
        "provenance": routers.get("provenance") or ("coordinator",),
        "start": routers.get("start"),
        "end": routers.get("end"),
        "observed_at": routers.get("generated_at"),
    }
    for router in routers.get("routers") or ():
        if router.get("ieee") == ieee:
            if router.get("uses") is None:
                return _missing("no_data", "no use count for this router", **common)
            return _value(
                router.get("uses"),
                attributes={
                    "observed": router.get("observed"),
                    "occasional": router.get("occasional"),
                    "bottleneck": router.get("bottleneck"),
                    "critical_dependents": router.get("critical_dependents"),
                },
                **common,
            )
    for router in routers.get("without_observed_traffic") or ():
        if router.get("ieee") == ieee:
            # Observed: no frame came in over this router (not "does not route").
            return _value(0, attributes={"note": router.get("note")}, **common)
    return _missing("no_data", "not a router with path data in the period", **common)
