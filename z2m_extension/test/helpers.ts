/**
 * Fakes of the Zigbee2MQTT and zigbee-herdsman objects the collector touches, a
 * hand-driven clock (no real sleeping) and the core's JSON schema as validator.
 */

import { EventEmitter } from "node:events";
import { readFileSync } from "node:fs";

import Ajv2020 from "ajv/dist/2020.js";

import AzdCollector from "../src/index.ts";
import type { CollectorOptions, Mqtt, MqttPublishOptions, Z2mDevice } from "../src/types.ts";
import { unpiFrame } from "../src/unpi.ts";

export const SCHEMA_PATH = new URL("../../core/src/azd_core/schemas/collector_batch_v1.json", import.meta.url);

const ajv = new Ajv2020.default({ allErrors: true, strict: false });
const validateBatch = ajv.compile(JSON.parse(readFileSync(SCHEMA_PATH, "utf8")) as object);

/** Throws with the schema errors when `batch` violates the core's schema. */
export function assertValidBatch(batch: unknown): void {
    if (!validateBatch(batch))
        throw new Error(`batch violates the core schema: ${ajv.errorsText(validateBatch.errors)}`);
}

export const flush = async (): Promise<void> => {
    for (let i = 0; i < 6; i++) await Promise.resolve();
    await new Promise((resolve) => setImmediate(resolve));
};

interface Timer {
    id: number;
    at: number;
    fn: () => void;
}

export class FakeClock {
    now = 1_000;
    epoch = 1_797_390_000_000;
    timers: Timer[] = [];
    #seq = 0;
    wall = (): number => this.epoch + this.now;
    monotonic = (): number => this.now;
    setTimeout = (fn: () => void, ms: number): Timer => {
        const timer = { id: ++this.#seq, at: this.now + ms, fn };
        this.timers.push(timer);
        return timer;
    };
    clearTimeout = (timer: unknown): void => {
        const i = this.timers.indexOf(timer as Timer);
        if (i >= 0) this.timers.splice(i, 1);
    };
    async advance(ms: number): Promise<void> {
        const end = this.now + ms;
        for (;;) {
            let next: Timer | null = null;
            for (const t of this.timers) {
                if (t.at <= end && (next === null || t.at < next.at || (t.at === next.at && t.id < next.id))) next = t;
            }
            if (next === null) break;
            this.timers.splice(this.timers.indexOf(next), 1);
            this.now = Math.max(this.now, next.at);
            next.fn();
            await flush();
        }
        this.now = end;
        await flush();
    }
}

export interface Published {
    topic: string;
    payload: string;
    options: MqttPublishOptions | undefined;
}

export class FakeMqtt implements Mqtt {
    published: Published[] = [];
    connected = true;
    async publish(topic: string, payload: string, options?: MqttPublishOptions): Promise<void> {
        this.published.push({ topic, payload, options });
    }
    isConnected(): boolean {
        return this.connected;
    }
    // biome-ignore lint/suspicious/noExplicitAny: parsed JSON
    batches(): any[] {
        return this.published.map((p) => JSON.parse(p.payload));
    }
    // biome-ignore lint/suspicious/noExplicitAny: parsed JSON
    events(type?: string): any[] {
        const all = this.batches().flatMap((b) => b.events);
        return type === undefined ? all : all.filter((e) => e.type === type);
    }
}

// biome-ignore lint/suspicious/noExplicitAny: the fake bus accepts every listener shape
type Callback = (data: any) => void;

/** Like Zigbee2MQTT's EventBus, listeners are keyed by the extension's class name. */
export class FakeBus {
    listeners = new Map<string, Array<{ key: string; cb: Callback }>>();
    #add(name: string, key: object, cb: Callback): void {
        const list = this.listeners.get(name) ?? [];
        list.push({ key: key.constructor.name, cb });
        this.listeners.set(name, list);
    }
    onDeviceAnnounce(key: object, cb: Callback): void {
        this.#add("announce", key, cb);
    }
    onDeviceNetworkAddressChanged(key: object, cb: Callback): void {
        this.#add("nwk", key, cb);
    }
    onDeviceJoined(key: object, cb: Callback): void {
        this.#add("joined", key, cb);
    }
    onDeviceInterview(key: object, cb: Callback): void {
        this.#add("interview", key, cb);
    }
    onDeviceMessage(key: object, cb: Callback): void {
        this.#add("message", key, cb);
    }
    onMQTTMessagePublished(key: object, cb: Callback): void {
        this.#add("published", key, cb);
    }
    onMQTTMessage(key: object, cb: Callback): void {
        this.#add("mqtt", key, cb);
    }
    removeListeners(key: object): void {
        for (const [name, list] of this.listeners) {
            this.listeners.set(
                name,
                list.filter((l) => l.key !== key.constructor.name),
            );
        }
    }
    emit(name: string, data: unknown): void {
        for (const { cb } of this.listeners.get(name) ?? []) cb(data);
    }
    count(): number {
        let n = 0;
        for (const list of this.listeners.values()) n += list.length;
        return n;
    }
}

