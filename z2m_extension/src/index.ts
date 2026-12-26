/**
 * azd_collector: Zigbee2MQTT external extension of Advanced Zigbee Diagnostics.
 *
 * It listens and reports raw events (collector contract v1,
 * docs/SAMMLER_VERTRAG.md) as batches on `<base>/bridge/azd/events`. It never sends
 * anything to devices unless the core asks for the one read below, publishes nowhere
 * else than on these topics and never retains. The only other thing it ever sends to
 * the coordinator is the opt-in ZeroStack exchange
 * (src/zerostack.ts), and only after the core asked for it on
 * `<base>/bridge/azd/config` following a click of the user. Batches are marked so Zigbee2MQTT does not mirror them to its
 * frontend clients. Every interpretation happens in the AZD core.
 *
 * Exception for the core's device tests (src/reads.ts): on `<base>/bridge/azd/request`
 * the core may ask for one read of `genBasic`/`zclVersion` of a device, the read
 * Zigbee2MQTT's availability ping makes; the answer goes out on
 * `<base>/bridge/azd/response` with the request's id. Nothing else can be asked there.
 *
 * Sources:
 * - frames received (`frame_rx`): with a Z-Stack coordinator from the raw byte
 *   stream next to herdsman (`adapter.transport`, public since herdsman 11.0.0),
 *   including last hop and radius where the firmware appends them, and source
 *   endpoint and ZCL TSN of frames the device originated (report numbering);
 *   with an EmberZNet coordinator from the EZSP incoming message callback (LQI and
 *   RSSI, no last hop); otherwise from Zigbee2MQTT's device messages (LQI only).
 * - requests (`request_done`): a watching wrapper around the adapter's
 *   `sendZclFrameToEndpoint` (result and time from call to answer, queue wait
 *   included); with Z-Stack also queue time, retries and, from a watching wrapper
 *   around `dataRequest`, the status and time of every AF_DATA_CONFIRM.
 * - route records (`route_record`), coordinator restarts (`coordinator_reset`,
 *   SYS_RESET_IND), joins with their parent (`device_join`, ZDO_TC_DEV_IND) and
 *   dropped UNPI frames (`transport_errors`): Z-Stack byte stream only.
 * - EmberZNet (src/ember.ts): route records with the last hop's LQI and RSSI,
 *   joins with their parent, the send status of unicasts (`message_sent`, SLStatus),
 *   ASH error counters (`ash_errors`), serial link failures (`ncp_error`), stack
 *   status (`stack_status`) and network status / route errors (`network_status`),
 *   all from EZSP callbacks and the ASH layer.
 *   EmberZNet and ZeroStack are coordinator diagnostics adapters (src/diagnostics.ts,
 *   registered in src/coordinators.ts): every call into them is guarded, so a
 *   failing adapter never disturbs Zigbee2MQTT, the collector or another adapter.
 * - Zigbee2MQTT processing time (`state_published`): from a report frame in the
 *   byte stream to Zigbee2MQTT publishing that device's state (topic and options of
 *   the publish only; the payload, which holds sensor values, is never read).
 * - addresses (`address_seen`): all known devices at start, then announcements and
 *   address changes, and joins and interviews where the address is new. The same data feeds the collector's own NWK -> IEEE table, so
 *   a received frame never makes Zigbee2MQTT look anything up.
 * - capabilities (`capabilities`): what this adapter and firmware can deliver.
 *
 * It stays out of the way: start() never throws, every collector fault is counted
 * and logged (first three), the send path keeps its result, timing and errors, and
 * stop() restores everything. Zigbee2MQTT stops an older copy before it starts a
 * newer one; should an older copy still run anyway, the newer one retires it
 * (hooks, stream listener, batches), so nothing is ever reported twice. Memory is
 * bounded (event buffer, address table).
 * Logic derived from z2m_ha_timing.js of the previous project; see the feature
 * matrix for the mapping.
 */

import { randomUUID } from "node:crypto";
import { performance } from "node:perf_hooks";

import { Batcher } from "./batcher.ts";
import { classifyError } from "./classify.ts";
import { COORDINATOR_DIAGNOSTICS } from "./coordinators.ts";
import { DiagnosticsHub } from "./diagnostics.ts";
import {
    type CapabilityState,
    type CollectorEvent,
    type Confirm,
    type ConfirmFailure,
    ieeeOf,
    intIn,
    ms,
    nwkOf,
    type RequestDone,
} from "./events.ts";
import { type Hook, installWatch, restore } from "./hooks.ts";
import { REQUEST_TOPIC, RESPONSE_TOPIC, ReadChannel, zdoSender } from "./reads.ts";
import type { CollectorOptions, EventBus, Logger, Mqtt, Settings, Z2mDevice, Zigbee } from "./types.ts";
import {
    AF_INCOMING_MSG,
    countable,
    INCOMING_TRAILER,
    type Incoming,
    isReportFrame,
    parseIncoming,
    parseResetInd,
    parseSrcRtgInd,
    parseTcDeviceInd,
    type ResetInd,
    type SourceRoute,
    SYS_RESET_IND,
    type TcDeviceInd,
    UnpiReader,
    ZDO_SRC_RTG_IND,
    ZDO_TC_DEV_IND,
} from "./unpi.ts";
import { VERSION } from "./version.ts";

export const EVENTS_TOPIC = "bridge/azd/events";
/** Settings of the core for the collector: only the ZeroStack check and telemetry switch. */
export const CONFIG_TOPIC = "bridge/azd/config";
export { REQUEST_TOPIC, RESPONSE_TOPIC };

