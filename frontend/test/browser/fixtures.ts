// Test data for the browser tests: shaped like the core API v1 answers (docs/API.md).
// Names and numbers are invented; there are no sensor values in AZD answers at all.

import type { InstanceConfig, StorageSettingsResult, SystemStatus } from "../../src/api/types.ts";

const NOW = Date.UTC(2026, 11, 22, 18, 30, 0);

function ingest(lastBatch: number | null, accepted: number) {
    return {
        batches_accepted: accepted,
        batches_duplicate: 0,
        batches_retained_ignored: 1,
        batches_rejected: 0,
        batches_lost: accepted ? 2 : 0,
        batches_late: 0,
        batches_bad_time: 0,
        collector_dropped_events: 0,
        events_accepted: accepted * 40,
        events_invalid: 0,
        events_unknown_type: 0,
        events_bad_time: 0,
        events_unresolved_device: accepted ? 3 : 0,
        events_late_address: 0,
        observations_created: accepted * 75,
        internal_errors: 0,
        last_batch_at: lastBatch,
        last_rejection: null,
    };
}

export function status(now: number = NOW): SystemStatus {
    return {
        version: "0.0.0-test",
        api_version: 1,
        schema_version: 12,
        platform: { python: "3.14.10", sqlite: "3.50.4" },
        mode: "production",
        started: true,
        generated_at: now,
        storage: {
            backend: "sqlite",
            ready: true,
            failure: null,
            state: "open",
            paused: false,
            path: "azd.db",
            size_bytes: 312 * 1024 * 1024,
            used_bytes: 298 * 1024 * 1024,
            max_size_bytes: 1024 * 1024 * 1024,
            oldest: { raw: now - 47 * 3600_000, events: now - 12 * 86400_000 },
            buffered_observations: 412,
            dropped_observations: 0,
            write_errors: 0,
            last_flush_at: now - 21_000,
        },
        instances: [
            {
                id: "11111111-1111-4111-8111-111111111111",
                name: "Zuhause",
                base_topic: "zigbee2mqtt",
                transport: "production",
                connection: { connected: true, since: now - 3 * 3600_000, problem: null, message: null },
                devices: 89,
                ingest: ingest(now - 4000, 1520),
                capabilities: [
                    { name: "frames", state: "available", detected_at: now - 3600_000, reason: "Z-Stack byte stream" },
                    {
                        name: "hops",
                        state: "available",
                        detected_at: now - 3600_000,
                        reason: "the firmware appends last hop and radius",
                    },
                    {
                        name: "rssi",
                        state: "limited",
                        detected_at: now - 3600_000,
                        reason: "only some frames carry RSSI",
                    },
                    {
                        name: "zerostack",
                        state: "unknown",
                        detected_at: now - 3600_000,
                        reason: "not checked yet; the check is started by the user",
                    },
                    {
                        name: "ncp_errors",
                        state: "unsupported",
                        detected_at: now - 3600_000,
                        reason: "only the EmberZNet adapter reports this",
                    },
                    {
                        name: "management",
                        state: "unsupported",
                        detected_at: now - 3600_000,
                        reason: "no Home Assistant Supervisor",
                    },
                ],
            },
            {
                id: "22222222-2222-4222-8222-222222222222",
                name: "Garage",
                base_topic: "zigbee2mqtt_garage",
                transport: "production",
                connection: { connected: true, since: now - 600_000, problem: null, message: null },
                devices: 7,
                ingest: ingest(null, 0),
                capabilities: [],
            },
        ],
    };
}

export function instances(): InstanceConfig[] {
    return [
        {
            id: "11111111-1111-4111-8111-111111111111",
            name: "Zuhause",
            base_topic: "zigbee2mqtt",
        },
        {
            id: "22222222-2222-4222-8222-222222222222",
            name: "Garage",
            base_topic: "zigbee2mqtt_garage",
        },
    ];
}

export function storageSettings(): StorageSettingsResult {
    const limits: Record<string, [number, number]> = {
        raw_retention_hours: [1, 720],
        rollup_5m_retention_days: [1, 365],
        rollup_1h_retention_days: [1, 3650],
        event_retention_days: [1, 3650],
        max_size_mb: [16, 1048576],
        flush_interval_s: [1, 300],
        buffer_limit: [1000, 1000000],
    };
    return {
        settings: {
            raw_retention_hours: 48,
            rollup_5m_retention_days: 14,
            rollup_1h_retention_days: 90,
            event_retention_days: 90,
            max_size_mb: 1024,
            flush_interval_s: 120,
            buffer_limit: 50000,
        },
        limits: Object.fromEntries(Object.entries(limits).map(([k, [min, max]]) => [k, { min, max }])),
        profiles: {
            standard: { raw_retention_hours: 48, flush_interval_s: 120 },
            sd_card: { raw_retention_hours: 24, flush_interval_s: 300 },
        },
        profile: "standard",
    };
}

