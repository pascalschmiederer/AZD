/**
 * Collects events and publishes them as contract-v1 batches.
 *
 * - One batch every `intervalMs` (5 s) or as soon as `batchEvents` (500) are queued.
 * - At most `maxEvents` (10 000) wait; more are dropped and reported as `dropped`.
 * - `seq` counts batches handed to MQTT without gaps. While Zigbee2MQTT reports the
 *   broker as disconnected nothing is handed over and the batch waits (same number).
 *   A batch Zigbee2MQTT accepted but then failed to deliver is lost: Zigbee2MQTT
 *   swallows that error, and QoS 0 has no acknowledgement either. The core sees no
 *   gap in `seq` then; the batch is simply missing (best effort by design).
 * - With nothing to send, an empty batch goes out every `heartbeatMs` (60 s), so the
 *   core can tell a quiet network from a dead collector.
 * - Publishing is never retained; the topic is fixed by the caller.
 */

import type { CollectorEvent } from "./events.ts";

export const BATCH_EVENTS = 500;
export const MAX_EVENTS = 10_000;
export const BATCH_INTERVAL_MS = 5_000;
export const HEARTBEAT_MS = 60_000;

export interface BatcherOptions {
    collectorId: string;
    collectorVersion: string;
    /** Hands one payload to MQTT; resolves false when that was not possible (disconnected). */
    send: (payload: string) => Promise<boolean>;
    wall: () => number;
    setTimeout: (fn: () => void, ms: number) => unknown;
    clearTimeout: (timer: unknown) => void;
    onError: (error: unknown) => void;
    /** Called before each send round, e.g. to add a pending counter event; must not throw. */
    beforeDrain?: () => void;
    intervalMs?: number;
    heartbeatMs?: number;
    batchEvents?: number;
    maxEvents?: number;
}

export class Batcher {
    readonly #o: Required<Omit<BatcherOptions, "beforeDrain">> & Pick<BatcherOptions, "beforeDrain">;
    #queue: CollectorEvent[] = [];
    #seq = 0;
    #dropped = 0;
    #timer: unknown = null;
    #busy: Promise<void> | null = null;
    #lastSentAt: number;
    #closed = false;

    constructor(options: BatcherOptions) {
        this.#o = {
            intervalMs: BATCH_INTERVAL_MS,
            heartbeatMs: HEARTBEAT_MS,
            batchEvents: BATCH_EVENTS,
            maxEvents: MAX_EVENTS,
            ...options,
        };
        this.#lastSentAt = this.#o.wall();
    }

    get queued(): number {
        return this.#queue.length;
    }

    get seq(): number {
        return this.#seq;
    }

    get dropped(): number {
        return this.#dropped;
    }

    start(): void {
        this.#closed = false;
        this.#arm(this.#o.intervalMs);
    }

    add(event: CollectorEvent): void {
        if (this.#closed) return;
        if (this.#queue.length >= this.#o.maxEvents) {
            this.#dropped++;
            return;
        }
        this.#queue.push(event);
        if (this.#queue.length === this.#o.batchEvents) this.#arm(0);
    }

    /** Send everything that is queued (bounded by what MQTT accepts). */
    flush(): Promise<void> {
        this.#busy ??= this.#drain().finally(() => {
            this.#busy = null;
        });
        return this.#busy;
    }

    /** Stop the timer; a last flush is up to the caller. */
    close(): void {
        this.#closed = true;
        if (this.#timer !== null) this.#o.clearTimeout(this.#timer);
        this.#timer = null;
    }

    #arm(ms: number): void {
        if (this.#closed) return;
        if (this.#timer !== null) this.#o.clearTimeout(this.#timer);
        this.#timer = this.#o.setTimeout(() => {
            this.#timer = null;
            void this.#tick();
        }, ms);
        (this.#timer as { unref?: () => void } | null)?.unref?.();
    }

    async #tick(): Promise<void> {
        try {
            await this.flush();
        } catch (error) {
            this.#o.onError(error);
        }
        this.#arm(this.#o.intervalMs);
    }

    async #drain(): Promise<void> {
        try {
            this.#o.beforeDrain?.();
        } catch (error) {
            this.#o.onError(error);
        }
        let heartbeat = this.#queue.length === 0 && this.#o.wall() - this.#lastSentAt >= this.#o.heartbeatMs;
        while (this.#queue.length > 0 || this.#dropped > 0 || heartbeat) {
            heartbeat = false;
            const events = this.#queue.slice(0, this.#o.batchEvents);
            const dropped = this.#dropped;
            const sentAt = this.#o.wall();
            const payload = JSON.stringify({
                schema: "azd.collector.batch",
                version: 1,
                collector: { id: this.#o.collectorId, version: this.#o.collectorVersion },
                seq: this.#seq,
                sent_at: sentAt,
                dropped,
                events,
            });
            let sent = false;
            try {
                sent = await this.#o.send(payload);
            } catch (error) {
                this.#o.onError(error);
            }
            if (!sent) return; // not handed over: keep everything, the next tick tries again
            this.#seq++;
            this.#dropped -= dropped;
            this.#queue.splice(0, events.length);
            this.#lastSentAt = sentAt;
        }
    }
}
