/**
 * Query channel of the core (`<base>/bridge/azd/request`, answers on
 * `<base>/bridge/azd/response`): one fixed query per request, correlated by the
 * request's own id (docs/SAMMLER_VERTRAG.md, "Abfragekanal").
 *
 * It can do exactly three things: read `genBasic`/`zclVersion` of one device (the read
 * Zigbee2MQTT's own availability ping makes), and ask one router or the coordinator for
 * one page of its neighbour table (`Mgmt_Lqi_req`) or routing table (`Mgmt_Rtg_req`),
 * the very requests zigbee-herdsman's `Device.lqi()`/`routingTable()` send for
 * Zigbee2MQTT's network map. The request chooses the device, the page and the time
 * limit, never the cluster, the attribute or the command; everything else is refused
 * without radio traffic. All queries share one queue: they run one after the other, at
 * most {@link MAX_QUEUED} wait, and a new one starts at least {@link MIN_GAP_MS} after
 * the previous one started. The pause between routers is the core's (1 s, like
 * Zigbee2MQTT); the channel never asks a second page by itself.
 *
 * The answer is the outcome of this very `endpoint.read` call: a device message, a
 * request of someone else (the availability ping) or a cached state of Zigbee2MQTT
 * never resolves it. Every request with a valid id that is not among the last
 * {@link SEEN_IDS} gets one answer with that id: the read's result, its failure, or
 * `no_result` when herdsman did not end the read in time (the next read then waits
 * for it, bounded by {@link SETTLE_MAX_MS}). A ZCL status in the device's answer (e.g.
 * `UNSUPPORTED_ATTRIBUTE`) is an answer: `ok` with `zcl_status`.
 */

import { classifyError } from "./classify.ts";
import { ieeeOf, intIn, ms, nwkOf } from "./events.ts";
import type { Z2mDevice } from "./types.ts";

export const REQUEST_TOPIC = "bridge/azd/request";
export const RESPONSE_TOPIC = "bridge/azd/response";
/** Schema name and version of an answer. */
export const RESPONSE_SCHEMA = "azd.collector.response";
export const RESPONSE_VERSION = 1;
/** The actions of the channel. */
export const ACTION_READ = "read_zcl_version";
export const ACTION_LQI = "mgmt_lqi";
export const ACTION_RTG = "mgmt_rtg";
/** ZDO clusters of the table requests (Zigbee spec R23 table 2-48). */
export const LQI_TABLE_REQUEST = 0x0031;
export const ROUTING_TABLE_REQUEST = 0x0032;
/** ZDO status of a device that does not offer the table. */
const ZDO_NOT_SUPPORTED = 0x84;
/** Most entries passed on per page (one ZDO frame holds far fewer). */
export const MAX_PAGE_ENTRIES = 64;
/** Longest request looked at. */
export const MAX_REQUEST_BYTES = 1_024;
/** Bounds and default of the read's time limit (ms). */
export const TIMEOUT_MIN_MS = 1_000;
export const TIMEOUT_MAX_MS = 60_000;
export const TIMEOUT_DEFAULT_MS = 10_000;
/** A read whose promise does not settle within its limit plus this margin is answered `no_result`. */
export const GUARD_MS = 2_000;
/**
 * The same margin for table queries: herdsman's own ZDO time limit starts only after its
 * queue, so its `timeout` must win against `no_result` (the core waits 10 s more).
 */
export const TABLE_GUARD_MS = 8_000;
/** After `no_result`, the next read waits at most this long more for herdsman to end the read (ms). */
export const SETTLE_MAX_MS = 30_000;
/** Reads waiting behind the running one; more are answered `channel_busy`. */
export const MAX_QUEUED = 8;
/** Least time between the starts of two reads (ms). */
export const MIN_GAP_MS = 250;
/** Ids remembered to ignore a repeated request. */
export const SEEN_IDS = 64;
const ID = /^[A-Za-z0-9_-]{1,64}$/;
const GEN_BASIC = 0;

/** Failure codes of an answer: the outcomes of `request_done` plus the channel's own. */
export type ReadCode =
    | "timeout"
    | "no_route"
    | "no_ack"
    | "expired"
    | "busy"
    | "other"
    | "unknown_device"
    | "no_endpoint"
    | "channel_busy"
    | "rejected"
    | "no_result"
    | "end_device"
    | "not_supported"
    | "zdo_status";

