/**
 * SMLIGHT ZeroStack coordinator telemetry, opt-in and Z-Stack only.
 *
 * Nothing here runs on its own: the collector sends nothing to the coordinator until
 * the core asks for it on `<base>/bridge/azd/config` after a click of the user.
 *
 * - Check (`check`): ONE `SYS_PING` through herdsman's own request (its queue, its
 *   parser), the same request herdsman sends at every start. The capability bit
 *   `MT_CAP_ZS` of the answer says whether the firmware has the ZeroStack commands.
 * - Telemetry on (`configure(true)`): the ping again, then ONE `SYS_ZS_CAPS` asking for
 *   exactly ZS_WANT_ALLOWED (extended confirms, topology, duplicate counters). It
 *   NEVER asks for COBS-Mux (0x01, changes the framing: herdsman's parser would be cut
 *   off) or EXT_INCOMING (0x04, a message frame herdsman cannot parse); should the
 *   coordinator report either as granted, both are undone at once and the state stays
 *   "refused" until Zigbee2MQTT restarts.
 * - Every raw request runs inside herdsman's request queue (never next to one of its
 *   SREQs) and its reply is consumed by an own-property hook on `znp.onFrame`, so
 *   herdsman never sees it; the hook is removed exactly when telemetry goes off.
 * - Turning it off, `stop()` and a newer copy of the collector send `want = 0`. After a
 *   coordinator restart (SYS_RESET_IND) it negotiates again.
 * - Collected: per device and window the extended AF_DATA_CONFIRM (`zs_link`), the
 *   coordinator's device table every `topo_interval` s (`zs_topology`) and the repeats
 *   it dropped (`zs_duplicates`, firmware 1.1+). Group sends are kept out (their
 *   confirms carry a group id, not a device address).
 * - A reading that fails three times in a row (device table, duplicate counters) is
 *   paused, not given up: it is tried again with a growing gap (up to an hour), and
 *   why it failed goes to the core (`topo_error`, `topo_retry_at`), so a missing RSSI
 *   is explained in the interface even when Zigbee2MQTT logs errors only.
 *
 * Protocol constants and parsers are derived from z2m_ha_timing.js of the previous
 * project (z2m_ha, MIT, see NOTICE); the commands are undocumented, so every reply is
 * length-checked and anything unexpected switches the feature off, never the collector.
 */

import type { CapabilitySet, CoordinatorDiagnostics, DiagnosticsAdapter, DiagnosticsContext } from "./diagnostics.ts";
import type { CollectorEvent, ZsDetected, ZsLink, ZsState, ZsTopologyEntry } from "./events.ts";
import { intIn } from "./events.ts";
import { AF_DATA_CONFIRM, SYS_RESET_IND, unpiFrame } from "./unpi.ts";

const SYS_SREQ = 0x21;
const SYS_SRSP = 0x61;
const SYS_SUBSYSTEM = 1;
const ZS_TOPOLOGY = 0x72; // SYS_ZS_TOPOLOGY_DUMP
const ZS_CAPS = 0x73; // SYS_ZS_CAPS
const ZS_DUP_STATS = 0x74; // SYS_ZS_DUP_STATS
/** SYS_PING capability bit: the firmware has SYS_ZS_CAPS. */
export const MT_CAP_ZS = 0x2000;
const ZS_PROTOCOL = 1;
const ZS_WINDOW_HINT = 1; // COBS-Mux window hint; irrelevant while the framing stays UNPI
export const ZS_CAPS_EXT_CONFIRM = 0x02;
export const ZS_CAPS_TOPOLOGY = 0x08;
export const ZS_CAPS_DUP_STATS = 0x20;
/** The ONLY capability bits that may ever be requested; every request is masked with it. */
export const ZS_WANT_ALLOWED = ZS_CAPS_EXT_CONFIRM | ZS_CAPS_TOPOLOGY | ZS_CAPS_DUP_STATS;
/** COBS-Mux and EXT_INCOMING: never requested; seen as granted they are undone at once. */
export const ZS_NEVER = 0x01 | 0x04;

export const ZS_TIMING = {
    srspTimeoutMs: 2_000,
    shutdownMs: 3_000,
    startDelayMs: 2_000,
    resetDelayMs: 10_000,
    firstTopoMs: 3_000,
    cobsSettleMs: 300,
    windowMs: 60_000,
    /** The state is repeated this often, so a restarted core learns it without asking. */
    statusEveryMs: 300_000,
    /** Least time between two checks (the config topic is open to every broker client). */
    checkGapMs: 10_000,
    /** Least time between two switches on/off; a later wish waits for the rest. */
    switchGapMs: 10_000,
    /** After an error (no answer while herdsman is busy, say) the negotiation is retried. */
    retryMs: 300_000,
};
/** Retries after an error, per switch-on. */
const RETRIES_MAX = 3;
export const TOPO_INTERVAL_DEFAULT_S = 300;
export const TOPO_INTERVAL_MIN_S = 60;
export const TOPO_INTERVAL_MAX_S = 3600;
const TOPO_MAX_PAGES = 64;
const TOPO_PAGE_MAX = 13;
const TOPO_ENTRY = 18;
const DUP_MAX = 32;
const CONFIRM_LEN = 10;
const NO_ACK = 0x7f;
const STATUS_NO_ROUTE = 0xcd;
const GROUP_GUARD_MAX = 64;
const MAX_DEVICES = 1024;
/** Failures in a row after which a reading is paused and retried with a growing gap. */
export const FAILS_PAUSE = 3;
/** Longest gap between two tries of a paused reading. */
export const RETRY_MAX_MS = 3_600_000;
/** A reply this long after its limit still counts as a late answer of that request. */
const LATE_WINDOW_MS = 30_000;

/**
 * Gap before the next try of a reading that failed `fails` times in a row: the normal
 * period below FAILS_PAUSE, then doubling from twice the period, at most RETRY_MAX_MS.
 */
export function retryDelayMs(periodMs: number, fails: number): number {
    if (fails < FAILS_PAUSE) return periodMs;
    return Math.min(RETRY_MAX_MS, periodMs * 2 ** (fails - FAILS_PAUSE + 1));
}

/** Health of one periodic reading (device table or duplicate counters). */
interface ReadHealth {
    fails: number;
    /** Short code of the last failure, null after a good reading. */
    error: string | null;
    /** Paused after FAILS_PAUSE failures; tried again at `retryAt`. */
    paused: boolean;
    retryAt: number | null;
}

function freshHealth(): ReadHealth {
    return { fails: 0, error: null, paused: false, retryAt: null };
}

