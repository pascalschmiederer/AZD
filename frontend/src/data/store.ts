// Data of the views: sources, last known state across page loads, refresh rules.
// The frontend only shows what the API returns; it computes no diagnostic values.

import { type ApiClient, type LinkState, Listeners } from "../api/client.ts";
import type {
    ApiEvent,
    DeviceEntry,
    InstanceConfig,
    ReadResult,
    StorageSettingsResult,
    SystemStatus,
    TaskInfo,
} from "../api/types.ts";
import { Source } from "./source.ts";

/** Version of the cached snapshot; a different version is ignored. */
export const CACHE_VERSION = 1;
/** Upper bound of the cached snapshot (characters of JSON). */
export const CACHE_LIMIT = 256 * 1024;
/** At most this many query sources are kept (unwatched ones are dropped first). */
export const QUERY_LIMIT = 40;
/** Pushed changes are collected this long before sources are read again. */
export const PUSH_BATCH_MS = 500;
/** Commands whose answers depend on the Zigbee2MQTT inventory of an instance. */
const INVENTORY_COMMANDS = new Set([
    "device/list",
    "device/get",
    "device/bindings",
    "binding/list",
    "scene/list",
    "group/list",
]);
/** Commands read again after a pushed event of their kind (see ``Store.pushHandlers``). */
const GROUP_COMMANDS: ReadonlySet<string> = new Set([
    "group/list",
    "scene/list",
    "device/get",
    "binding/list",
    "device/bindings",
]);
const NO_COMMANDS: ReadonlySet<string> = new Set();
const DEVICE_LIST: ReadonlySet<string> = new Set(["device/list"]);
const DEVICE_GET: ReadonlySet<string> = new Set(["device/get"]);
const READ_RESULT: ReadonlySet<string> = new Set(["device/read/result"]);
/** Lists of events; the history of a device carries the events of that device. */
const EVENT_LIST: ReadonlySet<string> = new Set(["event/list", "device/history"]);
/** Coordinator firmware: a new bridge/info may carry another firmware. */
const FIRMWARE_COMMANDS: ReadonlySet<string> = new Set(["firmware/history"]);
const NETWORK_MAP: ReadonlySet<string> = new Set(["network_map/get"]);
const TASK_LIST: ReadonlySet<string> = new Set(["task/list"]);
const ENERGY_SCAN_COMMANDS: ReadonlySet<string> = new Set([
    "energy_scan/status",
    "energy_scan/list",
    "energy_scan/compare",
]);
/** ZeroStack check and telemetry state is part of the infrastructure. */
const INFRASTRUCTURE_COMMANDS: ReadonlySet<string> = new Set([
    "infrastructure/path",
    "coordinator/info",
    "bridge/health",
    "zerostack/status",
]);
/** Routing follows the rhythm of the ratings: new frames, routes and router usage. */
const RATING_COMMANDS: ReadonlySet<string> = new Set([
    "diagnostics/evaluate",
    "stats/summary",
    "routing/routers",
    "routing/device",
    "network_map/get",
    // Coordinator telemetry per device (ZeroStack).
    "zerostack/devices",
    // Route changes and joins of one device.
    "device/history",
]);
/** Heavy reads (stored coordinator telemetry, single values of every device): follow the
 *  ratings, but at most every 5 minutes. */
const HEAVY_READS: ReadonlySet<string> = new Set(["zerostack/history", "routing/performance"]);
/** A stored bucket closes every 5 minutes; reading the history more often would mostly
 *  repeat the same answer (over 14 days the heaviest read of the panel). */
export const HISTORY_REFRESH_MS = 300_000;
const DIAGNOSTICS_COMMANDS: ReadonlySet<string> = new Set([
    "diagnostics/config",
    "diagnostics/effective",
    "diagnostics/suggestions",
    "diagnostics/evaluate",
    // Weak lines follow the profiles' min_lqi.
    "network_map/get",
]);
/** Answers that follow the setting which devices count (engine setting outside_devices). */
const DEVICE_SELECTION: ReadonlySet<string> = new Set([
    "device/list",
    "stats/summary",
    "routing/routers",
    "routing/performance",
    "diagnostics/engine",
]);
/** How often the system status is read while the page is visible. */
export const STATUS_INTERVAL_MS = 15_000;
/** Coming back to the page reads everything again at most this often (tab and focus together). */
export const WAKE_REFRESH_MIN_MS = 5_000;

export interface KeyValueStore {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
    removeItem(key: string): void;
}

type PushData = Record<string, unknown>;

interface CacheSnapshot {
    version: number;
    status?: { data: SystemStatus; at: number };
    instances?: { data: InstanceConfig[]; at: number };
}

