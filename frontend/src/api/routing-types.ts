// Answers of routing/routers and routing/device (docs/API.md "Routing analysis").
// Only the fields the views use; everything is the coordinator's view and computed in
// the core.

import type { MetricPeriod } from "./metrics-types.ts";

/** Reliability of a path section or the parent ("suspected" = presumed). */
export type Reliability = "confirmed" | "possibly_stale" | "contradictory" | "unknown" | "suspected";
/** Fixed LQI levels, computed by the core. */
export type LqiLevel = "weak" | "medium" | "good" | "strong";
export type PathSource = "route_record" | "join" | "last_hop" | "neighbor_table" | "routing_table";

export interface RouteNode {
    id: string;
    ieee: string | null;
    name: string | null;
    kind: "device" | "router" | "relay" | "coordinator" | "unresolved" | "direct";
    role?: string | null;
}

export interface Claim {
    value: string;
    source: PathSource;
    rank: number;
    observed_at: number;
    reporter: string | null;
    estimated: boolean;
}

/** What one end of a section receives from the other end. */
export interface DirectionLink {
    lqi: number;
    level?: LqiLevel | null;
    source?: "coordinator" | "neighbor_table";
    /** Coordinator: messages behind the mean. */
    n?: number | null;
    /** Neighbour table: time of the reporting side's table. */
    observed_at?: number;
}

export interface SectionLink {
    state: "ok" | "unknown";
    reason?: string;
    lqi?: number;
    level?: LqiLevel | null;
    n?: number | null;
    /** "coordinator" (own view over the period) or "neighbor_table" (newest tables). */
    source?: "coordinator" | "neighbor_table";
    /** Neighbour tables: LQI each owner reported about the other side. */
    by?: Record<string, number | null>;
    /** Towards the coordinator: how the next node hears this one; null when unknown. */
    forward?: DirectionLink | null;
    /** Back: how this node hears the next one; null when unknown. */
    backward?: DirectionLink | null;
    observed_at?: number;
    age_ms?: number;
}

export interface PathSegment {
    from: string;
    to: string;
    from_node: RouteNode;
    to_node: RouteNode;
    source: PathSource | null;
    observed_at: number | null;
    age_ms: number | null;
    reliability: Reliability;
    claims: Claim[];
    conflicts: Claim[];
    unknown: boolean;
    unknown_hops: number | null;
    estimated?: boolean;
    link: SectionLink;
}

export interface DevicePath {
    kind: "route_record" | "last_hop" | "unknown";
    route_superseded: boolean;
    reverse: string;
    nodes: RouteNode[];
    segments: PathSegment[];
    last_hop_share: number | null;
}

export interface ParentInfo {
    applicable: boolean;
    value: string | null;
    node?: RouteNode | null;
    source?: PathSource | null;
    observed_at?: number | null;
    age_ms?: number | null;
    reliability: Reliability;
    certainty?: "observed" | "suspected" | null;
    suspected_reason?: string;
    claims?: Claim[];
    conflicts?: Claim[];
    hint?: { code: string; last_heard: number | null };
    child_entries?: { state: "ok" | "unknown" | "not_reported"; reason?: string };
}

export interface HopInfo {
    state: "ok" | "no_data" | "not_supported";
    reason: string | null;
    value: number | null;
    source: "direct" | "route" | "estimated" | null;
    estimated: boolean | null;
    observed_at: number | null;
    distribution?: Array<{ hops: number; count: number; direct: number; estimated: number }>;
    basis?: string;
}

export interface LastHopShare {
    value: string;
    name: string | null;
    kind: "self" | "relay" | "unresolved";
    count: number;
    share: number;
}

export interface ChainEntry {
    relays: string[];
    nodes: RouteNode[];
    hops: number;
    first: number;
    last: number;
    duration_ms: number;
    records: number;
    periods: number;
    frames: number;
    frames_matching: number;
    share: number | null;
    rare: boolean;
    current?: boolean;
    spans?: Array<{ start: number; end: number }>;
    record_times?: number[];
}

export interface StripeRun {
    state: "match" | "deviates" | "no_route" | "no_data";
    start: number;
    end: number;
}

export interface RouteChange {
    at: number;
    from: RouteNode[];
    to: RouteNode[];
    hops_from: number;
    hops_to: number;
}

export interface LastHopRow {
    value: string;
    node: RouteNode;
    count: number;
    first: number;
    last: number;
    minutes: number[];
}

export interface RouteHistory {
    chains: ChainEntry[];
    rare_count: number;
    covered_ms: number;
    unknown_before?: number | null;
    last_hops?: LastHopRow[];
    stripe: StripeRun[];
    minutes_with_frames: number;
    minutes_deviating: number;
    deviating_pct: number | null;
    banner: boolean;
    changes: RouteChange[];
    complete: boolean;
    /** Start of the raw values; before it the history only has the stored chain. */
    raw_from?: number;
}

