// Infrastructure, coordinator and self-diagnosis of the fake server: answers
// infrastructure/*, coordinator/*, bridge/health(_check) like the core and adds
// self_diagnosis to system/status. ?infra=incident shows an open coordinator hang and a
// flag; ?infra=sd an SD card with the hint. Tests drive the rest through
// window.azdTest.server.infra. Invented values only; no network key anywhere.

import type {
    BridgeHealth,
    CoordinatorCheckResult,
    CoordinatorInfo,
    CoreSelfDiagnosis,
    HealthCheckResult,
    HostCard,
    InfraSettings,
    InfrastructurePath,
    InstanceSelfDiagnosis,
    ZsDevice,
    ZsDevices,
    ZsFigures,
    ZsHistory,
    ZsTelemetry,
} from "../../src/api/infrastructure-types.ts";
import type { ApiEvent, DiagnosticEventInfo, SystemStatus } from "../../src/api/types.ts";
import { ApiCallError } from "../../src/api/types.ts";
import { HOME, ieee } from "./fixtures.ts";

export const INFRA_COMMANDS = new Set([
    "infrastructure/path",
    "infrastructure/settings",
    "infrastructure/settings/update",
    "coordinator/info",
    "coordinator/check",
    "coordinator/check/result",
    "bridge/health",
    "bridge/health_check",
    "zerostack/status",
    "zerostack/check",
    "zerostack/settings/update",
    "zerostack/devices",
    "zerostack/history",
]);
/** Impact of the writing commands (docs/API.md). */
export const INFRA_IMPACTS: Record<string, string> = {
    "bridge/health_check": "passive",
    "coordinator/check": "active",
    "infrastructure/settings/update": "none",
    "zerostack/check": "passive",
    "zerostack/settings/update": "passive",
};

const MIN = 60_000;

const FIELDS: Record<string, [number, number, number, string, string]> = {
    hang_window_min: [5, 1, 60, "min", "decision"],
    hang_failed_pct: [90, 1, 100, "%", "decision"],
    mass_outage_pct: [30, 1, 100, "%", "decision"],
    mass_outage_min_devices: [5, 2, 100_000, "count", "decision"],
    bridge_late_p95_ms: [50, 1, 60_000, "ms", "former"],
    capture_silence_s: [180, 30, 3600, "s", "new"],
    stabilization_min: [15, 1, 1440, "min", "decision"],
};

export class FakeInfrastructure {
    seed: string | null;
    stored: Record<string, number> = {};
    healthAnswers = true;
    checkResult: CoordinatorCheckResult | null = null;
    healthCheck: HealthCheckResult | null = null;
    /** Coordinator card from HA entities: ?infra=host | hostbinary | hostnone, else unsupported. */
    hostCard: HostCard["state"];
    /** Next answer of coordinator/check: healthy, missing or read_failed. */
    nextCheck: "healthy" | "missing" | "read_failed" = "missing";
    /** ZeroStack: ?infra=zs starts with telemetry on, else not checked yet. */
    zs: ZsTelemetry;
    /** Answer of the next zerostack/check: ZeroStack found, not found or no collector answer. */
    nextZsCheck: "yes" | "no" | "silent" = "yes";
    /** Zerostack/settings/update fails (the switch shows the stored state again). */
    zsSwitchFails = false;
    private readonly push: (event: ApiEvent) => void;

    constructor(seed: string | null, push: (event: ApiEvent) => void) {
        this.seed = seed;
        this.push = push;
        this.hostCard =
            seed === "host" || seed === "hostbinary"
                ? "available"
                : seed === "hostnone"
                  ? "not_configured"
                  : "unsupported";
        this.zs =
            seed === "zs"
                ? {
                      state: "on",
                      reason: null,
                      detected: "yes",
                      checked_at: Date.now() - 3600_000,
                      check_error: null,
                      wanted: true,
                      topo_interval: 300,
                      can_check: true,
                      have: 0x2a,
                      nodes: 24,
                      topo_at: Date.now() - 2 * MIN,
                      topo_n: 24,
                      topo_off: false,
                      dup_off: false,
                      dup_overflow: 0,
                  }
                : {
                      state: "not_checked",
                      reason: null,
                      detected: "unknown",
                      checked_at: null,
                      check_error: null,
                      wanted: false,
                      topo_interval: 300,
                      can_check: true,
                  };
    }

