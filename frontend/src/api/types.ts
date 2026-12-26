// Shapes of the core API v1 as far as the frontend reads them (docs/API.md).
// Only fields the views use are typed; everything else stays unknown.

import type { CoreSelfDiagnosis, InstanceSelfDiagnosis } from "./infrastructure-types.ts";

export type ErrorCode =
    | "invalid_request"
    | "unsupported_version"
    | "unknown_command"
    | "forbidden"
    | "not_found"
    | "unavailable"
    | "timeout"
    | "internal"
    // Raised by the frontend itself when the UI connection is down.
    | "disconnected";

export interface ApiResponse<T = unknown> {
    api_version: number;
    id: string;
    ok: boolean;
    result?: T;
    error?: { code: string; message: string };
}

export interface ApiEvent {
    api_version: number;
    type: string;
    data: Record<string, unknown>;
}

/** Error of one command, keeps the stable code apart from the human message. */
export class ApiCallError extends Error {
    readonly code: ErrorCode;
    constructor(code: ErrorCode, message: string) {
        super(message);
        this.code = code;
        this.name = "ApiCallError";
    }
}

export interface TransportStateInfo {
    connected: boolean;
    since: number | null;
    problem: string | null;
    message: string | null;
}

export interface Capability {
    name: string;
    state: "available" | "limited" | "unsupported" | "unknown";
    detected_at: number;
    reason: string | null;
}

export interface IngestStats {
    batches_accepted: number;
    batches_duplicate: number;
    batches_retained_ignored: number;
    batches_rejected: number;
    batches_lost: number;
    batches_late: number;
    batches_bad_time: number;
    collector_dropped_events: number;
    events_accepted: number;
    events_invalid: number;
    events_unknown_type: number;
    events_bad_time: number;
    events_unresolved_device: number;
    events_late_address: number;
    observations_created: number;
    internal_errors: number;
    last_batch_at: number | null;
    last_rejection: string | null;
}

/** State of the ZHA access; ``null`` with Zigbee2MQTT (docs/API.md). */
export interface ZhaStatus {
    /** ``null``: unknown, e.g. while Home Assistant starts. */
    online: boolean | null;
    /** The option "extended ZHA diagnosis" is on. */
    extended: boolean;
    version: string | null;
    /** Whether this version was checked with AZD; ``null`` when the version is unknown. */
    version_tested: boolean | null;
    radio: string | null;
    /** Parts AZD could not read with this version of ZHA. */
    missing: string[];
    snapshot_at: number | null;
}

export interface InstanceStatus {
    id: string;
    name: string;
    base_topic: string;
    /** Where the data comes from and what AZD offers with it (absent on older cores). */
    backend?: string;
    features?: string[];
    zha?: ZhaStatus | null;
    transport: string | null;
    connection: TransportStateInfo | null;
    devices: number;
    /** Devices outside Zigbee2MQTT left out by the setting (absent on older cores). */
    hidden_devices?: number;
    ingest: IngestStats;
    capabilities: Capability[];
    /** Judgement of the collector stream by the core (absent on older cores). */
    collector?: { state: "active" | "quiet" | "none"; active_window_s: number };
    /** Bridge mirror summary (absent on older cores). */
    bridge?: BridgeSummary;
    /** Collector installation from the interface (absent on older cores). */
    collector_install?: CollectorInstall;
    /** Self-diagnosis of the instance (absent on older cores). */
    self_diagnosis?: InstanceSelfDiagnosis;
}

/** Judgement of the installed collector against the one shipped with AZD. */
export type CollectorInstallState =
    | "current"
    | "update_available"
    | "newer_installed"
    | "modified"
    | "not_installed"
    | "unknown"
    | "unknown_version"
    | "bundle_missing";

/** Running or last installation, update or removal (docs/API.md). */
export interface CollectorOperation {
    action: "install" | "update" | "remove";
    phase: "sending" | "verifying" | "confirmed" | "failed" | "timeout";
    version: string | null;
    reason: string | null;
    error: string | null;
    started_at: number;
    finished_at: number | null;
}

export interface CollectorInstall {
    bundle: { version: string; sha256: string; size: number } | null;
    extensions_known: boolean;
    installed: {
        name: string;
        version: string | null;
        sha256: string;
        matches_bundle: boolean;
        /** Same code as the shipped collector, perhaps under another version number. */
        same_code?: boolean;
    } | null;
    running_version: string | null;
    other_copies: string[];
    external_js: boolean | null;
    state: CollectorInstallState;
    /** Why AZD cannot install now (reason code), null if it can try. */
    blocked: string | null;
    operation: CollectorOperation | null;
}