/** `SYS_ZS_CAPS` as an UNPI SREQ; `want` is masked to ZS_WANT_ALLOWED, nothing else can be sent. */
export function zsCapsFrame(want: number): Uint8Array {
    return unpiFrame(SYS_SREQ, ZS_CAPS, [ZS_PROTOCOL, want & ZS_WANT_ALLOWED, ZS_WINDOW_HINT]);
}

/** CRC-16/X-25 (reflected 0x1021, init and xor-out 0xFFFF). */
export function crc16x25(bytes: ArrayLike<number>): number {
    let crc = 0xffff;
    for (let i = 0; i < bytes.length; i++) {
        crc ^= bytes[i] as number;
        for (let b = 0; b < 8; b++) crc = crc & 1 ? (crc >>> 1) ^ 0x8408 : crc >>> 1;
    }
    return (crc ^ 0xffff) & 0xffff;
}

/** Consistent-overhead byte stuffing: no zero byte in the output. */
export function cobsEncode(bytes: ArrayLike<number>): Uint8Array {
    const out = [0];
    let codeAt = 0;
    let code = 1;
    for (let i = 0; i < bytes.length; i++) {
        const byte = bytes[i] as number;
        if (byte === 0) {
            out[codeAt] = code;
            codeAt = out.length;
            out.push(0);
            code = 1;
        } else {
            out.push(byte);
            code++;
            if (code === 0xff) {
                out[codeAt] = code;
                codeAt = out.length;
                out.push(0);
                code = 1;
            }
        }
    }
    out[codeAt] = code;
    return Uint8Array.from(out);
}

/**
 * A COBS-Mux SREQ (0x00, COBS of `seq, cmd0, cmd1, data, crc16 LE`, 0x00). Only used to
 * take the coordinator OUT of COBS-Mux again, when it granted a bit never requested.
 */
export function cobsMuxFrame(seq: number, cmd0: number, cmd1: number, data: ArrayLike<number>): Uint8Array {
    const body = [seq, cmd0, cmd1, ...Array.from(data)];
    const crc = crc16x25(body);
    body.push(crc & 0xff, crc >>> 8);
    return Uint8Array.from([0, ...cobsEncode(body), 0]);
}

export interface CapsReply {
    status: number;
    version: number;
    have: number;
    rxBudget: number;
    nodes: number;
    features: number;
}

/** A `SYS_ZS_CAPS` reply, or null when it is not the 11 bytes the protocol defines. */
export function parseCapsReply(d: Uint8Array): CapsReply | null {
    if (d.length !== 11) return null;
    const b = (i: number): number => d[i] as number;
    return {
        status: b(0),
        version: b(1),
        have: b(2),
        rxBudget: b(3) | (b(4) << 8),
        nodes: b(5) | (b(6) << 8),
        features: (b(7) | (b(8) << 8) | (b(9) << 16) | (b(10) << 24)) >>> 0,
    };
}

export interface ExtConfirm {
    status: number;
    dst: number;
    macRetries: number;
    noAck: boolean;
    rssi: number | null;
    lqi: number | null;
    apsRetries: number;
    /** False for no route (0xCD) or no ACK with LQI 0xFF: nothing went over the air. */
    sent: boolean;
}

/** The 10-byte extended `AF_DATA_CONFIRM`, or null (the 3-byte standard form, or anything else). */
export function parseExtConfirm(d: Uint8Array): ExtConfirm | null {
    if (d.length !== CONFIRM_LEN) return null;
    const b = (i: number): number => d[i] as number;
    const noAck = b(7) === NO_ACK;
    return {
        status: b(0),
        dst: b(3) | (b(4) << 8),
        macRetries: b(6),
        noAck,
        rssi: noAck ? null : (b(7) << 24) >> 24,
        lqi: noAck ? null : b(8),
        apsRetries: b(9),
        sent: !(b(0) === STATUS_NO_ROUTE || (noAck && b(8) === 0xff)),
    };
}

function ieeeFromLE(d: Uint8Array, at: number): string {
    let out = "0x";
    for (let i = 7; i >= 0; i--) out += (d[at + i] as number).toString(16).padStart(2, "0");
    return out;
}

export interface TopoRow {
    nwk: number;
    ieee: string;
    lastHop: number;
    rssi: number;
    lqi: number;
    hops: number;
    kind: number;
    age: number;
}

/** One `SYS_ZS_TOPOLOGY_DUMP` page, or null when it is malformed. */
export function parseTopologyPage(d: Uint8Array): { generation: number; next: number; entries: TopoRow[] } | null {
    if (d.length < 6 || d[0] !== 0) return null;
    const count = d[5] as number;
    if (count > TOPO_PAGE_MAX || d.length < 6 + count * TOPO_ENTRY) return null;
    const b = (i: number): number => d[i] as number;
    const entries: TopoRow[] = [];
    for (let i = 0; i < count; i++) {
        const o = 6 + i * TOPO_ENTRY;
        entries.push({
            nwk: b(o) | (b(o + 1) << 8),
            ieee: ieeeFromLE(d, o + 2),
            lastHop: b(o + 10) | (b(o + 11) << 8),
            rssi: (b(o + 12) << 24) >> 24,
            lqi: b(o + 13),
            hops: b(o + 14),
            kind: b(o + 15),
            age: b(o + 16) | (b(o + 17) << 8),
        });
    }
    return { generation: b(1) | (b(2) << 8), next: b(3) | (b(4) << 8), entries };
}

/** A `SYS_ZS_DUP_STATS` reply, or null when it is malformed. */
export function parseDupStats(
    d: Uint8Array,
): { overflow: number; entries: Array<{ nwk: number; aps: number; nwkDups: number }> } | null {
    if (d.length < 4 || d[0] !== 0) return null;
    const count = d[1] as number;
    if (count > DUP_MAX || d.length < 4 + 4 * count) return null;
    const b = (i: number): number => d[i] as number;
    const entries: Array<{ nwk: number; aps: number; nwkDups: number }> = [];
    for (let i = 0; i < count; i++) {
        const o = 4 + 4 * i;
        entries.push({ nwk: b(o) | (b(o + 1) << 8), aps: b(o + 2), nwkDups: b(o + 3) });
    }
    return { overflow: b(2) | (b(3) << 8), entries };
}

