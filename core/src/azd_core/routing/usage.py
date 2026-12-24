"""Router usage, dependency and load distribution from last hops.

Pure functions. Input per device: how many of its frames reached the coordinator
through which last hop in the period, and when each was last seen. Only frames count
as traffic; route records never do. A frame through two relays names only the
last one; unresolved addresses (``nwk:0x....``) stay unresolved and are listed
separately, never attributed to a router.
"""

from __future__ import annotations

from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass
from typing import Any

from .chains import SELF, is_unresolved

#: Phrase key for routers without observed traffic; never "does not route".
NO_TRAFFIC_NOTE = "no_forwarded_traffic_observed"


@dataclass(frozen=True, slots=True)
class DependencyLimits:
    """When a device depends on a router and when a router is a bottleneck."""

    min_share_pct: int = 50
    min_messages: int = 10
    max_age_ms: int = 24 * 3_600_000
    bottleneck_pct: int = 60


@dataclass(slots=True)
class DeviceHops:
    """Last hops of one device in the period."""

    ieee: str
    #: last hop value -> frame count
    counts: Mapping[str, int]
    #: last hop value -> last time it was seen (interval start; ``None`` unknown)
    last_used: Mapping[str, int | None]
    #: Last relays of the device's route records in the period (alternative paths).
    route_last_relays: frozenset[str] = frozenset()


def device_usage(
    hops: DeviceHops, limits: DependencyLimits, end: int
) -> tuple[int, list[dict[str, Any]]]:
    """``(total, rows)``: every last hop of a device with share and dependency."""
    total = sum(int(v) for v in hops.counts.values() if int(v) > 0)
    rows: list[dict[str, Any]] = []
    for value, count in hops.counts.items():
        if int(count) <= 0:
            continue
        share = int(count) / total
        last = hops.last_used.get(value)
        recent = last is not None and end - last <= limits.max_age_ms
        dependent = (
            value != SELF
            and not is_unresolved(value)
            and 100 * share >= limits.min_share_pct
            and int(count) >= limits.min_messages
            and recent
        )
        rows.append(
            {
                "value": value,
                "count": int(count),
                "total": total,
                "share": share,
                "last_used": last,
                "dependency": "dependent" if dependent else "occasional",
            }
        )
    rows.sort(key=lambda r: (-float(r["share"]), str(r["value"])))
    return total, rows


def _sort_rows(
    hops: DeviceHops,
    rows: Sequence[Mapping[str, Any]],
    total: int,
    name_of: Callable[[str], str | None],
    by_router: dict[str, list[dict[str, Any]]],
    unresolved: dict[str, dict[str, Any]],
) -> int:
    """File a device's last hops under their router or unresolved label.

    Returns the frames the device handed over itself (direct).
    """
    direct = 0
    for row in rows:
        value = row["value"]
        if value == SELF:
            direct += row["count"]
            continue
        entry = {
            "ieee": hops.ieee,
            "name": name_of(hops.ieee),
            "count": row["count"],
            "total": total,
            "share": row["share"],
            "last_used": row["last_used"],
            "dependency": row["dependency"],
        }
        if is_unresolved(value):
            item = unresolved.setdefault(value, {"label": value, "count": 0, "devices": []})
            item["count"] += row["count"]
            item["devices"].append(entry)
            continue
        by_router.setdefault(value, []).append(entry)
    return direct


def _critical_dependency(
    hops: DeviceHops,
    rows: Sequence[Mapping[str, Any]],
    name_of: Callable[[str], str | None],
    role_of: Callable[[str], str | None],
) -> dict[str, Any] | None:
    """A device that depends on exactly one relay without an observed alternative."""
    dependent = [r["value"] for r in rows if r["value"] != SELF and r["dependency"] == "dependent"]
    if len(dependent) != 1:
        return None
    # Any other last hop (also "self" or an unresolved one) or another last
    # relay in a route record of the period is an observed alternative.
    router = dependent[0]
    alternatives = ({r["value"] for r in rows} | set(hops.route_last_relays)) - {router}
    if alternatives:
        return None
    role = role_of(hops.ieee)
    return {
        "ieee": hops.ieee,
        "name": name_of(hops.ieee),
        "role": role,
        "level": "hint" if role == "end_device" else "finding",
        "router": router,
        "router_name": name_of(router),
    }