    private zsDevices(id: string, now: number): ZsDevices {
        const devices: Record<string, ZsDevice> = {};
        if (id === HOME && this.zs.state === "on") {
            devices[ieee(0)] = {
                source: "coordinator_zerostack",
                link: {
                    n: 40,
                    sent: 40,
                    fail: 1,
                    noack: 1,
                    aps: 2,
                    retried: 14,
                    retried_pct: 35,
                    rssi: { n: 12, mean: -88, min: -93, last: -87 },
                },
                topo: { last_hop: "self", rssi: -88, lqi: 48, hops: 1, hops_kind: 0, age_s: 12, at: now - 2 * MIN },
                dup: { aps: 31, nwk: 4 },
                direct: true,
                notes: ["link_retries", "weak_signal", "dup_repeats"],
                period_ms: 86_400_000,
            };
            devices[ieee(4)] = {
                source: "coordinator_zerostack",
                link: null,
                topo: { last_hop: ieee(0), rssi: -70, lqi: 120, hops: 3, hops_kind: 0, age_s: 40, at: now - 2 * MIN },
                dup: null,
                direct: false,
                notes: [],
                period_ms: 86_400_000,
            };
            // Only a hint of the coordinator, for a device with too few values.
            devices[ieee(10)] = {
                source: "coordinator_zerostack",
                link: null,
                topo: { last_hop: ieee(4), rssi: -91, lqi: 40, hops: 2, hops_kind: 0, age_s: 30, at: now - 2 * MIN },
                dup: null,
                direct: false,
                notes: ["weak_signal"],
                period_ms: 86_400_000,
            };
        }
        return {
            instance_id: id,
            state: this.zs.state,
            topo_fresh: this.zs.state === "on",
            devices,
            period_ms: 86_400_000,
        };
    }

    /** Stored telemetry like the core: one retried frame in four, one bucket every 5 min. */
    private zsHistory(id: string, period: string, now: number): ZsHistory {
        const span = { "1h": 3600_000, "24h": 86_400_000, "7d": 7 * 86_400_000, "14d": 14 * 86_400_000 }[period];
        const resolution = period === "7d" || period === "14d" ? 3600_000 : 300_000;
        const end = now - (now % resolution) + resolution;
        const start = end - (span ?? 86_400_000);
        const figures = (sent: number, retried: number, noack: number): ZsFigures => ({
            n: sent,
            sent,
            fail: noack,
            noack,
            aps: 0,
            retried,
            mac: [sent - retried, retried, 0, 0],
            retried_pct: sent ? Math.round((1000 * retried) / sent) / 10 : null,
            noack_pct: sent ? Math.round((1000 * noack) / sent) / 10 : null,
            rssi_mean: sent ? -80 : null,
            rssi_min: sent ? -93 : null,
            dup_aps: 0,
            dup_nwk: 0,
            topo_n: 0,
            topo_rssi_mean: null,
            topo_rssi_min: null,
            topo_lqi_mean: null,
            topo_direct_pct: null,
        });
        const on = id === HOME && this.zs.state === "on";
        const buckets = on
            ? [0, 1, 2].map((i) => ({ t: end - (3 - i) * resolution, ...figures(40, 10 + i * 5, 1) }))
            : [];
        return {
            period,
            start,
            end,
            resolution_ms: resolution,
            ieee: null,
            source: "coordinator_zerostack",
            // Over 14 days three values were dropped by the storage (a gap).
            complete: !(on && period === "14d"),
            purged_before: null,
            buckets,
            summary: on ? figures(120, 45, 3) : figures(0, 0, 0),
            instance: {
                dup_overflow: 0,
                topo_reads: on ? 3 : 0,
                topo_entries_max: on ? 24 : 0,
                dropped: on && period === "14d" ? 3 : 0,
            },
            devices: on ? [{ ieee: ieee(0), ...figures(40, 14, 1) }] : [],
            device_count: on ? 1 : 0,
        };
    }

    private zsCheck(id: string, now: number): ZsTelemetry {
        if (this.nextZsCheck === "silent") return { ...this.zs, answered: false };
        const yes = this.nextZsCheck === "yes";
        this.zs = {
            ...this.zs,
            detected: yes ? "yes" : "no",
            checked_at: now,
            check_error: null,
            state: yes ? "off" : "unavailable",
            reason: yes ? null : "not_zerostack",
        };
        this.push({ api_version: 1, type: "infrastructure_updated", data: { instance_id: id, at: now } });
        return { ...this.zs, answered: true };
    }