/** Is this a complete, checksummed SYS SRSP of one of the three ZeroStack commands? */
export function isZsSrsp(buf: unknown): buf is Uint8Array {
    if (!(buf instanceof Uint8Array) || buf.length < 5 || buf[0] !== 0xfe) return false;
    const cmd1 = buf[3] as number;
    if (buf[2] !== SYS_SRSP || cmd1 < ZS_TOPOLOGY || cmd1 > ZS_DUP_STATS) return false;
    if (buf.length !== (buf[1] as number) + 5) return false;
    let fcs = 0;
    for (let i = 1; i < buf.length - 1; i++) fcs ^= buf[i] as number;
    return fcs === buf[buf.length - 1];
}

/** herdsman's `Znp` as far as it is used here; everything is checked before use. */
interface Znp {
    request(subsystem: number, command: string, payload: object, waiterId?: number, timeout?: number): Promise<unknown>;
    queue: { run<T>(fn: () => Promise<T>): Promise<T> };
    transport: { write(data: Uint8Array): void; isOpen?: boolean };
    onFrame: (...args: unknown[]) => unknown;
}

export interface ZeroStackDeps {
    emit(event: CollectorEvent): void;
    fault(error: unknown): void;
    info(message: string): void;
    warn(message: string): void;
    wall(): number;
    setTimeout(fn: () => void, ms: number): unknown;
    clearTimeout(timer: unknown): void;
    /** IEEE of a network address from the collector's table, or null. */
    ieeeOf(nwk: number): string | null;
    /** Whether the raw byte stream is read (extended confirms arrive there). */
    hasStream(): boolean;
}

interface LinkCounts {
    n: number;
    sent: number;
    fail: number;
    noack: number;
    aps: number;
    mac: [number, number, number, number];
    rssiN: number;
    rssiSum: number;
    rssiMin: number | null;
    rssiLast: number | null;
}

interface Pending {
    cmd1: number;
    done: boolean;
    timer: unknown;
    resolve(value: Uint8Array | null): void;
}

interface FrameHook {
    target: Record<string, unknown>;
    wrapper: (...args: unknown[]) => unknown;
    desc: PropertyDescriptor | undefined;
}

export class ZeroStack {
    readonly #adapter: Record<PropertyKey, unknown> | null;
    readonly #zstack: boolean;
    readonly #d: ZeroStackDeps;

    #detected: ZsDetected = "unknown";
    #checkedAt: number | null = null;
    #checkError: string | null = null;
    #lastCheckStart: number | null = null;
    #telemetry = false;
    #topoInterval = TOPO_INTERVAL_DEFAULT_S;
    #state: ZsState = "off";
    #refused = false;
    #sent = false;
    #have = 0;
    #features: number | null = null;
    #nodes: number | null = null;
    #topoAt: number | null = null;
    #topoN: number | null = null;
    #topo: ReadHealth = freshHealth();
    #dup: ReadHealth = freshHealth();
    #dupBusy = false;
    /** The last request that ran into its limit: a reply to it is a late answer. */
    #timedOut: { cmd1: number; at: number } | null = null;
    #links = new Map<string, LinkCounts>();
    #groupSends = new Map<number, number>();

    #chain: Promise<unknown> = Promise.resolve();
    #pending: Pending | null = null;
    #frameHook: FrameHook | null = null;
    #groupHook: FrameHook | null = null;
    #startTimer: unknown = null;
    #topoTimer: unknown = null;
    #windowTimer: unknown = null;
    #statusTimer: unknown = null;
    #lastStatus = "";
    #closed = false;
    /** Set at once by stop() and retire(): running reads end after their current request. */
    #stopping = false;
    #retries = 0;
    #lastSwitchAt: number | null = null;
    #deferTimer: unknown = null;
    #deferred: { telemetry: boolean; topoInterval: number | null } | null = null;