/** The send behaviour of the fake adapter, scripted per test. */
export type SendScript = (args: unknown[]) => Promise<unknown>;

/** The answer of the fake `dataRequest`: a status byte, 9999 (no confirm) or a thrown error. */
export type ConfirmScript = () => Promise<number>;

/**
 * Mimics herdsman's Z-Stack adapter: same class name, same method shapes. Since herdsman
 * 11.0.0 the byte stream is the public `transport`; `znp.transport` is the same object.
 */
export class ZStackAdapter {
    transport: EventEmitter;
    znp: { transport: EventEmitter };
    script: SendScript = async () => ({ ok: true });
    confirm: ConfirmScript = async () => 0;
    resetExpected?: boolean;
    internalCalls = 0;
    /** As herdsman's Z-Stack adapter: ZDO requests carry no transaction number byte. */
    hasZdoMessageOverhead = false;
    /** The answer of `sendZdo` (herdsman: `[status, parsed payload]`), scripted per test. */
    zdo: SendScript = async () => [0, { neighborTableEntries: 0, startIndex: 0, entryList: [] }];
    zdoCalls: unknown[][] = [];
    constructor({ publicTransport = true } = {}) {
        const transport = new EventEmitter();
        if (publicTransport) this.transport = transport;
        else this.transport = undefined as unknown as EventEmitter;
        this.znp = { transport };
    }
    async sendZclFrameToEndpoint(...args: unknown[]): Promise<unknown> {
        // Internal recursion as in herdsman: one call per attempt, zclFrame is args[4].
        await this.sendZclFrameToEndpointInternal(args[0], args[1], args[2], 1, args[3]);
        return await this.script(args);
    }
    async sendZdo(...args: unknown[]): Promise<unknown> {
        this.zdoCalls.push(args);
        return await this.zdo(args);
    }
    async sendZclFrameToEndpointInternal(...args: unknown[]): Promise<void> {
        this.internalCalls++;
        // As in herdsman: the data request is called before the first await.
        await this.dataRequest(args[1], args[2]);
    }
    async dataRequest(...args: unknown[]): Promise<number> {
        void args;
        return await this.confirm();
    }
}

/** herdsman's ASH counter names (`UartAsh.counters`), all starting at 0. */
export const ASH_COUNTER_NAMES = [
    "txData",
    "txAllFrames",
    "txDataFrames",
    "txAckFrames",
    "txNakFrames",
    "txReDataFrames",
    "txN1Frames",
    "txCancelled",
    "rxData",
    "rxAllFrames",
    "rxDataFrames",
    "rxAckFrames",
    "rxNakFrames",
    "rxReDataFrames",
    "rxN1Frames",
    "rxCancelled",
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
];