    private zsSwitch(id: string, params: Record<string, unknown>, now: number): ZsTelemetry {
        if (typeof params.telemetry !== "boolean") throw new ApiCallError("invalid_request", "telemetry must be bool");
        if (this.zsSwitchFails) throw new ApiCallError("unavailable", "the collector did not take the setting");
        if (this.zs.detected !== "yes") throw new ApiCallError("unavailable", "ZeroStack not confirmed");
        this.zs = { ...this.zs, wanted: params.telemetry, state: params.telemetry ? "on" : "off" };
        this.push({ api_version: 1, type: "infrastructure_updated", data: { instance_id: id, at: now } });
        this.push({ api_version: 1, type: "diagnosis_updated", data: { instance_id: id } });
        return { ...this.zs, answered: true };
    }

    private hostCardOf(home: boolean, now: number): HostCard {
        if (this.hostCard !== "available" || !home) return { state: this.hostCard, reason: null, values: [] };
        const value = (role: HostCard["values"][number]["role"], kind: HostCard["values"][number]["kind"]) => ({
            role,
            kind,
            name: `Board ${role}`,
            unit: null,
            available: true,
            provenance: "host_entity" as const,
            observed_at: now - 4 * MIN,
        });
        return {
            state: "available",
            reason: null,
            values: [
                this.seed === "hostbinary"
                    ? { ...value("connection_mode", "binary"), value: true, device_class: "connectivity" }
                    : { ...value("connection_mode", "text"), value: "eth" },
                { ...value("uptime", "duration"), value: 3 * 86_400 + 7200, unit: "s" },
                { ...value("firmware", "text"), value: "20240710" },
                {
                    ...value("firmware_update", "update"),
                    value: { available: true, installed: "20240710", latest: "20250321" },
                },
                { ...value("board_temperature", "number"), value: null, available: false },
            ],
        };
    }

    private now(): number {
        return Date.now();
    }

    private incidents(): InstanceSelfDiagnosis["incidents"] {
        if (this.seed !== "incident") return [];
        return [
            {
                kind: "coordinator_unresponsive",
                type: "infrastructure_problem",
                certainty: "suspected",
                since: this.now() - 7 * MIN,
                correlation_id: "corr-1",
                devices: [],
                details: { failed_pct: 100, frame_rate_pct: 4.2 },
            },
        ];
    }

    selfDiagnosis(id: string, lastBatch: number | null): InstanceSelfDiagnosis {
        const incident = this.incidents();
        const home = id === HOME;
        return {
            broker: {
                connected: true,
                since: this.now() - 8 * 3600_000,
                problem: null,
                dropped: home ? 0 : 3,
                queued: home ? 3 : null,
                queue_limit: home ? 10_000 : null,
            },
            z2m: { state: "online", since: this.now() - 8 * 3600_000, health_check: this.healthCheck },
            coordinator: incident.length
                ? {
                      state: "unresponsive",
                      reason: "coordinator_unresponsive",
                      type: "zStack3x0",
                      firmware_revision: "20240710",
                  }
                : {
                      state: home ? "ok" : "unknown",
                      reason: home ? null : "no_frames",
                      type: "zStack3x0",
                      firmware_revision: "20240710",
                  },
            interfaces: {
                diagnostics: {
                    state: lastBatch ? "receiving" : "installed_no_data",
                    cause: lastBatch ? null : "no_batch_since_install",
                    last_batch_at: lastBatch,
                    installed_seen_at: this.now() - 3600_000,
                    setup_s: 180,
                },
                management: { state: home ? "available" : "not_set_up", reason: null },
            },
            // The garage instance just started: too little data for a rate.
            messages_per_min: home
                ? { mqtt: 42.4, collector_observations: 120.2, window_min: 5, covered_min: 5, state: "ok" }
                : { mqtt: null, collector_observations: null, window_min: 5, covered_min: 2, state: "too_little_data" },
            last_telemetry_at: lastBatch,
            processing_ms: { n: 300, p50: 1.2, p95: 4.8, window_min: 15 },
            gaps: {
                batches_lost: 2,
                collector_dropped_events: 0,
                transport_dropped: home ? 0 : 3,
                last_gap_at: this.now() - 2 * 3600_000,
            },
            incidents: incident,
            flags: this.seed === "incident" ? ["bridge_busy"] : [],
            errors: { ingest_internal: 0, infrastructure_failures: 0, diagnosis_failures: 0 },
            warnings: [
                ...(incident.length ? ["coordinator_unresponsive", "bridge_busy"] : []),
                // A further collector copy under another name (seed "copy").
                ...(this.seed === "copy" && home ? ["collector_copy"] : []),
            ],
            versions: {
                collector: "0.6.0",
                z2m: "2.14.4",
                herdsman: "6.0.0",
                coordinator_firmware: "20240710",
                coordinator: home
                    ? {
                          type: "zStack3x0",
                          ieee: "0x00124b0000000001",
                          firmware_revision: "20240710",
                          firmware_release: "2.7.2",
                          product: 1,
                          transport_rev: 2,
                          ezsp_version: null,
                          adapter: "zstack",
                          connection: "tcp",
                          zerostack: null,
                      }
                    : undefined,
            },
        };
    }