    constructor(adapter: Record<PropertyKey, unknown> | null, adapterName: string | null, deps: ZeroStackDeps) {
        this.#adapter = adapter;
        this.#zstack = adapterName === "ZStackAdapter";
        this.#d = deps;
        if (this.#znp() === null) this.#detected = "unavailable";
    }

    /** Capability `zerostack` for the capability report. */
    capability(): ["available" | "unsupported" | "unknown", string] {
        if (this.#detected === "yes") return ["available", "the coordinator reports MT_CAP_ZS"];
        if (this.#detected === "no") return ["unsupported", "the coordinator does not report MT_CAP_ZS"];
        if (this.#detected === "unavailable")
            return ["unsupported", "only a Z-Stack coordinator with herdsman's request queue can be asked"];
        return ["unknown", "not checked yet; the check is started by the user"];
    }

    /**
     * The coordinator's device table (per-device RSSI of the last frame): `on` while it
     * is read, `paused` while reading it fails and is retried later, else `off`.
     */
    table(): "on" | "paused" | "off" {
        if (this.#state !== "on" || (this.#have & ZS_CAPS_TOPOLOGY) === 0) return "off";
        if (((this.#features ?? 0) & ZS_CAPS_TOPOLOGY) === 0) return "off";
        return this.#topo.paused ? "paused" : "on";
    }

    /** Reports the first state; sends nothing to the coordinator. */
    start(): void {
        this.#report(true);
        this.#armStatus();
    }

    // ------------------------------------------------------------------ requests of the core

    /** One SYS_PING; the answer's MT_CAP_ZS decides `detected`. Rate-limited. */
    check(): void {
        if (this.#closed) return;
        const now = this.#d.wall();
        if (this.#lastCheckStart !== null && now - this.#lastCheckStart < ZS_TIMING.checkGapMs) {
            this.#report(true);
            return;
        }
        this.#lastCheckStart = now;
        void this.#run(async () => {
            await this.#ping();
            this.#report(true);
        });
    }

    /** The stored setting of the core: telemetry on or off and the topology interval. */
    configure(telemetry: boolean, topoInterval: number | null): void {
        if (this.#closed || this.#stopping) return;
        const before = this.#telemetry;
        const now = this.#d.wall();
        if (telemetry !== before && this.#lastSwitchAt !== null && now - this.#lastSwitchAt < ZS_TIMING.switchGapMs) {
            // The config topic is open to every broker client: no rapid on/off cycles.
            this.#deferred = { telemetry, topoInterval };
            if (this.#deferTimer === null)
                this.#deferTimer = this.#d.setTimeout(
                    () => {
                        this.#deferTimer = null;
                        const wish = this.#deferred;
                        this.#deferred = null;
                        if (wish !== null) this.configure(wish.telemetry, wish.topoInterval);
                    },
                    ZS_TIMING.switchGapMs - (now - this.#lastSwitchAt),
                );
            this.#report(true);
            return;
        }
        this.#deferred = null;
        if (telemetry !== before) this.#lastSwitchAt = now;
        const interval =
            topoInterval === null
                ? this.#topoInterval
                : Math.min(TOPO_INTERVAL_MAX_S, Math.max(TOPO_INTERVAL_MIN_S, Math.round(topoInterval)));
        const intervalChanged = interval !== this.#topoInterval;
        this.#telemetry = telemetry;
        this.#topoInterval = interval;
        if (telemetry && !before) {
            // "starting" at once, so the core does not take the old "off" as the answer.
            if (!this.#refused) this.#state = "starting";
            this.#retries = 0;
            this.#schedule(ZS_TIMING.startDelayMs);
        } else if (!telemetry && before) void this.#disable();
        else if (telemetry && intervalChanged && this.#state === "on") this.#armTopology(interval * 1000);
        this.#report(true);
    }

    // ------------------------------------------------------------------ byte stream

    /** AF_DATA_CONFIRM from the raw stream: the extended form while telemetry is on. */
    onConfirm(data: Uint8Array): void {
        if (this.#state !== "on" || (this.#have & ZS_CAPS_EXT_CONFIRM) === 0) return;
        const c = parseExtConfirm(data);
        if (c === null || c.dst === 0 || c.dst >= 0xfff8 || this.#groupSends.has(c.dst)) return;
        const ieee = this.#d.ieeeOf(c.dst);
        if (ieee === null) return;
        let z = this.#links.get(ieee);
        if (z === undefined) {
            if (this.#links.size >= MAX_DEVICES) return;
            z = {
                n: 0,
                sent: 0,
                fail: 0,
                noack: 0,
                aps: 0,
                mac: [0, 0, 0, 0],
                rssiN: 0,
                rssiSum: 0,
                rssiMin: null,
                rssiLast: null,
            };
            this.#links.set(ieee, z);
        }
        z.n++;
        if (c.status !== 0) z.fail++;
        if (!c.sent) return;
        z.sent++;
        z.mac[Math.min(3, c.macRetries) as 0 | 1 | 2 | 3]++;
        z.aps += c.apsRetries;
        if (c.noAck || c.rssi === null) {
            z.noack++;
            return;
        }
        z.rssiN++;
        z.rssiSum += c.rssi;
        z.rssiLast = c.rssi;
        if (z.rssiMin === null || c.rssi < z.rssiMin) z.rssiMin = c.rssi;
    }

    /** SYS_RESET_IND: the coordinator forgot what was negotiated; ask again later. */
    onReset(): void {
        if (!this.#enabled() || this.#refused || !this.#sent) return;
        this.#sent = false;
        this.#have = 0;
        this.#features = null;
        this.#nodes = null;
        this.#state = "starting";
        this.#stopPolling();
        this.#schedule(ZS_TIMING.resetDelayMs);
        this.#report();
    }

    // ------------------------------------------------------------------ shutdown

    /** `want = 0` (bounded), then every hook and timer goes. */
    async stop(): Promise<void> {
        this.#stopping = true;
        let timer: unknown = null;
        const limit = new Promise<void>((resolve) => {
            timer = this.#d.setTimeout(resolve, ZS_TIMING.shutdownMs);
        });
        try {
            await Promise.race([this.#disable(), limit]);
        } catch (error) {
            this.#d.fault(error);
        }
        if (timer !== null) this.#d.clearTimeout(timer);
        this.#close();
    }

    /** A newer copy takes over: `want = 0` in the background, then quiet. */
    retire(): void {
        this.#stopping = true;
        void this.#disable().finally(() => this.#close());
    }

    #close(): void {
        this.#closed = true;
        this.#clearTimer("start");
        this.#stopPolling();
        if (this.#deferTimer !== null) this.#d.clearTimeout(this.#deferTimer);
        this.#deferTimer = null;
        if (this.#statusTimer !== null) this.#d.clearTimeout(this.#statusTimer);
        this.#statusTimer = null;
        this.#removeHook("frame");
        this.#removeHook("group");
        this.#pending?.resolve(null);
    }

    // ------------------------------------------------------------------ internals

    #enabled(): boolean {
        return this.#telemetry && !this.#closed && !this.#stopping;
    }

    /** A Z-Stack adapter whose serial link is closed right now (not a lasting "unavailable"). */
    #linkClosed(): boolean {
        const znp = this.#adapter?.znp as Partial<Znp> | undefined;
        return this.#zstack && znp?.transport?.isOpen === false;
    }

    #znp(): Znp | null {
        const znp = this.#adapter?.znp as Partial<Znp> | undefined;
        if (!this.#zstack || znp === undefined || znp === null) return null;
        if (typeof znp.queue?.run !== "function" || typeof znp.transport?.write !== "function") return null;
        if (typeof znp.onFrame !== "function" || typeof znp.request !== "function") return null;
        if (znp.transport.isOpen === false) return null;
        return znp as Znp;
    }

    #run(fn: () => Promise<void>): Promise<void> {
        const next = this.#chain.then(fn).catch((error: unknown) => this.#d.fault(error));
        this.#chain = next;
        return next;
    }

    #clearTimer(which: "start" | "topo" | "window"): void {
        const timer = which === "start" ? this.#startTimer : which === "topo" ? this.#topoTimer : this.#windowTimer;
        if (timer !== null) this.#d.clearTimeout(timer);
        if (which === "start") this.#startTimer = null;
        else if (which === "topo") this.#topoTimer = null;
        else this.#windowTimer = null;
    }

    #schedule(ms: number): void {
        this.#clearTimer("start");
        this.#startTimer = this.#d.setTimeout(() => {
            this.#startTimer = null;
            void this.#negotiate();
        }, ms);
    }

    #armStatus(): void {
        if (this.#closed) return;
        this.#statusTimer = this.#d.setTimeout(() => {
            this.#statusTimer = null;
            this.#report(true);
            this.#armStatus();
        }, ZS_TIMING.statusEveryMs);
    }

    /** The `zerostack` event, on change (or always with `force`). */
    #report(force = false): void {
        const event = {
            type: "zerostack" as const,
            t: this.#d.wall(),
            detected: this.#detected,
            ...(this.#checkedAt === null ? {} : { checked_at: this.#checkedAt }),
            ...(this.#checkError === null ? {} : { check_error: this.#checkError }),
            telemetry: this.#telemetry,
            topo_interval: this.#topoInterval,
            state: this.#enabled() || this.#refused ? this.#state : "off",
            ...(this.#state === "on" ? { have: this.#have } : {}),
            ...(this.#state === "on" && this.#features !== null ? { features: this.#features } : {}),
            ...(this.#state === "on" && this.#nodes !== null ? { nodes: this.#nodes } : {}),
            ...(this.#topoAt === null ? {} : { topo_at: this.#topoAt }),
            ...(this.#topoN === null ? {} : { topo_n: this.#topoN }),
            ...healthFields("topo", this.#topo),
            ...healthFields("dup", this.#dup),
        };
        const { t: _t, ...rest } = event;
        const key = JSON.stringify(rest);
        if (!force && key === this.#lastStatus) return;
        this.#lastStatus = key;
        this.#d.emit(event);
    }

    /** SYS_PING through herdsman; sets `detected`. Returns the capabilities or null. */
    async #ping(): Promise<number | null> {
        const znp = this.#znp();
        if (znp === null) {
            if (this.#linkClosed()) {
                this.#checkedAt = this.#d.wall();
                this.#checkError = "the serial link to the coordinator is closed";
            } else this.#detected = "unavailable";
            return null;
        }
        try {
            const reply = (await znp.request(SYS_SUBSYSTEM, "ping", { capabilities: 1 }, undefined, 2_000)) as {
                payload?: { capabilities?: unknown };
            } | null;
            const caps = reply?.payload?.capabilities;
            this.#checkedAt = this.#d.wall();
            if (typeof caps !== "number" || !Number.isInteger(caps)) {
                this.#checkError = "no capabilities in the answer";
                return null;
            }
            this.#checkError = null;
            this.#detected = (caps & MT_CAP_ZS) !== 0 ? "yes" : "no";
            return caps;
        } catch (error) {
            this.#checkedAt = this.#d.wall();
            this.#checkError = "no answer to SYS_PING";
            this.#d.warn(`ZeroStack check: the coordinator did not answer a ping (${describe(error)})`);
            return null;
        }
    }

    #negotiate(): Promise<void> {
        return this.#run(async () => {
            if (!this.#enabled() || this.#refused) return;
            if (this.#znp() === null && this.#linkClosed()) {
                this.#state = "error";
                this.#report();
                this.#retryLater();
                return;
            }
            if (this.#znp() === null) {
                this.#state = "unsupported";
                this.#detected = "unavailable";
                this.#report();
                return;
            }
            this.#state = "starting";
            this.#have = 0;
            this.#features = null;
            this.#nodes = null;
            this.#stopPolling();
            this.#report();
            const caps = await this.#ping();
            if (!this.#enabled()) return;
            if (caps === null) {
                this.#state = "error";
                this.#report();
                this.#retryLater();
                return;
            }
            if ((caps & MT_CAP_ZS) === 0) {
                this.#state = "unsupported";
                this.#d.info("ZeroStack: the coordinator has no ZeroStack extensions; nothing was sent");
                this.#report();
                return;
            }
            const znp = this.#znp();
            if (znp === null || !this.#installFrameHook(znp)) {
                this.#state = "error";
                this.#report();
                return;
            }
            this.#installGroupGuard();
            const want = ZS_WANT_ALLOWED & ~(this.#d.hasStream() ? 0 : ZS_CAPS_EXT_CONFIRM);
            this.#sent = true;
            let refused = false;
            const raw = await this.#exchange(znp, ZS_CAPS, zsCapsFrame(want), async (data) => {
                const have = data.length > 2 ? (data[2] as number) : 0;
                if ((have & ~want) !== 0) {
                    refused = true;
                    await this.#emergency(znp, have);
                }
            });
            if (refused) {
                this.#removeHook("frame");
                this.#removeHook("group");
                this.#report();
                return;
            }
            const caps2 = raw === null ? null : parseCapsReply(raw);
            if (caps2 === null || caps2.status !== 0 || caps2.version !== ZS_PROTOCOL) {
                this.#state = "error";
                this.#d.warn(
                    `ZeroStack: unexpected answer to SYS_ZS_CAPS (${raw === null ? "none" : hex(raw)}); telemetry stays off`,
                );
                await this.#exchange(znp, ZS_CAPS, zsCapsFrame(0));
                this.#sent = false;
                this.#removeHook("frame");
                this.#removeHook("group");
                this.#report();
                this.#retryLater();
                return;
            }
            this.#retries = 0;
            // A new negotiation (switch-on, coordinator restart) starts every reading afresh.
            this.#topo = freshHealth();
            this.#dup = freshHealth();
            this.#have = caps2.have;
            this.#features = caps2.features;
            this.#nodes = caps2.nodes;
            this.#state = "on";
            this.#d.info(
                `ZeroStack telemetry on (granted 0x${caps2.have.toString(16)}, features 0x${caps2.features.toString(16)}, ${caps2.nodes} nodes)`,
            );
            this.#report();
            this.#armTopology(ZS_TIMING.firstTopoMs);
            this.#armWindow();
        });
    }

    /**
     * Granted something never requested (inside the queue, so herdsman cannot talk
     * meanwhile): COBS-Mux is undone with a COBS-framed request, then always `want = 0`.
     */
    async #emergency(znp: Znp, have: number): Promise<void> {
        this.#refused = true;
        this.#state = "refused";
        this.#d.warn(
            `ZeroStack: the coordinator granted 0x${have.toString(16)}, which was never requested; ` +
                "undoing it and keeping coordinator telemetry off until Zigbee2MQTT restarts",
        );
        if (have & 0x01) {
            try {
                znp.transport.write(cobsMuxFrame(1, SYS_SREQ, ZS_CAPS, [ZS_PROTOCOL, 0, ZS_WINDOW_HINT]));
            } catch (error) {
                this.#d.fault(error);
            }
            await this.#sleep(ZS_TIMING.cobsSettleMs);
        }
        const wait = this.#expect(ZS_CAPS);
        try {
            znp.transport.write(zsCapsFrame(0));
        } catch (error) {
            wait.cancel();
            this.#d.fault(error);
            return;
        }
        const reply = await wait.promise;
        const caps = reply === null ? null : parseCapsReply(reply);
        if (caps === null || caps.have !== 0) {
            this.#d.warn(
                "ZeroStack: could not confirm that the coordinator is back to plain UNPI; " +
                    "restart Zigbee2MQTT and the coordinator if devices stop answering",
            );
        } else {
            this.#sent = false;
            this.#d.info("ZeroStack: the coordinator is back to the standard protocol");
        }
    }

    /** Setting off, stop or retire: `want = 0` (best effort), then the stream is given back. */
    #disable(): Promise<void> {
        return this.#run(async () => {
            this.#clearTimer("start");
            this.#stopPolling();
            try {
                const znp = this.#znp();
                if (this.#sent && znp !== null) await this.#exchange(znp, ZS_CAPS, zsCapsFrame(0));
            } catch (error) {
                this.#d.fault(error);
            } finally {
                this.#sent = false;
                this.#have = 0;
                this.#features = null;
                this.#nodes = null;
                if (!this.#refused) this.#state = "off";
                this.#removeHook("frame");
                this.#removeHook("group");
                if (!this.#closed) this.#report();
            }
        });
    }

    /** A few more tries after an error; herdsman is often busy right after a start. */
    #retryLater(): void {
        if (!this.#enabled() || this.#refused || this.#retries >= RETRIES_MAX) return;
        this.#retries++;
        this.#schedule(ZS_TIMING.retryMs);
    }

    #sleep(ms: number): Promise<void> {
        return new Promise((resolve) => {
            this.#d.setTimeout(resolve, ms);
        });
    }

    /** Expect the next SRSP of `cmd1`; resolves to its data or null after the timeout. */
    #expect(cmd1: number): { promise: Promise<Uint8Array | null>; cancel(): void } {
        let settle: (value: Uint8Array | null) => void = () => undefined;
        const promise = new Promise<Uint8Array | null>((r) => {
            settle = r;
        });
        const pending: Pending = {
            cmd1,
            done: false,
            timer: null,
            resolve: (value) => {
                if (pending.done) return;
                pending.done = true;
                if (pending.timer !== null) this.#d.clearTimeout(pending.timer);
                if (this.#pending === pending) this.#pending = null;
                settle(value);
            },
        };
        pending.timer = this.#d.setTimeout(() => {
            if (!pending.done) this.#timedOut = { cmd1, at: this.#d.wall() };
            pending.resolve(null);
        }, ZS_TIMING.srspTimeoutMs);
        this.#pending = pending;
        return { promise, cancel: () => pending.resolve(null) };
    }

    /** One raw SREQ inside herdsman's queue; resolves to the reply data or null, never throws. */
    async #exchange(
        znp: Znp,
        cmd1: number,
        frame: Uint8Array,
        onReply?: (data: Uint8Array) => Promise<void>,
    ): Promise<Uint8Array | null> {
        try {
            return await znp.queue.run(async () => {
                if (this.#frameHook === null && !this.#installFrameHook(znp)) return null;
                const wait = this.#expect(cmd1);
                try {
                    znp.transport.write(frame);
                } catch (error) {
                    wait.cancel();
                    throw error;
                }
                const reply = await wait.promise;
                if (reply !== null && onReply) await onReply(reply);
                return reply;
            });
        } catch (error) {
            this.#d.fault(error);
            return null;
        }
    }

    #installFrameHook(znp: Znp): boolean {
        if (this.#frameHook !== null) return true;
        try {
            const target = znp as unknown as Record<string, unknown>;
            const original = target.onFrame as (...args: unknown[]) => unknown;
            const desc = Object.getOwnPropertyDescriptor(target, "onFrame");
            const self = this;
            const wrapper = function (this: unknown, ...args: unknown[]): unknown {
                if (isZsSrsp(args[0])) {
                    try {
                        self.#deliver(args[0]);
                    } catch (error) {
                        self.#d.fault(error);
                    }
                    return undefined; // a ZeroStack reply never reaches herdsman's parser
                }
                return original.apply(this, args);
            };
            Object.defineProperty(target, "onFrame", { value: wrapper, writable: true, configurable: true });
            this.#frameHook = { target, wrapper, desc };
            return true;
        } catch (error) {
            this.#d.fault(error);
            return false;
        }
    }

    /** Group sends in flight: their confirms carry a group id, not a device address. */
    #installGroupGuard(): void {
        const adapter = this.#adapter as Record<string, unknown> | null;
        if (this.#groupHook !== null || adapter === null || typeof adapter.sendZclFrameToGroup !== "function") return;
        const original = adapter.sendZclFrameToGroup as (...args: unknown[]) => unknown;
        const desc = Object.getOwnPropertyDescriptor(adapter, "sendZclFrameToGroup");
        const self = this;
        const wrapper = function (this: unknown, ...args: unknown[]): unknown {
            const id = self.#groupBegin(args[0]);
            let result: unknown;
            try {
                result = original.apply(this, args);
            } catch (error) {
                self.#groupEnd(id);
                throw error;
            }
            const thenable = result as { then?: unknown } | null;
            if (id !== null && thenable !== null && typeof thenable === "object" && typeof thenable.then === "function")
                (result as Promise<unknown>).then(
                    () => self.#groupEnd(id),
                    () => self.#groupEnd(id),
                );
            else self.#groupEnd(id);
            return result;
        };
        try {
            Object.defineProperty(adapter, "sendZclFrameToGroup", {
                value: wrapper,
                writable: true,
                configurable: true,
                enumerable: desc?.enumerable === true,
            });
            this.#groupHook = { target: adapter, wrapper, desc };
        } catch (error) {
            this.#d.fault(error);
        }
    }

    #groupBegin(id: unknown): number | null {
        if (typeof id !== "number" || !Number.isInteger(id)) return null;
        if (!this.#groupSends.has(id) && this.#groupSends.size >= GROUP_GUARD_MAX) return null;
        this.#groupSends.set(id, (this.#groupSends.get(id) ?? 0) + 1);
        return id;
    }

    #groupEnd(id: number | null): void {
        if (id === null) return;
        const n = (this.#groupSends.get(id) ?? 0) - 1;
        if (n > 0) this.#groupSends.set(id, n);
        else this.#groupSends.delete(id);
    }

    /** Put back what was there, only while the property is still ours. */
    #removeHook(which: "frame" | "group"): void {
        const hook = which === "frame" ? this.#frameHook : this.#groupHook;
        if (which === "frame") this.#frameHook = null;
        else {
            this.#groupHook = null;
            this.#groupSends.clear();
        }
        if (hook === null) return;
        const name = which === "frame" ? "onFrame" : "sendZclFrameToGroup";
        try {
            if (hook.target[name] === hook.wrapper) {
                if (hook.desc) Object.defineProperty(hook.target, name, hook.desc);
                else delete hook.target[name];
            }
        } catch (error) {
            this.#d.fault(error);
        }
    }

    #deliver(frame: Uint8Array): void {
        const pending = this.#pending;
        if (pending === null || pending.cmd1 !== frame[3]) {
            this.#lateAnswer(frame[3] as number);
            return;
        }
        pending.resolve(Uint8Array.from(frame.subarray(4, 4 + (frame[1] as number))));
    }

    /**
     * A reply to a request that already ran into its limit: the coordinator answers,
     * only too slowly. The failure is then reported as `slow_answer` instead of `timeout`.
     */
    #lateAnswer(cmd1: number): void {
        const timedOut = this.#timedOut;
        if (timedOut === null || timedOut.cmd1 !== cmd1) return;
        this.#timedOut = null;
        const late = this.#d.wall() - timedOut.at + ZS_TIMING.srspTimeoutMs;
        if (late > ZS_TIMING.srspTimeoutMs + LATE_WINDOW_MS) return;
        const health = cmd1 === ZS_TOPOLOGY ? this.#topo : cmd1 === ZS_DUP_STATS ? this.#dup : null;
        if (health === null || health.error !== "timeout") return;
        health.error = "slow_answer";
        this.#d.info(
            `ZeroStack: a late answer to 0x${cmd1.toString(16)} came after ${late} ms (limit ${ZS_TIMING.srspTimeoutMs} ms)`,
        );
        this.#report();
    }

    #stopPolling(): void {
        this.#clearTimer("topo");
        this.#clearTimer("window");
        this.#links.clear();
    }

    #armTopology(ms: number): void {
        this.#clearTimer("topo");
        if (!this.#enabled() || this.#state !== "on") return;
        if ((this.#have & ZS_CAPS_TOPOLOGY) === 0 || ((this.#features ?? 0) & ZS_CAPS_TOPOLOGY) === 0) return;
        // A paused reading keeps its retry time, also when the interval is changed meanwhile.
        const wait = this.#topo.paused && this.#topo.retryAt !== null ? this.#retryWait(this.#topo) : ms;
        this.#topoTimer = this.#d.setTimeout(
            () => {
                this.#topoTimer = null;
                void this.#run(() => this.#topology()).then(() =>
                    this.#armTopology(retryDelayMs(this.#topoInterval * 1000, this.#topo.fails)),
                );
            },
            Math.max(0, wait),
        );
    }

    /**
     * Time until the next try of a paused reading, at most RETRY_MAX_MS. The retry time
     * is wall-clock time (it goes to the core); a clock set back must not push the next
     * try further away than the longest gap, so it is moved closer (also in the report).
     */
    #retryWait(health: ReadHealth): number {
        if (health.retryAt === null) return 0;
        const now = this.#d.wall();
        if (health.retryAt - now > RETRY_MAX_MS) health.retryAt = now + RETRY_MAX_MS;
        return Math.max(0, health.retryAt - now);
    }

    /**
     * One failed reading: counted; from the third in a row the reading is paused and
     * tried again later (`retryDelayMs`). The first pause is a warning in the log.
     */
    #failed(which: "topo" | "dup", health: ReadHealth, error: string, periodMs: number): void {
        health.fails++;
        health.error = error;
        if (health.fails < FAILS_PAUSE) {
            this.#report();
            return;
        }
        const delay = retryDelayMs(periodMs, health.fails);
        health.retryAt = this.#d.wall() + delay;
        if (!health.paused) {
            health.paused = true;
            const what = which === "topo" ? "the device table (topology dump)" : "the duplicate counters";
            this.#d.warn(
                `ZeroStack: reading ${what} failed ${health.fails} times in a row (${error}); ` +
                    `paused, next try in ${Math.round(delay / 1000)} s with a growing gap`,
            );
        }
        this.#report();
    }

    #succeeded(which: "topo" | "dup", health: ReadHealth): void {
        if (health.fails === 0) return;
        if (health.paused) {
            const what = which === "topo" ? "device table" : "duplicate counters";
            this.#d.info(`ZeroStack: the ${what} can be read again after ${health.fails} failures`);
        }
        Object.assign(health, freshHealth());
        this.#report();
    }

    #armWindow(): void {
        this.#clearTimer("window");
        if (!this.#enabled() || this.#state !== "on") return;
        this.#windowTimer = this.#d.setTimeout(() => {
            this.#windowTimer = null;
            this.#flushLinks();
            this.#readDuplicates();
            this.#armWindow();
        }, ZS_TIMING.windowMs);
    }

    #flushLinks(): void {
        const t = this.#d.wall();
        for (const [ieee, z] of this.#links) {
            const event: ZsLink = {
                type: "zs_link",
                t,
                ieee,
                n: z.n,
                sent: z.sent,
                fail: z.fail,
                noack: z.noack,
                aps: z.aps,
                mac: [...z.mac],
                rssi_n: z.rssiN,
                rssi_sum: z.rssiSum,
                ...(z.rssiMin === null ? {} : { rssi_min: z.rssiMin }),
                ...(z.rssiLast === null ? {} : { rssi_last: z.rssiLast }),
            };
            this.#d.emit(event);
        }
        this.#links.clear();
    }

    /** Page the coordinator's device table; one restart when it changes between pages. */
    async #topology(): Promise<void> {
        const znp = this.#znp();
        if (znp === null || !this.#enabled() || this.#state !== "on") return;
        for (let attempt = 0; attempt < 2; attempt++) {
            const entries: TopoRow[] = [];
            let cursor = 0;
            let generation: number | null = null;
            let pages = 0;
            let restart = false;
            let failed: string | null = null;
            for (;;) {
                if (!this.#enabled() || this.#state !== "on") return;
                if (pages >= TOPO_MAX_PAGES) {
                    failed = "pages";
                    break;
                }
                pages++;
                const raw = await this.#exchange(
                    znp,
                    ZS_TOPOLOGY,
                    unpiFrame(SYS_SREQ, ZS_TOPOLOGY, [cursor & 0xff, cursor >>> 8]),
                );
                const page = raw === null ? null : parseTopologyPage(raw);
                if (page === null) {
                    failed = replyError(raw);
                    if (this.#topo.fails === 0)
                        this.#d.info(
                            `ZeroStack: device table page ${pages} (cursor ${cursor}) failed: ${failed}` +
                                (raw === null ? "" : ` (${hex(raw.subarray(0, 16))})`),
                        );
                    break;
                }
                if (generation !== null && page.generation !== generation && attempt === 0) {
                    restart = true;
                    break;
                }
                generation = page.generation;
                entries.push(...page.entries);
                if (page.next === 0xffff) break;
                if (page.next <= cursor) {
                    failed = "cursor";
                    break;
                }
                cursor = page.next;
            }
            if (restart) continue;
            if (failed !== null) {
                this.#failed("topo", this.#topo, failed, this.#topoInterval * 1000);
                return;
            }
            this.#succeeded("topo", this.#topo);
            this.#acceptTopology(entries, generation ?? 0, pages);
            return;
        }
    }

    #acceptTopology(rows: TopoRow[], generation: number, pages: number): void {
        const byNwk = new Map<number, string>();
        for (const r of rows) byNwk.set(r.nwk, r.ieee);
        const entries: ZsTopologyEntry[] = [];
        for (const r of rows) {
            if (r.nwk === 0 || entries.length >= MAX_DEVICES) continue; // the coordinator itself
            const lastHop = r.lastHop === r.nwk ? "self" : (byNwk.get(r.lastHop) ?? this.#d.ieeeOf(r.lastHop));
            entries.push({
                ieee: r.ieee,
                last_hop: lastHop,
                rssi: r.rssi,
                lqi: r.lqi,
                ...(r.hops > 0 ? { hops: r.hops } : {}),
                ...(r.kind <= 2 ? { hops_kind: r.kind } : {}),
                ...(r.age === 0xffff ? {} : { age_s: r.age }),
            });
        }
        const t = this.#d.wall();
        this.#topoAt = t;
        this.#topoN = entries.length;
        this.#d.emit({ type: "zs_topology", t, generation, pages, entries });
        this.#report();
    }

    /** Read and clear the duplicate counters once per window. */
    #readDuplicates(): void {
        if (this.#state !== "on" || this.#dupBusy) return;
        if (this.#dup.paused && this.#retryWait(this.#dup) > 0) return;
        if ((this.#have & ZS_CAPS_DUP_STATS) === 0 || ((this.#features ?? 0) & ZS_CAPS_DUP_STATS) === 0) return;
        this.#dupBusy = true;
        void this.#run(async () => {
            try {
                const znp = this.#znp();
                if (znp === null || !this.#enabled() || this.#state !== "on") return;
                const raw = await this.#exchange(znp, ZS_DUP_STATS, unpiFrame(SYS_SREQ, ZS_DUP_STATS, [0x00]));
                const stats = raw === null ? null : parseDupStats(raw);
                if (stats === null) {
                    this.#failed("dup", this.#dup, replyError(raw), ZS_TIMING.windowMs);
                    return;
                }
                this.#succeeded("dup", this.#dup);
                const entries: Array<{ ieee: string; aps: number; nwk: number }> = [];
                for (const e of stats.entries) {
                    const ieee = this.#d.ieeeOf(e.nwk);
                    if (ieee !== null && (e.aps > 0 || e.nwkDups > 0))
                        entries.push({ ieee, aps: e.aps, nwk: e.nwkDups });
                }
                if (entries.length > 0 || stats.overflow > 0)
                    this.#d.emit({ type: "zs_duplicates", t: this.#d.wall(), overflow: stats.overflow, entries });
            } finally {
                this.#dupBusy = false;
            }
        });
    }
}

// ------------------------------------------------------------------ diagnostics adapter

/** ZeroStack as a coordinator diagnostics adapter (coordinators.ts). */
class ZeroStackDiagnostics implements CoordinatorDiagnostics {
    readonly #zs: ZeroStack;

    constructor(ctx: DiagnosticsContext) {
        this.#zs = new ZeroStack(ctx.adapter, ctx.adapterName, {
            emit: (event) => {
                ctx.emit(event);
                if (event.type === "zerostack") ctx.capabilitiesChanged();
            },
            fault: (error) => ctx.fault(error),
            info: (message) => ctx.info(message),
            warn: (message) => ctx.warn(message),
            wall: () => ctx.wall(),
            setTimeout: (fn, ms) => ctx.setTimeout(fn, ms),
            clearTimeout: (timer) => ctx.clearTimeout(timer),
            ieeeOf: (nwk) => ctx.ieeeOf(nwk),
            hasStream: () => ctx.hasStream(),
        });
    }

    /** Reports the first state; sends nothing to the coordinator. */
    install(): void {
        this.#zs.start();
    }

    capabilities(caps: CapabilitySet): void {
        const table = this.#zs.table();
        if (table === "on")
            caps.set(
                "rssi",
                "limited",
                "only the last frame per device, from the coordinator's device table (ZeroStack)",
            );
        else if (table === "paused")
            // Not "unsupported": the source exists, it only cannot be read right now.
            caps.set(
                "rssi",
                "unknown",
                "the coordinator's device table cannot be read right now; it is tried again later",
            );
        caps.set("zerostack", ...this.#zs.capability());
    }

    onUnpiFrame(cmd0: number, cmd1: number, data: Uint8Array): void {
        if (cmd0 === AF_DATA_CONFIRM[0] && cmd1 === AF_DATA_CONFIRM[1]) this.#zs.onConfirm(data);
        else if (cmd0 === SYS_RESET_IND[0] && cmd1 === SYS_RESET_IND[1]) this.#zs.onReset();
    }

    /** The only two actions of the config topic (docs/SAMMLER_VERTRAG.md). */
    onConfig(request: Readonly<Record<string, unknown>>): void {
        if (request.action === "zerostack_check") {
            this.#zs.check();
        } else if (request.action === "zerostack_config" && typeof request.telemetry === "boolean") {
            const interval = intIn(request.topo_interval, TOPO_INTERVAL_MIN_S, TOPO_INTERVAL_MAX_S);
            this.#zs.configure(request.telemetry, interval);
        }
    }

    stop(): Promise<void> {
        return this.#zs.stop();
    }

    retire(): void {
        this.#zs.retire();
    }
}

