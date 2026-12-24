// Tasks of the fake server: task/list, task/get, task/history and task/cancel
// answered like the core, task_changed pushed on every change. "Vom Gerät abrufen"
// creates a device_read task. ?tasks=demo seeds running, waiting, finished, observed and
// recovered tasks; tests drive the rest through window.azdTest.server.tasks.

import type { ApiEvent, TaskInfo, TaskList } from "../../src/api/types.ts";
import { HOME, ieee } from "./fixtures.ts";

export const TASK_COMMANDS = new Set(["task/list", "task/get", "task/history", "task/cancel"]);
const FINAL = new Set(["succeeded", "failed", "cancelled", "timed_out"]);

export class FakeTasks {
    active: TaskInfo[] = [];
    history: TaskInfo[] = [];
    recovered: TaskInfo[] = [];
    /** Reads stay running until ``finish`` is called (otherwise they end after ``readMs``). */
    holdReads = false;
    readMs = 150;
    private counter = 0;
    private readonly push: (event: ApiEvent) => void;

    constructor(seed: string | null, push: (event: ApiEvent) => void) {
        this.push = push;
        if (seed === "demo") this.demo();
    }

    make(type: string, state: TaskInfo["state"], extra: Partial<TaskInfo> = {}): TaskInfo {
        this.counter += 1;
        const now = Date.now();
        return {
            id: `t${this.counter}`,
            type,
            instance_id: HOME,
            impact: "active",
            origin: "azd",
            target: {},
            state,
            created_at: now - 20_000,
            started_at: state === "waiting" ? null : now - 18_000,
            finished_at: FINAL.has(state) ? now - 1000 : null,
            wait: null,
            progress: null,
            times: { total_ms: FINAL.has(state) ? 19_000 : null },
            result: null,
            reason: null,
            ...extra,
        };
    }

    private demo(): void {
        const holder = this.make("device_read", "running", {
            target: { ieee: ieee(3) },
            progress: { done: 2, total: 3 },
        });
        this.active.push(holder);
        this.active.push(
            this.make("device_read", "waiting", {
                target: { ieee: ieee(6) },
                wait: { code: "radio_busy", task_id: holder.id, type: "device_read" },
                queue_position: 1,
            }),
            this.make("device_read", "waiting", {
                target: { ieee: ieee(1) },
                wait: { code: "device_asleep", expires_at: Date.now() + 540_000 },
            }),
        );
        this.history.push(
            this.make("device_read", "succeeded", {
                target: { ieee: ieee(0) },
                result: { total: 3, answered: 3, failed: 0, unanswered: 0, response_ms: 84 },
                times: { total_ms: 900, queue_ms: 0, response_ms: 84, radio_ms: 40, z2m_ms: 44 },
            }),
            this.make("device_read", "failed", {
                target: { ieee: ieee(9) },
                result: { total: 2, answered: 0, failed: 2, unanswered: 0, response_ms: null },
                reason: { code: "no_route", status: "zstack:0xcd" },
                times: {
                    total_ms: 10_400,
                    queue_ms: 5000,
                    response_ms: null,
                    radio_ms: null,
                    radio_reason: "no_collector_data",
                },
            }),
            this.make("network_map", "succeeded", {
                origin: "observed",
                result: { format: "raw", routes: false, nodes: 89, links: 483 },
                times: { total_ms: 0, total_reason: "observed_end_only" },
            }),
        );
        const interrupted = this.make("device_read", "cancelled", {
            target: { ieee: ieee(12) },
            reason: { code: "restart", status: null },
        });
        this.history.push(interrupted);
        this.recovered.push(interrupted);
        this.history.sort((a, b) => (b.finished_at ?? 0) - (a.finished_at ?? 0));
    }

    private changed(task: TaskInfo): void {
        this.push({ api_version: 1, type: "task_changed", data: { task } } as unknown as ApiEvent);
    }

