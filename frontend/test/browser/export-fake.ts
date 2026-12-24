// Fake export and full recording for the browser tests. Answers like the core
// (docs/API.md): the export holds artificial IDs and synthetic addresses only, never the
// names or IEEE addresses of the fixture devices; the recording keeps its state here.

import type { RecordingStatus } from "../../src/api/export-types.ts";
import { ApiCallError, type DeviceEntry } from "../../src/api/types.ts";

const HOUR = 3_600_000;
const PERIODS: Record<string, number> = { "1h": HOUR, "24h": 24 * HOUR, "7d": 168 * HOUR, "14d": 336 * HOUR };
const ALL = [
    "network",
    "devices",
    "groups",
    "availability",
    "state",
    "observations",
    "statistics",
    "events",
    "messages",
];

export const EXPORT_COMMANDS = new Set([
    "export/create",
    "recording/status",
    "recording/start",
    "recording/stop",
    "recording/discard",
    "recording/export",
]);

export class FakeExport {
    /** Parameters of every export and recording command, in order. */
    received: Array<{ command: string; params: Record<string, unknown> }> = [];
    /** The last generated document (the test compares preview and download with it). */
    lastDocument: Record<string, unknown> | null = null;
    /** Extra time an export takes (tests of a selection changed meanwhile). */
    delayMs = 0;
    state: RecordingStatus = {
        state: "idle",
        started_at: null,
        ends_at: null,
        stopped_at: null,
        stop_reason: null,
        keep_until: null,
        devices: null,
        exported: [],
        max_bytes: 512 * 1024 * 1024,
        used_bytes: null,
        observations: null,
        persistent: true,
        load_error: null,
        last: null,
        limits: { default_duration_h: 24, max_duration_h: 168, keep_days: 7 },
    };

    async answer(command: string, params: Record<string, unknown>, devices: DeviceEntry[]): Promise<unknown> {
        this.received.push({ command, params });
        if (this.delayMs && (command === "export/create" || command === "recording/export"))
            await new Promise((resolve) => setTimeout(resolve, this.delayMs));
        const now = Date.now();
        switch (command) {
            case "recording/status":
                return this.state;
            case "recording/start": {
                if (this.state.state !== "idle") throw new ApiCallError("invalid_request", "a recording exists");
                const hours = Number(params.duration_h ?? 24);
                const chosen = params.devices as Array<{ instance_id: string; ieee: string }> | undefined;
                this.state = {
                    ...this.state,
                    state: "recording",
                    started_at: now - 90 * 60_000,
                    ends_at: now - 90 * 60_000 + hours * HOUR,
                    devices: chosen ? chosen.map((d) => [d.instance_id, d.ieee] as [string, string]) : null,
                    used_bytes: 96 * 1024 * 1024,
                    observations: 412_345,
                };
                return this.state;
            }
            case "recording/stop":
                this.state = {
                    ...this.state,
                    state: "stopped",
                    stopped_at: now,
                    stop_reason: "manual",
                    keep_until: now + 7 * 24 * HOUR,
                };
                return this.state;
            case "recording/discard":
                this.state = {
                    ...this.state,
                    state: "idle",
                    last: {
                        outcome: "discarded",
                        started_at: this.state.started_at,
                        stopped_at: this.state.stopped_at,
                        stop_reason: this.state.stop_reason,
                        released_at: now,
                    },
                    started_at: null,
                    ends_at: null,
                    stopped_at: null,
                    stop_reason: null,
                    keep_until: null,
                    devices: null,
                };
                return this.state;
            case "recording/export":
                if (this.state.state !== "stopped") throw new ApiCallError("invalid_request", "no stopped recording");
                return this.document(
                    params,
                    devices,
                    this.state.started_at ?? 0,
                    this.state.stopped_at ?? 0,
                    "recording",
                );
            default: {
                const span = PERIODS[String(params.period ?? "24h")] ?? 24 * HOUR;
                return this.document(params, devices, now - span, now, "live");
            }
        }
    }

    private document(
        params: Record<string, unknown>,
        devices: DeviceEntry[],
        start: number,
        end: number,
        origin: string,
    ): Record<string, unknown> {
        const data = (params.data as string[] | undefined) ?? ALL;
        const chosen = params.devices as string[] | undefined;
        const relative = params.time !== "absolute";
        const shift = relative ? start : 0;
        const list = devices.filter((d) => !chosen || chosen.includes(d.ieee) || d.type === "Coordinator");
        const counters: Record<string, number> = {};
        const ids = list.map((d) => {
            const letter = d.type === "Coordinator" ? "C" : d.type === "Router" ? "R" : "E";
            counters[letter] = (counters[letter] ?? 0) + 1;
            return `${letter}-${String(counters[letter]).padStart(3, "0")}`;
        });
        const presence = params.include_presence === true;
        const doc: Record<string, unknown> = {
            format: "azd.export",
            format_version: 1,
            model_schema_version: 1,
            generator: { name: "AZD", version: "0.0.0-test" },
            notice: "Pseudonymization does not guarantee complete anonymity.",
            time: { mode: relative ? "relative" : "absolute", unit: "ms", start: start - shift, end: end - shift },
            selection: {
                origin,
                data,
                devices: chosen ? "selected" : "all",
                presence_sensitive: presence ? "included" : "removed",
                switching: params.include_switching === true ? "included" : "summary_only",
                statistics_resolution: data.includes("statistics") ? "5m" : null,
            },
        };
        if (data.includes("devices")) {
            doc.devices = list.map((d, i) => {
                const sensitive = d.type === "EndDevice" && i % 4 === 0;
                return {
                    id: ids[i],
                    ieee: `0xa2d0${String(i + 1).padStart(12, "0")}`,
                    in_inventory: true,
                    presence_sensitive: sensitive,
                    switching: false,
                    time_series: sensitive && !presence ? "removed" : "included",
                    type: d.type,
                    model_id: d.model_id,
                };
            });
        }
        if (data.includes("groups")) doc.groups = [{ id: "G-001", number: 1, members: [] }];
        if (data.includes("observations"))
            doc.observations = ids.slice(0, 3).map((id) => ({
                device: id,
                kind: "link_quality",
                unit: "lqi",
                points: [{ at: 1000, value: 120, quality: "measured", unavailable_reason: null }],
            }));
        if (data.includes("events")) doc.events = [];
        if (data.includes("messages")) doc.messages = { base_topic: "zigbee2mqtt", items: [] };
        doc.omitted = { "devices.time_series_removed": 2 };
        doc.truncated = [];
        this.lastDocument = doc;
        return doc;
    }
}
