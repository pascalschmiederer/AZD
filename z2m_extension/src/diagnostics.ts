/**
 * Coordinator diagnostics adapters: the common way a coordinator-specific source
 * (EmberZNet's EZSP callbacks, SMLIGHT ZeroStack, ...) hooks into the collector.
 *
 * - An adapter is one file exporting a `DiagnosticsAdapter` and one entry in
 *   `coordinators.ts`. Nothing else in the collector knows about it.
 * - `create` decides from the running objects whether the adapter applies (feature
 *   detection on zigbee-herdsman's adapter), never from version numbers; what the
 *   coordinator itself can do is learned from its answers (as ZeroStack's MT_CAP_ZS),
 *   and only after a request of the core.
 * - Every call into an adapter goes through `DiagnosticsHub`, which catches what it
 *   throws (a counted collector fault), bounds `stop` in time and checks the
 *   capabilities it reports: an adapter that fails, answers nonsense or hangs never
 *   disturbs Zigbee2MQTT, the collector or the other adapters.
 */

import type { CapabilityState, CollectorEvent } from "./events.ts";
import type { Incoming } from "./unpi.ts";

/** Longest time `stop` waits for one adapter (ZeroStack gives itself 3 s for `want = 0`). */
export const ADAPTER_STOP_MS = 5_000;

const STATES: ReadonlySet<string> = new Set<CapabilityState>(["available", "limited", "unsupported", "unknown"]);

/** What the collector offers an adapter. Every method is safe to call at any time. */
export interface DiagnosticsContext {
    /** zigbee-herdsman's adapter instance, or null when none was found. */
    readonly adapter: Record<PropertyKey, unknown> | null;
    /** Its class name (`ZStackAdapter`, `EmberAdapter`, ...), or null. */
    readonly adapterName: string | null;
    emit(event: CollectorEvent): void;
    fault(error: unknown): void;
    info(message: string): void;
    warn(message: string): void;
    /** Wall clock, UTC ms. */
    wall(): number;
    /** Monotonic clock, ms. */
    now(): number;
    setTimeout(fn: () => void, ms: number): unknown;
    clearTimeout(timer: unknown): void;
    /** IEEE of a network address from the collector's table, or null. */
    ieeeOf(nwk: number): string | null;
    /** Teach the collector's address table. */
    remember(ieee: string, nwk: number): void;
    /** A received cluster frame, in the shape of a Z-Stack AF_INCOMING_MSG. */
    frame(p: Incoming, rssi: number | null, t: number, mono: number): void;
    /** Send the pending batch now (Zigbee2MQTT may stop right after this event). */
    urgent(): void;
    /** Whether the Z-Stack byte stream is read. */
    hasStream(): boolean;
    /** Ask for a new capability report (sent only when something changed). */
    capabilitiesChanged(): void;
}

/** Capabilities an adapter reports; later adapters override earlier ones and the collector's own. */
export interface CapabilitySet {
    set(name: string, state: CapabilityState, reason: string): void;
    /** `z2m_processing` for a source of received frames; `none` is the reason when there is none. */
    processing(frames: boolean, none: string): void;
}

/** One running adapter. Only `install`, `capabilities`, `stop` and `retire` are required. */
export interface CoordinatorDiagnostics {
    /** Hook in. Sends nothing to the coordinator. */
    install(): void;
    capabilities(caps: CapabilitySet): void;
    /** Whether it delivers received frames (then Zigbee2MQTT's device messages are not used). */
    deliversFrames?(): boolean;
    /** Once per batch round, before the batch goes out. */
    drain?(): void;
    /** A frame of the Z-Stack byte stream, after the collector handled it. */
    onUnpiFrame?(cmd0: number, cmd1: number, data: Uint8Array): void;
    /** A request of the core on `<base>/bridge/azd/config` (parsed JSON object); unknown ones are ignored. */
    onConfig?(request: Readonly<Record<string, unknown>>): void;
    /** Give the coordinator back and remove every hook; bounded by ADAPTER_STOP_MS. */
    stop(): Promise<void> | void;
    /** A newer copy of the collector takes over: quiet from now on. */
    retire(): void;
}

export interface DiagnosticsAdapter {
    readonly name: string;
    /** The adapter for this coordinator, or null when it does not apply. */
    create(ctx: DiagnosticsContext): CoordinatorDiagnostics | null;
    /** Capabilities while it does not apply (or failed to start). */
    absent?(caps: CapabilitySet): void;
}

interface Entry {
    spec: DiagnosticsAdapter;
    d: CoordinatorDiagnostics | null;
}

/** Turns a capability into its processing value; given by the collector. */
export type Processing = (frames: boolean, none: string) => [CapabilityState, string];