export class Store {
    readonly status: Source<SystemStatus>;
    readonly instances: Source<InstanceConfig[]>;
    readonly storage: Source<StorageSettingsResult>;
    private readonly stops: Array<() => void> = [];
    private timer: ReturnType<typeof setInterval> | null = null;
    private running = false;
    private readonly queries = new Map<string, Source<unknown>>();
    private readonly pushed = new Listeners<ApiEvent>();
    private readonly dirty = new Set<Source<unknown>>();
    private dirtyTimer: ReturnType<typeof setTimeout> | null = null;
    /** Last known availability per device, to read the status again only when it changes. */
    private readonly availability = new Map<string, string | null>();
    private lastWake = 0;
    /** Back on the page (tab shown again or window focused): read everything again, throttled. */
    private readonly onVisible = () => {
        if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
        const now = Date.now();
        if (now - this.lastWake < WAKE_REFRESH_MIN_MS) return;
        this.lastWake = now;
        void this.refreshAll();
    };

    readonly client: ApiClient;
    private readonly cacheKey: string;
    private readonly kv: KeyValueStore | null;

    constructor(client: ApiClient, cacheKey: string, kv: KeyValueStore | null) {
        this.client = client;
        this.cacheKey = cacheKey;
        this.kv = kv;
        this.status = new Source("status", () => client.call<SystemStatus>("system/status"));
        this.instances = new Source("instances", () => client.call<InstanceConfig[]>("instance/list"));
        this.storage = new Source("storage", () => client.call<StorageSettingsResult>("storage/settings"));
    }

    get sources(): Array<Source<unknown>> {
        const fixed = [this.status, this.instances, this.storage] as Array<Source<unknown>>;
        return [...fixed, ...[...this.queries.values()].filter((source) => source.watched)];
    }