/** One neighbour table entry as herdsman parses it, reduced to what the map needs. */
export interface NeighborEntry {
    ieee: string | null;
    nwk: number | null;
    device_type: number | null;
    relationship: number | null;
    depth: number | null;
    lqi: number | null;
}

/** One routing table entry; `status` is herdsman's name (`ACTIVE` ...) or `UNKNOWN`. */
export interface RouteEntry {
    destination: number | null;
    status: string;
    next_hop: number | null;
}

/** One page of a table. */
interface TablePage {
    total: number;
    start: number;
    count: number;
    entries: NeighborEntry[] | RouteEntry[];
}

export interface ReadResponse {
    schema: typeof RESPONSE_SCHEMA;
    version: typeof RESPONSE_VERSION;
    collector: { id: string; version: string };
    id: string;
    t: number;
    ieee?: string;
    ok: boolean;
    /** Time of the read call until its answer, herdsman's queue included (like `request_done.rtt_ms`). */
    ms?: number;
    code?: ReadCode;
    /** With `ok`: the device answered with this ZCL status instead of the value. */
    zcl_status?: string;
    /** Table queries: the action answered. */
    action?: string;
    /** Table queries with `ok`: table size, first index and entries of this page as sent. */
    total?: number;
    start?: number;
    count?: number;
    entries?: NeighborEntry[] | RouteEntry[];
    /** Table queries, code `zdo_status`: the ZDO status of the answer. */
    zdo_status?: number;
}

interface ReadResult {
    ok: boolean;
    ms?: number;
    code?: ReadCode;
    zclStatus?: string;
    page?: TablePage;
    zdoStatus?: number;
}

interface ZhEndpoint {
    inputClusters?: unknown;
    read?: unknown;
}

interface Job {
    id: string;
    action: string;
    ieee: string;
    timeoutMs: number;
    start: number;
}

/** The adapter's ZDO send as herdsman 11 offers it, or null. */
interface ZdoSender {
    send: (ieee: string, nwk: number, cluster: number, payload: Buffer, disableResponse: false) => Promise<unknown>;
    overhead: boolean;
}

/** `adapter.sendZdo` and `adapter.hasZdoMessageOverhead` of herdsman, or null without them. */
export function zdoSender(adapter: Record<PropertyKey, unknown> | null): ZdoSender | null {
    if (adapter === null) return null;
    const send = adapter.sendZdo;
    const overhead = adapter.hasZdoMessageOverhead;
    if (typeof send !== "function" || typeof overhead !== "boolean") return null;
    return {
        send: (ieee, nwk, cluster, payload, disableResponse) =>
            Promise.resolve(send.call(adapter, ieee, nwk, cluster, payload, disableResponse)),
        overhead,
    };
}

/** The request herdsman's `Zdo.Buffalo.buildRequest` writes for both tables. */
export function tableRequest(overhead: boolean, start: number): Buffer {
    return Buffer.from(overhead ? [0, start] : [start]);
}

export interface ReadDeps {
    collectorId: string;
    collectorVersion: string;
    devices: () => Iterable<Z2mDevice>;
    /** The adapter's ZDO send, or null: then table queries are refused. */
    zdo: () => ZdoSender | null;
    publish: (payload: string) => Promise<void>;
    now: () => number;
    wall: () => number;
    setTimeout: (fn: () => void, ms: number) => unknown;
    clearTimeout: (timer: unknown) => void;
    fault: (error: unknown) => void;
}

export class ReadChannel {
    readonly #deps: ReadDeps;
    #queue: Job[] = [];
    #running = false;
    #stopped = false;
    #lastStart = Number.NEGATIVE_INFINITY;
    #seen: string[] = [];
    #wake: unknown = null;

    constructor(deps: ReadDeps) {
        this.#deps = deps;
    }

    /** Reads waiting or running (for tests). */
    get pending(): number {
        return this.#queue.length + (this.#running ? 1 : 0);
    }

