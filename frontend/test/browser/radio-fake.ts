// Energy scan of the fake server: energy_scan/* answered like the core
// (docs/API.md "Energy scan and channel analysis"), energy_scan_changed and task_changed pushed. ?radio=demo
// seeds five scans (values of the draft funk-*), ?radio=unset has no management access,
// ?radio=attention a Zigbee2MQTT that did not come back; without the parameter the
// access is set up and no scan exists (overview card hidden).

import type {
    EnergyInstanceStatus,
    EnergyList,
    EnergyScanRecord,
    EnergySettings,
    EnergyStatus,
} from "../../src/api/energy-types.ts";
import { ApiCallError, type ApiEvent, type TaskInfo } from "../../src/api/types.ts";
import type { FakeTasks } from "./tasks-fake.ts";

export const ENERGY_COMMANDS = new Set([
    "energy_scan/status",
    "energy_scan/list",
    "energy_scan/compare",
    "energy_scan/settings",
    "energy_scan/start",
    "energy_scan/rename",
    "energy_scan/delete",
    "energy_scan/settings/update",
]);
export const ENERGY_IMPACTS: Record<string, string> = {
    "energy_scan/start": "disruptive",
    "energy_scan/rename": "none",
    "energy_scan/delete": "none",
    "energy_scan/settings/update": "none",
};
const CHANNELS = Array.from({ length: 16 }, (_, i) => 11 + i);
const WIFI = [
    { wifi: 1, channels: [11, 12, 13, 14] },
    { wifi: 6, channels: [16, 17, 18, 19] },
    { wifi: 11, channels: [21, 22, 23, 24] },
];
const DRAFT = [100, 27, 27, 27, 27, 31, 37, 45, 55, 55, 98, 100, 100, 97, 58, 55];
const AT = Date.UTC(2026, 11, 22, 22, 0);

function values(list: Array<number | null>): Record<string, number | null> {
    return Object.fromEntries(CHANNELS.map((c, i) => [String(c), list[i] ?? null]));
}

function quietest(scan: EnergyScanRecord): number[] {
    return CHANNELS.filter((c) => scan.values[String(c)] !== null)
        .sort((a, b) => (scan.values[String(a)] ?? 0) - (scan.values[String(b)] ?? 0) || a - b)
        .slice(0, 3);
}

export class FakeEnergy {
    scans: EnergyScanRecord[] = [];
    setUp = true;
    attention = false;
    lastInterruption: number | null = null;
    running: string | null = null;
    maxScans = 50;
    minScans = 3;
    /** A started scan ends after this many ms; ``hold`` keeps it running. */
    scanMs = 300;
    hold = false;
    private counter = 0;

    private readonly home: string;
    private readonly tasks: FakeTasks;
    private readonly push: (event: ApiEvent) => void;

    constructor(seed: string | null, home: string, tasks: FakeTasks, push: (event: ApiEvent) => void) {
        this.home = home;
        this.tasks = tasks;
        this.push = push;
        if (seed === "unset") this.setUp = false;
        if (seed === "attention") this.attention = true;
        if (seed === "demo") {
            this.lastInterruption = 26_800;
            const make = (name: string | null, hoursAgo: number, list: Array<number | null>) =>
                this.record(name, AT - hoursAgo * 3600_000, list);
            this.scans = [
                make(
                    null,
                    106,
                    DRAFT.map((v) => Math.max(0, v - 8)),
                ),
                make(
                    "Abend",
                    28,
                    DRAFT.map((v, i) => (i === 3 ? null : v - 4)),
                ),
                make(
                    "Vormittag",
                    12,
                    DRAFT.map((v) => Math.max(0, v - 12)),
                ),
                make("Nachmittag", 8, [100, 34, 38, 33, 24, 41, 52, 48, 39, 30, 88, 95, 92, 89, 44, 41]),
                make("Nacht, vor Kartenscan", 0, DRAFT),
            ];
        }
    }

