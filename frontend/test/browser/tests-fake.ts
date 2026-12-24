// Active tests of the fake server: test/status, test/failures, the starts and
// the wake-up cancel answered like the core. Tests run as tasks of FakeTasks, so the
// task chip, "Aufgaben" and the history follow. ?tests=demo seeds finished router and
// device tests; tests drive the rest through window.azdTest.server.activeTests.

import type { TestAnswer } from "../../src/api/test-types.ts";
import { ApiCallError, type TaskInfo } from "../../src/api/types.ts";
import { ieee } from "./fixtures.ts";
import type { FakeTasks } from "./tasks-fake.ts";

export const TEST_COMMANDS = new Set([
    "test/status",
    "test/failures",
    "test/device/start",
    "test/network/start",
    "test/wake/start",
    "test/e2e/start",
    "test/wake/cancel",
    "operations/settings/update",
    "operations/settings",
]);
export const TEST_IMPACTS: Record<string, string> = {
    "test/device/start": "active",
    "test/network/start": "active",
    "test/wake/start": "active",
    "test/e2e/start": "active",
    "test/wake/cancel": "none",
};
const TYPES: Record<string, string> = {
    "test/device/start": "device_test",
    "test/network/start": "network_test",
    "test/wake/start": "wake_test",
    "test/e2e/start": "e2e_test",
};

function ok(ms: number): TestAnswer {
    return { ok: true, ms, radio_ms: null, code: null, status: null, at: Date.now(), azd_ms: 1 };
}
function fail(code: string, status: string | null): TestAnswer {
    return { ok: false, ms: null, radio_ms: null, code, status, at: Date.now(), azd_ms: null };
}
function row(i: number, answers: TestAnswer[]) {
    const times = answers.filter((a) => a.ok).map((a) => a.ms as number);
    const failed = answers.find((a) => !a.ok);
    return {
        ieee: ieee(i),
        attribute: "state",
        query: "property" as string | null,
        fallback: true as boolean | null,
        channel_lost: false,
        answers,
        answered: times.length,
        total: answers.length,
        median_ms: times.length ? (times.sort((a, b) => a - b)[Math.floor(times.length / 2)] ?? null) : null,
        max_ms: times.length ? Math.max(...times) : null,
        reason: failed ? { code: String(failed.code), status: failed.status } : null,
        reasons: failed ? { [String(failed.code)]: answers.length - times.length } : {},
        offline_suspected: failed ? i === 1 || i === 9 : null,
        hints: [],
        verdict: {
            answers: times.length,
            failures: answers.length - times.length,
            attempts: answers.length,
            p50: null,
            p95: null,
            flags: failed ? ["failing"] : [],
            excluded: [],
            passed: !failed,
            insufficient: false,
            failures_rated: true,
            limits: {},
            profile: { id: null, mode: "auto" },
        },
    };
}
function summary(rows: ReturnType<typeof row>[]) {
    const answered = rows.reduce((n, r) => n + r.answered, 0);
    const total = rows.reduce((n, r) => n + r.total, 0);
    return {
        kind: "devices",
        queries: 3,
        devices: rows.length,
        tested: rows.length,
        answered,
        total,
        unanswered: total - answered,
        always: rows.filter((r) => r.answered === r.total).length,
        median_ms: 84,
        slowest_ms: Math.max(0, ...rows.map((r) => r.max_ms ?? 0)),
        failed: rows.filter((r) => r.answered < r.total).length,
        no_answer_reasons: total - answered ? { "no_route|zstack:0xcd": total - answered } : {},
        rows,
    };
}

export class FakeActiveTests {
    background = { enabled: false, interval_s: 3600 };
    /** Setting collector_auto_update (collector settings). */
    collectorAuto = false;
    /** Tests stay running until ``end`` is called. */
    hold = true;
    retryAt: number | null = null;
    /** How long the first query of a started test has already waited (ms). */
    waited = 0;
    /** Devices without a readable value (plain repeaters): basic read with the collector. */
    noValue: string[] = [];
    /** The collector reports round trip times. */
    collector = false;
    /** The collector offers its read channel: tests ask over it with request ids. */
    readChannel = false;
    /** The read channel falls silent during the test: the rest goes over the fallback. */
    channelLost = false;
    sent: Array<{ command: string; params: Record<string, unknown> }> = [];