// --- Bridge mirror ---------------------------------------------------------

import type {
    BindingEntry,
    BridgeSummary,
    DeviceBindings,
    DeviceDetail,
    DeviceEntry,
    EventPage,
    GroupEntry,
} from "../../src/api/types.ts";

export const HOME = "11111111-1111-4111-8111-111111111111";
export const COORDINATOR = "0x00124b0000000001";

export function bridge(now: number = NOW): BridgeSummary {
    return {
        received: true,
        state: "online",
        state_at: now - 3 * 3600_000,
        version: "2.14.4",
        coordinator: { type: "ZStack3x0", ieee: COORDINATOR, revision: "20261218" },
        network: { channel: 11, pan_id: 4660, extended_pan_id: "0x0102030405060708" },
        log_level: "info",
        permit_join: false,
        permit_join_end: null,
        restart_required: false,
        availability_enabled: true,
        last_seen_enabled: true,
        devices: 0,
        routers: 0,
        end_devices: 0,
        offline: 0,
        groups: 2,
        info_at: now - 3 * 3600_000,
        devices_at: now - 3 * 3600_000,
        groups_at: now - 3 * 3600_000,
        last_device_message: { at: now - 8000, ieee: ieee(3), name: "Werkstatt Bewegung" },
    };
}

export function ieee(index: number): string {
    return `0x00158d${index.toString(16).padStart(10, "0")}`;
}

const NAMES = [
    "Küche Decke",
    "Werkstatt Steckdose",
    "Atelier Thermostat",
    "Werkstatt Bewegung",
    "Wohnzimmer Lampe",
    "Gewächshaus Kontakt",
    "Garten Bodenfeuchte",
    "Büro Taster",
];

/** ``count`` invented devices; every third is a router, the second is offline. */
export function devices(count: number, now: number = NOW): DeviceEntry[] {
    return Array.from({ length: count }, (_, i) => {
        const router = i % 3 === 0;
        const name =
            i === 5
                ? "Ein ungewöhnlich langer Gerätename, der in schmalen Ansichten gekürzt werden muss und trotzdem lesbar bleibt"
                : `${NAMES[i % NAMES.length]}${i >= NAMES.length ? ` ${Math.floor(i / NAMES.length) + 1}` : ""}`;
        return {
            ieee: ieee(i),
            name,
            nwk: 1000 + i,
            address_changes: i === 2 ? 1 : 0,
            address_since: now - 2 * 86400_000,
            in_inventory: true,
            type: router ? "Router" : "EndDevice",
            power_source: router ? "Mains (single phase)" : "Battery",
            battery_powered: !router,
            manufacturer: router ? "SONOFF" : "LUMI",
            model: router ? "ZBMINIR2" : "WSDCGQ11LM",
            model_id: router ? "ZBMINIR2" : "lumi.weather",
            vendor: router ? "SONOFF" : "Aqara",
            description: router ? "Zigbee smart switch" : "Temperature and humidity sensor",
            supported: true,
            disabled: false,
            interview_state: "SUCCESSFUL",
            availability: i === 1 ? "offline" : "online",
            battery_low: router ? null : i === 4,
            linkquality: i === 7 ? null : 40 + ((i * 37) % 200),
            last_seen: now - (i + 1) * 61_000,
            last_seen_source: "z2m",
            area: i % 4 === 0 ? "Erdgeschoss" : i % 4 === 1 ? "Obergeschoss" : null,
            area_source: i % 4 <= 1 ? "azd" : null,
        };
    });
}

export function summaryFor(list: DeviceEntry[], now: number = NOW): BridgeSummary {
    return {
        ...bridge(now),
        devices: list.length,
        routers: list.filter((d) => d.type === "Router").length,
        end_devices: list.filter((d) => d.type === "EndDevice").length,
        offline: list.filter((d) => d.availability === "offline").length,
    };
}