/** Mimics herdsman's `UartAsh`: an emitter with counters that `readAndClearCounters` zeroes. */
export class AshDouble extends EventEmitter {
    counters: Record<string, number> = Object.fromEntries(ASH_COUNTER_NAMES.map((n) => [n, 0]));
    clears = 0;
    readAndClearCounters(): number[] {
        this.clears++;
        const values = ASH_COUNTER_NAMES.map((n) => this.counters[n] as number);
        for (const n of Object.keys(this.counters)) this.counters[n] = 0;
        return values;
    }
}

/**
 * Mimics herdsman's `Ezsp` (an emitter): the callback handlers the collector watches,
 * with herdsman's argument positions; those herdsman passes on are emitted as it does.
 */
export class EzspDouble extends EventEmitter {
    ash = new AshDouble();
    sent: unknown[][] = [];
    #tag = 0;
    ezspIncomingMessageHandler(
        type: number,
        apsFrame: object,
        packetInfo: { lastHopLqi: number; senderShortId: number },
        contents: Buffer,
    ): void {
        this.emit("incomingMessage", type, apsFrame, packetInfo.lastHopLqi, packetInfo.senderShortId, contents);
    }
    ezspIncomingRouteRecordHandler(..._args: unknown[]): void {
        // herdsman only logs it
    }
    ezspMessageSentHandler(status: number, type: number, dest: number, apsFrame: object, tag: number): void {
        this.emit("messageSent", status, type, dest, apsFrame, tag);
    }
    ezspStackStatusHandler(status: number): void {
        this.emit("stackStatus", status);
    }
    ezspIncomingNetworkStatusHandler(..._args: unknown[]): void {
        // herdsman only logs it
    }
    ezspTrustCenterJoinHandler(...args: unknown[]): void {
        this.emit("trustCenterJoin", ...args);
    }
    async ezspSendUnicast(...args: unknown[]): Promise<[number, number]> {
        this.sent.push(args);
        return [0, 1];
    }
    /** Like `Ezsp.send`: a fresh message tag per unicast. */
    async send(type: number, dest: number, apsFrame: object, message: Buffer): Promise<[number, number]> {
        const tag = ++this.#tag & 0xff;
        const [status] = await this.ezspSendUnicast(type, dest, apsFrame, tag, message);
        return [status, tag];
    }
}

/**
 * An adapter of another kind with herdsman's class name `EmberAdapter`. Without `ezsp`
 * it stands for any adapter without a readable source (no raw stream, no internal
 * attempts); with `ezsp: true` it carries an EZSP layer like herdsman's.
 */
export class EmberAdapter {
    script: SendScript = async () => ({ ok: true });
    ezsp?: EzspDouble;
    constructor({ ezsp = false } = {}) {
        if (ezsp) this.ezsp = new EzspDouble();
    }
    async sendZclFrameToEndpoint(...args: unknown[]): Promise<unknown> {
        const ezsp = this.ezsp;
        const frame = args[3] as { cluster?: { ID?: number } } | undefined;
        if (ezsp !== undefined) {
            const apsFrame = {
                profileId: 0x0104,
                clusterId: frame?.cluster?.ID ?? 6,
                sourceEndpoint: 1,
                destinationEndpoint: args[2],
                options: 0,
                groupId: 0,
                sequence: 0,
            };
            await ezsp.send(0, args[1] as number, apsFrame, Buffer.from([0x10, 0x01, 0x00]));
        }
        return await this.script(args);
    }
}

export const IEEE_A = "0x00124b0000000001";
export const IEEE_R = "0x00124b00000000aa";
export const NWK_A = 0x1a2b;
export const NWK_R = 0x3c4d;

export function device(ieee: string, nwk: number, type: string, adapter: object, name = ieee): Z2mDevice {
    class Device {
        static adapter = adapter;
        ieeeAddr = ieee;
        networkAddress = nwk;
        type = type;
        endpoints = [];
    }
    return { ieeeAddr: ieee, zh: new Device(), name } as Z2mDevice;
}

