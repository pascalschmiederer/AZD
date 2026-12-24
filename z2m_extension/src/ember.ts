/**
 * EmberZNet sources of the collector. zigbee-herdsman's EmberAdapter has no
 * readable byte stream for us (ASH framing, byte stuffing, randomized data), so the
 * collector watches the EZSP layer instead: the callback handlers of `adapter.ezsp`
 * get watching wrappers (own properties of that instance, as in hooks.ts), and a few
 * events of the EZSP and ASH layers get listeners. Everything is private to herdsman,
 * so every source is found and installed on its own: a missing field or method turns
 * off only the capability that needs it.
 *
 * Sources:
 * 1. route records (`ezspIncomingRouteRecordHandler`) with the last hop's LQI and RSSI;
 * 2. received frames with LQI and RSSI (`ezspIncomingMessageHandler`);
 * 3. the send status of unicasts (`ezspMessageSentHandler`, SLStatus value range) and
 *    the time from `ezspSendUnicast` to it;
 * 4. ASH error counters (read only; herdsman reads and clears them every hour, which
 *    is detected), ASH `fatalError` and EZSP `ncpNeedsResetAndInit`;
 * 5. stack status (`ezspStackStatusHandler`) and network status / route errors
 *    (`ezspIncomingNetworkStatusHandler`);
 * 6. the parent at join (`ezspTrustCenterJoinHandler`).
 * EmberZNet reports no last hop, radius or retries per request: those stay unsupported.
 */

import type { CapabilitySet, CoordinatorDiagnostics, DiagnosticsAdapter, DiagnosticsContext } from "./diagnostics.ts";
import type { CapabilityState } from "./events.ts";
import { ieeeOf, intIn, ms, nwkOf } from "./events.ts";
import { type Hook, installWatch, restore } from "./hooks.ts";
import { type Incoming, MAX_RELAYS, zclHeader } from "./unpi.ts";

/** ASH counters that only grow on a fault of the serial link (herdsman `UartAsh.counters`). */
export const ASH_ERROR_COUNTERS = [
    "rxCrcErrors",
    "rxCommErrors",
    "rxTooShort",
    "rxTooLong",
    "rxBadControl",
    "rxBadLength",
    "rxBadAckNumber",
    "rxNoBuffer",
    "rxDuplicates",
    "rxOutOfSequence",
    "rxAckTimeouts",
    "rxCancelled",
    "txCancelled",
    "rxNakFrames",
    "txNakFrames",
    "rxReDataFrames",
    "txReDataFrames",
] as const;

/** EmberIncomingMessageType: loopbacks are our own frames. */
const INCOMING_BROADCAST = 4;
const INCOMING_MULTICAST_LOOPBACK = 3;
const INCOMING_BROADCAST_LOOPBACK = 5;
/** EmberOutgoingMessageType.DIRECT: the only send type whose destination is a node id. */
const OUTGOING_DIRECT = 0;
/** EmberDeviceUpdate.DEVICE_LEFT and EmberJoinDecision.DENY_JOIN: no join. */
const DEVICE_LEFT = 2;
const DENY_JOIN = 2;
/** The ZDO profile: not a cluster frame (Z-Stack reports these outside AF_INCOMING_MSG too). */
const ZDO_PROFILE = 0;
/** An ezspSendUnicast is matched with its messageSent within this time. */
const SEND_TTL_MS = 60_000;
/** Unicasts waiting for their messageSent. */
const SEND_MAX = 256;
/** An ezsp reset request this soon after an ASH fatal error is the same incident. */
const NCP_SAME_INCIDENT_MS = 1_000;
const SL_STATUS_MAX = 0xffff_ffff;

/** What the tap needs of the collector (a part of the diagnostics context). */
export type EmberSink = Pick<
    DiagnosticsContext,
    "emit" | "fault" | "wall" | "now" | "ieeeOf" | "remember" | "frame" | "urgent"
>;

interface Emitter {
    on(event: string, listener: (...args: unknown[]) => void): unknown;
    removeListener?(event: string, listener: (...args: unknown[]) => void): unknown;
    off?(event: string, listener: (...args: unknown[]) => void): unknown;
}

interface PendingSend {
    nwk: number;
    cluster: unknown;
    profile: unknown;
    start: number;
}

