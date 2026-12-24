// Access layer: every view gets its data only through this interface (API v1).
// Home Assistant: azd/command and azd/subscribe_events (api/ha-client.ts).

import type { ApiEvent } from "./types.ts";

/** Per call: commands that wait long for Zigbee2MQTT (interview) need more time. */
export interface CallOptions {
    timeoutMs?: number;
}

export type LinkState = "connecting" | "connected" | "disconnected";

export interface ApiClient {
    /** Run one core command; rejects with ApiCallError. */
    call<T>(command: string, params?: Record<string, unknown>, options?: CallOptions): Promise<T>;
    /** Pushed events; returns the function that ends the subscription. */
    subscribe(listener: (event: ApiEvent) => void): () => void;
    /** Connection between this page and the server (not MQTT, not Zigbee2MQTT). */
    readonly link: LinkState;
    onLink(listener: (state: LinkState) => void): () => void;
    /** Number of open event subscriptions on the server (tests: exactly one per stream). */
    readonly serverSubscriptions: number;
    /** Stop everything (panel detached); no timer or subscription stays behind. */
    close(): void;
}

/** Small listener set used by the clients. */
export class Listeners<T> {
    private readonly items = new Set<(value: T) => void>();

    add(listener: (value: T) => void): () => void {
        this.items.add(listener);
        return () => {
            this.items.delete(listener);
        };
    }

    emit(value: T): void {
        for (const listener of [...this.items]) {
            try {
                listener(value);
            } catch (err) {
                // A broken listener must not stop the others.
                console.error("azd: listener failed", err);
            }
        }
    }

    get size(): number {
        return this.items.size;
    }

    clear(): void {
        this.items.clear();
    }
}
