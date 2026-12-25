// Answers of the infrastructure and coordinator commands (docs/API.md,
// "Infrastructure and coordinator"). The frontend shows them; it computes nothing.

export type SegmentName = "radio" | "coordinator_queue" | "z2m" | "mqtt" | "azd" | "ha";
export type SegmentState = "ok" | "disturbed" | "no_data" | "not_measured";

export interface PathSegment {
    segment: SegmentName;
    state: SegmentState;
    reason: string | null;
    n: number;
    p50: number | null;
    p95: number | null;
    provenance: "measured" | "estimated" | "not_measured";
    method: string;
    observed_at: number | null;
    /** Oldest sample still kept: the real start of the coverage. */
    oldest_at?: number | null;
    window_ms: number;
}

export interface Incident {
    kind: string;
    type: string;
    certainty: "observed" | "suspected";
    since: number;
    correlation_id: string;
    devices: string[];
    details: Record<string, unknown>;
}

export interface FlagValues {
    z2m_processing: { n: number; p50: number | null; p95: number | null; max: number | null };
    loop_lag: { windows: number; p50: number | null; p99: number | null; max: number | null; estimated: boolean };
    mqtt_transit: { n: number; p50: number | null; p95: number | null; max: number | null; estimated: boolean };
}

export interface InfrastructurePath {
    instance_id: string;
    generated_at: number;
    window_ms: number;
    segments: PathSegment[];
    flags: string[];
    flag_values: FlagValues;
    flag_reference: Record<string, number>;
    incidents: Incident[];
}

export interface CoordinatorState {
    state: "ok" | "unresponsive" | "unknown";
    reason: string | null;
    type: string | null;
    firmware_revision: string | null;
}

export interface HealthCheckResult {
    reachable: boolean;
    healthy: boolean | null;
    reason: string | null;
    error?: string | null;
    elapsed_ms?: number;
    timeout_s: number;
    checked_at: number;
}

export interface CoordinatorCheckResult {
    state: "healthy" | "missing_routers" | "timeout" | "read_failed" | "unavailable";
    missing_routers: Array<{ ieee: string; name: string | null }> | null;
    count?: number;
    error?: string | null;
    elapsed_ms?: number;
    checked_at: number;
}

export interface CoordinatorInfo {
    instance_id: string;
    received_at: number | null;
    z2m_version: string | null;
    herdsman_version: string | null;
    coordinator: {
        type: string | null;
        ieee: string | null;
        firmware_revision: string | null;
        firmware_release: string | null;
        product: number | null;
        transport_rev: number | null;
        ezsp_version: number | null;
    };
    network: { channel: number | null; pan_id: number | null; extended_pan_id: string | null };
    mode: { adapter: string | null; connection: "serial" | "tcp" | null };
    zerostack: "suspected" | "confirmed" | "not_zerostack" | null;
    zerostack_telemetry: ZsTelemetry;
    bridge_state: string | null;
    state: CoordinatorState;
    health: { received_at: number | null; stale: boolean; stale_after_ms: number };
    health_check: HealthCheckResult | null;
    coordinator_check: CoordinatorCheckResult | null;
    /** Coordinator card from host entities (HA only); older cores omit it. */
    host_card?: HostCard;
}

export type HostCardRole = "connection_mode" | "uptime" | "firmware" | "firmware_update" | "board_temperature";

export interface HostCardValue {
    role: HostCardRole;
    name: string | null;
    kind: "text" | "duration" | "number" | "update" | "binary";
    /** ``binary``: state of a binary sensor (``true`` = on), translated by its device class. */
    value: string | number | boolean | { available: boolean; installed: string | null; latest: string | null } | null;
    unit: string | null;
    available: boolean;
    provenance: "host_entity";
    observed_at: number | null;
    /** Only with ``kind: "binary"``. */
    device_class?: string | null;
}