    coreDiagnosis(): CoreSelfDiagnosis {
        const sd = this.seed === "sd";
        return {
            medium: sd
                ? { medium: "sd_card", certain: true, disk: "mmcblk0", reason: null }
                : { medium: "ssd", certain: true, disk: "sda", reason: null },
            writes: { bytes_per_day: 1_400_000_000, reason: null, scope: "device" },
            hint: sd
                ? {
                      code: "sd_card_profile",
                      medium: "sd_card",
                      raw_retention_hours: 168,
                      profile: "standard",
                      suggested: { raw_retention_hours: 24, flush_interval_s: 300 },
                  }
                : null,
            disk_life: null,
            evaluations: 120,
            failures: 0,
            active_tasks: 0,
        };
    }

    /** Adds the self-diagnosis to a status answer. */
    decorate(status: SystemStatus): SystemStatus {
        status.self_diagnosis = this.coreDiagnosis();
        for (const i of status.instances) i.self_diagnosis = this.selfDiagnosis(i.id, i.ingest.last_batch_at);
        return status;
    }

    /** ?infra=older: one event of each type whose text the UI writes from its details. */
    private olderEvents(now: number): DiagnosticEventInfo[] {
        const event = (
            id: string,
            type: string,
            minutes: number,
            details: Record<string, string | number | boolean | null>,
            correlation: string | null = null,
        ): DiagnosticEventInfo => ({
            id,
            instance_id: HOME,
            type,
            at: now - minutes * MIN,
            certainty: "observed",
            summary: `English text of ${type}`,
            devices: [],
            details,
            correlation_id: correlation,
        });
        return [
            event("o1", "recovery_action", 60, { action: "z2m_start", restored: true }, "corr-scan"),
            event("o2", "planned_interruption", 60, { restored: true, duration_ms: 240_000 }, "corr-scan"),
            event("o3", "coordinator_reset", 70, { reason_name: "watchdog" }),
            event("o4", "transport_failure", 80, { source: "ash", status: 0x21 }),
            event("o5", "stack_status", 90, { status_name: "network_down" }),
            event("o6", "rating_changed", 100, { from_level: "normal", to_level: "warning", category: "warning" }),
            event("o7", "pairing_failed", 110, { left_after_s: 14 }),
            event("o8", "pairing_failed", 120, {}),
            event("o9", "test_failed", 130, { test: "e2e_test", reason: "no_route" }),
            event("o10", "communication_interrupted", 140, { kind: "z2m_offline", cause: "bridge_state_offline" }),
        ];
    }

