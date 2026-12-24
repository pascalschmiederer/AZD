import type { Outcome } from "./events.ts";

/**
 * Bucket a rejected send into a contract outcome, or `null` when the failure is not
 * the device's (the adapter refusing to send during a touchlink). Patterns are the
 * messages zigbee-herdsman really throws, taken from `classifyError` of the
 * previous project.
 */
export function classifyError(error: unknown): Outcome | null {
    const message = (error as { message?: unknown } | null)?.message;
    const text = `${message ?? error ?? ""}`;
    if (/Inter-PAN mode/i.test(text)) return null;
    if (/NWK_NO_ROUTE|NO_ROUTE/i.test(text)) return "no_route";
    if (/MAC_NO_ACK/i.test(text)) return "no_ack";
    if (/MAC_TRANSACTION_EXPIRED|TRANSACTION_EXPIRED/i.test(text)) return "expired";
    if (/BUFFER_FULL|MAC_NO_RESOURCES|MAC_CHANNEL_ACCESS_FAILURE|CHANNEL_ACCESS_FAILURE/i.test(text)) return "busy";
    if (/^Timeout|'TIMEOUT'|\btimed? ?out\b/i.test(text) || (error as { code?: unknown } | null)?.code === "TIMEOUT") {
        return "timeout";
    }
    return "other";
}