type Feature =
    | "frames"
    | "route_records"
    | "send_status"
    | "confirm_time"
    | "join_parent"
    | "stack_status"
    | "network_status"
    | "ash_errors"
    | "ncp_errors";

function isEmitter(value: unknown): value is Emitter {
    const e = value as Emitter | null;
    return (
        e !== null &&
        typeof e === "object" &&
        typeof e.on === "function" &&
        (typeof e.removeListener === "function" || typeof e.off === "function")
    );
}

function unlisten(emitter: Emitter, event: string, listener: (...args: unknown[]) => void): void {
    if (typeof emitter.removeListener === "function") emitter.removeListener(event, listener);
    else emitter.off?.(event, listener);
}

function object(value: unknown): Record<string, unknown> | null {
    return value !== null && typeof value === "object" ? (value as Record<string, unknown>) : null;
}

export class EmberTap {
    readonly #adapter: Record<PropertyKey, unknown>;
    readonly #sink: EmberSink;
    #hooks: Hook[] = [];
    #listeners: Array<{ emitter: Emitter; event: string; fn: (...args: unknown[]) => void }> = [];
    /** What works, and why not where it does not. */
    readonly #on = new Set<Feature>();
    readonly #why = new Map<Feature, string>();
    #sends = new Map<number, PendingSend>();
    #ashCounters: Record<string, unknown> | null = null;
    #ashLast = new Map<string, number>();
    #ashPending = new Map<string, number>();
    #lastAshFatal: { status: number; at: number } | null = null;

    constructor(adapter: Record<PropertyKey, unknown>, sink: EmberSink) {
        this.#adapter = adapter;
        this.#sink = sink;
    }