export interface HostCard {
    state: "unsupported" | "not_configured" | "available" | "unavailable";
    reason: string | null;
    values: HostCardValue[];
}

export interface BridgeHealth {
    instance_id: string;
    received_at: number | null;
    stale: boolean;
    stale_after_ms: number;
    health: {
        healthy: boolean | null;
        process: { uptime_s: number | null; memory_percent: number | null };
        os: { load_average: number[] | null; memory_percent: number | null };
        mqtt: { connected: boolean | null; queued: number | null; received: number | null; published: number | null };
        devices: Record<string, Record<string, number | null>>;
    } | null;
}

export type CollectorDataState = "receiving" | "quiet" | "unknown" | "setting_up" | "installed_no_data";

/** ``self_diagnosis`` of one instance in ``system/status``. */
export interface InstanceSelfDiagnosis {
    broker: {
        connected: boolean | null;
        since: number | null;
        problem: string | null;
        dropped: number | null;
        /** Waiting messages and the bound of the queue; null without an own queue. */
        queued?: number | null;
        queue_limit?: number | null;
    };
    z2m: { state: string | null; since: number | null; health_check: HealthCheckResult | null };
    coordinator: CoordinatorState;
    interfaces: {
        diagnostics: {
            state: CollectorDataState;
            cause: string | null;
            last_batch_at: number | null;
            installed_seen_at: number | null;
            setup_s: number;
        };
        management: { state: string; reason: string | null } | null;
    };
    messages_per_min: {
        mqtt: number | null;
        collector_observations: number | null;
        window_min: number;
        /** Full minutes counted so far; "too_little_data" until the window is full. */
        covered_min?: number;
        state?: "ok" | "too_little_data";
    };
    last_telemetry_at: number | null;
    processing_ms: { n: number; p50: number | null; p95: number | null; window_min: number };
    gaps: {
        batches_lost: number | null;
        collector_dropped_events: number | null;
        transport_dropped: number | null;
        last_gap_at: number | null;
    };
    incidents: Incident[];
    flags: string[];
    errors: {
        ingest_internal: number | null;
        infrastructure_failures: number;
        diagnosis_failures: number | null;
    };
    warnings: string[];
    versions: {
        collector: string | null;
        z2m: string | null;
        herdsman: string | null;
        coordinator_firmware: string | null;
        /** Everything known about the coordinator (settings tab "Info"; newer cores). */
        coordinator?: {
            type?: string | null;
            ieee?: string | null;
            firmware_revision?: string | null;
            firmware_release?: string | null;
            product?: number | null;
            transport_rev?: number | null;
            ezsp_version?: number | null;
            adapter?: string | null;
            connection?: "serial" | "tcp" | null;
            zerostack?: string | null;
        };
    };
}

export type MediumKind = "sd_card" | "emmc" | "nvme" | "ssd" | "hdd" | "usb" | "virtual" | "unknown";

/** Core-wide ``self_diagnosis`` in ``system/status``. */
export interface CoreSelfDiagnosis {
    medium: { medium: MediumKind; certain: boolean; disk: string | null; reason: string | null } | null;
    writes: { bytes_per_day: number | null; reason: string | null; scope: string } | null;
    hint: {
        code: string;
        medium: MediumKind;
        raw_retention_hours: number;
        /** Profile in use: "standard", "sd_card" or "custom". */
        profile?: string | null;
        /** Values of the suggested profile "sd_card". */
        suggested?: { raw_retention_hours: number; flush_interval_s: number };
    } | null;
    /** Disk wear in percent from the HA Supervisor (HA OS only). */
    disk_life: { disk_life_time: number; source: string } | null;
    evaluations: number;
    failures: number;
    active_tasks: number;
}

export interface InfraSettingField {
    kind: "integer";
    default: number;
    min: number;
    max: number;
    unit: string;
    origin: string;
    origin_note: string | null;
}