export function fakeZigbee(adapter: object): {
    devices: Z2mDevice[];
    devicesIterator: () => Iterable<Z2mDevice>;
    resolveEntity: (key: string) => Z2mDevice | undefined;
} {
    const devices = [
        device("0x00124b00000000c0", 0, "Coordinator", adapter, "Coordinator"),
        device(IEEE_A, NWK_A, "EndDevice", adapter, "Sensor A"),
        device(IEEE_R, NWK_R, "Router", adapter, "Router R"),
    ];
    return {
        devices,
        devicesIterator: () => devices,
        resolveEntity: (key: string) => devices.find((d) => (d as { name?: string }).name === key),
    };
}

export const logger = {
    lines: [] as string[],
    info(m: string): void {
        this.lines.push(`info ${m}`);
    },
    warning(m: string): void {
        this.lines.push(`warning ${m}`);
    },
};

export interface Harness {
    clock: FakeClock;
    mqtt: FakeMqtt;
    bus: FakeBus;
    adapter: ZStackAdapter | EmberAdapter;
    zigbee: ReturnType<typeof fakeZigbee>;
    collector: AzdCollector;
}

export function harness(
    adapter: ZStackAdapter | EmberAdapter = new ZStackAdapter(),
    options: CollectorOptions = {},
): Harness {
    const clock = new FakeClock();
    const mqtt = new FakeMqtt();
    const bus = new FakeBus();
    const zigbee = fakeZigbee(adapter);
    const settings = { get: () => ({ mqtt: { base_topic: "zigbee2mqtt" } }) };
    const collector = new AzdCollector(zigbee, mqtt, null, null, bus, null, null, null, settings, logger, {
        wall: clock.wall,
        now: clock.monotonic,
        setTimeout: clock.setTimeout,
        clearTimeout: clock.clearTimeout,
        randomId: () => "run-1",
        ...options,
    });
    return { clock, mqtt, bus, adapter, zigbee, collector };
}

/** AF_INCOMING_MSG body; `trailer` = [macsrc, radius] as some firmwares append it. */
export function incoming(
    src: number,
    {
        lqi = 120,
        broadcast = false,
        trailer = null as [number, number] | null,
        payload = [0x18, 0x01, 0x0a] as ArrayLike<number>,
        cluster = 0x0006, // genOnOff
    } = {},
): Uint8Array {
    // biome-ignore format: one line per field of the MT layout
    const body = [
        0x00, 0x00, // group id
        cluster & 0xff, cluster >> 8,
        src & 0xff, src >> 8,
        0x01, 0x01, // source and destination endpoint
        broadcast ? 1 : 0,
        lqi,
        0x00, // security use
        0x10, 0x20, 0x30, 0x40, // radio timestamp
        0x07, // transaction sequence number
        payload.length,
        ...Array.from(payload),
    ];
    if (trailer !== null) body.push(trailer[0] & 0xff, trailer[0] >> 8, trailer[1]);
    return unpiFrame(0x44, 0x81, body);
}

/** SYS_RESET_IND body as herdsman's `resetInd` defines it. */
export function resetInd(reason: number, rest: number[] = [2, 1, 2, 7, 1]): Uint8Array {
    return unpiFrame(0x41, 0x80, [reason, ...rest]);
}

/** ZDO_TC_DEV_IND: nwk, IEEE (little-endian bytes), parent. */
export function tcDeviceInd(nwk: number, ieee: string, parent: number): Uint8Array {
    const body = [nwk & 0xff, nwk >> 8];
    for (let i = 16; i >= 2; i -= 2) body.push(Number.parseInt(ieee.slice(i, i + 2), 16));
    body.push(parent & 0xff, parent >> 8);
    return unpiFrame(0x45, 0xca, body);
}

export function routeRecord(src: number, relays: number[]): Uint8Array {
    const body = [src & 0xff, src >> 8, relays.length];
    for (const r of relays) body.push(r & 0xff, r >> 8);
    return unpiFrame(0x45, 0xc4, body);
}