/** All adapters of one collector run, each call guarded. */
export class DiagnosticsHub {
    readonly #specs: readonly DiagnosticsAdapter[];
    readonly #ctx: DiagnosticsContext;
    #entries: Entry[] = [];
    #installing = false;
    #changedWhileInstalling = false;

    constructor(specs: readonly DiagnosticsAdapter[], ctx: DiagnosticsContext) {
        this.#specs = specs;
        // While installing, a capability report waits until every adapter is in place.
        this.#ctx = {
            ...ctx,
            capabilitiesChanged: () => {
                if (this.#installing) this.#changedWhileInstalling = true;
                else ctx.capabilitiesChanged();
            },
        };
    }

    /** Creates every adapter, then installs each on its own: one that fails leaves the others running. */
    install(): void {
        this.#installing = true;
        try {
            for (const spec of this.#specs) {
                const entry: Entry = { spec, d: null };
                this.#entries.push(entry);
                try {
                    entry.d = spec.create(this.#ctx);
                } catch (error) {
                    this.#ctx.fault(error);
                }
            }
            // Kept even when install throws: stop then removes what it installed.
            for (const { d } of this.#entries) if (d !== null) this.#guard(() => d.install());
        } finally {
            this.#installing = false;
        }
        if (this.#changedWhileInstalling) {
            this.#changedWhileInstalling = false;
            this.#ctx.capabilitiesChanged();
        }
    }

    /** Names of the running adapters, for the start log. */
    names(): string[] {
        return this.#entries.filter((e) => e.d !== null).map((e) => e.spec.name);
    }

    deliversFrames(): boolean {
        for (const { d } of this.#entries) {
            if (d?.deliversFrames === undefined) continue;
            try {
                if (d.deliversFrames() === true) return true;
            } catch (error) {
                this.#ctx.fault(error);
            }
        }
        return false;
    }

    /**
     * Each adapter's capabilities are checked and staged first: an adapter that throws or
     * reports an unknown state adds nothing, so the capability event stays valid.
     */
    capabilities(set: (name: string, state: CapabilityState, reason: string) => void, processing: Processing): void {
        for (const { spec, d } of this.#entries) {
            const staged: Array<[string, CapabilityState, string]> = [];
            const caps: CapabilitySet = {
                set: (name, state, reason) => {
                    if (
                        typeof name !== "string" ||
                        name.length === 0 ||
                        !STATES.has(state) ||
                        typeof reason !== "string"
                    )
                        throw new Error(`diagnostics adapter ${spec.name}: invalid capability ${String(name)}`);
                    staged.push([name, state, reason]);
                },
                processing: (frames, none) => staged.push(["z2m_processing", ...processing(frames, none)]),
            };
            try {
                if (d !== null) d.capabilities(caps);
                else spec.absent?.(caps);
            } catch (error) {
                this.#ctx.fault(error);
                continue;
            }
            for (const [name, state, reason] of staged) set(name, state, reason);
        }
    }

    drain(): void {
        for (const { d } of this.#entries) if (d?.drain !== undefined) this.#guard(() => d.drain?.());
    }

    onUnpiFrame(cmd0: number, cmd1: number, data: Uint8Array): void {
        for (const { d } of this.#entries)
            if (d?.onUnpiFrame !== undefined) this.#guard(() => d.onUnpiFrame?.(cmd0, cmd1, data));
    }

    onConfig(request: Readonly<Record<string, unknown>>): void {
        for (const { d } of this.#entries) if (d?.onConfig !== undefined) this.#guard(() => d.onConfig?.(request));
    }

    /** One after the other, each bounded: a hanging adapter cannot hold up Zigbee2MQTT's shutdown. */
    async stop(): Promise<void> {
        const entries = this.#entries;
        this.#entries = [];
        for (const { d } of entries) {
            if (d === null) continue;
            let stopped: Promise<void> | void;
            try {
                stopped = d.stop();
            } catch (error) {
                this.#ctx.fault(error);
                continue;
            }
            if (stopped === undefined) continue;
            let timer: unknown = null;
            const limit = new Promise<void>((resolve) => {
                timer = this.#ctx.setTimeout(resolve, ADAPTER_STOP_MS);
            });
            try {
                await Promise.race([stopped, limit]);
            } catch (error) {
                this.#ctx.fault(error);
            }
            if (timer !== null) this.#ctx.clearTimeout(timer);
        }
    }

    retire(): void {
        const entries = this.#entries;
        this.#entries = [];
        for (const { d } of entries) if (d !== null) this.#guard(() => d.retire());
    }

    #guard(fn: () => void): void {
        try {
            fn();
        } catch (error) {
            this.#ctx.fault(error);
        }
    }
}
