"""Comparable result of a replay: the same file gives the same summary everywhere.

The summary is read only through API v1 commands, so the same function could serve
any caller of the API; the tests use the core directly (:func:`core_caller`).
It holds what the read-only views show: bridge counts, the device list with diagnostic
values and statistics, groups, bindings, events, ingest counters and capabilities, and
the device ratings of the diagnosis engine. Expected
summaries of the test data sets live next to them (``tests/testdaten/erwartet/``).
"""

from __future__ import annotations

from collections import Counter
from collections.abc import Awaitable, Callable, Mapping
from pathlib import Path
from typing import Any

from .api import ApiRequest
from .ports import Permission, Principal

#: Calls one API command and returns its result (raises on an error answer).
type ApiCaller = Callable[[str, Mapping[str, Any]], Awaitable[Any]]

_READER = Principal("replay-summary", "replay summary", frozenset({Permission.READ}))
#: Device list fields compared between runtimes (the list view shows these).
_LIST_FIELDS = (
    "name",
    "ieee",
    "nwk",
    "type",
    "power_source",
    "in_inventory",
    "model",
    "vendor",
    "interview_state",
    "availability",
    "battery_low",
    "linkquality",
    "last_seen",
    "address_changes",
)
_BRIDGE_FIELDS = (
    "state",
    "version",
    "coordinator",
    "network",
    "permit_join",
    "devices",
    "routers",
    "end_devices",
    "offline",
    "groups",
    "last_device_message",
    "dropped",
)


def core_caller(core: Any) -> ApiCaller:
    """Caller for a :class:`~azd_core.runtime.Core` with read permission."""

    async def call(command: str, params: Mapping[str, Any]) -> Any:
        response = await core.api.handle(ApiRequest("summary", command, dict(params)), _READER)
        if not response.ok:
            raise RuntimeError(f"{command}: {response.error}")
        return response.result

    return call


async def replay_summary(call: ApiCaller) -> dict[str, Any]:
    """Summary of the first (only) instance of a replay runtime."""
    status = await call("system/status", {})
    instance = status["instances"][0]
    instance_id = instance["id"]
    scope = {"instance_id": instance_id}
    bridge = (await call("bridge/summary", scope))[0]
    devices = await call("device/list", scope)
    entries = []
    for device in sorted(devices, key=lambda d: (str(d["name"]), d["ieee"])):
        entry = {key: device.get(key) for key in _LIST_FIELDS}
        details = await call("device/get", {**scope, "ieee": device["ieee"]})
        collector = details["diagnostics"]["collector"]
        entry["seen"] = {
            "at": details["last_seen"]["at"],
            "source": details["last_seen"]["source"],
        }
        entry["collector"] = {
            kind: None if value is None else value["value"] for kind, value in collector.items()
        }
        entry["groups"] = len(details["groups"])
        entry["addresses"] = len(details["addresses"])
        entry["stats"] = await _device_stats(call, instance_id, device["ieee"])
        entries.append(entry)
    groups = await call("group/list", scope)
    bindings = await call("binding/list", scope)
    events = await _all_events(call, instance_id)
    diagnosis = await call("diagnostics/evaluate", {**scope, "period": "24h"})
    routing = await _routing(call, instance_id, devices)
    return {
        "mode": status["mode"],
        "instance": {
            "devices": instance["devices"],
            "ingest": instance["ingest"],
            "collector": instance["collector"]["state"],
            "capabilities": {c["name"]: c["state"] for c in instance["capabilities"]},
        },
        "bridge": {key: bridge.get(key) for key in _BRIDGE_FIELDS},
        "devices": entries,
        "groups": [
            {"name": g["name"], "members": len(g["members"]), "scenes": len(g["scenes"])}
            for g in sorted(groups, key=lambda g: g["name"])
        ],
        "bindings": {
            "total": len(bindings),
            "orphaned": sum(1 for b in bindings if b["orphaned"]),
            "to_groups": sum(1 for b in bindings if b["target"]["type"] == "group"),
        },
        "events": {
            "total": len(events),
            "by_type": dict(sorted(Counter(e["type"] for e in events).items())),
            # Sorted by content: event ids are random, so equal times would otherwise
            # come back in a different order from run to run.
            "items": sorted(
                ({"type": e["type"], "at": e["at"], "devices": e["devices"]} for e in events),
                key=lambda e: (e["at"], e["type"], e["devices"]),
            ),
        },
        # Ratings of the diagnosis engine: same data, same ratings.
        "diagnosis": {
            "counts": diagnosis["counts"],
            "devices": {
                str(d["name"] or d["ieee"]): [d["category"], d["flags"]]
                for d in sorted(diagnosis["devices"], key=lambda d: (str(d["name"]), d["ieee"]))
            },
        },
        # Router usage and paths: same data, same paths.
        "routing": routing,
    }