/** Longest config message looked at. */
const MAX_CONFIG_BYTES = 1_024;
const MARK = Symbol.for("azd_collector.hooks");
const FAULT_LOG_LIMIT = 3;
const STOP_FLUSH_MS = 2_000;
const NAME = "azd_collector";
/** Upper bound of the NWK -> IEEE table (Zigbee networks stay far below). */
const MAX_ADDRESSES = 4_096;
/** Upper bound of AF_DATA_CONFIRMs reported per request (herdsman makes at most ~10). */
const MAX_CONFIRMS = 16;
/** herdsman's value for "no AF_DATA_CONFIRM within the timeout" (not a status byte). */
const DATA_CONFIRM_TIMEOUT = 9999;
/** A report frame not published within this time is forgotten (as in the previous project). */
const PROC_STALE_MS = 10_000;
/** How long a request of ours may still be answered (its answer carries our TSN). */
const SENT_TTL_MS = 30_000;
/** Requests remembered per device for that check. */
const SENT_MAX = 8;
/** Requests to one device waited for at the same time; herdsman itself runs far fewer. */
const MAX_OPEN = 32;

interface Emitter {
    on(event: string, listener: (...args: unknown[]) => void): unknown;
    prependListener?(event: string, listener: (...args: unknown[]) => void): unknown;
    removeListener?(event: string, listener: (...args: unknown[]) => void): unknown;
    off?(event: string, listener: (...args: unknown[]) => void): unknown;
}

interface Request {
    ieee: string | null;
    frame: object | null;
    start: number;
    calls: number;
    firstAt: number | null;
    prev: Request | undefined;
    confirms: Confirm[];
    /** What its answer must match: address, cluster and transaction number. */
    nwk: number | null;
    cluster: unknown;
    tsn: number | null;
    /** Way of the last frame that matched. */
    answer: { last_hop: number; radius: number } | null;
}

interface Sent {
    cluster: unknown;
    tsn: number;
    at: number;
}