/** ``infrastructure/settings``: stored values, effective values and field descriptions. */
export interface InfraSettings {
    settings: Record<string, number>;
    effective: Record<string, { value: number; source: "configured" | "default" }>;
    fields: Record<string, InfraSettingField>;
}

/** ZeroStack detection and telemetry of an instance (``zerostack/status``). */
export interface ZsTelemetry {
    /** unavailable, not_checked, off, starting, on, unsupported, refused or error. */
    state: string;
    /** With unavailable: no_collector, waiting, collector_outdated, not_zstack or not_zerostack. */
    reason: string | null;
    detected?: "unknown" | "yes" | "no" | "unavailable" | null;
    checked_at?: number | null;
    check_error?: string | null;
    wanted?: boolean;
    topo_interval?: number;
    can_check?: boolean;
    have?: number | null;
    nodes?: number | null;
    topo_at?: number | null;
    topo_n?: number | null;
    /** Reading paused after failures; with ``*_retry_at`` it is tried again then. */
    topo_off?: boolean | null;
    dup_off?: boolean | null;
    /** Why the last reading failed: timeout, slow_answer, status_0xNN, malformed, cursor, pages. */
    topo_error?: string | null;
    dup_error?: string | null;
    topo_fails?: number | null;
    dup_fails?: number | null;
    topo_retry_at?: number | null;
    dup_retry_at?: number | null;
    dup_overflow?: number;
    /** Set by zerostack/check and zerostack/settings/update: whether the collector answered in time. */
    answered?: boolean;
}

/** Coordinator telemetry of one device (``zerostack/devices``). */
export interface ZsDevice {
    source: "coordinator_zerostack";
    link: {
        n: number;
        sent: number;
        fail: number;
        noack: number;
        aps: number;
        retried: number;
        retried_pct: number | null;
        rssi: { n: number; mean: number; min: number | null; last: number | null } | null;
    } | null;
    topo: {
        last_hop: string | null;
        rssi: number;
        lqi: number;
        hops: number | null;
        hops_kind: number | null;
        age_s: number | null;
        at: number;
    } | null;
    dup: { aps: number; nwk: number } | null;
    direct: boolean | null;
    notes: string[];
    period_ms: number;
}

export interface ZsDevices {
    instance_id: string;
    state: string;
    /** The device table is read on schedule (judged by the core's clock). */
    topo_fresh?: boolean;
    devices: Record<string, ZsDevice>;
    period_ms: number;
}

/** Totals and shares of ZeroStack telemetry over a time span (zerostack/history). */
export interface ZsFigures {
    n: number;
    sent: number;
    fail: number;
    noack: number;
    aps: number;
    retried: number;
    /** Frames sent with 0, 1, 2 and 3 MAC retries. */
    mac: [number, number, number, number];
    retried_pct: number | null;
    noack_pct: number | null;
    rssi_mean: number | null;
    rssi_min: number | null;
    dup_aps: number;
    dup_nwk: number;
    topo_n: number;
    topo_rssi_mean: number | null;
    topo_rssi_min: number | null;
    topo_lqi_mean: number | null;
    topo_direct_pct: number | null;
}

export interface ZsHistoryBucket extends ZsFigures {
    /** Start of the bucket (epoch ms). */
    t: number;
    last_hop?: string | null;
    dup_overflow?: number;
}

export interface ZsHistory {
    period: string;
    start: number;
    end: number;
    resolution_ms: number;
    ieee: string | null;
    source: string;
    /** False when older data was purged inside the span or values were dropped. */
    complete: boolean;
    purged_before: number | null;
    buckets: ZsHistoryBucket[];
    summary: ZsFigures;
    /** ``dropped``: values the storage could not keep (a gap in the span). */
    instance: { dup_overflow: number; topo_reads: number; topo_entries_max: number; dropped?: number };
    /** Without ``ieee``: devices with the most retries (enough frames only). */
    devices?: (ZsFigures & { ieee: string })[];
    device_count?: number;
}