    /** Infrastructure events in front of the fixture page (newest first, one related group). */
    events(page: { events: DiagnosticEventInfo[]; next_cursor: string | null }, params: Record<string, unknown>) {
        const now = this.now();
        const own: DiagnosticEventInfo[] = [
            {
                id: "i4",
                instance_id: HOME,
                type: "stabilized",
                at: now - 20 * MIN,
                certainty: "observed",
                summary: "The network is stable again.",
                devices: [],
                details: { stabilization_min: 15 },
                correlation_id: "corr-0",
            },
            {
                id: "i3",
                instance_id: HOME,
                type: "communication_interrupted",
                at: now - 40 * MIN,
                certainty: "observed",
                summary: "Over after 300 s: Zigbee2MQTT is not reachable.",
                devices: [],
                details: {
                    kind: "z2m_offline",
                    phase: "end",
                    from: now - 45 * MIN,
                    to: now - 40 * MIN,
                    duration_ms: 300_000,
                },
                correlation_id: "corr-0",
            },
            {
                id: "i2",
                instance_id: HOME,
                type: "z2m_restarted",
                at: now - 40 * MIN,
                certainty: "observed",
                summary: "Zigbee2MQTT is online again after being offline.",
                devices: [],
                details: { cause: "bridge_state_online" },
                correlation_id: "corr-0",
            },
            {
                id: "i1",
                instance_id: HOME,
                type: "communication_interrupted",
                at: now - 45 * MIN,
                certainty: "observed",
                summary: "Zigbee2MQTT is not reachable (bridge/state offline).",
                devices: [],
                details: { kind: "z2m_offline", phase: "start", from: now - 45 * MIN },
                correlation_id: "corr-0",
            },
            {
                id: "i0",
                instance_id: HOME,
                type: "test_failed",
                at: now - 50 * MIN,
                certainty: "observed",
                summary: "The check health_check failed (no_answer).",
                devices: [],
                details: { test: "health_check", reason: "no_answer" },
                correlation_id: null,
            },
        ];
        if (this.seed === "older") own.push(...this.olderEvents(now));
        const type = typeof params.type === "string" ? params.type : "";
        const mine = own
            .filter((e) => !type || e.type === type)
            .filter((e) => !params.instance_id || e.instance_id === params.instance_id);
        const rest = page.events.filter((e) => !type || e.type === type);
        return { events: [...mine, ...rest], next_cursor: page.next_cursor };
    }

    answer(command: string, params: Record<string, unknown>): unknown {
        const id = String(params.instance_id ?? HOME);
        const now = this.now();
        switch (command) {
            case "infrastructure/path":
                return this.path(id, now);
            case "coordinator/info":
                return this.info(id, now);
            case "bridge/health":
                return this.health(id, now);
            case "coordinator/check/result":
                return this.checkResult;
            case "infrastructure/settings":
                return this.settings();
            case "infrastructure/settings/update": {
                const changes = (params.settings ?? {}) as Record<string, number | null>;
                for (const [key, value] of Object.entries(changes)) {
                    const field = FIELDS[key];
                    if (!field) throw new ApiCallError("invalid_request", `unknown settings: ${key}`);
                    if (value !== null && (value < field[1] || value > field[2]))
                        throw new ApiCallError("invalid_request", `${key} must be ${field[1]}..${field[2]}`);
                }
                for (const [key, value] of Object.entries(changes)) {
                    if (value === null) delete this.stored[key];
                    else this.stored[key] = value;
                }
                return this.settings();
            }
            case "bridge/health_check":
                this.healthCheck = this.healthAnswers
                    ? {
                          reachable: true,
                          healthy: true,
                          reason: null,
                          error: null,
                          elapsed_ms: 38,
                          timeout_s: 10,
                          checked_at: now,
                      }
                    : { reachable: false, healthy: null, reason: "no_answer", timeout_s: 10, checked_at: now };
                this.push({ api_version: 1, type: "infrastructure_updated", data: { instance_id: id, at: now } });
                return this.healthCheck;
            case "coordinator/check":
                setTimeout(() => this.finishCheck(id), 300);
                return { id: "check-1", type: "coordinator_check", state: "running", impact: "active" };
            case "zerostack/status":
                return id === HOME ? this.zs : { state: "unavailable", reason: "no_collector" };
            case "zerostack/check":
                return this.zsCheck(id, now);
            case "zerostack/settings/update":
                return this.zsSwitch(id, params, now);
            case "zerostack/devices":
                return this.zsDevices(id, now);
            case "zerostack/history":
                return this.zsHistory(id, String(params.period ?? "24h"), now);
        }
        throw new ApiCallError("unknown_command", command);
    }

    private finishCheck(id: string): void {
        const now = this.now();
        this.checkResult =
            this.nextCheck === "healthy"
                ? { state: "healthy", missing_routers: [], count: 0, elapsed_ms: 41_000, checked_at: now }
                : this.nextCheck === "missing"
                  ? {
                        state: "missing_routers",
                        missing_routers: [{ ieee: "0x00158d0000000003", name: "Werkstatt Router" }],
                        count: 1,
                        elapsed_ms: 43_000,
                        checked_at: now,
                    }
                  : { state: "read_failed", missing_routers: null, error: "failed", checked_at: now };
        this.push({ api_version: 1, type: "infrastructure_updated", data: { instance_id: id, at: now } });
    }