export interface DeviceRouting {
    instance_id: string;
    ieee: string;
    name: string | null;
    role: string | null;
    generated_at: number;
    live: boolean;
    period: MetricPeriod | "2h" | null;
    auto_period: { reason: string; changes: number; window_ms: number; short_view_changes: number } | null;
    start: number;
    end: number;
    capabilities: { hops: string | null; route_records: string | null; join_parent: string | null };
    hops: HopInfo;
    last_hop: {
        state: "ok" | "no_data" | "not_supported";
        latest: { value: string; name: string | null; observed_at: number; age_ms: number } | null;
        total: number;
        shares: LastHopShare[];
    };
    route: {
        relays: RouteNode[];
        hops: number;
        observed_at: number;
        first_seen: number;
        age_ms: number;
        records: number | null;
        reliability: Reliability;
        stale_reason: string | null;
    } | null;
    parent: ParentInfo;
    path: DevicePath;
    history: RouteHistory;
    route_searches: { count: number };
}

export interface LinkSummary {
    state: string;
    reason: string | null;
    lqi_mean: number | null;
    level: LqiLevel | null;
    n: number | null;
}

export interface ResponseSummary {
    state: string;
    reason: string | null;
    p50: number | null;
    p95: number | null;
    n: number | null;
}

export interface RouterDevice {
    ieee: string;
    name: string | null;
    share: number;
    count: number;
    total: number;
    last_used: number | null;
    dependency: "dependent" | "occasional";
    /** Depends on this router without an observed alternative; ``hint`` for end devices. */
    critical?: "finding" | "hint" | null;
}

export interface RouterUsage {
    ieee: string;
    name: string | null;
    role: string | null;
    uses: number | null;
    observed: number | null;
    occasional: number | null;
    messages: number | null;
    last_used: number | null;
    bottleneck: boolean | null;
    /** The profile says that the device is cut from power regularly. */
    regularly_unpowered?: boolean;
    critical_dependents: number | null;
    critical_hints?: number | null;
    link: LinkSummary;
    response_time: ResponseSummary;
    devices: RouterDevice[] | null;
}

export interface CriticalDependency {
    ieee: string;
    name: string | null;
    role?: string | null;
    level?: "finding" | "hint";
    router: string;
    router_name: string | null;
}

export interface RoutersResult {
    instance_id: string;
    period: MetricPeriod | null;
    start: number;
    end: number;
    complete: boolean;
    generated_at: number;
    state: "ok" | "not_supported" | "no_data";
    reason: string | null;
    settings: {
        dependency_min_share_pct: number;
        dependency_min_messages: number;
        dependency_max_age_h: number;
        bottleneck_pct: number;
    };
    routers: RouterUsage[];
    without_observed_traffic: Array<{
        ieee: string;
        name: string | null;
        note: "no_forwarded_traffic_observed" | "seen_only_in_route_records";
        link: LinkSummary;
        response_time: ResponseSummary;
    }>;
    unresolved: Array<{ label: string; count: number; devices: RouterDevice[] }>;
    devices_with_path_data: number;
    frames: number;
    direct_frames: number;
    direct_share: number | null;
    bottlenecks: string[];
    critical_dependencies: CriticalDependency[];
}

/** routing/performance: single answers up to 48 h, hourly counts per way beyond. */
export const PERFORMANCE_PERIODS = ["1h", "24h", "48h", "7d", "14d"] as const;
export type PerformancePeriod = (typeof PERFORMANCE_PERIODS)[number];

/** Response times in ms; null below ``settings.min_answers`` answers. */
export interface Timing {
    n: number;
    p50: number | null;
    p95: number | null;
}

/** Answers that came back over one last hop. */
export interface WayTiming extends Timing {
    last_hop: RouteNode;
    share: number;
}

export interface PerformanceDevice {
    ieee: string;
    name: string | null;
    ways: WayTiming[];
    comparison: {
        result: "usual_is_fastest" | "about_equal" | "other_is_faster";
        last_hop: RouteNode;
        gain_ms: number;
    };
}

export interface WayChange {
    at: number;
    ieee: string;
    name: string | null;
    from: RouteNode;
    to: RouteNode;
    before_ms: number;
    after_ms: number;
}

export interface PerformanceResult {
    instance_id: string;
    period: PerformancePeriod | null;
    start: number;
    end: number;
    generated_at: number;
    complete: boolean;
    gaps: Array<{ reason: string; from: number | null; to: number | null }>;
    /** `hourly`: medians and p95 from hourly counts, at most 5 % off. */
    basis: "raw" | "hourly";
    state: "ok" | "not_supported" | "no_data";
    reason: string | null;
    settings: { min_answers: number };
    response_time: Timing;
    answers: { total: number; with_last_hop: number; devices: number };
    devices: PerformanceDevice[];
    devices_single_way: number;
    devices_too_few: number;
    hops: Array<Timing & { hops: number; estimated: boolean }>;
    last_hops: Array<Timing & { last_hop: RouteNode; devices: number }>;
    /** `count` covers the period, `timed` and `items` only from `timed_from` on. */
    changes: { count: number; devices: number; timed_from: number; timed: number; items: WayChange[] };
    route_searches: {
        count: number;
        /** Of `count`: silent times of devices whose profile says "regularly unpowered". */
        unpowered: number;
        devices: Array<{
            ieee: string;
            name: string | null;
            count: number;
            /** Of `count`: while nothing was heard from the device for at least 15 minutes. */
            silent: number;
            regularly_unpowered: boolean;
            last: number;
        }>;
    };
}