    private readonly tasks: FakeTasks;
    private readonly changed: (task: TaskInfo) => void;

    constructor(seed: string | null, tasks: FakeTasks, changed: (task: TaskInfo) => void) {
        this.tasks = tasks;
        this.changed = changed;
        if (seed === "demo") {
            const rows = [0, 3, 6, 9, 12].map((i) =>
                i === 9
                    ? row(i, [
                          fail("no_route", "zstack:0xcd"),
                          fail("no_route", "zstack:0xcd"),
                          fail("no_route", "zstack:0xcd"),
                      ])
                    : row(i, [ok(60 + i), ok(70 + i), ok(90 + i)]),
            );
            this.tasks.history.unshift(
                this.tasks.make("network_test", "succeeded", { target: {}, result: summary(rows) }),
                this.tasks.make("device_test", "succeeded", {
                    target: { ieee: ieee(3) },
                    result: summary([row(3, [ok(250), ok(80), ok(84)])]),
                }),
            );
        }
    }

    private tests(): TaskInfo[] {
        return this.tasks.active.filter((t) => t.type.endsWith("_test"));
    }

    /** End a running test with a result like the core. */
    end(id: string): void {
        const task = this.tasks.active.find((t) => t.id === id);
        if (!task) return;
        const target = String(task.target.ieee ?? ieee(0));
        const i = Number.parseInt(target.slice(-4), 16);
        const basic = task.target.query === "basic_read";
        const channel = task.target.query === "collector_read";
        this.tasks.active = this.tasks.active.filter((t) => t.id !== id);
        Object.assign(task, {
            state: "succeeded",
            wait: null,
            finished_at: Date.now(),
            result:
                task.type === "wake_test"
                    ? {
                          kind: "wake",
                          device: { ...row(i, [ok(120), ok(110), ok(140)]), samples: [] },
                          samples: 3,
                          answered: 3,
                          unanswered: 0,
                      }
                    : channel
                      ? summary([
                            {
                                ...row(i, [ok(21), ok(19), ok(20)]),
                                attribute: "zclVersion",
                                query: this.channelLost ? "property" : "collector_read",
                                fallback: this.channelLost,
                                channel_lost: this.channelLost,
                            },
                        ])
                      : basic
                        ? summary([
                              {
                                  ...row(i, [ok(31), ok(28), ok(30)]),
                                  attribute: "zclVersion",
                                  query: "basic_read",
                              },
                          ])
                        : summary([row(i, [ok(90), ok(84), ok(88)])]),
        });
        this.tasks.history.unshift(task);
        this.changed(task);
    }