    private settings(): InfraSettings {
        const fields: InfraSettings["fields"] = {};
        const effective: InfraSettings["effective"] = {};
        for (const [key, [def, min, max, unit, origin]] of Object.entries(FIELDS)) {
            fields[key] = { kind: "integer", default: def, min, max, unit, origin, origin_note: null };
            effective[key] = { value: this.stored[key] ?? def, source: key in this.stored ? "configured" : "default" };
        }
        return { settings: { ...this.stored }, effective, fields };
    }

    private path(id: string, now: number): InfrastructurePath {
        const seg = (
            segment: InfrastructurePath["segments"][number]["segment"],
            p50: number | null,
            p95: number | null,
            provenance: "measured" | "estimated" | "not_measured",
        ) => ({
            segment,
            state:
                provenance === "not_measured"
                    ? ("not_measured" as const)
                    : p50 === null
                      ? ("no_data" as const)
                      : ("ok" as const),
            reason: null,
            n: p50 === null ? 0 : 120,
            p50,
            p95,
            provenance,
            method: "x",
            observed_at: p50 === null ? null : now - 5000,
            window_ms: 15 * MIN,
        });
        const home = id === HOME;
        return {
            instance_id: id,
            generated_at: now,
            window_ms: 15 * MIN,
            segments: [
                seg("radio", home ? 31 : null, home ? 180 : null, "measured"),
                seg("coordinator_queue", home ? 3 : null, home ? 40 : null, "measured"),
                seg("z2m", home ? 6 : null, home ? 48 : null, "measured"),
                seg("mqtt", home ? 2 : null, home ? 9 : null, "estimated"),
                seg("azd", home ? 1 : null, home ? 5 : null, "measured"),
                seg("ha", null, null, "not_measured"),
            ],
            flags: this.seed === "incident" && home ? ["bridge_busy"] : [],
            flag_values: {
                z2m_processing: { n: 120, p50: 6, p95: 48, max: 210 },
                loop_lag: { windows: 15, p50: 12, p99: this.seed === "incident" ? 140 : 40, max: 160, estimated: true },
                mqtt_transit: { n: 180, p50: 2, p95: 9, max: 30, estimated: true },
            },
            flag_reference: { bridge_late_p95_ms: 50, bridge_busy_p99_ms: 100, mqtt_slow_p95_ms: 100 },
            incidents: home ? this.incidents() : [],
        };
    }

    private info(id: string, now: number): CoordinatorInfo {
        const home = id === HOME;
        return {
            instance_id: id,
            received_at: home ? now - 3600_000 : null,
            z2m_version: home ? "2.14.4" : null,
            herdsman_version: home ? "6.0.0" : null,
            coordinator: {
                type: home ? "zStack3x0" : null,
                ieee: home ? "0x00124b00000000c0" : null,
                firmware_revision: home ? "20240710" : null,
                firmware_release: home ? "2.7.1" : null,
                product: home ? 1 : null,
                transport_rev: null,
                ezsp_version: null,
            },
            network: home
                ? { channel: 15, pan_id: 6754, extended_pan_id: "0xdddddddddddddddd" }
                : { channel: null, pan_id: null, extended_pan_id: null },
            mode: home ? { adapter: "zstack", connection: "tcp" } : { adapter: null, connection: null },
            zerostack: !home
                ? null
                : this.zs.detected === "yes"
                  ? "confirmed"
                  : this.zs.detected === "no"
                    ? "not_zerostack"
                    : null,
            zerostack_telemetry: home ? this.zs : { state: "unavailable", reason: "no_collector" },
            bridge_state: "online",
            state: this.selfDiagnosis(id, home ? now : null).coordinator,
            health: { received_at: home ? now - 2 * MIN : null, stale: false, stale_after_ms: 25 * MIN },
            health_check: this.healthCheck,
            coordinator_check: this.checkResult,
            host_card: this.hostCardOf(home, now),
        };
    }

    private health(id: string, now: number): BridgeHealth {
        if (id !== HOME)
            return { instance_id: id, received_at: null, stale: false, stale_after_ms: 25 * MIN, health: null };
        return {
            instance_id: id,
            received_at: now - 30 * MIN,
            stale: true,
            stale_after_ms: 25 * MIN,
            health: {
                healthy: true,
                process: { uptime_s: 30_000, memory_percent: 3.4 },
                os: { load_average: [0.12, 0.2, 0.18], memory_percent: 41 },
                mqtt: { connected: true, queued: 0, received: 1200, published: 900 },
                devices: {},
            },
        };
    }
}