    install(): void {
        const ezsp = object(this.#adapter.ezsp);
        if (ezsp === null) {
            const reason = "zigbee-herdsman's EmberAdapter has no ezsp layer";
            for (const f of [
                "frames",
                "route_records",
                "send_status",
                "confirm_time",
                "join_parent",
                "stack_status",
                "network_status",
                "ash_errors",
                "ncp_errors",
            ] as Feature[])
                this.#why.set(f, reason);
            return;
        }
        const onError = (error: unknown): void => this.#sink.fault(error);
        const watch = (feature: Feature, name: string, before: (args: unknown[]) => void): boolean => {
            const hook = installWatch(
                ezsp,
                name,
                {
                    before: (args) => {
                        before(args);
                        return null;
                    },
                    after: () => undefined,
                },
                onError,
            );
            if (hook === null) {
                this.#why.set(feature, `zigbee-herdsman's Ezsp has no ${name}`);
                return false;
            }
            this.#hooks.push(hook);
            this.#on.add(feature);
            return true;
        };
        watch("route_records", "ezspIncomingRouteRecordHandler", (a) => this.#routeRecord(a));
        watch("frames", "ezspIncomingMessageHandler", (a) => this.#incoming(a));
        // The confirm time needs both ends: the send and its messageSent.
        if (watch("send_status", "ezspMessageSentHandler", (a) => this.#messageSent(a)))
            watch("confirm_time", "ezspSendUnicast", (a) => this.#sendUnicast(a));
        else this.#why.set("confirm_time", this.#why.get("send_status") ?? "");
        watch("stack_status", "ezspStackStatusHandler", (a) => this.#stackStatus(a));
        watch("network_status", "ezspIncomingNetworkStatusHandler", (a) => this.#networkStatus(a));
        watch("join_parent", "ezspTrustCenterJoinHandler", (a) => this.#trustCenterJoin(a));
        this.#installAsh(ezsp, onError);
    }

    #installAsh(ezsp: Record<string, unknown>, onError: (error: unknown) => void): void {
        const ash = object(ezsp.ash);
        const counters = object(ash?.counters);
        if (counters === null || !ASH_ERROR_COUNTERS.some((n) => typeof counters[n] === "number")) {
            this.#why.set("ash_errors", "zigbee-herdsman's ASH layer has no readable counters");
        } else {
            this.#ashCounters = counters;
            for (const name of ASH_ERROR_COUNTERS) {
                const v = counters[name];
                if (typeof v === "number") this.#ashLast.set(name, v);
            }
            this.#on.add("ash_errors");
            // herdsman clears the counters every hour: take what grew right before.
            const clear = installWatch(
                ash as object,
                "readAndClearCounters",
                {
                    before: () => {
                        this.#collectAsh();
                        for (const name of this.#ashLast.keys()) this.#ashLast.set(name, 0);
                        return null;
                    },
                    after: () => undefined,
                },
                onError,
            );
            if (clear !== null) this.#hooks.push(clear);
        }
        // Both layers emit: an ASH fatal error makes the EZSP layer ask for a reset.
        let listening = false;
        if (isEmitter(ash)) {
            this.#listen(ash, "fatalError", (status) => this.#ncpError("ash", status));
            listening = true;
        }
        if (isEmitter(ezsp)) {
            this.#listen(ezsp, "ncpNeedsResetAndInit", (status) => this.#ncpError("ezsp", status));
            listening = true;
        }
        if (listening) this.#on.add("ncp_errors");
        else this.#why.set("ncp_errors", "zigbee-herdsman's EZSP and ASH layers emit no events");
    }

    #listen(emitter: Emitter, event: string, fn: (...args: unknown[]) => void): void {
        const guarded = (...args: unknown[]): void => {
            try {
                fn(...args);
            } catch (error) {
                this.#sink.fault(error);
            }
        };
        emitter.on(event, guarded);
        this.#listeners.push({ emitter, event, fn: guarded });
    }

    uninstall(): void {
        const onError = (error: unknown): void => this.#sink.fault(error);
        for (let i = this.#hooks.length - 1; i >= 0; i--) restore(this.#hooks[i] as Hook, onError);
        this.#hooks = [];
        for (const { emitter, event, fn } of this.#listeners) {
            try {
                unlisten(emitter, event, fn);
            } catch (error) {
                onError(error);
            }
        }
        this.#listeners = [];
        this.#sends.clear();
        this.#ashCounters = null;
        this.#on.clear();
    }

    /** Whether a feature is installed, with the reason when it is not. */
    has(feature: Feature): boolean {
        return this.#on.has(feature);
    }

    capability(feature: Feature, reason: string): [CapabilityState, string] {
        if (this.#on.has(feature)) return ["available", reason];
        return ["unsupported", this.#why.get(feature) ?? "not installed"];
    }

    // ------------------------------------------------------------------ handlers

    /** (source, sourceEui, lastHopLqi, lastHopRssi, relayCount, relayList) */
    #routeRecord(a: unknown[]): void {
        const nwk = nwkOf(a[0]);
        if (nwk === null) return;
        const ieee = ieeeOf(a[1]);
        if (ieee !== null) this.#sink.remember(ieee, nwk);
        const list = Array.isArray(a[5]) ? a[5] : [];
        const relays: number[] = [];
        for (const r of list.slice(0, MAX_RELAYS)) {
            const relay = nwkOf(r);
            if (relay === null) return; // a malformed list is not reported half
            relays.push(relay);
        }
        const lqi = intIn(a[2], 0, 255);
        const rssi = intIn(a[3], -128, 127);
        this.#sink.emit({
            type: "route_record",
            t: this.#sink.wall(),
            nwk,
            relays,
            ...(lqi === null ? {} : { last_hop_lqi: lqi }),
            ...(rssi === null ? {} : { last_hop_rssi: rssi }),
        });
    }

    /** (type, apsFrame, packetInfo, messageContents) */
    #incoming(a: unknown[]): void {
        const type = a[0];
        if (type === INCOMING_MULTICAST_LOOPBACK || type === INCOMING_BROADCAST_LOOPBACK) return;
        const aps = object(a[1]);
        const info = object(a[2]);
        if (aps === null || info === null || aps.profileId === ZDO_PROFILE) return;
        const src = nwkOf(info.senderShortId);
        const lqi = intIn(info.lastHopLqi, 0, 255);
        const cluster = intIn(aps.clusterId, 0, 0xffff);
        if (src === null || lqi === null || cluster === null) return;
        const contents = a[3] instanceof Uint8Array ? a[3] : null;
        const p: Incoming = {
            groupId: intIn(aps.groupId, 0, 0xffff) ?? 0,
            clusterId: cluster,
            srcAddr: src,
            srcEndpoint: intIn(aps.sourceEndpoint, 0, 255) ?? 0,
            wasBroadcast: type === INCOMING_BROADCAST,
            linkQuality: lqi,
            trailing: 0,
            macSrc: null,
            radius: null,
            zcl: contents === null ? null : zclHeader(contents),
        };
        this.#sink.frame(p, intIn(info.lastHopRssi, -128, 127), this.#sink.wall(), this.#sink.now());
    }

    /** (type, indexOrDestination, apsFrame, messageTag, messageContents) */
    #sendUnicast(a: unknown[]): void {
        const tag = intIn(a[3], 0, 0xffff);
        const nwk = nwkOf(a[1]);
        const aps = object(a[2]);
        if (a[0] !== OUTGOING_DIRECT || tag === null || nwk === null || aps === null) return;
        const now = this.#sink.now();
        // Old entries first: the map keeps insertion order.
        for (const [k, v] of this.#sends) {
            if (now - v.start <= SEND_TTL_MS && this.#sends.size < SEND_MAX) break;
            this.#sends.delete(k);
        }
        this.#sends.delete(tag);
        this.#sends.set(tag, { nwk, cluster: aps.clusterId, profile: aps.profileId, start: now });
    }

    /** (status, type, indexOrDestination, apsFrame, messageTag) */
    #messageSent(a: unknown[]): void {
        const status = intIn(a[0], 0, SL_STATUS_MAX);
        const nwk = nwkOf(a[2]);
        const aps = object(a[3]);
        if (status === null || a[1] !== OUTGOING_DIRECT || nwk === null || nwk === 0 || aps === null) return;
        const tag = intIn(a[4], 0, 0xffff);
        let elapsed: number | null = null;
        if (tag !== null) {
            const sent = this.#sends.get(tag);
            if (
                sent !== undefined &&
                sent.nwk === nwk &&
                sent.cluster === aps.clusterId &&
                sent.profile === aps.profileId
            ) {
                this.#sends.delete(tag);
                elapsed = this.#sink.now() - sent.start;
            }
        }
        // Like the Z-Stack confirms: cluster frames only, ZDO is not a request of a device.
        if (aps.profileId === ZDO_PROFILE) return;
        const ieee = this.#sink.ieeeOf(nwk);
        this.#sink.emit({
            type: "message_sent",
            t: this.#sink.wall(),
            nwk,
            ...(ieee === null ? {} : { ieee }),
            status,
            ...(elapsed === null || elapsed > SEND_TTL_MS ? {} : { ms: ms(elapsed) }),
        });
    }

    /** (status) */
    #stackStatus(a: unknown[]): void {
        const status = intIn(a[0], 0, SL_STATUS_MAX);
        if (status === null) return;
        this.#sink.emit({ type: "stack_status", t: this.#sink.wall(), status });
        this.#sink.urgent();
    }

    /** (errorCode, target) */
    #networkStatus(a: unknown[]): void {
        const code = intIn(a[0], 0, 255);
        const nwk = nwkOf(a[1]);
        if (code === null || nwk === null) return;
        const ieee = this.#sink.ieeeOf(nwk);
        this.#sink.emit({
            type: "network_status",
            t: this.#sink.wall(),
            nwk,
            ...(ieee === null ? {} : { ieee }),
            code,
        });
    }