export interface StorageStatus {
    backend?: string;
    ready?: boolean;
    failure?: string | null;
    /** A damaged database file moved aside (file name only) and why. */
    set_aside?: string | null;
    set_aside_reason?: string | null;
    state?: string;
    paused?: boolean;
    path?: string;
    size_bytes?: number;
    used_bytes?: number;
    max_size_bytes?: number;
    rows?: Record<string, number>;
    oldest?: { raw: number | null; events: number | null };
    buffered_observations?: number;
    dropped_observations?: number;
    dropped_events?: number;
    write_errors?: number;
    last_error?: { kind?: string; message?: string } | string | null;
    last_flush_at?: number | null;
    last_maintenance_at?: number | null;
    [key: string]: unknown;
}

export interface SystemStatus {
    version: string;
    api_version: number;
    schema_version?: number;
    config_schema_version?: number;
    collector_contract_version?: number;
    /** Versions below the core (settings tab "Info"; newer cores). */
    platform?: { python?: string; sqlite?: string };
    mode: "production" | "replay" | "test";
    started: boolean;
    generated_at?: number;
    storage: StorageStatus;
    instances: InstanceStatus[];
    /** Storage medium, write rate, active tasks (absent on older cores). */
    self_diagnosis?: CoreSelfDiagnosis;
}

export interface InstanceConfig {
    id: string;
    name: string;
    base_topic: string;
}

export interface StorageSettingsResult {
    settings: Record<string, number>;
    limits: Record<string, { min: number; max: number }>;
    /** Retention the size limit actually leaves (hours raw, days otherwise); null: the setting holds. */
    effective_retention?: Record<string, number | null> | null;
    /** Named sets of settings ("standard", "sd_card") and the one the settings match. */
    profiles?: Record<string, Record<string, number>>;
    profile?: string;
}

export interface DiscoveredInstance {
    base_topic: string;
    version: string | null;
    coordinator: string | null;
    configured: boolean;
}

// --- Bridge mirror and device management (read only; docs/API.md) ---------

export interface BridgeSummary {
    instance_id?: string;
    received: boolean;
    state: "online" | "offline" | null;
    state_at: number | null;
    version: string | null;
    coordinator: { type: string | null; ieee: string | null; revision: string | null } | null;
    network: { channel: number | null; pan_id: number | null; extended_pan_id: string | null } | null;
    log_level: string | null;
    permit_join: boolean | null;
    permit_join_end: number | null;
    restart_required: boolean | null;
    availability_enabled: boolean | null;
    last_seen_enabled: boolean | null;
    devices: number | null;
    routers: number | null;
    end_devices: number | null;
    offline: number | null;
    groups: number | null;
    info_at: number | null;
    devices_at: number | null;
    groups_at: number | null;
    last_device_message: { at: number; ieee: string; name: string | null } | null;
    dropped?: number;
}

export type DeviceType = "Coordinator" | "Router" | "EndDevice";

export interface DeviceEntry {
    ieee: string;
    name: string | null;
    nwk: number | null;
    address_changes: number;
    /** UTC ms of the last new address the collector reported (join, rejoin). */
    address_since: number | null;
    in_inventory: boolean;
    type: DeviceType | null;
    power_source: string | null;
    battery_powered: boolean | null;
    manufacturer: string | null;
    model: string | null;
    model_id: string | null;
    vendor: string | null;
    description: string | null;
    supported: boolean | null;
    disabled: boolean | null;
    interview_state: string | null;
    availability: "online" | "offline" | null;
    /** Battery below the threshold of the core; the level itself is not delivered. */
    battery_low: boolean | null;
    linkquality: number | null;
    last_seen: number | null;
    last_seen_source: "collector" | "z2m" | null;
    area: string | null;
    area_source: string | null;
}

export interface SourcedValue<T = unknown> {
    value: T | null;
    source: string | null;
}

/** Answer of device/get; the UI leaves out what it does not show (diagnostics, last_seen). */
export interface DeviceDetail {
    instance_id?: string;
    ieee: string;
    in_inventory: boolean;
    fields: Record<string, SourcedValue>;
    availability: { value: "online" | "offline" | null; at: number | null; source: string | null };
    battery_low: boolean | null;
    addresses: Array<{ nwk: number; from: number; to: number | null }>;
    /** Property names "Read from device" can ask for; empty: nothing readable. */
    readable?: string[];
    /** Values read straight from their cluster when `readable` is empty. */
    direct_readable?: string[];
    groups: Array<{ id: number; name: string | null; endpoint: number | null }>;
    address_changes: number;
}

export type BindingTarget =
    | { type: "endpoint"; ieee: string | null; endpoint: number | null; name: string | null; is_coordinator: boolean }
    | { type: "group"; id: number; name: string | null };

export interface Reporting {
    cluster: string;
    attribute: string;
    min_interval_s: number | null;
    max_interval_s: number | null;
    reportable_change: unknown;
}