export function deviceDetail(entry: DeviceEntry, now: number = NOW): DeviceDetail {
    const f = (value: unknown, source = "inventory") => ({
        value: value ?? null,
        source: value == null ? null : source,
    });
    return {
        instance_id: HOME,
        ieee: entry.ieee,
        in_inventory: entry.in_inventory,
        fields: {
            name: f(entry.name),
            manufacturer: f(entry.manufacturer),
            model: f(entry.model),
            model_id: f(entry.model_id),
            vendor: f(entry.vendor),
            description: f(entry.description),
            nwk: f(entry.nwk),
            type: f(entry.type),
            power_source: f(entry.power_source),
            software_build_id: f(entry.type === "Router" ? "1.1.1" : null),
            date_code: f(entry.type === "Router" ? "20261117" : null),
            interview_state: f(entry.interview_state),
            supported: f(entry.supported),
            disabled: f(entry.disabled),
            area: f(entry.area, "azd"),
        },
        availability: { value: entry.availability, at: now - 3600_000, source: "z2m_availability" },
        battery_low: entry.battery_low,
        addresses: [
            { nwk: 0x1a2b, from: now - 5 * 86400_000, to: now - 2 * 86400_000 },
            { nwk: entry.nwk ?? 0, from: now - 2 * 86400_000, to: null },
        ],
        groups: [{ id: 1, name: "Erdgeschoss Licht", endpoint: 1 }],
        address_changes: 1,
        readable: ["state"],
    };
}

export function deviceBindings(list: DeviceEntry[]): DeviceBindings {
    return {
        endpoints: [
            {
                endpoint: 1,
                clusters: { input: ["genBasic", "genOnOff"], output: ["genOta"] },
                bindings: [
                    {
                        cluster: "genOnOff",
                        target: {
                            type: "endpoint",
                            ieee: COORDINATOR,
                            endpoint: 1,
                            name: "Coordinator",
                            is_coordinator: true,
                        },
                    },
                    {
                        cluster: "genOnOff",
                        target: {
                            type: "endpoint",
                            ieee: list[2]?.ieee ?? null,
                            endpoint: 1,
                            name: list[2]?.name ?? null,
                            is_coordinator: false,
                        },
                    },
                    {
                        cluster: "genLevelCtrl",
                        target: {
                            type: "endpoint",
                            ieee: "0x00158dffffffffff",
                            endpoint: 1,
                            name: null,
                            is_coordinator: false,
                        },
                    },
                    { cluster: "genOnOff", target: { type: "group", id: 1, name: "Erdgeschoss Licht" } },
                ],
                reportings: [
                    {
                        cluster: "genOnOff",
                        attribute: "onOff",
                        min_interval_s: 1,
                        max_interval_s: 1800,
                        reportable_change: 0,
                    },
                ],
                scenes: [{ id: 1, name: "Abend" }],
            },
            { endpoint: 2, clusters: { input: [], output: ["greenPower"] }, bindings: [], reportings: [], scenes: [] },
        ],
        bound_by: [
            {
                ieee: list[7]?.ieee ?? "",
                name: list[7]?.name ?? null,
                endpoint: 1,
                cluster: "genOnOff",
                target_endpoint: 1,
            },
        ],
    };
}

export function bindingList(list: DeviceEntry[]): BindingEntry[] {
    const source = { ieee: list[0]?.ieee ?? "", name: list[0]?.name ?? null, endpoint: 1 };
    return (
        deviceBindings(list).endpoints[0]?.bindings.map((b) => ({
            source,
            cluster: b.cluster,
            target: b.target,
            orphaned: b.target.name === null,
        })) ?? []
    );
}

export function groupList(list: DeviceEntry[]): GroupEntry[] {
    return [
        {
            id: 1,
            name: "Erdgeschoss Licht",
            members: [
                { ieee: list[0]?.ieee ?? "", endpoint: 1, name: list[0]?.name ?? null },
                { ieee: "0x00158dffffffffff", endpoint: 1, name: null },
            ],
            scenes: [{ id: 1, name: "Abend" }],
        },
        { id: 2, name: "Obergeschoss", members: [], scenes: [] },
    ];
}

export function events(list: DeviceEntry[], now: number = NOW): EventPage {
    return {
        events: [
            {
                id: "e1",
                instance_id: HOME,
                type: "address_changed",
                at: now - 600_000,
                certainty: "observed",
                summary: "Network address changed.",
                devices: [list[2]?.ieee ?? ""],
            },
            {
                id: "e2",
                instance_id: HOME,
                type: "data_gap",
                at: now - 7200_000,
                certainty: "observed",
                summary: "Collector batches missing.",
                devices: [],
            },
        ],
        next_cursor: "c1",
    };
}
