"""Measures of the routing analysis: each has an entry in docs/DATENMODELL.md,
section "Routing-Analyse", table "Routing-Kennzahlen"; a test keeps both equal."""

from __future__ import annotations

#: API field -> where it appears (command and path in the answer).
ROUTING_METRICS: dict[str, str] = {
    "router_share": "routing/routers routers[].devices[].share",
    "router_messages": "routing/routers routers[].devices[].count / total, routers[].messages",
    "router_last_used": "routing/routers routers[].devices[].last_used, routers[].last_used",
    "router_uses": "routing/routers routers[].uses, occasional, critical_dependents",
    "bottleneck": "routing/routers routers[].bottleneck, bottlenecks",
    "critical_dependency": "routing/routers critical_dependencies",
    "direct_share": "routing/routers direct_share",
    "router_link": "routing/routers routers[].link, routers[].response_time",
    "last_hop_share": "routing/device last_hop.shares[]",
    "hop_count": "routing/device hops.value, hops.distribution, hops.basis",
    "segment_link": "routing/device path.segments[].link",
    "chain_share": "routing/device history.chains[].share, records, duration_ms",
    "last_hop_agreement": "routing/device history.stripe, deviating_pct, banner",
    "route_changes": "routing/device history.changes; diagnostics route_unstable, route_flapping",
    "route_searches": "routing/device route_searches.count",
    "way_response_time": "routing/performance devices[].ways[], hops[], last_hops[]",
    "way_comparison": "routing/performance devices[].comparison",
    "way_changes": "routing/performance changes",
    "relay_cleaning": "routing/routers and routing/device relay_cleaning",
}
