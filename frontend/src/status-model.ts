// Turns facts of system/status into display states. No diagnosis is computed here:
// every state names exactly one observed fact, and without an observation it is "unknown".

import type { LinkState } from "./api/client.ts";
import type { InstanceStatus, StorageStatus } from "./api/types.ts";

export type Tone = "ok" | "warn" | "bad" | "unknown";

export interface Fact {
    tone: Tone;
    /** Translation key of the short state text. */
    key: string;
    params?: Record<string, string | number>;
}

export function mqttFact(instance: InstanceStatus): Fact {
    const connection = instance.connection;
    if (!connection) return { tone: "unknown", key: "infra.mqtt.none" };
    // A replay reads a file: its transport is always "connected", but there is no broker.
    if (instance.transport === "replay") return { tone: "unknown", key: "infra.mqtt.replay" };
    if (connection.connected) return { tone: "ok", key: "infra.mqtt.connected" };
    return { tone: "bad", key: connection.problem ? `infra.mqtt.problem.${connection.problem}` : "infra.mqtt.down" };
}

/**
 * State of ZHA from the host. "Missing" says that AZD cannot read a part of this version;
 * ZHA itself runs then.
 */
export function zhaFact(instance: InstanceStatus, link: LinkState): Fact {
    if (link !== "connected") return { tone: "unknown", key: "infra.zha.connecting" };
    const zha = instance.zha;
    if (!zha || zha.online === null) return { tone: "unknown", key: "infra.zha.starting" };
    if (!zha.online) return { tone: "bad", key: "infra.zha.down" };
    if (zha.extended && zha.missing.length) return { tone: "warn", key: "infra.zha.partial" };
    return { tone: "ok", key: "infra.zha.running" };
}

/** The core judges whether the collector is active (system/status ``collector``). */
export function collectorFact(instance: InstanceStatus): Fact {
    const state = instance.collector?.state ?? (instance.ingest.last_batch_at == null ? "none" : undefined);
    if (state === "none") return { tone: "unknown", key: "infra.collector.none" };
    if (state === "active") return { tone: "ok", key: "infra.collector.active" };
    if (state === "quiet") return { tone: "warn", key: "infra.collector.quiet" };
    return { tone: "unknown", key: "infra.collector.unjudged" };
}

/**
 * Zigbee2MQTT state from the bridge mirror. Without a link to the server it is
 * "connecting", never "offline"; without MQTT it is unknown.
 */
export function z2mFact(instance: InstanceStatus, link: LinkState): Fact {
    if (link !== "connected") return { tone: "unknown", key: "infra.z2m.connecting" };
    if (!instance.connection?.connected) return { tone: "unknown", key: "infra.z2m.no_mqtt" };
    const bridge = instance.bridge;
    if (!bridge) return { tone: "unknown", key: "infra.z2m.unknown" };
    if (bridge.state === "online") return { tone: "ok", key: "infra.z2m.online" };
    if (bridge.state === "offline") return { tone: "bad", key: "infra.z2m.offline" };
    if (bridge.received) return { tone: "unknown", key: "infra.z2m.no_state" };
    return { tone: "unknown", key: "infra.z2m.waiting" };
}

/** True when no collector batch has ever arrived although MQTT is connected (Vorgabe 5). */
export function collectorMissing(instance: InstanceStatus): boolean {
    return (
        instance.backend !== "zha" && instance.connection?.connected === true && instance.ingest.last_batch_at === null
    );
}

export function storageFact(storage: StorageStatus | undefined): Fact {
    if (!storage) return { tone: "unknown", key: "infra.storage.unknown" };
    if (storage.failure) return { tone: "bad", key: "infra.storage.failed" };
    if (storage.backend === "memory") return { tone: "warn", key: "infra.storage.memory" };
    if (storage.ready !== true) return { tone: "unknown", key: "infra.storage.opening" };
    if (storage.state === "failed") return { tone: "bad", key: "infra.storage.failed" };
    if (storage.paused) return { tone: "warn", key: "infra.storage.paused" };
    if ((storage.write_errors ?? 0) > 0 && storage.write_backoff_s)
        return { tone: "warn", key: "infra.storage.write_errors" };
    return { tone: "ok", key: "infra.storage.ok" };
}

/** Counters of discarded or doubtful collector input (shown only when not zero). */
export const INGEST_PROBLEM_COUNTERS = [
    "batches_lost",
    "batches_rejected",
    "batches_late",
    "batches_bad_time",
    "collector_dropped_events",
    "events_invalid",
    "events_unknown_type",
    "events_bad_time",
    "events_unresolved_device",
    "internal_errors",
] as const;

export function worst(tones: Tone[]): Tone {
    if (tones.includes("bad")) return "bad";
    if (tones.includes("warn")) return "warn";
    if (tones.includes("unknown")) return "unknown";
    return "ok";
}
