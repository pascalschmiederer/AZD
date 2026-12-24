// Home Assistant access: the WebSocket of the HA frontend (hass.connection).
// Only this file and src/platform/ha.ts know about HA runtime objects.

import { type ApiClient, type LinkState, Listeners } from "./client.ts";
import { ApiCallError, type ApiEvent, type ApiResponse, type ErrorCode } from "./types.ts";

/** The part of home-assistant-js-websocket's Connection that AZD uses. */
export interface HaConnection {
    connected?: boolean;
    sendMessagePromise<T>(message: Record<string, unknown>): Promise<T>;
    subscribeMessage<T>(callback: (message: T) => void, message: Record<string, unknown>): Promise<() => Promise<void>>;
    addEventListener(event: string, listener: () => void): void;
    removeEventListener(event: string, listener: () => void): void;
}

const KNOWN_CODES = new Set<string>([
    "invalid_request",
    "unsupported_version",
    "unknown_command",
    "forbidden",
    "not_found",
    "unavailable",
    "timeout",
    "internal",
]);

export function toCallError(error: { code?: unknown; message?: unknown } | undefined): ApiCallError {
    const code = typeof error?.code === "string" && KNOWN_CODES.has(error.code) ? error.code : "unavailable";
    const message = typeof error?.message === "string" ? error.message : "";
    return new ApiCallError(code as ErrorCode, message);
}

export class HaClient implements ApiClient {
    private readonly links = new Listeners<LinkState>();
    private readonly events = new Listeners<ApiEvent>();
    private unsubscribeServer: Promise<(() => Promise<void>) | null> | null = null;
    private state: LinkState;
    private closed = false;
    /** The server confirmed the subscription (counted in serverSubscriptions). */
    private active = false;
    private retryTimer: ReturnType<typeof setTimeout> | null = null;
    private readonly onReady = () => {
        this.setLink("connected");
        // A subscription that failed earlier is tried again once HA is back.
        if (!this.unsubscribeServer && this.events.size > 0) this.ensureServerSubscription();
    };
    private readonly onDisconnected = () => this.setLink("disconnected");

    private readonly connection: HaConnection;

    constructor(connection: HaConnection) {
        this.connection = connection;
        this.state = connection.connected === false ? "disconnected" : "connected";
        connection.addEventListener("ready", this.onReady);
        connection.addEventListener("disconnected", this.onDisconnected);
    }

    get link(): LinkState {
        return this.state;
    }

    get serverSubscriptions(): number {
        return this.active ? 1 : 0;
    }

    onLink(listener: (state: LinkState) => void): () => void {
        return this.links.add(listener);
    }

    async call<T>(command: string, params: Record<string, unknown> = {}): Promise<T> {
        if (this.state === "disconnected") throw new ApiCallError("disconnected", "");
        let response: ApiResponse<T>;
        try {
            response = await this.connection.sendMessagePromise<ApiResponse<T>>({
                type: "azd/command",
                command,
                params,
            });
        } catch (err) {
            // HA-level error (e.g. integration not loaded) or a lost connection.
            const error = err as { code?: unknown; message?: unknown };
            if (error?.code === 3 || this.link === "disconnected") throw new ApiCallError("disconnected", "");
            throw toCallError({ code: "unavailable", message: error?.message });
        }
        if (!response.ok) throw toCallError(response.error);
        return response.result as T;
    }

    subscribe(listener: (event: ApiEvent) => void): () => void {
        const remove = this.events.add(listener);
        this.ensureServerSubscription();
        return () => {
            remove();
            if (this.events.size === 0) this.dropServerSubscription();
        };
    }

    /** One server subscription for all listeners; HA re-subscribes after a reconnect. */
    private ensureServerSubscription(): void {
        if (this.unsubscribeServer || this.closed) return;
        const attempt = this.connection
            .subscribeMessage<ApiEvent>((event) => this.events.emit(event), { type: "azd/subscribe_events" })
            .then((unsub) => {
                if (this.unsubscribeServer === attempt) this.active = true;
                return unsub;
            })
            .catch(() => {
                // Failed (integration not loaded yet, connection lost): retry later (review N2).
                if (this.unsubscribeServer === attempt) {
                    this.unsubscribeServer = null;
                    this.active = false;
                    this.scheduleRetry();
                }
                return null;
            });
        this.unsubscribeServer = attempt;
    }

    private scheduleRetry(): void {
        if (this.closed || this.retryTimer || this.events.size === 0) return;
        this.retryTimer = setTimeout(() => {
            this.retryTimer = null;
            this.ensureServerSubscription();
        }, 5000);
    }

    close(): void {
        this.closed = true;
        if (this.retryTimer) clearTimeout(this.retryTimer);
        this.retryTimer = null;
        this.connection.removeEventListener("ready", this.onReady);
        this.connection.removeEventListener("disconnected", this.onDisconnected);
        this.events.clear();
        this.links.clear();
        this.dropServerSubscription();
    }

    private dropServerSubscription(): void {
        const pending = this.unsubscribeServer;
        this.unsubscribeServer = null;
        this.active = false;
        pending?.then((unsub) => unsub?.()).catch(() => undefined);
    }

    private setLink(state: LinkState): void {
        if (this.state === state) return;
        this.state = state;
        this.links.emit(state);
    }
}