    /** A device read started through device/read; returns its task id. */
    startRead(params: Record<string, unknown>): string {
        const task = this.make("device_read", "running", {
            target: { ieee: String(params.ieee) },
            created_at: Date.now(),
            started_at: Date.now(),
            progress: { done: 0, total: 3 },
        });
        this.active.push(task);
        this.changed(task);
        if (!this.holdReads) setTimeout(() => this.finish(task.id, "succeeded"), this.readMs);
        return task.id;
    }

    /** A task of another fake (e.g. the map scan); it ends through ``finish``. */
    start(type: string, target: Record<string, unknown>, progress: TaskInfo["progress"]): string {
        const task = this.make(type, "running", {
            target,
            created_at: Date.now(),
            started_at: Date.now(),
            progress,
        });
        this.active.push(task);
        this.changed(task);
        return task.id;
    }

    /** Progress of a running task of another fake, pushed like the core does. */
    progress(id: string, progress: TaskInfo["progress"]): void {
        const task = this.active.find((t) => t.id === id);
        if (!task) return;
        task.progress = progress;
        this.changed(task);
    }

    /** ``push: false`` drops the closing task_changed (a push lost on the way). */
    finish(id: string, state: TaskInfo["state"], reason: TaskInfo["reason"] = null, push = true): void {
        const task = this.active.find((t) => t.id === id);
        if (!task) return;
        this.active = this.active.filter((t) => t.id !== id);
        const now = Date.now();
        Object.assign(task, {
            state,
            wait: null,
            finished_at: now,
            reason,
            progress: state === "succeeded" ? { done: 3, total: 3 } : task.progress,
            result: { total: 3, answered: state === "succeeded" ? 3 : 0, failed: 0, unanswered: 0 },
            times: {
                total_ms: now - task.created_at,
                queue_ms: 0,
                response_ms: 84,
                radio_ms: null,
                radio_reason: "no_collector_data",
            },
        });
        this.history.unshift(task);
        if (push) this.changed(task);
    }

    answer(command: string, params: Record<string, unknown>): unknown {
        if (command === "task/list") {
            const holder = this.active.find((t) => t.state === "running");
            const list: TaskList = {
                tasks: this.active,
                radio: holder
                    ? {
                          [HOME]: {
                              task_id: holder.id,
                              type: holder.type,
                              since: holder.started_at,
                              waiting: this.active.filter((t) => t.wait?.code === "radio_busy").map((t) => t.id),
                          },
                      }
                    : {},
                recent: this.history.filter((t) => t.origin === "azd").slice(0, 5),
                recovered: this.recovered,
                types: [
                    { name: "device_read", impact: "active", description: "" },
                    { name: "network_map", impact: "active", description: "" },
                ],
                persistent: true,
                journal_error: null,
            };
            return list;
        }
        if (command === "task/get") return [...this.active, ...this.history].find((t) => t.id === params.id) ?? null;
        if (command === "task/cancel") {
            const task = this.active.find((t) => t.id === params.id);
            if (!task) return { cancelled: false, task: this.history.find((t) => t.id === params.id) ?? null };
            setTimeout(() => this.finish(task.id, "cancelled", { code: "user", status: null }), 30);
            return { cancelled: true, task };
        }
        // task/history
        const types = params.types as string[] | undefined;
        const errors = params.only_errors === true;
        const observed = params.include_observed === true;
        const since = typeof params.since === "number" ? params.since : 0;
        const selected = this.history.filter(
            (t) =>
                (!types || types.includes(t.type)) &&
                (!errors || t.state !== "succeeded" || (typeof t.result?.failed === "number" && t.result.failed > 0)) &&
                (observed || t.origin !== "observed") &&
                (t.finished_at ?? t.created_at) >= since,
        );
        const limit = typeof params.limit === "number" ? params.limit : 50;
        const start = params.cursor ? selected.findIndex((t) => t.id === params.cursor) + 1 : 0;
        const page = selected.slice(start, start + limit);
        const more = start + limit < selected.length;
        return {
            tasks: page,
            next_cursor: more ? (page.at(-1)?.id ?? null) : null,
            total: selected.length,
            persistent: true,
        };
    }
}