def _router_row(
    router: str,
    found: Sequence[dict[str, Any]],
    with_data: int,
    critical: Sequence[Mapping[str, Any]],
    limits: DependencyLimits,
    name_of: Callable[[str], str | None],
) -> dict[str, Any]:
    """Usage of one router: devices using it, dependents, bottleneck."""
    levels = {c["ieee"]: c["level"] for c in critical if c["router"] == router}
    # The device itself carries its critical dependency on this router (real test
    # 2026-12-23: marked in the list of the router); ``None`` when it has an alternative.
    entries = sorted(
        ({**e, "critical": levels.get(e["ieee"])} for e in found),
        key=lambda e: (-e["share"], -e["count"], e["ieee"]),
    )
    uses = sum(1 for e in entries if e["dependency"] == "dependent")
    lasts = [e["last_used"] for e in entries if e["last_used"] is not None]
    return {
        "ieee": router,
        "name": name_of(router),
        "devices": entries,
        "observed": len(entries),
        "uses": uses,
        "occasional": len(entries) - uses,
        "messages": sum(e["count"] for e in entries),
        "last_used": max(lasts) if lasts else None,
        "bottleneck": bool(with_data) and 100 * uses / with_data > limits.bottleneck_pct,
        "critical_dependents": sum(
            1 for c in critical if c["router"] == router and c["level"] == "finding"
        ),
        "critical_hints": sum(
            1 for c in critical if c["router"] == router and c["level"] == "hint"
        ),
    }


def router_usage(
    devices: Sequence[DeviceHops],
    routers: Sequence[str],
    limits: DependencyLimits,
    end: int,
    name_of: Callable[[str], str | None],
    role_of: Callable[[str], str | None] = lambda _ieee: None,
) -> dict[str, Any]:
    """Usage per router, routers without traffic, unresolved relays, findings.

    A critical dependency is a finding (``level`` ``finding``) for routers and other
    devices that forward for others. An end device normally has exactly one parent,
    so for it the same observation is only a hint (``level`` ``hint``; coordinator
    decision of 2026-12-23); its role comes from the inventory (``None`` unknown).
    """
    by_router: dict[str, list[dict[str, Any]]] = {}
    unresolved: dict[str, dict[str, Any]] = {}
    with_data = 0
    direct_frames = all_frames = 0
    critical: list[dict[str, Any]] = []
    for hops in devices:
        total, rows = device_usage(hops, limits, end)
        if not total:
            continue
        with_data += 1
        all_frames += total
        direct_frames += _sort_rows(hops, rows, total, name_of, by_router, unresolved)
        found = _critical_dependency(hops, rows, name_of, role_of)
        if found is not None:
            critical.append(found)
    listed = [
        _router_row(router, by_router.get(router, []), with_data, critical, limits, name_of)
        for router in sorted(set(by_router) | set(routers))
    ]
    with_traffic = [r for r in listed if r["observed"]]
    with_traffic.sort(
        key=lambda r: (-int(r["uses"]), -int(r["observed"]), str(r["name"] or ""), str(r["ieee"]))
    )
    without = [
        {"ieee": r["ieee"], "name": r["name"], "note": NO_TRAFFIC_NOTE}
        for r in sorted(listed, key=lambda r: (str(r["name"] or ""), r["ieee"]))
        if not r["observed"]
    ]
    return {
        "routers": with_traffic,
        "without_observed_traffic": without,
        "unresolved": sorted(unresolved.values(), key=lambda u: (-u["count"], u["label"])),
        "devices_with_path_data": with_data,
        "frames": all_frames,
        "direct_frames": direct_frames,
        "direct_share": direct_frames / all_frames if all_frames else None,
        "bottlenecks": [r["ieee"] for r in with_traffic if r["bottleneck"]],
        "critical_dependencies": critical,
    }