    private record(name: string | null, at: number, list: Array<number | null>): EnergyScanRecord {
        this.counter += 1;
        const scan: EnergyScanRecord = {
            id: `s${this.counter}`,
            instance_id: this.home,
            name,
            at,
            local_hour: new Date(at).getHours(),
            channel: 11,
            coordinator_type: "zStack3x0",
            values: values(list),
            sweeps: 3,
            offline_ms: 26_800,
            z2m_restored: true,
            quietest: [],
        };
        scan.quietest = quietest(scan);
        return scan;
    }

    private changed(): void {
        this.push({
            api_version: 1,
            type: "energy_scan_changed",
            data: { instance_id: this.home },
        } as unknown as ApiEvent);
    }

    private taskChanged(task: TaskInfo): void {
        this.push({ api_version: 1, type: "task_changed", data: { task } } as unknown as ApiEvent);
    }

    private instance(id: string): EnergyInstanceStatus {
        const home = id === this.home;
        const ready = home && this.setUp;
        return {
            instance_id: id,
            state: ready ? "available" : "unavailable",
            reason: ready ? null : "not_set_up",
            setup: ready ? { service: { kind: "ha_supervisor", target: "zigbee2mqtt" }, coordinator: null } : null,
            coordinator: {
                type: home ? "zStack3x0" : null,
                channel: home ? 11 : null,
                address: home ? "tcp://192.0.2.10:6638" : null,
                address_source: "z2m",
            },
            running_task: home ? this.running : null,
            last_interruption_ms: home ? this.lastInterruption : null,
            attention:
                home && this.attention
                    ? {
                          code: "restart_failed",
                          error: "Zigbee2MQTT did not come back",
                          manual_steps: "start_z2m_manually",
                          service: { kind: "ha_supervisor", target: "zigbee2mqtt" },
                          since: AT,
                      }
                    : null,
            foreign_operation: null,
            scans: home ? this.scans.length : 0,
        };
    }

    private list(id: string): EnergyList {
        const scans = id === this.home ? [...this.scans].sort((a, b) => b.at - a.at) : [];
        const windows = new Set(scans.map((s) => Math.floor(s.local_hour / 6))).size;
        const enough = scans.length >= this.minScans && windows >= 2;
        const ranked = CHANNELS.map((c) => {
            const v = scans.map((s) => s.values[String(c)]);
            return {
                channel: c,
                ok: v.every((x) => x !== null),
                max: Math.max(...v.map((x) => x ?? 0)),
                mean: v.reduce<number>((t, x) => t + (x ?? 0), 0) / Math.max(1, v.length),
            };
        })
            .filter((r) => r.ok)
            .sort((a, b) => a.max - b.max || a.mean - b.mean)
            .slice(0, 3);
        return {
            scans,
            max_scans: this.maxScans,
            over_limit: scans.length > this.maxScans,
            recommendation: {
                state: enough ? "available" : "insufficient",
                scans: scans.length,
                required_scans: this.minScans,
                windows,
                required_windows: 2,
                day_windows: 4,
                channels: enough
                    ? ranked.map((r) => ({ channel: r.channel, max: r.max, mean: Math.round(r.mean * 10) / 10 }))
                    : [],
                automatic_change: false,
            },
            channels: CHANNELS,
            wifi_overlap: WIFI,
        };
    }

    private find(id: unknown): EnergyScanRecord {
        const scan = this.scans.find((s) => s.id === id);
        if (!scan) throw new ApiCallError("not_found", "unknown scan");
        return scan;
    }

    private start(params: Record<string, unknown>): unknown {
        if (params.confirm !== true) throw new ApiCallError("invalid_request", "confirm must be true");
        if (!this.setUp || this.running) throw new ApiCallError("unavailable", "energy scan not available");
        const task = this.tasks.make("energy_scan", "running", {
            impact: "disruptive",
            progress: { done: 3, total: 7, stage: "scanning", sweep: 1, sweeps: 3 } as TaskInfo["progress"],
        });
        this.tasks.active.push(task);
        this.running = task.id;
        this.taskChanged(task);
        this.changed();
        const name = typeof params.name === "string" ? params.name : null;
        if (!this.hold) setTimeout(() => this.finish(name), this.scanMs);
        return { started: true, task };
    }