function canListen(value: unknown): value is Emitter {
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

export default class AzdCollector {
    readonly #zigbee: Zigbee;
    readonly #mqtt: Mqtt;
    readonly #eventBus: EventBus;
    readonly #logger: Logger;
    readonly #settings: Settings;
    readonly #wall: () => number;
    readonly #now: () => number;
    readonly #setTimeout: (fn: () => void, ms: number) => unknown;
    readonly #clearTimeout: (timer: unknown) => void;
    readonly #randomId: () => string;
    readonly #batchIntervalMs: number | undefined;
    readonly #heartbeatMs: number | undefined;

    #started = false;
    /** Retired by a newer copy of the same class: Zigbee2MQTT's listener key is shared. */
    #sharesListenerKey = false;
    #batcher: Batcher | null = null;
    #faults = 0;

    #adapter: Record<PropertyKey, unknown> | null = null;
    #adapterName: string | null = null;
    #token: { retire: (newerName: unknown) => void } | null = null;
    /** NWK -> IEEE, from address_seen; and the reverse, to forget an old NWK. */
    #ieeeByNwk = new Map<number, string>();
    #nwkByIeee = new Map<string, number>();
    #hooks: Hook[] = [];
    #roundTrips = false;
    #attempts = false;
    #frames = new WeakMap<object, Request>();
    /** The request whose attempt is running synchronously right now (see #attempt). */
    #current: Request | null = null;
    #confirms = false;
    /** Our own cluster requests per NWK, to tell their answers from the device's own frames. */
    #sent = new Map<number, Sent[]>();
    /** Requests waiting for their answer, per NWK. */
    #open = new Map<number, Set<Request>>();
    /** Report frames waiting for Zigbee2MQTT to publish the device state: IEEE -> monotonic time. */
    #pending = new Map<string, number>();
    #prefix = "";
    #published = false;
    #attributeOutput = false;
    #resolveEntity: ((key: string) => unknown) | null = null;
    /** Why the byte stream is not read, when it is not. */
    #streamReason = "";
    #reportedFcs = 0;
    #reportedLength = 0;

    #transport: Emitter | null = null;
    #reader: UnpiReader | null = null;
    #chunkAt = 0;
    #chunkMono = 0;
    #rawSeen = false;
    #trailerFrames = 0;
    #plainFrames = 0;
    #deviceMessages = false;
    #lastCaps = "";
    /** Coordinator diagnostics adapters (coordinators.ts): EmberZNet, ZeroStack, ... */
    #diagnostics: DiagnosticsHub | null = null;
    readonly #diagnosticsSpecs: CollectorOptions["diagnostics"];
    #configTopic: string | null = null;
    /** Read channel of the core's device tests; null until the request topic is known. */
    #reads: ReadChannel | null = null;
    #requestTopic: string | null = null;
    #runId = "";

    constructor(
        zigbee: Zigbee,
        mqtt: Mqtt,
        _state: unknown,
        _publishEntityState: unknown,
        eventBus: EventBus,
        _enableDisableExtension: unknown,
        _restartCallback: unknown,
        _addExtension: unknown,
        settings: Settings,
        logger: Logger,
        options?: CollectorOptions,
    ) {
        this.#zigbee = zigbee;
        this.#mqtt = mqtt;
        this.#eventBus = eventBus;
        this.#logger = logger;
        this.#settings = settings;
        const o = options ?? {};
        this.#wall = o.wall ?? (() => Date.now());
        this.#now = o.now ?? (() => performance.now());
        this.#setTimeout = o.setTimeout ?? ((fn, delay) => setTimeout(fn, delay));
        this.#clearTimeout = o.clearTimeout ?? ((timer) => clearTimeout(timer as ReturnType<typeof setTimeout>));
        this.#randomId = o.randomId ?? (() => randomUUID());
        this.#batchIntervalMs = o.batchIntervalMs;
        this.#heartbeatMs = o.heartbeatMs;
        this.#diagnosticsSpecs = o.diagnostics;
    }

    /** Collector faults since start (for tests and the log). */
    get faults(): number {
        return this.#faults;
    }

    async start(): Promise<void> {
        if (this.#started) return;
        this.#started = true;
        try {
            this.#runId = this.#randomId();
            this.#batcher = new Batcher({
                collectorId: this.#runId,
                collectorVersion: VERSION,
                send: (payload) => this.#send(payload),
                wall: this.#wall,
                setTimeout: this.#setTimeout,
                clearTimeout: this.#clearTimeout,
                onError: (error) => this.#fault(error),
                beforeDrain: () => {
                    this.#reportTransportErrors();
                    this.#diagnostics?.drain();
                },
                ...(this.#batchIntervalMs === undefined ? {} : { intervalMs: this.#batchIntervalMs }),
                ...(this.#heartbeatMs === undefined ? {} : { heartbeatMs: this.#heartbeatMs }),
            });
        } catch (error) {
            // Without a batcher there is nothing to report to.
            this.#fault(error);
            this.#warn(`not started: ${describe(error)}`);
            return;
        }
        // Each part on its own: one that fails leaves the others (and the batches) running.
        let reduced = false;
        for (const step of [
            () => this.#listen(),
            () => this.#installHooks(),
            () => this.#snapshotAddresses(),
            () => this.#installReads(),
            () => this.#installDiagnostics(),
            () => this.#reportCapabilities(),
        ]) {
            try {
                step();
            } catch (error) {
                this.#fault(error);
                reduced = true;
                this.#warn(`started with reduced features: ${describe(error)}`);
            }
        }
        try {
            this.#batcher.start();
        } catch (error) {
            this.#fault(error);
        }
        if (!reduced) {
            try {
                this.#logger.info(
                    `${NAME} ${VERSION} started: adapter ${this.#adapterName ?? "unknown"}, ` +
                        `raw stream ${this.#reader !== null}, ` +
                        `coordinator diagnostics ${this.#diagnostics?.names().join("+") || "none"} ` +
                        `(frames ${this.#diagnostics?.deliversFrames() === true}), ` +
                        `round trips ${this.#roundTrips}; ` +
                        `publishing on ${EVENTS_TOPIC}`,
                );
            } catch {
                // logging must never fail start
            }
        }
    }

    async stop(): Promise<void> {
        const batcher = this.#batcher;
        this.#started = false;
        // Zigbee2MQTT keys listeners by class name: a copy retired by a newer one of the
        // same name would remove the newer copy's listeners, so it leaves them (muted by
        // #started). With another name its own are removed as usual.
        if (!this.#sharesListenerKey) {
            try {
                this.#eventBus.removeListeners(this);
            } catch (error) {
                this.#fault(error);
            }
        }
        this.#reads?.stop();
        this.#reads = null;
        // Give the coordinator its plain protocol back first (bounded per adapter).
        const diagnostics = this.#diagnostics;
        this.#diagnostics = null;
        if (diagnostics !== null) {
            try {
                await diagnostics.stop();
            } catch (error) {
                this.#fault(error);
            }
        }
        this.#uninstallHooks();
        if (batcher !== null) {
            batcher.close();
            // One last bounded flush; shutdown is never held up.
            let timer: unknown = null;
            const limit = new Promise<void>((resolve) => {
                timer = this.#setTimeout(resolve, STOP_FLUSH_MS);
            });
            try {
                await Promise.race([batcher.flush(), limit]);
            } catch (error) {
                this.#fault(error);
            }
            if (timer !== null) this.#clearTimeout(timer);
        }
        this.#batcher = null;
    }

    // ------------------------------------------------------------------ output

    #emit(event: CollectorEvent): void {
        if (this.#started) this.#batcher?.add(event);
    }

    /**
     * Hands one batch to Zigbee2MQTT's MQTT client. Zigbee2MQTT swallows a failed
     * publish, so `true` means handed over, not delivered (see Batcher). The
     * `isEntityState` mark only tells Zigbee2MQTT's frontend not to mirror the batch
     * to its browser clients (the only reader of that mark in Zigbee2MQTT 2.x); it
     * changes nothing on MQTT.
     */
    async #send(payload: string): Promise<boolean> {
        if (typeof this.#mqtt.isConnected === "function" && !this.#mqtt.isConnected()) return false;
        await this.#mqtt.publish(EVENTS_TOPIC, payload, {
            clientOptions: { retain: false, qos: 0 },
            skipLog: true,
            meta: { isEntityState: true },
        });
        return true;
    }

    /** Quiet shutdown on behalf of a newer copy: nothing more is reported from here. */
    #retire(newerName: unknown): void {
        this.#sharesListenerKey = newerName === this.constructor.name;
        this.#started = false;
        this.#reads?.stop();
        this.#reads = null;
        const diagnostics = this.#diagnostics;
        this.#diagnostics = null;
        diagnostics?.retire();
        this.#uninstallHooks();
        const batcher = this.#batcher;
        if (batcher !== null) {
            batcher.close();
            void batcher.flush().catch((error: unknown) => this.#fault(error));
        }
    }

    #warn(message: string): void {
        try {
            this.#logger.warning(`${NAME}: ${message}`);
        } catch {
            // logging must never fail either
        }
    }

    #fault(error: unknown): void {
        this.#faults++;
        if (this.#faults <= FAULT_LOG_LIMIT) {
            try {
                this.#logger.warning(`${NAME}: collector fault (ignored): ${describe(error)}`);
            } catch {
                // logging must never fail either
            }
        }
    }

    // ------------------------------------------------------------------ Zigbee2MQTT events

    #listen(): void {
        const bus = this.#eventBus;
        const onAddress = (data: { device?: Z2mDevice }): void => this.#guard(() => this.#addressOf(data?.device));
        // herdsman reports a first join, and a rejoin under a new address, without an
        // address change; an announcement before the join is dropped. Joins and
        // interviews fill that gap, reported only when the address is new.
        const onNew = (data: { device?: Z2mDevice }): void => this.#guard(() => this.#addressOf(data?.device, true));
        if (typeof bus.onDeviceAnnounce === "function") bus.onDeviceAnnounce(this, onAddress);
        if (typeof bus.onDeviceNetworkAddressChanged === "function") bus.onDeviceNetworkAddressChanged(this, onAddress);
        if (typeof bus.onDeviceJoined === "function") bus.onDeviceJoined(this, onNew);
        if (typeof bus.onDeviceInterview === "function") bus.onDeviceInterview(this, onNew);
        if (typeof bus.onDeviceMessage === "function") {
            bus.onDeviceMessage(this, (data) => this.#guard(() => this.#onDeviceMessage(data)));
            this.#deviceMessages = true;
        }
        const resolve = (this.#zigbee as { resolveEntity?: unknown }).resolveEntity;
        const current = this.#settings?.get?.() as { mqtt?: { base_topic?: unknown }; advanced?: { output?: unknown } };
        const base = current?.mqtt?.base_topic;
        if (typeof bus.onMQTTMessage === "function" && typeof base === "string") {
            this.#configTopic = `${base}/${CONFIG_TOPIC}`;
            this.#requestTopic = `${base}/${REQUEST_TOPIC}`;
            bus.onMQTTMessage(this, (data) => this.#guard(() => this.#onMessage(data)));
        }
        // With `advanced.output: attribute` Zigbee2MQTT publishes `<name>/<attribute>` only.
        this.#attributeOutput = current?.advanced?.output === "attribute";
        if (
            typeof bus.onMQTTMessagePublished === "function" &&
            typeof resolve === "function" &&
            typeof base === "string"
        ) {
            this.#prefix = `${base}/`;
            this.#resolveEntity = (key: string) => (resolve as (k: string) => unknown).call(this.#zigbee, key);
            bus.onMQTTMessagePublished(this, (data) => this.#guard(() => this.#onPublished(data)));
            this.#published = true;
        }
    }

    /**
     * Zigbee2MQTT published something: when it is the state of a device with a report
     * frame waiting, that frame's processing time is known. Only the topic and the
     * options are read, never the payload (it holds the sensor values).
     */
    #onPublished(data: { topic?: unknown; options?: { meta?: { isEntityState?: unknown } } }): void {
        if (this.#pending.size === 0 || !this.#started || this.#resolveEntity === null) return;
        if (data?.options?.meta?.isEntityState !== true) return;
        const topic = data.topic;
        if (typeof topic !== "string" || !topic.startsWith(this.#prefix)) return;
        const name = topic.slice(this.#prefix.length);
        if (name.startsWith("bridge/")) return;
        const entity = this.#resolveEntity(name) as { ieeeAddr?: unknown } | null | undefined;
        const ieee = ieeeOf(entity?.ieeeAddr);
        if (ieee === null) return;
        const first = this.#pending.get(ieee);
        if (first === undefined) return;
        this.#pending.delete(ieee);
        const proc = this.#now() - first;
        if (proc > PROC_STALE_MS || proc < 0) return;
        this.#emit({ type: "state_published", t: this.#wall(), ieee, proc_ms: ms(proc) });
    }

    /**
     * A setting of the core on `<base>/bridge/azd/config`, handed to the coordinator
     * diagnostics adapters. Only two actions exist, both for ZeroStack; everything else
     * is ignored. The topic is open to every client with
     * write access to the broker: the worst such a client can do is a ping or switching
     * the telemetry, whose requests stay masked to the allowed bits (docs/SAMMLER_VERTRAG.md).
     */
    #onConfig(data: { topic?: unknown; message?: unknown }): void {
        const diagnostics = this.#diagnostics;
        if (!this.#started || diagnostics === null) return;
        const text = data.message;
        if (typeof text !== "string" || text.length > MAX_CONFIG_BYTES) return;
        let request: unknown;
        try {
            request = JSON.parse(text);
        } catch {
            return;
        }
        if (request === null || typeof request !== "object" || Array.isArray(request)) return;
        diagnostics.onConfig(request as Record<string, unknown>);
    }

    /** A message below the base topic: only the config and the request topic are looked at. */
    #onMessage(data: { topic?: unknown; message?: unknown }): void {
        const topic = data?.topic;
        if (topic === this.#configTopic) this.#onConfig(data);
        else if (topic === this.#requestTopic && this.#started) this.#reads?.handle(data.message);
    }

    #installReads(): void {
        if (this.#requestTopic === null || typeof this.#zigbee.devicesIterator !== "function") return;
        this.#reads = new ReadChannel({
            collectorId: this.#runId,
            collectorVersion: VERSION,
            devices: () => this.#zigbee.devicesIterator(),
            zdo: () => zdoSender(this.#adapter),
            publish: (payload) => this.#respond(payload),
            now: this.#now,
            wall: this.#wall,
            setTimeout: this.#setTimeout,
            clearTimeout: this.#clearTimeout,
            fault: (error) => this.#fault(error),
        });
    }

    /** An answer of the read channel, marked like the batches and never retained. */
    async #respond(payload: string): Promise<void> {
        if (!this.#started) return;
        if (typeof this.#mqtt.isConnected === "function" && !this.#mqtt.isConnected()) return;
        await this.#mqtt.publish(RESPONSE_TOPIC, payload, {
            clientOptions: { retain: false, qos: 0 },
            skipLog: true,
            meta: { isEntityState: true },
        });
    }

    /** The coordinator diagnostics adapters, each on its own (diagnostics.ts). */
    #installDiagnostics(): void {
        const hub = new DiagnosticsHub(this.#diagnosticsSpecs ?? COORDINATOR_DIAGNOSTICS, {
            adapter: this.#adapter,
            adapterName: this.#adapterName,
            emit: (event) => this.#emit(event),
            fault: (error) => this.#fault(error),
            info: (message) => {
                try {
                    this.#logger.info(`${NAME}: ${message}`);
                } catch {
                    // logging must never fail
                }
            },
            warn: (message) => this.#warn(message),
            wall: this.#wall,
            now: this.#now,
            setTimeout: this.#setTimeout,
            clearTimeout: this.#clearTimeout,
            ieeeOf: (nwk) => this.#ieeeByNwk.get(nwk) ?? null,
            remember: (ieee, nwk) => this.#remember(ieee, nwk),
            frame: (p, rssi, t, mono) => {
                this.#rawSeen = true;
                this.#frameRx(p, rssi, t, mono);
            },
            urgent: () => this.#flushNow(),
            hasStream: () => this.#reader !== null,
            capabilitiesChanged: () => this.#reportCapabilities(),
        });
        this.#diagnostics = hub;
        hub.install();
    }

    #guard(fn: () => void): void {
        try {
            fn();
        } catch (error) {
            this.#fault(error);
        }
    }

    #snapshotAddresses(): void {
        for (const device of this.#zigbee.devicesIterator()) {
            try {
                this.#addressOf(device);
            } catch (error) {
                this.#fault(error);
            }
        }
    }

    #addressOf(device: Z2mDevice | undefined, onlyIfNew = false): void {
        if (device?.zh?.type === "Coordinator") return;
        const ieee = ieeeOf(device?.ieeeAddr);
        const nwk = nwkOf(device?.zh?.networkAddress);
        if (ieee === null || nwk === null) return;
        if (onlyIfNew && this.#ieeeByNwk.get(nwk) === ieee) return;
        this.#remember(ieee, nwk);
        this.#emit({ type: "address_seen", t: this.#wall(), ieee, nwk });
    }

    #remember(ieee: string, nwk: number): void {
        const old = this.#nwkByIeee.get(ieee);
        if (old !== undefined && old !== nwk && this.#ieeeByNwk.get(old) === ieee) this.#ieeeByNwk.delete(old);
        const other = this.#ieeeByNwk.get(nwk);
        if (other !== undefined && other !== ieee) this.#nwkByIeee.delete(other);
        this.#ieeeByNwk.delete(nwk); // re-insert: the oldest entry goes first when full
        this.#ieeeByNwk.set(nwk, ieee);
        this.#nwkByIeee.set(ieee, nwk);
        while (this.#ieeeByNwk.size > MAX_ADDRESSES) {
            const [oldestNwk, oldestIeee] = this.#ieeeByNwk.entries().next().value as [number, string];
            this.#ieeeByNwk.delete(oldestNwk);
            if (this.#nwkByIeee.get(oldestIeee) === oldestNwk) this.#nwkByIeee.delete(oldestIeee);
        }
    }

    /** Fallback for adapters without a readable raw stream: LQI per device message. */
    #onDeviceMessage(data: { device?: Z2mDevice; linkquality?: unknown }): void {
        if (this.#rawSeen || this.#diagnostics?.deliversFrames() === true) return;
        const device = data?.device;
        if (device?.zh?.type === "Coordinator") return;
        const nwk = nwkOf(device?.zh?.networkAddress);
        if (nwk === null) return;
        const ieee = ieeeOf(device?.ieeeAddr);
        const lqi = intIn(data.linkquality, 0, 255);
        this.#emit({
            type: "frame_rx",
            t: this.#wall(),
            nwk,
            ...(ieee === null ? {} : { ieee }),
            ...(lqi === null ? {} : { lqi }),
        });
    }

    // ------------------------------------------------------------------ adapter hooks

    #findAdapter(): Record<PropertyKey, unknown> | null {
        for (const device of this.#zigbee.devicesIterator()) {
            const zh = device?.zh as { constructor?: { adapter?: unknown }; endpoints?: unknown } | undefined;
            const endpoints = zh?.endpoints;
            const first = Array.isArray(endpoints)
                ? (endpoints[0] as { constructor?: { adapter?: unknown } })
                : undefined;
            const adapter = zh?.constructor?.adapter ?? first?.constructor?.adapter;
            if (adapter !== null && typeof adapter === "object") return adapter as Record<PropertyKey, unknown>;
        }
        return null;
    }

    #installHooks(): void {
        const adapter = this.#findAdapter();
        if (adapter === null) {
            this.#warn("no adapter found; requests and the raw stream are not observed");
            return;
        }
        this.#adapter = adapter;
        this.#adapterName = (adapter.constructor as { name?: string } | undefined)?.name ?? "unknown";

        const prior = adapter[MARK] as { retire?: (newerName: string) => void } | undefined;
        if (typeof prior?.retire === "function") {
            try {
                prior.retire(this.constructor.name);
            } catch (error) {
                this.#fault(error);
            }
        }
        this.#token = { retire: (newerName: unknown) => this.#retire(newerName) };
        Object.defineProperty(adapter, MARK, {
            value: this.#token,
            writable: true,
            configurable: true,
            enumerable: false,
        });

        const onError = (error: unknown): void => this.#fault(error);
        const send = installWatch(
            adapter,
            "sendZclFrameToEndpoint",
            {
                before: (args) => this.#beginRequest(args),
                after: (state, value, error, failed) =>
                    this.#finishRequest(state as Request | null, value, error, failed),
            },
            onError,
        );
        if (send !== null) {
            this.#hooks.push(send);
            this.#roundTrips = true;
        }
        // Attempts and data requests only exist inside the Z-Stack adapter's internal recursion.
        const zstack = this.#adapterName === "ZStackAdapter";
        if (zstack) {
            const attempts = installWatch(
                adapter,
                "sendZclFrameToEndpointInternal",
                { before: (args) => this.#attempt(args[4]), after: () => undefined },
                onError,
            );
            if (attempts !== null) {
                this.#hooks.push(attempts);
                this.#attempts = true;
                const confirms = installWatch(
                    adapter,
                    "dataRequest",
                    {
                        before: () => this.#beginDataRequest(),
                        after: (state, value, error, failed) =>
                            this.#finishDataRequest(state as DataRequest | null, value, error, failed),
                    },
                    onError,
                );
                if (confirms !== null) {
                    this.#hooks.push(confirms);
                    this.#confirms = true;
                }
            }
        }

        // The public, adapter-independent byte stream (herdsman 11.0.0 and later). Only the
        // Z-Stack framing (UNPI) is understood; older herdsman has no `adapter.transport`.
        const transport = adapter.transport;
        if (!zstack) {
            this.#streamReason = `adapter ${this.#adapterName} offers no Z-Stack byte stream`;
        } else if (!canListen(transport)) {
            this.#streamReason = "zigbee-herdsman offers no adapter.transport (before 11.0.0)";
        } else {
            // First in the listener list, so a chunk is stamped before herdsman spends
            // time on it; the listener only reads.
            this.#reader = new UnpiReader(this.#onRawFrame, onError);
            if (typeof transport.prependListener === "function") transport.prependListener("data", this.#onRawData);
            else transport.on("data", this.#onRawData);
            this.#transport = transport;
        }
    }

    /** Send what is pending at once: Zigbee2MQTT may stop right after this event. */
    #flushNow(): void {
        const batcher = this.#batcher;
        if (this.#started && batcher !== null) void batcher.flush().catch((error: unknown) => this.#fault(error));
    }

    #uninstallHooks(): void {
        for (let i = this.#hooks.length - 1; i >= 0; i--) restore(this.#hooks[i] as Hook, (e) => this.#fault(e));
        this.#hooks = [];
        try {
            if (this.#transport !== null) unlisten(this.#transport, "data", this.#onRawData);
        } catch (error) {
            this.#fault(error);
        }
        this.#transport = null;
        this.#reader = null;
        try {
            const adapter = this.#adapter;
            if (adapter !== null && this.#token !== null && adapter[MARK] === this.#token) delete adapter[MARK];
        } catch (error) {
            this.#fault(error);
        }
        this.#token = null;
        this.#roundTrips = false;
        this.#attempts = false;
        this.#confirms = false;
        this.#current = null;
        this.#pending.clear();
        this.#sent.clear();
        this.#open.clear();
    }

    #beginRequest(args: unknown[]): Request {
        const frame = args[3] !== null && typeof args[3] === "object" ? (args[3] as object) : null;
        const request: Request = {
            ieee: ieeeOf(args[0]),
            frame,
            start: this.#now(),
            calls: 0,
            firstAt: null,
            prev: frame === null ? undefined : this.#frames.get(frame),
            confirms: [],
            nwk: nwkOf(args[1]),
            cluster: (frame as { cluster?: { ID?: unknown } } | null)?.cluster?.ID,
            tsn: intIn(
                (frame as { header?: { transactionSequenceNumber?: unknown } } | null)?.header
                    ?.transactionSequenceNumber,
                0,
                255,
            ),
            answer: null,
        };
        if (frame !== null) this.#frames.set(frame, request);
        this.#noteSent(request.nwk, frame);
        this.#openRequest(request);
        return request;
    }

    /** Wait for the frame that answers `request`; #finishRequest ends that. */
    #openRequest(request: Request): void {
        if (request.nwk === null || request.tsn === null) return;
        let waiting = this.#open.get(request.nwk);
        if (waiting === undefined) {
            if (this.#open.size >= MAX_ADDRESSES) return;
            waiting = new Set();
            this.#open.set(request.nwk, waiting);
        }
        if (waiting.size < MAX_OPEN) waiting.add(request);
    }

    #closeRequest(request: Request): void {
        if (request.nwk === null) return;
        const waiting = this.#open.get(request.nwk);
        if (waiting?.delete(request) && waiting.size === 0) this.#open.delete(request.nwk);
    }

    /** Keep the way of a frame that answers a waiting request (herdsman resolves right after). */
    #noteAnswer(p: Incoming): void {
        if (p.wasBroadcast || p.zcl === null || p.macSrc === null || p.radius === null) return;
        const waiting = this.#open.get(p.srcAddr);
        if (waiting === undefined) return;
        for (const request of waiting) {
            if (request.tsn === p.zcl.tsn && request.cluster === p.clusterId)
                request.answer = { last_hop: p.macSrc, radius: p.radius };
        }
    }

    /** Remember a cluster request of ours: the device's answer carries OUR TSN, not its own. */
    #noteSent(nwk: number | null, frame: object | null): void {
        const header = (
            frame as { header?: { transactionSequenceNumber?: unknown; frameControl?: { frameType?: unknown } } }
        )?.header;
        const tsn = intIn(header?.transactionSequenceNumber, 0, 255);
        if (nwk === null || tsn === null || header?.frameControl?.frameType !== 1) return;
        const cluster = (frame as { cluster?: { ID?: unknown } }).cluster?.ID;
        let list = this.#sent.get(nwk);
        if (list === undefined) {
            if (this.#sent.size >= MAX_ADDRESSES) return;
            list = [];
            this.#sent.set(nwk, list);
        }
        const now = this.#now();
        while (list.length > 0 && now - (list[0] as Sent).at > SENT_TTL_MS) list.shift();
        if (list.length >= SENT_MAX) list.shift();
        list.push({ cluster, tsn, at: now });
    }

    /** Is this cluster frame the answer to one of our own requests? Consumes the match. */
    #isOurAnswer(p: Incoming): boolean {
        if (p.zcl === null || p.zcl.type !== 1) return false;
        const list = this.#sent.get(p.srcAddr);
        if (list === undefined) return false;
        const now = this.#now();
        const tsn = p.zcl.tsn;
        const i = list.findIndex((s) => s.tsn === tsn && s.cluster === p.clusterId && now - s.at <= SENT_TTL_MS);
        if (i < 0) return false;
        list.splice(i, 1);
        if (list.length === 0) this.#sent.delete(p.srcAddr);
        return true;
    }

    #attempt(frame: unknown): void {
        if (frame === null || typeof frame !== "object") return;
        const request = this.#frames.get(frame);
        if (request === undefined) return;
        request.calls++;
        request.firstAt ??= this.#now();
        // herdsman calls dataRequest synchronously within this attempt (before its first
        // await), so the data request belongs to this request until the call returns.
        this.#current = request;
        queueMicrotask(() => {
            if (this.#current === request) this.#current = null;
        });
    }

    #beginDataRequest(): DataRequest | null {
        const request = this.#current;
        this.#current = null;
        return request === null ? null : { request, start: this.#now() };
    }

    #finishDataRequest(state: DataRequest | null, value: unknown, error: unknown, failed: boolean): void {
        if (state === null || state.request.confirms.length >= MAX_CONFIRMS) return;
        const confirm: Confirm = { ms: ms(this.#now() - state.start) };
        if (failed) {
            confirm.failure = dataRequestFailure(error);
            const status = confirm.failure === "srsp_rejected" ? srspStatus(error) : null;
            if (status !== null) confirm.srsp_status = status;
        } else if (typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 255)
            confirm.status = value;
        else if (value === DATA_CONFIRM_TIMEOUT || value === null) confirm.failure = "no_confirm";
        else confirm.failure = "error";
        state.request.confirms.push(confirm);
    }

    #finishRequest(request: Request | null, value: unknown, error: unknown, failed: boolean): void {
        if (request === null) return;
        this.#closeRequest(request);
        if (request.frame !== null && this.#frames.get(request.frame) === request) {
            if (request.prev) this.#frames.set(request.frame, request.prev);
            else this.#frames.delete(request.frame);
        }
        if (request.ieee === null) return;
        let outcome: RequestDone["outcome"] | null;
        if (failed) outcome = classifyError(error);
        else if (value === undefined || value === null)
            outcome = null; // no answer expected: nothing to time
        else outcome = "ok";
        if (outcome === null) return;
        const event: RequestDone = { type: "request_done", t: this.#wall(), ieee: request.ieee, outcome };
        if (outcome === "ok") event.rtt_ms = ms(this.#now() - request.start);
        if (request.firstAt !== null) event.queue_ms = ms(request.firstAt - request.start);
        if (this.#attempts && request.calls > 0) event.retries = Math.min(request.calls - 1, 255);
        if (request.confirms.length > 0) event.confirms = request.confirms;
        if (outcome === "ok" && request.answer !== null) Object.assign(event, request.answer);
        this.#emit(event);
    }

    // ------------------------------------------------------------------ raw stream

    readonly #onRawData = (chunk: unknown): void => {
        try {
            if (!this.#started || this.#reader === null) return;
            this.#chunkAt = this.#wall();
            this.#chunkMono = this.#now();
            this.#reader.push(chunk);
        } catch (error) {
            this.#fault(error);
        }
    };

    readonly #onRawFrame = (cmd0: number, cmd1: number, data: Uint8Array): void => {
        if (cmd0 === AF_INCOMING_MSG[0] && cmd1 === AF_INCOMING_MSG[1]) {
            const incoming = parseIncoming(data);
            if (incoming !== null) this.#onIncoming(incoming);
        } else if (cmd0 === ZDO_SRC_RTG_IND[0] && cmd1 === ZDO_SRC_RTG_IND[1]) {
            const route = parseSrcRtgInd(data);
            if (route !== null) this.#onRoute(route);
        } else if (cmd0 === SYS_RESET_IND[0] && cmd1 === SYS_RESET_IND[1]) {
            const reset = parseResetInd(data);
            if (reset !== null) this.#onReset(reset);
        } else if (cmd0 === ZDO_TC_DEV_IND[0] && cmd1 === ZDO_TC_DEV_IND[1]) {
            const join = parseTcDeviceInd(data);
            if (join !== null) this.#onJoin(join);
        }
        // Then the coordinator diagnostics adapters (ZeroStack reads confirms and resets).
        this.#diagnostics?.onUnpiFrame(cmd0, cmd1, data);
    };

    /**
     * The coordinator restarted. herdsman 11.4.2 and later stops Zigbee2MQTT after an
     * unexpected reset, so the batch goes out at once instead of at the next tick.
     * `expected` is herdsman's own flag, read before herdsman sees this frame (our
     * listener runs first); older versions have none and it is left out.
     */
    #onReset(r: ResetInd): void {
        this.#rawSeen = true;
        const expected = this.#adapter?.resetExpected;
        this.#emit({
            type: "coordinator_reset",
            t: this.#chunkAt,
            reason: r.reason,
            ...(r.transportRev === null ? {} : { transport_rev: r.transportRev }),
            ...(r.productId === null ? {} : { product_id: r.productId }),
            ...(r.majorRel === null ? {} : { major_rel: r.majorRel }),
            ...(r.minorRel === null ? {} : { minor_rel: r.minorRel }),
            ...(r.hwRev === null ? {} : { hw_rev: r.hwRev }),
            ...(typeof expected === "boolean" ? { expected } : {}),
        });
        this.#flushNow();
    }

    #onJoin(j: TcDeviceInd): void {
        this.#rawSeen = true;
        this.#remember(j.ieee, j.nwk);
        this.#emit({ type: "device_join", t: this.#chunkAt, ieee: j.ieee, nwk: j.nwk, parent: j.parent });
    }

    /** Dropped UNPI frames since the last report, once per batch round. */
    #reportTransportErrors(): void {
        const reader = this.#reader;
        if (reader === null) return;
        const fcs = reader.fcsErrors - this.#reportedFcs;
        const length = reader.lengthErrors - this.#reportedLength;
        // Only counted as reported once it is queued (after stop nothing is queued any more).
        if ((fcs <= 0 && length <= 0) || !this.#started || this.#batcher === null) return;
        this.#emit({ type: "transport_errors", t: this.#wall(), fcs, length });
        this.#reportedFcs = reader.fcsErrors;
        this.#reportedLength = reader.lengthErrors;
    }

    #onIncoming(p: Incoming): void {
        this.#rawSeen = true;
        // The hops capability only changes when a kind of frame shows up the first time.
        let firstOfKind: boolean;
        if (p.trailing === INCOMING_TRAILER) firstOfKind = this.#trailerFrames++ === 0;
        else firstOfKind = this.#plainFrames++ === 0;
        if (firstOfKind) this.#reportCapabilities();
        this.#frameRx(p, null, this.#chunkAt, this.#chunkMono);
    }

    /** A received cluster frame (Z-Stack byte stream or EmberZNet callback), `t` wall and `mono` monotonic time. */
    #frameRx(p: Incoming, rssi: number | null, t: number, mono: number): void {
        if (p.srcAddr === 0) return; // the coordinator itself
        this.#noteAnswer(p);
        const ieee = this.#ieeeByNwk.get(p.srcAddr) ?? null;
        // Only frames that could count are matched against our own requests.
        const own = countable(p) && !this.#isOurAnswer(p);
        this.#emit({
            type: "frame_rx",
            t,
            nwk: p.srcAddr,
            ...(ieee === null ? {} : { ieee }),
            lqi: p.linkQuality,
            ...(rssi === null ? {} : { rssi }),
            ...(p.macSrc === null || p.radius === null ? {} : { last_hop: p.macSrc, radius: p.radius }),
            broadcast: p.wasBroadcast,
            ...(own && p.zcl !== null ? { src_ep: p.srcEndpoint, zcl_tsn: p.zcl.tsn } : {}),
        });
        if (ieee !== null && this.#published && !p.wasBroadcast && isReportFrame(p)) this.#notePending(ieee, mono);
    }

    /** A report frame that should make Zigbee2MQTT publish the device's state. */
    #notePending(ieee: string, mono: number): void {
        const first = this.#pending.get(ieee);
        if (first !== undefined && mono - first <= PROC_STALE_MS) return;
        this.#pending.delete(ieee);
        while (this.#pending.size >= MAX_ADDRESSES) {
            const oldest = this.#pending.keys().next().value as string;
            this.#pending.delete(oldest);
        }
        this.#pending.set(ieee, mono);
    }

    #onRoute(route: SourceRoute): void {
        this.#rawSeen = true;
        this.#emit({ type: "route_record", t: this.#chunkAt, nwk: route.srcAddr, relays: route.relays });
    }

    // ------------------------------------------------------------------ capabilities

    #reportCapabilities(): void {
        const caps: Record<string, CapabilityState> = {};
        const reasons: Record<string, string> = {};
        const set = (name: string, state: CapabilityState, reason: string): void => {
            caps[name] = state;
            reasons[name] = reason;
        };
        const adapter = this.#adapterName ?? "unknown";
        const raw = this.#reader !== null;
        const noStream = this.#streamReason || "no readable Z-Stack byte stream";
        if (raw || this.#deviceMessages) {
            set("frames", "available", raw ? "Z-Stack byte stream" : "Zigbee2MQTT device messages (LQI only)");
        } else {
            set("frames", "unsupported", "no source for received frames");
        }
        if (!raw) {
            set("hops", "unsupported", noStream);
        } else if (this.#trailerFrames + this.#plainFrames === 0) {
            set("hops", "unknown", "no frame received yet");
        } else if (this.#plainFrames === 0) {
            set("hops", "available", "the firmware appends last hop and radius");
        } else if (this.#trailerFrames === 0) {
            set("hops", "unsupported", "the firmware appends no last hop and radius");
        } else {
            set("hops", "limited", "only some frames carry last hop and radius");
        }
        set("route_records", raw ? "available" : "unsupported", raw ? "Z-Stack source route indications" : noStream);
        set("coordinator_reset", raw ? "available" : "unsupported", raw ? "Z-Stack SYS_RESET_IND" : noStream);
        set("join_parent", raw ? "available" : "unsupported", raw ? "Z-Stack ZDO_TC_DEV_IND" : noStream);
        set(
            "sequence",
            raw ? "available" : "unsupported",
            raw ? "ZCL transaction numbers of received frames" : noStream,
        );
        set("transport_errors", raw ? "available" : "unsupported", raw ? "dropped UNPI frames" : noStream);
        const processing = (frames: boolean, none: string): [CapabilityState, string] => {
            if (!frames) return ["unsupported", none];
            if (!this.#published) return ["unsupported", "Zigbee2MQTT offers no publish event or entity lookup"];
            if (this.#attributeOutput)
                return ["unsupported", "advanced.output is attribute: no device state message to time"];
            return ["available", "report frame to published device state"];
        };
        set("z2m_processing", ...processing(raw, noStream));
        const confirmState: CapabilityState = this.#confirms ? "available" : "unsupported";
        const confirmReason = this.#confirms
            ? "Z-Stack AF_DATA_CONFIRM"
            : "only the Z-Stack adapter reports AF_DATA_CONFIRM (dataRequest not found)";
        set("send_status", confirmState, confirmReason);
        set("confirm_time", confirmState, confirmReason);
        set(
            "round_trips",
            this.#roundTrips ? "available" : "unsupported",
            this.#roundTrips ? `adapter ${adapter}` : "the adapter's send method was not found",
        );
        set(
            "retries",
            this.#attempts ? "available" : "unsupported",
            this.#attempts ? "Z-Stack send attempts" : "only the Z-Stack adapter reports send attempts",
        );
        set("rssi", "unsupported", "the coordinator reports no RSSI per frame");
        if (this.#reads !== null)
            set("read_requests", "available", "read of genBasic zclVersion on request of the core");
        else set("read_requests", "unsupported", "Zigbee2MQTT offers no MQTT message event or device list");
        if (this.#reads === null)
            set("table_requests", "unsupported", "Zigbee2MQTT offers no MQTT message event or device list");
        else if (zdoSender(this.#adapter) === null)
            set("table_requests", "unsupported", `adapter ${adapter} offers no ZDO send (sendZdo)`);
        else set("table_requests", "available", "Mgmt_Lqi and Mgmt_Rtg pages on request of the core");
        // Then the coordinator diagnostics adapters, which may replace the values above.
        this.#diagnostics?.capabilities(set, processing);
        const key = JSON.stringify(caps);
        if (key === this.#lastCaps) return;
        this.#lastCaps = key;
        this.#emit({ type: "capabilities", t: this.#wall(), caps, reasons });
    }
}

interface DataRequest {
    request: Request;
    start: number;
}

/**
 * Why herdsman's `dataRequest` failed without a status. The texts are herdsman's:
 * its waitress reports a missing SRSP as `SRSP - AF - dataRequest after <n>ms`, and a
 * rejected SREQ as `--> '...' failed with status '...'`.
 */
/** The status of a rejecting SRSP, from herdsman's `statusDescription` text `(0x11: BUFFER_FULL)`. */
export function srspStatus(error: unknown): number | null {
    const message = `${(error as { message?: unknown } | null)?.message ?? error ?? ""}`;
    const match = /failed with status '\(0x([0-9a-f]{2}):/i.exec(message);
    return match ? Number.parseInt(match[1] as string, 16) : null;
}

export function dataRequestFailure(error: unknown): ConfirmFailure {
    const message = `${(error as { message?: unknown } | null)?.message ?? error ?? ""}`;
    if (/^SRSP - /.test(message)) return "srsp_timeout";
    if (/failed with status/.test(message)) return "srsp_rejected";
    return "error";
}

function describe(error: unknown): string {
    const e = error as { stack?: unknown; message?: unknown } | null;
    return `${e?.stack ?? e?.message ?? error}`;
}