    answer(command: string, params: Record<string, unknown>): unknown {
        if (command === "test/status") {
            const history = this.tasks.history.filter((t) => t.type.endsWith("_test"));
            const last: Record<string, TaskInfo> = {};
            for (const t of history) last[t.type] ??= t;
            const wake = this.tests().filter((t) => t.type === "wake_test").length;
            return {
                instance_id: params.instance_id,
                tasks: this.tests(),
                wake_reads: [],
                wake_slots: { used: wake, limit: 5 },
                radio: null,
                last,
                recent: history.slice(0, 5),
                routers: 9,
                routers_offline: 1,
                network_test_retry_at: this.retryAt,
                e2e_target: ieee(3),
                background: {
                    enabled: this.background.enabled,
                    interval_s: this.background.interval_s,
                    candidates: 8,
                    paused: this.background.enabled ? "settling" : "off",
                    checks: 0,
                    last: null,
                    persistent: false,
                },
                limits: {
                    queries: 3,
                    answer_timeout_s: 10,
                    wake_max_s: 600,
                    wake_samples: 3,
                    wake_max_no_answer: 3,
                    network_lock_s: 300,
                },
                channel: this.readChannel ? "collector" : "z2m_get",
                collector: this.collector,
                replay: false,
            };
        }
        if (command === "test/failures")
            return {
                instance_id: params.instance_id,
                since: params.since ?? null,
                tasks: 2,
                devices: [
                    { ieee: ieee(9), codes: [{ code: "no_route", status: "zstack:0xcd", count: 3 }] },
                    // A coordinator status AZD does not classify.
                    { ieee: ieee(12), codes: [{ code: "other", status: "zstack:0xc2", count: 1 }] },
                ],
            };
        if (command === "operations/settings")
            return {
                settings: {
                    background_checks: this.background.enabled ? 1 : 0,
                    background_interval_s: this.background.interval_s,
                    collector_auto_update: this.collectorAuto ? 1 : 0,
                },
                limits: { background_interval_s: { min: 60, max: 86_400 } },
            };
        this.sent.push({ command, params });
        if (command === "operations/settings/update") {
            if (typeof params.background_checks === "number") this.background.enabled = params.background_checks === 1;
            if (typeof params.background_interval_s === "number")
                this.background.interval_s = params.background_interval_s;
            if (typeof params.collector_auto_update === "number")
                this.collectorAuto = params.collector_auto_update === 1;
            return {};
        }
        if (command === "test/wake/cancel") {
            const task = this.tests().find((t) => t.type === "wake_test" && t.target.ieee === params.ieee);
            if (task) setTimeout(() => this.tasks.finish(task.id, "cancelled", { code: "user", status: null }), 30);
            return { cancelled: Boolean(task), task_id: task?.id ?? null };
        }
        const type = TYPES[command] as string;
        const repeater = typeof params.ieee === "string" && this.noValue.includes(params.ieee);
        if (type === "device_test" && repeater && !this.collector)
            throw new ApiCallError(
                "invalid_request",
                "needs_collector: nothing readable on this device; it can only be tested with the collector",
            );
        if (type === "network_test" && this.retryAt && this.retryAt > Date.now())
            return { started: false, reason: "too_soon", task: null, retry_at: this.retryAt };
        const running = this.tests().find((t) => t.type === type && t.target.ieee === params.ieee);
        if (running) return { started: false, reason: "already_running", task: running, retry_at: null };
        const wake = type === "wake_test";
        const chosen = Array.isArray(params.ieees) ? (params.ieees as string[]) : null;
        const first = typeof params.ieee === "string" ? params.ieee : (chosen?.[0] ?? ieee(0));
        const task = this.tasks.make(type, wake ? "waiting" : "running", {
            target:
                typeof params.ieee === "string"
                    ? this.readChannel
                        ? { ieee: params.ieee, query: "collector_read", attribute: "zclVersion" }
                        : repeater
                          ? { ieee: params.ieee, query: "basic_read", attribute: "zclVersion" }
                          : { ieee: params.ieee }
                    : type === "network_test"
                      ? { devices: chosen?.length ?? 9, selection: chosen !== null, queries: 3 }
                      : {},
            created_at: Date.now(),
            started_at: Date.now(),
            // Like the core: the running query with its start, time limit and late wait
            // (none for a router already offline at the start, here ieee(9)).
            progress: wake
                ? { done: 0, total: 3 }
                : ({
                      done: 0,
                      total: type === "network_test" ? (chosen?.length ?? 9) : 1,
                      ieee: first,
                      query: 1,
                      queries: 3,
                      since: Date.now() - this.waited,
                      timeout_ms: 10_000,
                      late_ms: first === ieee(9) ? 0 : 20_000,
                  } as TaskInfo["progress"]),
            wait: wake ? { code: "device_asleep", expires_at: Date.now() + 600_000, sample: 1, samples: 3 } : null,
        });
        this.tasks.active.push(task);
        this.changed(task);
        if (!this.hold) setTimeout(() => this.end(task.id), 100);
        return { started: true, reason: null, task, retry_at: null };
    }
}