    /**
     * Shared source of one read command; views showing the same data share one source
     * (and therefore one request). Read on first use; pushed changes keep it current.
     */
    query<T>(command: string, params: Record<string, unknown> = {}): Source<T> {
        const key = `${command} ${JSON.stringify(params)}`;
        let source = this.queries.get(key) as Source<T> | undefined;
        if (!source) {
            source = new Source<T>(command.replace(/\//g, "_"), () => this.client.call<T>(command, params));
            (source as unknown as { command: string; params: Record<string, unknown> }).command = command;
            (source as unknown as { params: Record<string, unknown> }).params = params;
            this.queries.set(key, source as Source<unknown>);
            this.trimQueries();
            if (this.running) void source.refresh();
        } else {
            // Re-read when touched again: views may have been closed while data changed.
            this.queries.delete(key);
            this.queries.set(key, source as Source<unknown>);
        }
        return source;
    }

    /** Pushed events for views (after the store has applied them). */
    onEvent(listener: (event: ApiEvent) => void): () => void {
        return this.pushed.add(listener);
    }

    private trimQueries(): void {
        for (const [key, source] of this.queries) {
            if (this.queries.size <= QUERY_LIMIT) break;
            if (!source.watched) {
                source.reset();
                this.queries.delete(key);
            }
        }
    }

    private queriesOf(instanceId: string, commands: ReadonlySet<string>): Array<Source<unknown>> {
        return [...this.queries.values()].filter((source) => {
            const info = source as unknown as { command: string; params: Record<string, unknown> };
            return commands.has(info.command) && info.params.instance_id === instanceId;
        });
    }

    /** Read sources again after a short pause, so a burst of changes costs one request each. */
    private markDirty(sources: Array<Source<unknown>>): void {
        for (const source of sources) this.dirty.add(source);
        if (this.dirtyTimer || this.dirty.size === 0) return;
        this.dirtyTimer = setTimeout(() => {
            this.dirtyTimer = null;
            const due = [...this.dirty];
            this.dirty.clear();
            for (const source of due) {
                if (source === this.status || source.watched) void source.refresh(true);
                else source.expire();
            }
        }, PUSH_BATCH_MS);
    }

    /** Sources of one of ``commands``, in every instance. */
    private queriesFor(commands: ReadonlySet<string>): Array<Source<unknown>> {
        return [...this.queries.values()].filter((source) =>
            commands.has((source as unknown as { command: string }).command),
        );
    }

    /** What follows a pushed event, per event type; every other type is a diagnostic event. */
    private readonly pushHandlers = new Map<string, (data: PushData, instanceId: string) => void>([
        ["bridge_changed", (data, instanceId) => this.onBridgeChanged(data, instanceId)],
        ["device_changed", (data, instanceId) => this.onDeviceChanged(data, instanceId)],
        ["device_read_changed", (data, instanceId) => this.onDeviceReadChanged(data, instanceId)],
        ["task_changed", (data) => this.onTaskChanged(data)],
        // Energy scan: state, stored scans and comparisons follow.
        ["energy_scan_changed", () => this.markDirty(this.queriesFor(ENERGY_SCAN_COMMANDS))],
        // Infrastructure state of an instance changed: path, coordinator, checks,
        // the status (self-diagnosis) and the event lists follow.
        [
            "infrastructure_updated",
            (_data, instanceId) =>
                this.markDirty([
                    this.status,
                    ...this.queriesOf(instanceId, INFRASTRUCTURE_COMMANDS),
                    ...this.queriesFor(EVENT_LIST),
                ]),
        ],
        // A background rating is done: ratings and "stabil seit" follow.
        [
            "diagnosis_updated",
            (_data, instanceId) =>
                this.markDirty([
                    ...this.queriesOf(instanceId, RATING_COMMANDS),
                    ...this.queriesOf(instanceId, HEAVY_READS).filter((source) => {
                        const at = source.state.fetchedAt;
                        return at === undefined || Date.now() - at >= HISTORY_REFRESH_MS;
                    }),
                ]),
        ],
        // Network map: tables, layout or scan progress of one instance changed.
        ["network_map_changed", (_data, instanceId) => this.markDirty(this.queriesOf(instanceId, NETWORK_MAP))],
        ["diagnostics_changed", (_data, instanceId) => this.onDiagnosticsChanged(instanceId)],
    ]);

    private onPush(event: ApiEvent): void {
        const data = event.data as PushData;
        const instanceId = typeof data.instance_id === "string" ? data.instance_id : "";
        const handler = this.pushHandlers.get(event.type);
        // Diagnostic events change counters in the status and the event lists.
        if (handler) handler(data, instanceId);
        else this.markDirty([this.status, ...this.queriesFor(EVENT_LIST)]);
        this.pushed.emit(event);
    }

    private onBridgeChanged(data: PushData, instanceId: string): void {
        const part = data.part;
        const commands =
            part === "groups"
                ? GROUP_COMMANDS
                : part === "devices"
                  ? INVENTORY_COMMANDS
                  : part === "info"
                    ? FIRMWARE_COMMANDS
                    : NO_COMMANDS;
        this.markDirty([this.status, ...this.queriesOf(instanceId, commands)]);
    }

    private onDeviceChanged(data: PushData, instanceId: string): void {
        const device = data.device as DeviceEntry | undefined;
        const ieee = typeof data.ieee === "string" ? data.ieee : device?.ieee;
        if (device && ieee) this.applyDevice(device, ieee, instanceId);
        const detail = this.queriesOf(instanceId, DEVICE_GET).filter((source) => {
            const params = (source as unknown as { params: Record<string, unknown> }).params;
            return params.ieee === undefined || params.ieee === ieee;
        });
        this.markDirty(detail);
    }

    /** Patch the device into the device lists; read the status again when its availability changed. */
    private applyDevice(device: DeviceEntry, ieee: string, instanceId: string): void {
        for (const source of this.queriesOf(instanceId, DEVICE_LIST)) {
            (source as Source<DeviceEntry[]>).patch((list) => {
                const index = list.findIndex((d) => d.ieee === ieee);
                if (index < 0) return [...list, device];
                const next = list.slice();
                next[index] = device;
                return next;
            });
        }
        const key = `${instanceId} ${ieee}`;
        const before = this.availability.get(key);
        this.availability.set(key, device.availability);
        if (before !== undefined && before !== device.availability) this.markDirty([this.status]);
        if (this.availability.size > 20_000) this.availability.clear();
    }

    /** "Vom Gerät abrufen": progress and result of the read of one device. */
    private onDeviceReadChanged(data: PushData, instanceId: string): void {
        const read = data.read as ReadResult | undefined;
        for (const source of this.queriesOf(instanceId, READ_RESULT)) {
            const params = (source as unknown as { params: Record<string, unknown> }).params;
            if (read && params.ieee === data.ieee) (source as Source<ReadResult | null>).patch(() => read);
        }
    }

    /** Tasks: the task list, the history and the device reads follow;
     *  the tests page reads its state and failure counts again. */
    private onTaskChanged(data: PushData): void {
        const task = data.task as TaskInfo | undefined;
        // Failure counts change only when a test ends.
        const ended = task ? ["succeeded", "failed", "cancelled", "timed_out"].includes(task.state) : true;
        // A finished test also appears in the history of its device.
        const finished = ended ? ["test/failures", "device/history"] : [];
        const commands = new Set(["task/list", "task/history", "test/status", ...finished]);
        const due = this.queriesFor(commands);
        for (const source of this.queries.values()) {
            const info = source as unknown as { command: string; params: Record<string, unknown> };
            if (task && info.command === "task/get" && info.params.id === task.id)
                (source as Source<TaskInfo>).patch(() => task);
        }
        this.markDirty(due);
    }

    /** Profiles or limits changed: every view of them and the ratings follow at once;
     *  a change of the global values concerns every instance. */
    private onDiagnosticsChanged(instanceId: string): void {
        const due = [...this.queries.values()].filter((source) => {
            const info = source as unknown as { command: string; params: Record<string, unknown> };
            return DIAGNOSTICS_COMMANDS.has(info.command) && (!instanceId || info.params.instance_id === instanceId);
        });
        // Settings for every instance may hide devices from all lists and counts.
        if (!instanceId) due.push(this.status, ...this.queriesFor(DEVICE_SELECTION));
        this.markDirty(due);
    }

    start(): void {
        if (this.running) return;
        this.running = true;
        this.restoreCache();
        this.stops.push(this.client.onLink((state) => this.onLink(state)));
        this.stops.push(this.client.subscribe((event) => this.onPush(event)));
        this.stops.push(this.status.onChange(() => this.saveCache()));
        this.stops.push(this.instances.onChange(() => this.saveCache()));
        this.timer = setInterval(() => {
            if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
            void this.status.refresh();
            // Running tasks end with one push; a missed one must not leave them "running".
            for (const source of this.queriesFor(TASK_LIST)) {
                const tasks = (source.state.data as { tasks?: unknown[] } | undefined)?.tasks;
                if (source.watched && tasks?.length) void source.refresh(true);
            }
        }, STATUS_INTERVAL_MS);
        if (typeof document !== "undefined") document.addEventListener("visibilitychange", this.onVisible);
        if (typeof window !== "undefined") window.addEventListener("focus", this.onVisible);
        void this.refreshAll();
    }

    /** Detach: no subscription, timer or listener stays behind. */
    stop(): void {
        if (!this.running) return;
        this.running = false;
        for (const stop of this.stops.splice(0)) stop();
        if (this.timer) clearInterval(this.timer);
        if (this.dirtyTimer) clearTimeout(this.dirtyTimer);
        this.timer = null;
        this.dirtyTimer = null;
        this.dirty.clear();
        this.pushed.clear();
        if (typeof document !== "undefined") document.removeEventListener("visibilitychange", this.onVisible);
        if (typeof window !== "undefined") window.removeEventListener("focus", this.onVisible);
        for (const source of this.sources) source.reset();
        for (const source of this.queries.values()) source.reset();
        this.queries.clear();
    }

    /** Read every source again; each one reports its own result. */
    async refreshAll(): Promise<void> {
        // Back from a lost link or a hidden page: changes may have been missed meanwhile.
        for (const source of this.queries.values()) if (!source.watched) source.expire();
        await Promise.all(this.sources.map((source) => source.refresh(true)));
    }

    private onLink(state: LinkState): void {
        if (state === "connected") void this.refreshAll();
        else if (state === "disconnected") for (const source of this.sources) source.markStale();
    }

    private restoreCache(): void {
        if (!this.kv) return;
        try {
            const raw = this.kv.getItem(this.cacheKey);
            if (!raw) return;
            const snapshot = JSON.parse(raw) as CacheSnapshot;
            if (snapshot.version !== CACHE_VERSION) {
                this.kv.removeItem(this.cacheKey);
                return;
            }
            if (snapshot.status) this.status.restore(snapshot.status.data, snapshot.status.at);
            if (snapshot.instances) this.instances.restore(snapshot.instances.data, snapshot.instances.at);
        } catch {
            this.kv.removeItem(this.cacheKey);
        }
    }

    private saveCache(): void {
        if (!this.kv) return;
        const status = this.status.state;
        const instances = this.instances.state;
        const freshStatus = status.data && status.fetchedAt && !status.stale;
        const freshInstances = instances.data && instances.fetchedAt && !instances.stale;
        // Only fresh answers are stored; an offline start must not erase the last state.
        if (!freshStatus && !freshInstances) return;
        let snapshot: CacheSnapshot = { version: CACHE_VERSION };
        try {
            const previous = JSON.parse(this.kv.getItem(this.cacheKey) ?? "null") as CacheSnapshot | null;
            if (previous?.version === CACHE_VERSION) snapshot = previous;
        } catch {
            // Unreadable: start a new snapshot.
        }
        if (freshStatus && status.data && status.fetchedAt)
            snapshot.status = { data: status.data, at: status.fetchedAt };
        if (freshInstances && instances.data && instances.fetchedAt)
            snapshot.instances = { data: instances.data, at: instances.fetchedAt };
        try {
            const text = JSON.stringify(snapshot);
            if (text.length > CACHE_LIMIT) {
                this.kv.removeItem(this.cacheKey);
                return;
            }
            this.kv.setItem(this.cacheKey, text);
        } catch {
            // Storage full or blocked: the cache is only a convenience.
        }
    }
}