    /** A message on the request topic. Invalid ones without a usable id are ignored. */
    handle(message: unknown): void {
        if (this.#stopped || typeof message !== "string" || message.length > MAX_REQUEST_BYTES) return;
        let request: Record<string, unknown> | null;
        try {
            request = JSON.parse(message) as Record<string, unknown> | null;
        } catch {
            return;
        }
        if (request === null || typeof request !== "object" || Array.isArray(request)) return;
        const id = request.id;
        if (typeof id !== "string" || !ID.test(id)) return;
        if (this.#seen.includes(id)) return; // a repeated request is answered once
        this.#seen.push(id);
        if (this.#seen.length > SEEN_IDS) this.#seen.shift();
        const ieee = ieeeOf(request.ieee);
        const action = request.action;
        const table = action === ACTION_LQI || action === ACTION_RTG;
        const timeout =
            request.timeout_ms === undefined
                ? TIMEOUT_DEFAULT_MS
                : intIn(request.timeout_ms, TIMEOUT_MIN_MS, TIMEOUT_MAX_MS);
        const start = request.start === undefined ? 0 : intIn(request.start, 0, 255);
        const allowed = new Set(["id", "action", "ieee", "timeout_ms", ...(table ? ["start"] : [])]);
        const tableAction = table ? (action as string) : undefined;
        if (
            (action !== ACTION_READ && !table) ||
            ieee === null ||
            timeout === null ||
            start === null ||
            Object.keys(request).some((key) => !allowed.has(key))
        ) {
            this.#answer(id, ieee, { ok: false, code: "rejected" }, tableAction);
            return;
        }
        if (this.#queue.length >= MAX_QUEUED) {
            this.#answer(id, ieee, { ok: false, code: "channel_busy" }, tableAction);
            return;
        }
        this.#queue.push({ id, action: action as string, ieee, timeoutMs: timeout, start });
        this.#next();
    }

    /** Nothing more is started or answered; a running read ends on its own. */
    stop(): void {
        this.#stopped = true;
        this.#queue = [];
        if (this.#wake !== null) this.#deps.clearTimeout(this.#wake);
        this.#wake = null;
    }

    #next(): void {
        if (this.#running || this.#stopped || this.#wake !== null) return;
        const job = this.#queue.shift();
        if (job === undefined) return;
        const wait = this.#lastStart + MIN_GAP_MS - this.#deps.now();
        if (wait > 0) {
            this.#queue.unshift(job);
            this.#wake = this.#deps.setTimeout(() => {
                this.#wake = null;
                this.#next();
            }, wait);
            return;
        }
        this.#running = true;
        this.#lastStart = this.#deps.now();
        void this.#run(job)
            .catch((error: unknown) => this.#deps.fault(error))
            .finally(() => {
                this.#running = false;
                this.#next();
            });
    }

    async #run(job: Job): Promise<void> {
        if (job.action !== ACTION_READ) {
            await this.#runTable(job);
            return;
        }
        const device = this.#find(job.ieee, false);
        if (device === null) {
            this.#answer(job.id, job.ieee, { ok: false, code: "unknown_device" });
            return;
        }
        const endpoint = basicEndpoint(device);
        if (endpoint === null) {
            this.#answer(job.id, job.ieee, { ok: false, code: "no_endpoint" });
            return;
        }
        const read = endpoint.read as (cluster: string, attributes: string[], options: object) => Promise<unknown>;
        const start = this.#deps.now();
        let call: Promise<unknown>;
        try {
            // The same read as herdsman's ping: genBasic/zclVersion, nothing else.
            call = Promise.resolve(
                read.call(endpoint, "genBasic", ["zclVersion"], {
                    disableRecovery: true,
                    sendPolicy: "immediate",
                    timeout: job.timeoutMs,
                }),
            );
        } catch (error) {
            call = Promise.reject(error);
        }
        const outcome = call.then(
            (): ReadResult => ({ ok: true, ms: ms(this.#deps.now() - start) }),
            (error: unknown): ReadResult => {
                const code = classifyError(error);
                const radio = code === "no_route" || code === "no_ack" || code === "expired" || code === "busy";
                const status = radio ? null : zclStatus(error);
                // The device sent a ZCL answer (e.g. UNSUPPORTED_ATTRIBUTE): the radio path works.
                if (status !== null) return { ok: true, ms: ms(this.#deps.now() - start), zclStatus: status };
                return { ok: false, code: code === null || code === "ok" ? "other" : code };
            },
        );
        await this.#settle(job, outcome);
    }

    /** Answers the outcome, or `no_result` when it does not settle in time. */
    async #settle(job: Job, outcome: Promise<ReadResult>): Promise<void> {
        const action = job.action === ACTION_READ ? undefined : job.action;
        const guard = action === undefined ? GUARD_MS : TABLE_GUARD_MS;
        const guarded = await this.#within(outcome, job.timeoutMs + guard);
        this.#answer(job.id, job.ieee, guarded ?? { ok: false, code: "no_result" }, action);
        if (guarded === null) {
            // Strictly one query at a time: the next one waits for herdsman to end this one.
            await this.#within(outcome, SETTLE_MAX_MS);
        }
    }

    /**
     * One page of the neighbour or routing table: the same `sendZdo` call with the same
     * bytes as zigbee-herdsman's `Device.lqi()`/`routingTable()`, which Zigbee2MQTT's
     * network map uses. herdsman waits for the answer with the adapter's own time limit.
     */
    async #runTable(job: Job): Promise<void> {
        const device = this.#find(job.ieee, true);
        const zh = device?.zh as { networkAddress?: unknown; type?: unknown } | undefined;
        const nwk = nwkOf(zh?.networkAddress);
        if (device === null || nwk === null) {
            this.#answer(job.id, job.ieee, { ok: false, code: "unknown_device" }, job.action);
            return;
        }
        if (zh?.type === "EndDevice") {
            // An end device keeps no neighbour table of routers; Zigbee2MQTT does not ask it.
            this.#answer(job.id, job.ieee, { ok: false, code: "end_device" }, job.action);
            return;
        }
        const disabled = (device as { options?: { disabled?: unknown } }).options?.disabled === true;
        if ((zh?.type !== "Router" && zh?.type !== "Coordinator") || disabled) {
            // Only what Zigbee2MQTT's network map asks: no Green Power, unknown or disabled device.
            this.#answer(job.id, job.ieee, { ok: false, code: "rejected" }, job.action);
            return;
        }
        const zdo = this.#deps.zdo();
        if (zdo === null) {
            this.#answer(job.id, job.ieee, { ok: false, code: "rejected" }, job.action);
            return;
        }
        const lqi = job.action === ACTION_LQI;
        const cluster = lqi ? LQI_TABLE_REQUEST : ROUTING_TABLE_REQUEST;
        const start = this.#deps.now();
        let call: Promise<unknown>;
        try {
            call = zdo.send(job.ieee, nwk, cluster, tableRequest(zdo.overhead, job.start), false);
        } catch (error) {
            call = Promise.reject(error);
        }
        const outcome = call.then(
            (response: unknown): ReadResult => {
                const elapsed = ms(this.#deps.now() - start);
                const [status, body] = Array.isArray(response) ? response : [undefined, undefined];
                if (status === ZDO_NOT_SUPPORTED) return { ok: false, code: "not_supported" };
                if (status !== 0) {
                    const zdoStatus = intIn(status, 0, 255);
                    return zdoStatus === null
                        ? { ok: false, code: "other" }
                        : { ok: false, code: "zdo_status", zdoStatus };
                }
                const page = tablePage(body, lqi);
                return page === null ? { ok: false, code: "other" } : { ok: true, ms: elapsed, page };
            },
            (error: unknown): ReadResult => {
                const code = classifyError(error);
                return { ok: false, code: code === null || code === "ok" ? "other" : code };
            },
        );
        await this.#settle(job, outcome);
    }

    /** The promise's value, or null when it does not settle within `limit` ms. */
    async #within<T>(promise: Promise<T>, limit: number): Promise<T | null> {
        let timer: unknown = null;
        const expired = new Promise<null>((resolve) => {
            timer = this.#deps.setTimeout(() => resolve(null), limit);
        });
        try {
            return await Promise.race([promise, expired]);
        } finally {
            if (timer !== null) this.#deps.clearTimeout(timer);
        }
    }

    #find(ieee: string, coordinator: boolean): (Z2mDevice & { zh: { endpoints?: unknown; type?: unknown } }) | null {
        for (const device of this.#deps.devices()) {
            const zh = device?.zh;
            if (zh === undefined || ieeeOf(zh.ieeeAddr ?? device.ieeeAddr) !== ieee) continue;
            if (zh.type === "Coordinator" && !coordinator) return null;
            return device as Z2mDevice & { zh: { endpoints?: unknown; type?: unknown } };
        }
        return null;
    }

    #answer(id: string, ieee: string | null, result: ReadResult, action?: string): void {
        if (this.#stopped) return;
        const response: ReadResponse = {
            schema: RESPONSE_SCHEMA,
            version: RESPONSE_VERSION,
            collector: { id: this.#deps.collectorId, version: this.#deps.collectorVersion },
            id,
            t: this.#deps.wall(),
            ok: result.ok,
        };
        if (ieee !== null) response.ieee = ieee;
        if (action !== undefined) response.action = action;
        if (result.ms !== undefined) response.ms = result.ms;
        if (result.code !== undefined) response.code = result.code;
        if (result.zclStatus !== undefined) response.zcl_status = result.zclStatus;
        if (result.zdoStatus !== undefined) response.zdo_status = result.zdoStatus;
        if (result.page !== undefined) {
            response.total = result.page.total;
            response.start = result.page.start;
            response.count = result.page.count;
            response.entries = result.page.entries;
        }
        void this.#deps.publish(JSON.stringify(response)).catch((error: unknown) => this.#deps.fault(error));
    }
}

/** The endpoint herdsman's ping reads: the first with genBasic, else the first one. */
function basicEndpoint(device: { zh: { endpoints?: unknown } }): ZhEndpoint | null {
    const endpoints = device.zh.endpoints;
    if (!Array.isArray(endpoints) || endpoints.length === 0) return null;
    const withBasic = endpoints.find(
        (ep: ZhEndpoint) => Array.isArray(ep?.inputClusters) && ep.inputClusters.includes(GEN_BASIC),
    ) as ZhEndpoint | undefined;
    const endpoint = withBasic ?? (endpoints[0] as ZhEndpoint);
    return typeof endpoint?.read === "function" ? endpoint : null;
}

/** The ZCL status a device answered with (herdsman's `ZclStatusError`: `Status 'NAME'`), or null. */
export function zclStatus(error: unknown): string | null {
    const e = error as { name?: unknown; message?: unknown; code?: unknown } | null;
    const text = `${e?.message ?? error ?? ""}`;
    // Case-sensitive: a failed data request reads `failed with status '(0xe9: MAC_NO_ACK)'`.
    const match = /\bStatus '([A-Z_]+)'/.exec(text);
    return match ? (match[1] as string) : null;
}

/** An entry field that must be an integer in a range, else null. */
function field(entry: Record<string, unknown>, key: string, max: number): number | null {
    return intIn(entry[key], 0, max);
}

/**
 * One page of herdsman's parsed answer (`neighborTableEntries`/`routingTableEntries`,
 * `startIndex`, `entryList`), reduced to the fields of the map; null when it is none.
 * `count` is the number of entries of the page as sent, so the next page starts behind it.
 */
export function tablePage(body: unknown, lqi: boolean): TablePage | null {
    if (body === null || typeof body !== "object") return null;
    const b = body as Record<string, unknown>;
    const total = intIn(lqi ? b.neighborTableEntries : b.routingTableEntries, 0, 255);
    const start = intIn(b.startIndex, 0, 255);
    const list = b.entryList;
    if (total === null || start === null || !Array.isArray(list)) return null;
    const entries: (NeighborEntry | RouteEntry)[] = [];
    for (const raw of list.slice(0, MAX_PAGE_ENTRIES)) {
        const e = (raw !== null && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
        if (lqi) {
            entries.push({
                ieee: ieeeOf(e.eui64),
                nwk: nwkOf(e.nwkAddress),
                device_type: field(e, "deviceType", 3),
                relationship: field(e, "relationship", 7),
                depth: field(e, "depth", 255),
                lqi: field(e, "lqi", 255),
            });
        } else {
            const status = typeof e.status === "string" && /^[A-Z_]{1,40}$/.test(e.status) ? e.status : "UNKNOWN";
            entries.push({
                destination: nwkOf(e.destinationAddress),
                status,
                next_hop: nwkOf(e.nextHopAddress),
            });
        }
    }
    return { total, start, count: list.length, entries: entries as NeighborEntry[] | RouteEntry[] };
}
