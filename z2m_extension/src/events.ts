/**
 * Raw events of collector contract v1 (docs/SAMMLER_VERTRAG.md). The collector only
 * reports what it saw; every interpretation (hop estimates, address timelines,
 * ratings) happens in the core.
 */

export type CapabilityState = "available" | "limited" | "unsupported" | "unknown";

export type Outcome = "ok" | "timeout" | "no_route" | "no_ack" | "expired" | "busy" | "other";

export interface FrameRx {
    type: "frame_rx";
    t: number;
    nwk: number;
    ieee?: string;
    lqi?: number;
    last_hop?: number;
    radius?: number;
    broadcast?: boolean;
    /** Source endpoint and ZCL TSN of a frame the device originated (report numbering), always together. */
    src_ep?: number;
    zcl_tsn?: number;
}

/** Why a data request ended without an AF_DATA_CONFIRM status. */
export type ConfirmFailure = "no_confirm" | "srsp_timeout" | "srsp_rejected" | "error";

/** One data request of a send attempt: either its AF_DATA_CONFIRM status (Z-Stack range) or a failure. */
export interface Confirm {
    ms: number;
    status?: number;
    failure?: ConfirmFailure;
    /** With `srsp_rejected`: the Z-Stack status of the SRSP that rejected the data request. */
    srsp_status?: number;
}

export interface RequestDone {
    type: "request_done";
    t: number;
    ieee: string;
    outcome: Outcome;
    rtt_ms?: number;
    queue_ms?: number;
    retries?: number;
    confirms?: Confirm[];
    /** Last hop and radius of the frame that carried the answer (only `ok`, as in `frame_rx`). */
    last_hop?: number;
    radius?: number;
}

export interface RouteRecord {
    type: "route_record";
    t: number;
    nwk: number;
    relays: number[];
    /** EmberZNet: link quality and RSSI (dBm) of the hop that handed the record to the coordinator. */
    last_hop_lqi?: number;
    last_hop_rssi?: number;
}

export interface AddressSeen {
    type: "address_seen";
    t: number;
    ieee: string;
    nwk: number;
}

export interface Capabilities {
    type: "capabilities";
    t: number;
    caps: Record<string, CapabilityState>;
    reasons: Record<string, string>;
}

export interface CoordinatorReset {
    type: "coordinator_reset";
    t: number;
    reason: number;
    transport_rev?: number;
    product_id?: number;
    major_rel?: number;
    minor_rel?: number;
    hw_rev?: number;
    expected?: boolean;
}

export interface DeviceJoin {
    type: "device_join";
    t: number;
    ieee: string;
    nwk: number;
    parent: number;
    /** Where the join came from; absent means Z-Stack ZDO_TC_DEV_IND. */
    source?: "ember";
}

export interface StatePublished {
    type: "state_published";
    t: number;
    ieee: string;
    proc_ms: number;
}

export interface TransportErrors {
    type: "transport_errors";
    t: number;
    fcs: number;
    length: number;
}

/** EmberZNet: the NCP's verdict on one unicast (ezspMessageSentHandler), SLStatus value range. */
export interface MessageSent {
    type: "message_sent";
    t: number;
    nwk: number;
    ieee?: string;
    status: number;
    /** From ezspSendUnicast to this callback, when the send was observed. */
    ms?: number;
}

/** EmberZNet: growth of the host's ASH error counters since the previous report. */
export interface AshErrors {
    type: "ash_errors";
    t: number;
    counts: Record<string, number>;
}

/** EmberZNet: the serial link to the NCP failed and herdsman gives up on it. */
export interface NcpError {
    type: "ncp_error";
    t: number;
    /** `ash`: the ASH layer reported a fatal error; `ezsp`: the EZSP layer asked for a reset. */
    source: "ash" | "ezsp";
    /** EzspStatus value. */
    status: number;
}

/** EmberZNet: stack status callback (SLStatus value range, e.g. network up or down). */
export interface StackStatus {
    type: "stack_status";
    t: number;
    status: number;
}

/** EmberZNet: a network status (route error) command about `nwk`, code as in the Zigbee specification. */
export interface NetworkStatus {
    type: "network_status";
    t: number;
    nwk: number;
    ieee?: string;
    code: number;
}