    /** End the running scan: store a record, Zigbee2MQTT back after 27.1 s. */
    finish(name: string | null = null): void {
        const task = this.tasks.active.find((t) => t.id === this.running);
        this.running = null;
        const scan = this.record(
            name,
            Date.now(),
            DRAFT.map((v, i) => (i === 15 ? null : Math.max(0, v - 3))),
        );
        scan.offline_ms = 27_100;
        this.scans.push(scan);
        this.lastInterruption = 27_100;
        if (task) {
            this.tasks.active = this.tasks.active.filter((t) => t !== task);
            Object.assign(task, {
                state: "succeeded",
                finished_at: Date.now(),
                progress: { done: 7, total: 7, stage: "restarting" },
                result: { scan_id: scan.id, stopped_by_azd: true, z2m_restored: true, offline_ms: 27_100 },
            });
            this.tasks.history.unshift(task);
            this.taskChanged(task);
        }
        this.changed();
    }

    answer(command: string, params: Record<string, unknown>, instances: string[]): unknown {
        switch (command) {
            case "energy_scan/status": {
                const result: EnergyStatus = {
                    instances: instances.map((id) => this.instance(id)),
                    ways: ["ha_supervisor"],
                    persistent: true,
                };
                return result;
            }
            case "energy_scan/list":
                return this.list(String(params.instance_id));
            case "energy_scan/compare": {
                const a = this.find(params.a);
                const b = this.find(params.b);
                const rows = CHANNELS.flatMap((c) => {
                    const va = a.values[String(c)];
                    const vb = b.values[String(c)];
                    return va === null || vb === null || va === undefined || vb === undefined
                        ? []
                        : [{ channel: c, a: va, b: vb, diff: Math.round((va - vb) * 10) / 10 }];
                }).sort((x, y) => Math.abs(y.diff) - Math.abs(x.diff) || x.channel - y.channel);
                return { a: a.id, b: b.id, unit: "percentage_points", rows };
            }
            case "energy_scan/settings": {
                const result: EnergySettings = {
                    settings: {
                        max_scans: this.maxScans,
                        recommend_min_scans: this.minScans,
                        recommend_min_windows: 2,
                        day_windows: 4,
                    },
                    instances: this.setUp
                        ? { [this.home]: this.instance(this.home).setup ?? { service: null, coordinator: null } }
                        : {},
                    limits: {
                        max_scans: { min: 5, max: 500 },
                        recommend_min_scans: { min: 2, max: 50 },
                        recommend_min_windows: { min: 1, max: 24 },
                    },
                    ways: ["ha_supervisor"],
                    candidates: {},
                };
                return result;
            }
            case "energy_scan/start":
                return this.start(params);
            case "energy_scan/rename": {
                const scan = this.find(params.id);
                scan.name = typeof params.name === "string" && params.name ? params.name : null;
                this.changed();
                return scan;
            }
            case "energy_scan/delete": {
                const scan = this.find(params.id);
                this.scans = this.scans.filter((s) => s !== scan);
                this.changed();
                return { deleted: scan.id };
            }
            case "energy_scan/settings/update": {
                const setups = (params.instances ?? {}) as Record<string, unknown>;
                if (this.home in setups) this.setUp = setups[this.home] !== null;
                if (typeof params.max_scans === "number") this.maxScans = params.max_scans;
                if (typeof params.recommend_min_scans === "number") this.minScans = params.recommend_min_scans;
                this.changed();
                return this.answer("energy_scan/settings", {}, instances);
            }
            default:
                throw new ApiCallError("unknown_command", command);
        }
    }
}
