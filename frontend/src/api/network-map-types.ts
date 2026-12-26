// Answer of network_map/get (docs/API.md "Network map"). The core decides
// connections, their kind, LQI level, weakness and the layout; the map only draws them.

export type EdgeKind = "observed" | "possible" | "historical" | "unknown";
export type NodeRole = "coordinator" | "router" | "end_device" | "unknown";
export type LqiLevel = "weak" | "medium" | "good" | "strong";

export interface MapPath {
    kind: "route_record" | "last_hop";
    nodes: string[];
    observed_at: number;
    gap: { after?: string; before?: string; hops?: number | null; reason?: string } | null;
    estimated: boolean;
    reliability: string;
}

export interface MapTableInfo {
    status: "ok" | "failed" | "not_supported" | "offline_skipped" | "not_asked";
    reason: string | null;
    at: number;
    age_ms: number;
    source: "azd_scan" | "z2m_request" | "z2m_observed" | "zha_topology";
    neighbors: number;
    routes_status: string;
    routes_at: number | null;
    active_routes: number;
    /** The last query failed or was skipped; the data are from ``at``. */
    last_query: { status: "failed" | "offline_skipped"; reason: string } | null;
    /** ``false``: read at ``at`` at the latest; ZHA does not say when. */
    exact?: boolean;
}

export interface MapNode {
    ieee: string;
    name: string | null;
    role: NodeRole;
    manufacturer: string | null;
    model: string | null;
    x: number;
    y: number;
    pinned: boolean;
    /** The position is a kept rest state of the force layout, not a start value. */
    settled: boolean;
    zone: "map" | "offline";
    availability: "online" | "offline" | null;
    last_seen: number | null;
    area: string | null;
    parent: { value: string | null; reliability: string; source: string | null; observed_at: number | null } | null;
    unattached: "no_parent" | "no_connection" | null;
    path: MapPath | null;
    neighbor_state: "reported" | "not_reported" | "no_scan";
    table: MapTableInfo | null;
    rtg_unsupported: boolean;
    faded: boolean;
}

export interface MapEdge {
    id: string;
    a: string;
    b: string;
    kind: EdgeKind;
    sources: string[];
    lqi: number | null;
    lqi_by: Record<string, number | null>;
    measured: boolean;
    level: LqiLevel | null;
    weak: boolean;
    weak_below: number;
    lqi_at: number | null;
    observed_at: number | null;
    age_ms: number | null;
    lqi_age_ms: number | null;
    relationship: string | null;
    reliability: string | null;
    estimated: boolean;
    rank: number | null;
    faded: boolean;
}

export interface MapScan {
    running: boolean;
    task_id: string | null;
    source: "azd_scan" | "z2m_request" | "z2m_observed" | "zha_topology";
    mode: "streamed" | "not_streamed";
    routes: boolean;
    skip_offline?: boolean;
    started_at: number | null;
    finished_at: number | null;
    state: string;
    done?: number;
    total?: number;
    routers?: number;
    answered?: number | null;
    failed?: number | null;
    reason?: string | null;
    current?: {
        ieee: string | null;
        query: string;
        page: number | null;
        attempt: number;
        since: number;
        timeout_ms: number;
    } | null;
    last_answer?: { ieee: string | null; at: number } | null;
}

export interface NetworkMapResult {
    instance_id: string;
    generated_at: number;
    coordinator: string | null;
    layout_version: number;
    nodes: MapNode[];
    edges: MapEdge[];
    edge_counts: Record<EdgeKind, number>;
    top_neighbors: number | null;
    scan: MapScan | null;
    next_scan_at: number | null;
    min_interval_s: number;
    channel: { streamed: boolean; reason: string | null };
    /** Devices a scan would ask (routers and coordinator) and the most it waits (s), without and with routes. */
    scan_estimate: { routers: number; max_s: number; max_routes_s: number };
    tables: { count: number; newest_at: number | null; oldest_at: number | null };
    audit: Record<string, number>;
    rtg_unsupported: number;
    last_seen_unit: "ms";
    provenance?: unknown;
}