/**
 * Always present: on any coordinator it answers the core's check, which decides from
 * the coordinator's SYS_PING answer (MT_CAP_ZS), not from a firmware version.
 */
export const zeroStackDiagnostics: DiagnosticsAdapter = {
    name: "zerostack",
    create: (ctx) => new ZeroStackDiagnostics(ctx),
};

/** Short code why a reply could not be used: no answer, a status other than 0, or its shape. */
function replyError(raw: Uint8Array | null): string {
    if (raw === null) return "timeout";
    if (raw.length > 0 && raw[0] !== 0) return `status_0x${(raw[0] as number).toString(16).padStart(2, "0")}`;
    return "malformed";
}

/** Fields of the `zerostack` event for one reading; nothing while it works. */
function healthFields(prefix: "topo" | "dup", h: ReadHealth): Record<string, unknown> {
    return {
        ...(h.paused ? { [`${prefix}_off`]: true } : {}),
        ...(h.error === null ? {} : { [`${prefix}_error`]: h.error }),
        ...(h.fails === 0 ? {} : { [`${prefix}_fails`]: h.fails }),
        ...(h.paused && h.retryAt !== null ? { [`${prefix}_retry_at`]: h.retryAt } : {}),
    };
}

function hex(data: Uint8Array): string {
    return Array.from(data, (b) => b.toString(16).padStart(2, "0")).join("");
}

function describe(error: unknown): string {
    return `${(error as { message?: unknown } | null)?.message ?? error}`;
}