    /** (newNodeId, newNodeEui64, status, policyDecision, parentOfNewNodeId) */
    #trustCenterJoin(a: unknown[]): void {
        if (a[2] === DEVICE_LEFT || a[3] === DENY_JOIN) return;
        const nwk = nwkOf(a[0]);
        const ieee = ieeeOf(a[1]);
        const parent = nwkOf(a[4]);
        if (nwk === null || ieee === null || parent === null) return;
        this.#sink.remember(ieee, nwk);
        this.#sink.emit({ type: "device_join", t: this.#sink.wall(), ieee, nwk, parent, source: "ember" });
    }

    #ncpError(source: "ash" | "ezsp", raw: unknown): void {
        const status = intIn(raw, 0, 255);
        if (status === null) return;
        const now = this.#sink.now();
        if (source === "ash") {
            this.#lastAshFatal = { status, at: now };
        } else {
            const last = this.#lastAshFatal;
            // The EZSP layer only passes the ASH fatal error on: one incident, one event.
            if (last !== null && last.status === status && now - last.at <= NCP_SAME_INCIDENT_MS) return;
        }
        this.#collectAsh(); // the counters show what led there
        this.drain();
        this.#sink.emit({ type: "ncp_error", t: this.#sink.wall(), source, status });
        this.#sink.urgent();
    }

    // ------------------------------------------------------------------ ASH counters

    /** Adds what grew since the last read; a smaller value means herdsman cleared them. */
    #collectAsh(): void {
        const counters = this.#ashCounters;
        if (counters === null) return;
        for (const name of ASH_ERROR_COUNTERS) {
            const v = counters[name];
            if (typeof v !== "number" || !Number.isInteger(v) || v < 0) continue;
            const last = this.#ashLast.get(name) ?? 0;
            const grown = v >= last ? v - last : v;
            this.#ashLast.set(name, v);
            if (grown > 0) this.#ashPending.set(name, (this.#ashPending.get(name) ?? 0) + grown);
        }
    }

    /** Once per batch round: reports the error counters that grew. */
    drain(): void {
        this.#collectAsh();
        if (this.#ashPending.size === 0) return;
        const counts: Record<string, number> = {};
        for (const [name, n] of this.#ashPending) counts[name] = Math.min(n, 2 ** 31 - 1);
        this.#ashPending.clear();
        this.#sink.emit({ type: "ash_errors", t: this.#sink.wall(), counts });
    }
}

// ------------------------------------------------------------------ diagnostics adapter

/** The EmberZNet adapter as a coordinator diagnostics adapter (coordinators.ts). */
class EmberDiagnostics implements CoordinatorDiagnostics {
    readonly #tap: EmberTap;

    constructor(tap: EmberTap) {
        this.#tap = tap;
    }

    install(): void {
        this.#tap.install();
    }

    deliversFrames(): boolean {
        return this.#tap.has("frames");
    }

    drain(): void {
        this.#tap.drain();
    }

    /** EZSP callbacks instead of a byte stream: replaces the Z-Stack values. */
    capabilities(caps: CapabilitySet): void {
        const tap = this.#tap;
        const set = (name: string, [state, reason]: [CapabilityState, string]): void => caps.set(name, state, reason);
        const frames = tap.has("frames");
        if (frames) caps.set("frames", "available", "EmberZNet incoming message callback (LQI and RSSI)");
        set("rssi", tap.capability("frames", "EmberZNet lastHopRssi of every frame"));
        caps.set("hops", "unsupported", "EmberZNet reports no last hop or radius per frame");
        set("route_records", tap.capability("route_records", "EmberZNet route record callback"));
        caps.set(
            "coordinator_reset",
            "unsupported",
            "EmberZNet sends no reset indication; serial link failures are ncp_errors",
        );
        set("join_parent", tap.capability("join_parent", "EmberZNet trust center join callback"));
        set("sequence", tap.capability("frames", "ZCL transaction numbers of received frames"));
        caps.set("transport_errors", "unsupported", "UNPI framing is Z-Stack only; EmberZNet reports ash_errors");
        caps.processing(frames, tap.capability("frames", "")[1]);
        set("send_status", tap.capability("send_status", "EmberZNet messageSent (SLStatus)"));
        set("confirm_time", tap.capability("confirm_time", "from ezspSendUnicast to its messageSent"));
        caps.set("retries", "unsupported", "EmberZNet retries inside the NCP and reports none per request");
        set("ash_errors", tap.capability("ash_errors", "error counters of the host's ASH layer"));
        set("ncp_errors", tap.capability("ncp_errors", "ASH fatal errors and EZSP reset requests"));
        set("stack_status", tap.capability("stack_status", "EmberZNet stack status callback"));
        set("network_status", tap.capability("network_status", "EmberZNet network status callback"));
    }

    stop(): void {
        this.#tap.uninstall();
    }

    retire(): void {
        this.#tap.uninstall();
    }
}

/** Applies to zigbee-herdsman's EmberAdapter; each EZSP and ASH source is then detected on its own. */
export const emberDiagnostics: DiagnosticsAdapter = {
    name: "ember",
    create(ctx) {
        if (ctx.adapter === null || ctx.adapterName !== "EmberAdapter") return null;
        return new EmberDiagnostics(new EmberTap(ctx.adapter, ctx));
    },
    absent(caps) {
        for (const name of ["ash_errors", "ncp_errors", "stack_status", "network_status"])
            caps.set(name, "unsupported", "only the EmberZNet adapter reports this");
    },
};