/** Whether the coordinator runs SMLIGHT ZeroStack (SYS_PING capability MT_CAP_ZS), see zerostack.ts. */
export type ZsDetected = "unknown" | "yes" | "no" | "unavailable";
/** Negotiation state of the opt-in coordinator telemetry. */
export type ZsState = "off" | "starting" | "on" | "unsupported" | "refused" | "error";

/** ZeroStack detection and telemetry state, with the echo of the setting the core sent. */
export interface ZeroStackStatus {
    type: "zerostack";
    t: number;
    detected: ZsDetected;
    /** When the last check (ping) answered or failed. */
    checked_at?: number;
    /** Why the last check failed (no answer), absent after a good answer. */
    check_error?: string;
    telemetry: boolean;
    topo_interval: number;
    state: ZsState;
    /** Granted capability bits, offered features and node count of SYS_ZS_CAPS. */
    have?: number;
    features?: number;
    nodes?: number;
    /** Last complete topology dump. */
    topo_at?: number;
    topo_n?: number;
    /**
     * Reading paused after three failures in a row; it is tried again at `topo_retry_at`
     * (`dup_retry_at`) with a growing gap. Collectors before this field paused for the run.
     */
    topo_off?: boolean;
    dup_off?: boolean;
    /** Why the last reading failed (short code, e.g. `timeout`, `status_0x01`), absent after a good one. */
    topo_error?: string;
    dup_error?: string;
    /** Failures in a row of the reading. */
    topo_fails?: number;
    dup_fails?: number;
    /** When a paused reading is tried next. */
    topo_retry_at?: number;
    dup_retry_at?: number;
}

/** First-hop delivery of the commands sent to one device in one window (extended AF_DATA_CONFIRM). */
export interface ZsLink {
    type: "zs_link";
    t: number;
    ieee: string;
    n: number;
    sent: number;
    fail: number;
    noack: number;
    aps: number;
    /** Sent frames by MAC retries of the first hop: 0, 1, 2, 3 or more. */
    mac: [number, number, number, number];
    rssi_n: number;
    rssi_sum: number;
    rssi_min?: number;
    rssi_last?: number;
}

export interface ZsTopologyEntry {
    ieee: string;
    /** IEEE of the last hop, "self" when the coordinator hears the device directly, null when unknown. */
    last_hop: string | null;
    rssi: number;
    lqi: number;
    hops?: number;
    hops_kind?: number;
    age_s?: number;
}

/** The coordinator's own device table at the time of reading. */
export interface ZsTopology {
    type: "zs_topology";
    t: number;
    generation: number;
    pages: number;
    entries: ZsTopologyEntry[];
}

/** Repeats the coordinator dropped since the previous read. */
export interface ZsDuplicates {
    type: "zs_duplicates";
    t: number;
    overflow: number;
    entries: Array<{ ieee: string; aps: number; nwk: number }>;
}

export type CollectorEvent =
    | FrameRx
    | RequestDone
    | RouteRecord
    | AddressSeen
    | Capabilities
    | CoordinatorReset
    | DeviceJoin
    | StatePublished
    | TransportErrors
    | MessageSent
    | AshErrors
    | NcpError
    | StackStatus
    | NetworkStatus
    | ZeroStackStatus
    | ZsLink
    | ZsTopology
    | ZsDuplicates;

const IEEE = /^0x[0-9a-f]{16}$/;

/** The IEEE address in contract form (lower case, `0x` prefix), or null. */
export function ieeeOf(value: unknown): string | null {
    if (typeof value !== "string") return null;
    const lower = value.toLowerCase();
    return IEEE.test(lower) ? lower : null;
}

/** A network address 0..65535, or null. */
export function nwkOf(value: unknown): number | null {
    return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 0xffff ? value : null;
}

/** An integer within [min, max], or null. */
export function intIn(value: unknown, min: number, max: number): number | null {
    return typeof value === "number" && Number.isInteger(value) && value >= min && value <= max ? value : null;
}

/** Milliseconds rounded to 0.1, never negative. */
export function ms(value: number): number {
    return Math.max(0, Math.round(value * 10) / 10);
}