async def _routing(
    call: ApiCaller, instance_id: str, devices: list[dict[str, Any]]
) -> dict[str, Any]:
    """Compact router usage and path per device (``routing/routers``, ``routing/device``)."""
    scope = {"instance_id": instance_id}
    routers = await call("routing/routers", {**scope, "period": "24h"})
    names = {d["ieee"]: str(d["name"]) for d in devices}

    def label(node: Mapping[str, Any] | None) -> str | None:
        if node is None:
            return None
        return node.get("name") or node.get("id")

    paths = {}
    for device in sorted(devices, key=lambda d: (str(d["name"]), d["ieee"])):
        if device.get("type") == "Coordinator":
            continue
        path = await call("routing/device", {**scope, "ieee": device["ieee"], "period": "24h"})
        parent = path["parent"]
        paths[str(device["name"])] = {
            "parent": [label(parent.get("node")), parent.get("source"), parent["reliability"]]
            if parent.get("applicable")
            else None,
            "hops": [path["hops"]["value"], path["hops"]["source"], path["hops"]["basis"]],
            "path": [
                [
                    label(s["from_node"]),
                    label(s["to_node"]),
                    s["source"],
                    s["reliability"],
                    s["unknown_hops"],
                ]
                for s in path["path"]["segments"]
            ],
            "chains": [
                [round(c["share"], 3) if c["share"] is not None else None, c["records"], c["hops"]]
                for c in path["history"]["chains"]
            ],
            "changes": len(path["history"]["changes"]),
        }
    return {
        "state": routers["state"],
        "devices_with_path_data": routers["devices_with_path_data"],
        "routers": {
            str(r["name"] or r["ieee"]): [
                r["uses"],
                r["observed"],
                [
                    [
                        names.get(e["ieee"], e["ieee"]),
                        round(e["share"], 3),
                        e["count"],
                        e["dependency"],
                    ]
                    for e in r["devices"] or ()
                ],
            ]
            for r in routers["routers"]
        },
        "without_observed_traffic": [
            str(r["name"] or r["ieee"]) for r in routers["without_observed_traffic"]
        ],
        "bottlenecks": [names.get(i, i) for i in routers["bottlenecks"]],
        # [findings, hints]: for end devices only a hint (decision of 2026-12-23).
        "critical_dependencies": [
            sum(1 for c in routers["critical_dependencies"] if c["level"] == level)
            for level in ("finding", "hint")
        ],
        "unresolved": [u["label"] for u in routers["unresolved"]],
        "relay_cleaning": routers["relay_cleaning"],
        "devices": paths,
    }


async def _device_stats(call: ApiCaller, instance_id: str, ieee: str) -> dict[str, Any]:
    """Summary of every series the device page shows (``stats/query``, last 24 h).

    Compact form per kind: ``[count, missing, min, mean, max]`` for numbers (mean
    rounded to 6 places), the counted ``values`` for text kinds.
    """
    result = await call("stats/query", {"instance_id": instance_id, "ieee": ieee, "period": "24h"})
    stats: dict[str, Any] = {}
    for series in sorted(result["series"], key=lambda s: s["kind"]):
        summary = series["summary"]
        if summary["values"]:
            stats[series["kind"]] = dict(sorted(summary["values"].items()))
        else:
            mean = summary["mean"]
            stats[series["kind"]] = [
                summary["count"],
                summary["missing"],
                summary["min"],
                None if mean is None else round(mean, 6),
                summary["max"],
            ]
    return stats


async def _all_events(call: ApiCaller, instance_id: str) -> list[dict[str, Any]]:
    events: list[dict[str, Any]] = []
    cursor: str | None = None
    while True:
        params: dict[str, Any] = {"instance_id": instance_id, "limit": 1000}
        if cursor is not None:
            params["cursor"] = cursor
        page = await call("event/list", params)
        events.extend(page["events"])
        cursor = page["next_cursor"]
        if cursor is None:
            return events


async def summarize_file(path: Path, *, start: int | None = None) -> dict[str, Any]:
    """Replay ``path`` at full speed in the shared replay runtime and summarize it."""
    from .replay_runner import build_replay  # noqa: PLC0415 - runtime import avoids a cycle

    session = build_replay(path, start=start)
    await session.core.start()
    try:
        await session.transport.run()
        return await replay_summary(core_caller(session.core))
    finally:
        await session.core.stop()
