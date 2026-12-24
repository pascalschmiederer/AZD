// Collector installation of the fake server: state per instance as the core
// reports it in system/status, and collector/install and collector/remove answered like
// the core after Zigbee2MQTT replied. ?collector=<state> sets the first instance's state.

import type { ApiEvent, CollectorInstall, CollectorOperation } from "../../src/api/types.ts";
import { HOME } from "./fixtures.ts";

export const COLLECTOR_COMMANDS = new Set(["collector/install", "collector/remove"]);
const SHIPPED = "0.0.55";
const SHA = "3f0a5c9e1b7d24a86c03e5f9a2b4d6e8f0a1b3c5d7e9f1a3b5c7d9e1f3a5b7c9";

export class FakeCollector {
    readonly sent: Array<{ command: string; params: Record<string, unknown> }> = [];
    /** Outcome of the next call: "confirmed" or a phase/reason pair. */
    next: { phase: CollectorOperation["phase"]; reason: string | null; error: string | null } = {
        phase: "confirmed",
        reason: null,
        error: null,
    };
    /** Milliseconds the next call takes (the running phase is visible meanwhile). */
    delayMs = 50;
    private readonly states = new Map<string, CollectorInstall>();

    /** Pushes collector_install_changed like the core (the status is then read again). */
    private readonly push: (event: ApiEvent) => void;

    constructor(first: string | null, push: (event: ApiEvent) => void) {
        this.push = push;
        this.states.set(HOME, this.make(first ?? "current"));
    }

    make(state: string, blocked: string | null = null): CollectorInstall {
        const installed =
            state === "not_installed" || state === "unknown"
                ? null
                : {
                      name: "azd_collector.cjs",
                      version:
                          state === "update_available"
                              ? "0.0.40"
                              : state === "newer_installed"
                                ? "0.1.0"
                                : state === "unknown_version"
                                  ? "0.2.0-dev"
                                  : SHIPPED,
                      sha256: state === "current" ? SHA : "9".repeat(64),
                      matches_bundle: state === "current",
                  };
        return {
            bundle: { version: SHIPPED, sha256: SHA, size: 55735 },
            extensions_known: state !== "unknown",
            installed,
            running_version: installed?.version ?? null,
            other_copies: [],
            external_js: blocked !== "external_js_disabled",
            state: state as CollectorInstall["state"],
            blocked,
            operation: null,
        };
    }

    /** State of an instance; instances without a collector start as "not installed". */
    statusFor(instanceId: string, hasBatches: boolean): CollectorInstall {
        let state = this.states.get(instanceId);
        if (!state) {
            state = this.make(hasBatches ? "current" : "not_installed");
            this.states.set(instanceId, state);
        }
        return structuredClone(state);
    }

    set(instanceId: string, state: string, blocked: string | null = null): void {
        this.states.set(instanceId, this.make(state, blocked));
    }

    async answer(command: string, params: Record<string, unknown>): Promise<CollectorOperation> {
        this.sent.push({ command, params });
        const instanceId = String(params.instance_id);
        const current = this.statusFor(instanceId, false);
        const remove = command === "collector/remove";
        const op: CollectorOperation = {
            action: remove ? "remove" : current.installed ? "update" : "install",
            phase: "sending",
            version: remove ? null : SHIPPED,
            reason: null,
            error: null,
            started_at: Date.now(),
            finished_at: null,
        };
        this.states.set(instanceId, { ...current, operation: op });
        this.push({
            api_version: 1,
            type: "collector_install_changed",
            data: { instance_id: instanceId, operation: op },
        });
        await new Promise((resolve) => setTimeout(resolve, this.delayMs));
        const outcome = this.next;
        this.next = { phase: "confirmed", reason: null, error: null };
        const done: CollectorOperation = { ...op, ...outcome, finished_at: Date.now() };
        const base = done.phase === "confirmed" ? this.make(remove ? "not_installed" : "current") : current;
        this.states.set(instanceId, { ...base, operation: done });
        this.push({
            api_version: 1,
            type: "collector_install_changed",
            data: { instance_id: instanceId, operation: done },
        });
        return done;
    }
}