export interface EndpointInfo {
    endpoint: number;
    clusters: { input: string[]; output: string[] };
    bindings: Array<{ cluster: string; target: BindingTarget }>;
    reportings: Reporting[];
    scenes: Array<{ id: number; name: string }>;
}

export interface DeviceBindings {
    endpoints: EndpointInfo[];
    bound_by: Array<{
        ieee: string;
        name: string | null;
        endpoint: number | null;
        cluster: string;
        target_endpoint: number | null;
    }>;
}

export interface BindingEntry {
    source: { ieee: string; name: string | null; endpoint: number | null };
    cluster: string;
    target: BindingTarget;
    orphaned: boolean;
}

export interface GroupEntry {
    id: number;
    name: string | null;
    members: Array<{ ieee: string; endpoint: number | null; name: string | null }>;
    scenes: Array<{ id: number; name: string }>;
}

export interface DiagnosticEventInfo {
    id: string;
    instance_id: string;
    type: string;
    at: number;
    certainty: string;
    summary: string;
    devices: string[];
    details?: Record<string, unknown>;
    /** Related events share this id; null when alone. */
    correlation_id?: string | null;
}

export interface EventPage {
    events: DiagnosticEventInfo[];
    next_cursor: string | null;
}

// --- Writing device management (docs/API.md) ------------------------------------

/** Result of a command sent to Zigbee2MQTT. */
export interface ActionResult {
    status: "confirmed" | "rejected" | "pending";
    /** Text of Zigbee2MQTT when it rejected the request. */
    error: string | null;
    data: { clusters?: string[]; failed?: string[]; id?: number; restart_required?: boolean };
    elapsed_ms: number | null;
}

export type ReadState =
    "waiting" | "running" | "answered" | "no_answer" | "failed" | "expired" | "cancelled" | "not_readable";

/** "Vom Gerät abrufen" of one device. */
export interface ReadResult {
    instance_id: string;
    ieee: string;
    state: ReadState;
    battery: boolean;
    requested_at: number;
    expires_at: number | null;
    started_at: number | null;
    finished_at: number | null;
    response_ms: number | null;
    attributes: {
        total: number;
        sent: number;
        answered: number;
        failed: number;
        answered_names: string[];
        failed_names: string[];
        unanswered_names: string[];
    };
    reason: { code: string; status: string | null } | null;
    /** Last ping before the read; null: not pinged. */
    ping?: { ok: boolean; ms: number | null; code: string | null } | null;
    /** Task of the read in "Aufgaben". */
    task_id?: string | null;
}

export interface CommandInfo {
    name: string;
    kind: "query" | "action";
    permission: "read" | "write";
    impact: "none" | "passive" | "active" | "disruptive";
    description: string;
}

export interface SystemInfo {
    version: string;
    api_version: number;
    commands: CommandInfo[];
}

// -- Tasks (docs/API.md "Tasks and history") --------------------------------------------

export type TaskState = "waiting" | "running" | "succeeded" | "failed" | "cancelled" | "timed_out";

export interface TaskInfo {
    id: string;
    type: string;
    instance_id: string;
    impact: "none" | "passive" | "active" | "disruptive";
    origin: "azd" | "observed";
    target: { ieee?: string } & Record<string, unknown>;
    state: TaskState;
    created_at: number;
    started_at: number | null;
    finished_at: number | null;
    wait:
        | ({ code: string; task_id?: string; type?: string; expires_at?: number | null } & Record<string, unknown>)
        | null;
    /** ``mode`` "not_streamed": Zigbee2MQTT asks all routers itself and reports no progress meanwhile. */
    progress: { done: number; total: number; mode?: string } | null;
    /** Time shares in ms; null = not measured. */
    times: {
        total_ms: number | null;
        queue_ms?: number;
        wake_ms?: number;
        response_ms?: number | null;
        radio_ms?: number | null;
        z2m_ms?: number | null;
        radio_reason?: string;
        total_reason?: string;
    };
    result: Record<string, unknown> | null;
    reason: { code: string; status: string | null } | null;
    /** 1-based place in the radio queue (active tasks only). */
    queue_position?: number | null;
}

export interface RadioHolder {
    task_id: string;
    type: string | null;
    since: number | null;
    waiting: string[];
}

export interface TaskList {
    tasks: TaskInfo[];
    radio: Record<string, RadioHolder>;
    recent: TaskInfo[];
    recovered: TaskInfo[];
    types: Array<{ name: string; impact: string; description: string }>;
    persistent: boolean;
    journal_error: string | null;
}

export interface TaskHistoryPage {
    tasks: TaskInfo[];
    next_cursor: string | null;
    total: number;
    persistent: boolean;
}
