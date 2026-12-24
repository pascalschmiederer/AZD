// "Aufgaben": running and waiting tasks with progress, the reason
// for waiting and cancel; the tab "Verlauf" lists finished tasks page by page with
// filters. Everything comes from task/list and task/history; the core decides states,
// times and limits. Templates: input/entwuerfe/seiten/aufgaben-*, verlauf-*.

import { css, html, nothing, type TemplateResult } from "lit";
import { isTestType } from "../api/test-types.ts";
import type { ApiCallError, TaskHistoryPage, TaskInfo, TaskList } from "../api/types.ts";
import { appLink, followLink, subtabs } from "../components/links.ts";
import { Pager } from "../components/pager.ts";
import { SafeElement } from "../components/safe-element.ts";
import { banner } from "../components/ui.ts";
import type { Translator } from "../i18n.ts";
import { mdiAccessPoint, mdiAlert, mdiFormatListChecks, mdiHistory, mdiInformationOutline } from "../icons.ts";
import { type Route, routePath, type TasksTab } from "../router.ts";
import { shared } from "../styles.ts";
import { callErrorText, loadingLine, writeState } from "./actions.ts";
import { deviceName } from "./device-format.ts";

const PAGE_SIZE = 50;
const DAY_MS = 86_400_000;
const PERIODS: ReadonlyArray<{ key: string; ms: number }> = [
    { key: "24h", ms: DAY_MS },
    { key: "7d", ms: 7 * DAY_MS },
    { key: "30d", ms: 30 * DAY_MS },
];

/** Filters of the history; kept while the page is open (like the event filter). */
const filter = { type: "", onlyErrors: false, observed: false, period: "7d" };

/** Progress bar and cancel button of a running task (tasks and tests). */
export const taskBarStyles = css`
    progress.bar {
        display: block;
        width: 100%;
        height: 8px;
        margin-top: 8px;
        border: none;
        border-radius: 4px;
        overflow: hidden;
        appearance: none;
        background: color-mix(in srgb, var(--primary-color, #03a9f4) 14%, transparent);
        color: var(--primary-color, #03a9f4);
    }
    progress.bar::-webkit-progress-bar {
        background: color-mix(in srgb, var(--primary-color, #03a9f4) 14%, transparent);
    }
    progress.bar::-webkit-progress-value {
        background: var(--primary-color, #03a9f4);
    }
    progress.bar::-moz-progress-bar {
        background: var(--primary-color, #03a9f4);
    }
    button.btn.cancel {
        /* Red, readable on light and dark themes (axe colour contrast). */
        color: color-mix(in srgb, var(--error-color, #db4437) 70%, var(--primary-text-color, #212121));
        border-color: color-mix(in srgb, var(--error-color, #db4437) 50%, transparent);
    }
`;

/** Text of a task type (falls back to the code for types of a newer core). */
export function taskTypeLabel(i18n: Translator, type: string): string {
    return i18n.textOr(`task.type.${type}`, type);
}

/** Progress "x/y" of a task, or "" when unknown. */
export function taskProgress(task: TaskInfo): string {
    const progress = task.progress;
    // Zigbee2MQTT's own map has no interim count: no "0/30" that never moves.
    if (!progress || progress.total <= 0 || notStreamed(task)) return "";
    return `${progress.done}/${progress.total}`;
}

/** A map scan through Zigbee2MQTT itself: it reports nothing until the end. */
function notStreamed(task: TaskInfo): boolean {
    return task.progress?.mode === "not_streamed" && task.state === "running";
}

export class AzdTasks extends SafeElement {
    static override properties = { ...SafeElement.properties, tab: { type: String } };
    tab: TasksTab = "running";

    static override styles = [
        shared,
        taskBarStyles,
        css`
            .stack {
                display: flex;
                flex-direction: column;
                gap: 16px;
            }
            h2 {
                margin: 0 0 8px;
                font-size: 1.2rem;
                font-weight: 500;
            }
            ul.tasks {
                list-style: none;
                margin: 0;
                padding: 0;
            }
            ul.tasks > li {
                display: grid;
                grid-template-columns: minmax(0, 1fr) auto;
                gap: 8px 16px;
                padding: 14px 0;
                border-bottom: 1px solid var(--divider-color, #e0e0e0);
            }
            ul.tasks > li:last-child {
                border-bottom: none;
            }
            .title {
                font-weight: 500;
                overflow-wrap: anywhere;
            }
            .line {
                color: var(--secondary-text-color, #616161);
                font-size: 0.9rem;
                overflow-wrap: anywhere;
            }
            .buttons {
                display: flex;
                gap: 8px;
                align-items: flex-start;
                flex-wrap: wrap;
            }
            @media (max-width: 600px) {
                ul.tasks > li {
                    grid-template-columns: minmax(0, 1fr);
                }
            }
            ul.recent {
                list-style: none;
                margin: 0;
                padding: 0;
            }
            ul.recent li {
                display: flex;
                gap: 10px;
                align-items: center;
                padding: 8px 0;
                border-bottom: 1px solid var(--divider-color, #e0e0e0);
            }
            ul.recent li:last-child {
                border-bottom: none;
            }
            ul.recent .grow {
                flex: 1;
                min-width: 0;
                overflow-wrap: anywhere;
            }
            .filters {
                display: flex;
                flex-wrap: wrap;
                gap: 8px;
                align-items: center;
            }
            .filters .sep {
                flex: 1;
            }
            button.chip {
                cursor: pointer;
                font: inherit;
                font-size: 0.85rem;
                color: var(--primary-text-color, #212121);
                min-height: 36px;
            }
            button.chip[aria-pressed="true"] {
                background: var(--sidebar-selected-background-color, rgba(3, 169, 244, 0.12));
                color: var(--primary-color, #03a9f4);
                border-color: transparent;
                font-weight: 500;
            }
            ul.history {
                list-style: none;
                margin: 0;
                padding: 0;
            }
            ul.history li {
                display: grid;
                grid-template-columns: 150px 170px minmax(0, 1.4fr) 90px minmax(0, 1.4fr) auto;
                gap: 4px 16px;
                align-items: baseline;
                padding: 12px 0;
                border-bottom: 1px solid var(--divider-color, #e0e0e0);
            }
            ul.history li.head {
                color: var(--secondary-text-color, #616161);
                font-weight: 500;
                font-size: 0.9rem;
                padding-top: 0;
            }
            ul.history .num {
                text-align: right;
                font-variant-numeric: tabular-nums;
            }
            @media (max-width: 1100px) {
                ul.history li {
                    grid-template-columns: minmax(0, 1fr) auto;
                }
                ul.history li.head {
                    display: none;
                }
                ul.history .num {
                    text-align: left;
                }
                ul.history .wide {
                    grid-column: 1 / -1;
                }
            }
            .result {
                display: inline-flex;
                gap: 8px;
                align-items: baseline;
            }
            .more {
                margin-top: 12px;
                text-align: center;
            }
            .empty {
                padding: 16px 0;
            }
        `,
    ];

    protected renderSafe(): TemplateResult {
        const { i18n } = this.ctx;
        const params = this.ctx.instanceId ? { instance_id: this.ctx.instanceId } : {};
        const list = this.watch(this.ctx.store.query<TaskList>("task/list", params)).data;
        const count = list ? list.tasks.length : null;
        const tab = (tasksTab: TasksTab, label: string, icon: string) => ({
            route: { view: "tasks", tasksTab } as const,
            label,
            icon,
            current: tasksTab === this.tab,
        });
        return html`<p class="muted">${i18n.t(this.tab === "history" ? "tasks.intro.history" : "tasks.intro.running")}</p>
            ${subtabs(this.ctx, i18n.t("tasks.tabs"), [
                tab(
                    "running",
                    count ? i18n.t("tasks.tab.running_count", { count }) : i18n.t("tasks.tab.running"),
                    mdiFormatListChecks,
                ),
                tab("history", i18n.t("tasks.tab.history"), mdiHistory),
            ])}
            ${this.tab === "history" ? this.renderHistory() : this.renderRunning()}`;
    }

    // -- shared helpers ------------------------------------------------------------------

    private instanceName(instanceId: string): string | null {
        const instances = this.ctx.store.status.state.data?.instances ?? [];
        if (instances.length < 2) return null;
        return instances.find((i) => i.id === instanceId)?.name ?? null;
    }

    /** What the task works on: the device, or the whole network. */
    private scope(task: TaskInfo): string {
        const { i18n } = this.ctx;
        const ieee = task.target.ieee;
        if (typeof ieee === "string")
            return deviceName(i18n, this.deviceNames(task.instance_id).get(ieee) ?? null, ieee);
        if (task.type === "network_map") {
            const routes = task.result?.routes;
            return i18n.t(
                routes === true
                    ? "tasks.scope.network_routes"
                    : routes === false
                      ? "tasks.scope.network_no_routes"
                      : "tasks.scope.network",
            );
        }
        return i18n.t("tasks.scope.network");
    }

    private resultRoute(task: TaskInfo): Route | null {
        if (isTestType(task.type)) return { view: "tests", taskId: task.id };
        const ieee = task.target.ieee;
        if (typeof ieee === "string") return { view: "device", instanceId: task.instance_id, ieee };
        if (task.type === "energy_scan") return { view: "radio" };
        return null;
    }

    private label(task: TaskInfo): string {
        return taskTypeLabel(this.ctx.i18n, task.type);
    }

    private duration(ms: number | null | undefined): string {
        const { i18n } = this.ctx;
        if (ms === null || ms === undefined) return i18n.t("tasks.duration.unknown");
        if (ms < 1000) return i18n.withUnit(Math.round(ms), "unit.ms");
        if (ms < 60_000) return i18n.withUnit(Math.round(ms / 100) / 10, "unit.s");
        const minutes = Math.floor(ms / 60_000);
        const seconds = Math.round((ms % 60_000) / 1000);
        return i18n.t("tasks.duration.min_s", { min: minutes, s: seconds });
    }

    private stateText(task: TaskInfo): string {
        const { i18n } = this.ctx;
        const code = task.reason?.code;
        if (task.state === "cancelled" && code && i18n.has(`tasks.cancelled.${code}`))
            return i18n.t(`tasks.cancelled.${code}`);
        return i18n.t(`tasks.state.${task.state}`);
    }

    /** Short result: counts of a device read, size of a network map, reason of a failure. */
    private resultText(task: TaskInfo): string {
        return [...this.outcomeParts(task), ...this.reasonParts(task)].join(" · ");
    }

    /** Counts of the result, per task type. */
    private outcomeParts(task: TaskInfo): string[] {
        const { i18n } = this.ctx;
        const r = task.result ?? {};
        const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
        const parts: string[] = [];
        if (task.type === "device_read" && num(r.total) !== null) {
            parts.push(i18n.t("tasks.result.read", { answered: num(r.answered) ?? 0, total: num(r.total) ?? 0 }));
            const failed = num(r.failed) ?? 0;
            if (failed > 0) parts.push(i18n.t("tasks.result.read_failed", { count: failed }));
        } else if (task.type === "network_map" && num(r.nodes) !== null) {
            parts.push(i18n.t("tasks.result.map", { nodes: num(r.nodes) ?? 0, links: num(r.links) ?? 0 }));
        } else if (isTestType(task.type) && num(r.answered) !== null) {
            const total = num(r.total) ?? num(r.samples) ?? 0;
            parts.push(i18n.t("tasks.result.test", { answered: num(r.answered) ?? 0, total }));
        } else if (task.type === "energy_scan") {
            if (r.scan_id) parts.push(i18n.t("tasks.result.energy_saved"));
            const offline = num(r.offline_ms);
            if (offline !== null) parts.push(i18n.t("radio.offline", { duration: this.duration(offline) }));
        }
        return parts;
    }

    /** Why a task failed (a cancelled task shows its reason in the state). */
    private reasonParts(task: TaskInfo): string[] {
        const { i18n } = this.ctx;
        const reason = task.reason?.code;
        if (!reason || task.state === "cancelled") return [];
        const key = i18n.has(`tasks.reason.${reason}`) ? `tasks.reason.${reason}` : `read.reason.${reason}`;
        const parts = [i18n.textOr(key, reason)];
        const status = task.reason?.status;
        // Coordinator error codes of the energy scan have a text.
        if (status) parts.push(i18n.textOr(`radio.error.${status}`, status));
        return parts;
    }

    private dot(task: TaskInfo): string {
        if (task.state === "succeeded") {
            const failed = task.result?.failed;
            return typeof failed === "number" && failed > 0 ? "warn" : "ok";
        }
        return task.state === "cancelled" ? "unknown" : "bad";
    }

    /** Time shares with their source. */
    private times(task: TaskInfo): string {
        const { i18n } = this.ctx;
        const t = task.times;
        const parts: string[] = [];
        if (t.queue_ms) parts.push(i18n.t("tasks.times.queue", { value: this.duration(t.queue_ms) }));
        if (t.wake_ms) parts.push(i18n.t("tasks.times.wake", { value: this.duration(t.wake_ms) }));
        if (t.response_ms !== undefined && t.response_ms !== null)
            parts.push(i18n.t("tasks.times.response", { value: this.duration(t.response_ms) }));
        if (t.radio_ms !== undefined && t.radio_ms !== null)
            parts.push(i18n.t("tasks.times.radio", { value: this.duration(t.radio_ms) }));
        else if (t.radio_reason) parts.push(i18n.t("tasks.times.radio_missing"));
        if (t.z2m_ms !== undefined && t.z2m_ms !== null)
            parts.push(i18n.t("tasks.times.z2m", { value: this.duration(t.z2m_ms) }));
        return parts.join(" · ");
    }

    private loadError(error: ApiCallError | undefined): TemplateResult {
        return loadingLine(this.ctx, error, { unknown: null });
    }

    // -- running and waiting ---------------------------------------------------------------

    private renderRunning(): TemplateResult {
        const { i18n, store } = this.ctx;
        const params = this.ctx.instanceId ? { instance_id: this.ctx.instanceId } : {};
        const state = this.watch(store.query<TaskList>("task/list", params));
        const list = state.data;
        if (!list) return this.loadError(state.error);
        const running = list.tasks.filter((t) => t.state === "running");
        const waiting = list.tasks.filter((t) => t.state === "waiting");
        return html`<div class="stack ${state.stale ? "stale" : ""}">
            ${this.renderNotices(list)}
            ${Object.entries(list.radio).map(([instanceId, holder]) => {
                const task = list.tasks.find((t) => t.id === holder.task_id);
                const name = task ? this.label(task) : taskTypeLabel(i18n, holder.type ?? "");
                return banner(
                    "info",
                    mdiAccessPoint,
                    html`<strong
                            >${i18n.t("tasks.radio.busy", {
                                task: name,
                                since: holder.since ? i18n.ago(holder.since) : "–",
                            })}${this.instanceName(instanceId) ? ` · ${this.instanceName(instanceId)}` : ""}</strong
                        >
                        <div class="small">${i18n.t("tasks.radio.explain")}</div>`,
                );
            })}
            <azd-card>
                <h2>${i18n.t("tasks.running")}</h2>
                ${
                    running.length
                        ? html`<ul class="tasks">
                              ${running.map((t) => this.renderActive(t, list))}
                          </ul>`
                        : html`<p class="muted empty">${i18n.t("tasks.none_running")}</p>`
                }
            </azd-card>
            ${
                waiting.length
                    ? html`<azd-card>
                          <h2>${i18n.t("tasks.waiting")}</h2>
                          <ul class="tasks">
                              ${waiting.map((t) => this.renderActive(t, list))}
                          </ul>
                      </azd-card>`
                    : nothing
            }
            <azd-card>
                <h2>${i18n.t("tasks.recent")}</h2>
                ${
                    list.recent.length
                        ? html`<ul class="recent">
                              ${list.recent.map(
                                  (t) => html`<li>
                                      <span class="dot ${this.dot(t)}" aria-hidden="true"></span>
                                      <span class="grow"
                                          >${this.label(t)} · ${this.scope(t)} · ${this.stateText(t)}${
                                              this.resultText(t) ? ` · ${this.resultText(t)}` : ""
                                          }</span
                                      >
                                      <time class="muted small" datetime=${new Date(t.finished_at ?? t.created_at).toISOString()}
                                          >${i18n.dateTime(t.finished_at ?? t.created_at)}</time
                                      >
                                  </li>`,
                              )}
                          </ul>`
                        : html`<p class="muted empty">${i18n.t("tasks.none_recent")}</p>`
                }
                <p>
                    ${appLink(this.ctx, { view: "tasks", tasksTab: "history" }, i18n.t("tasks.all_history"))}
                </p>
            </azd-card>
            <p class="muted small">${i18n.t("tasks.explain")}</p>
        </div>`;
    }

    private renderNotices(list: TaskList): TemplateResult[] {
        const { i18n, store } = this.ctx;
        const items: TemplateResult[] = [];
        if (store.status.state.data?.mode === "replay") {
            items.push(banner("info", mdiInformationOutline, i18n.t("banner.replay")));
        }
        if (list.recovered.length) {
            items.push(
                banner(
                    "warn",
                    mdiAlert,
                    html`${
                        list.recovered.length === 1
                            ? i18n.t("tasks.recovered_one")
                            : i18n.t("tasks.recovered", { count: list.recovered.length })
                    }
                    <div class="small">
                        ${list.recovered.map((t) => `${this.label(t)} · ${this.scope(t)}`).join("; ")}
                    </div>`,
                ),
            );
        }
        if (list.journal_error) {
            items.push(banner("warn", mdiAlert, i18n.t("tasks.journal_error")));
        }
        if (!list.persistent) {
            items.push(banner("info", mdiInformationOutline, i18n.t("tasks.not_persistent")));
        }
        return items;
    }

    private waitText(task: TaskInfo, list: TaskList): string {
        const { i18n } = this.ctx;
        const wait = task.wait;
        if (!wait) return "";
        if (wait.code === "radio_busy") {
            const holder = list.tasks.find((t) => t.id === wait.task_id);
            const name = holder ? this.label(holder) : taskTypeLabel(i18n, wait.type ?? "");
            const text = i18n.t("tasks.wait.radio_busy", { task: name });
            return task.queue_position
                ? `${text} · ${i18n.t("tasks.queue_position", { n: task.queue_position })}`
                : text;
        }
        if (wait.code === "device_asleep") {
            const until = typeof wait.expires_at === "number" ? i18n.dateTime(wait.expires_at) : "–";
            return i18n.t("tasks.wait.device_asleep", { until });
        }
        return i18n.textOr(`tasks.wait.${wait.code}`, wait.code);
    }

    private renderActive(task: TaskInfo, list: TaskList): TemplateResult {
        const { i18n } = this.ctx;
        const progress = task.progress;
        const unknown = notStreamed(task);
        const percent =
            progress && progress.total > 0 && !unknown ? Math.min(100, (100 * progress.done) / progress.total) : null;
        const route = this.resultRoute(task);
        const instance = this.instanceName(task.instance_id);
        const lines = [
            progress
                ? unknown
                    ? i18n.t("tasks.progress_not_streamed", { total: progress.total })
                    : i18n.t("tasks.progress", { done: progress.done, total: progress.total })
                : "",
            this.waitText(task, list),
            i18n.t("tasks.started", { time: i18n.dateTime(task.started_at ?? task.created_at) }),
            instance ?? "",
        ].filter(Boolean);
        return html`<li>
            <div>
                <div class="title">
                    ${this.label(task)} · ${this.scope(task)}
                    <span class="impact impact-${task.impact}" title=${i18n.t(`impact.${task.impact}.help`)}
                        >${i18n.t(`impact.${task.impact}`)}</span
                    >
                </div>
                <div class="line">${lines.join(" · ")}</div>
                ${
                    percent !== null
                        ? html`<progress
                              class="bar"
                              aria-label=${i18n.t("tasks.progress_label", { task: this.label(task) })}
                              max=${progress?.total ?? 0}
                              .value=${progress?.done ?? 0}
                          ></progress>`
                        : nothing
                }
            </div>
            <div class="buttons">
                ${
                    route
                        ? appLink(
                              this.ctx,
                              route,
                              i18n.t(isTestType(task.type) ? "tests.details" : "tasks.open_device"),
                              "btn secondary",
                          )
                        : nothing
                }
                ${this.renderCancel(task)}
            </div>
        </li>`;
    }

    private readonly cancelling = new Set<string>();
    private cancelError = new Map<string, string>();

    private renderCancel(task: TaskInfo): TemplateResult | typeof nothing {
        const { i18n } = this.ctx;
        if (writeState(this.ctx) !== "write") return nothing;
        const error = this.cancelError.get(task.id);
        return html`<button
                class="btn secondary cancel"
                ?disabled=${this.cancelling.has(task.id)}
                aria-label=${i18n.t("tasks.cancel_label", { task: `${this.label(task)} · ${this.scope(task)}` })}
                @click=${(event: MouseEvent) => {
                    if (event.detail <= 1) void this.cancel(task);
                }}
            >
                ${i18n.t("tasks.cancel")}
            </button>
            ${error ? html`<p class="error-box" role="alert">${error}</p>` : nothing}`;
    }

    private async cancel(task: TaskInfo): Promise<void> {
        if (this.cancelling.has(task.id)) return;
        this.cancelling.add(task.id);
        this.cancelError.delete(task.id);
        this.requestUpdate();
        try {
            await this.ctx.platform.client.call("task/cancel", { id: task.id });
        } catch (err) {
            this.cancelError.set(task.id, callErrorText(this.ctx, err));
        } finally {
            this.cancelling.delete(task.id);
            this.requestUpdate();
        }
    }

    // -- history ("Verlauf") -------------------------------------------------------------

    private readonly pager = new Pager<TaskHistoryPage, TaskInfo>(this, "task/history", (page) => page.tasks);
    /** Start of the period, fixed per filter choice so the source key stays the same. */
    private since = 0;
    private sinceKey = "";

    private historyParams(): Record<string, unknown> {
        const period = PERIODS.find((p) => p.key === filter.period);
        const key = `${filter.period}|${filter.type}|${filter.onlyErrors}|${filter.observed}|${this.ctx.instanceId ?? ""}`;
        if (key !== this.sinceKey) {
            this.sinceKey = key;
            this.since = Date.now() - (period?.ms ?? 7 * DAY_MS);
        }
        const params: Record<string, unknown> = { limit: PAGE_SIZE, since: this.since };
        if (this.ctx.instanceId) params.instance_id = this.ctx.instanceId;
        if (filter.type) params.types = [filter.type];
        if (filter.onlyErrors) params.only_errors = true;
        if (filter.observed) params.include_observed = true;
        return params;
    }

    private renderHistory(): TemplateResult {
        const { i18n, store } = this.ctx;
        const list = this.watch(store.query<TaskList>("task/list")).data;
        const types = (list?.types ?? []).map((t) => t.name);
        const params = this.historyParams();
        this.pager.use(params);
        const state = this.watch(store.query<TaskHistoryPage>("task/history", params));
        const first = state.data;
        const shown = new Set((first?.tasks ?? []).map((t) => t.id));
        // New tasks push older ones onto the next page: show each one once.
        const tasks = [...(first?.tasks ?? []), ...this.pager.older.filter((t) => !shown.has(t.id))];
        const set = (change: Partial<typeof filter>) => {
            Object.assign(filter, change);
            this.sinceKey = "";
            this.requestUpdate();
        };
        const chip = (label: string, pressed: boolean, change: Partial<typeof filter>) =>
            html`<button class="chip" aria-pressed=${pressed ? "true" : "false"} @click=${() => set(change)}>${label}</button>`;
        return html`<div class="stack">
            ${
                store.status.state.data?.mode === "replay"
                    ? banner("info", mdiInformationOutline, i18n.t("banner.replay"))
                    : nothing
            }
            <azd-card>
                <div class="filters" role="group" aria-label=${i18n.t("tasks.filter.label")}>
                    ${chip(i18n.t("tasks.filter.all"), !filter.type, { type: "" })}
                    ${types.map((t) => chip(taskTypeLabel(i18n, t), filter.type === t, { type: t }))}
                    <span class="sep"></span>
                    <button
                        class="chip"
                        aria-pressed=${filter.onlyErrors ? "true" : "false"}
                        @click=${() => set({ onlyErrors: !filter.onlyErrors })}
                    >
                        ${i18n.t("tasks.filter.errors")}
                    </button>
                    <button
                        class="chip"
                        aria-pressed=${filter.observed ? "true" : "false"}
                        @click=${() => set({ observed: !filter.observed })}
                    >
                        ${i18n.t("tasks.filter.observed")}
                    </button>
                    ${PERIODS.map((p) => chip(i18n.t(`tasks.period.${p.key}`), filter.period === p.key, { period: p.key }))}
                </div>
            </azd-card>
            <azd-card class=${state.stale ? "stale" : ""}>
                ${
                    !first
                        ? this.loadError(state.error)
                        : tasks.length === 0
                          ? html`<p class="muted empty">${i18n.t("tasks.history.none")}</p>`
                          : html`<ul class="history">
                                <li class="head" aria-hidden="true">
                                    <span>${i18n.t("tasks.col.time")}</span><span>${i18n.t("tasks.col.type")}</span
                                    ><span>${i18n.t("tasks.col.scope")}</span><span class="num">${i18n.t("tasks.col.duration")}</span
                                    ><span>${i18n.t("tasks.col.result")}</span><span></span>
                                </li>
                                ${tasks.map((t) => this.renderHistoryRow(t))}
                            </ul>`
                }
                ${this.pager.renderMore(first, i18n.t("tasks.more"))}
                <p class="muted small">${i18n.t("tasks.history.explain")}</p>
                ${first && !first.persistent ? html`<p class="muted small">${i18n.t("tasks.not_persistent")}</p>` : nothing}
            </azd-card>
        </div>`;
    }

    private renderHistoryRow(task: TaskInfo): TemplateResult {
        const { i18n } = this.ctx;
        const at = task.finished_at ?? task.created_at;
        const route = this.resultRoute(task);
        const observed = task.origin === "observed";
        const origin = observed ? i18n.t("tasks.origin.observed") : i18n.t("tasks.origin.azd");
        const instance = this.instanceName(task.instance_id);
        const result = this.resultText(task);
        const times = this.times(task);
        return html`<li>
            <span><time datetime=${new Date(at).toISOString()}>${i18n.dateTime(at)}</time></span>
            <span><strong>${this.label(task)}</strong></span>
            <span class="wide"
                >${this.scope(task)}
                <div class="muted small">${origin}${instance ? ` · ${instance}` : ""}</div></span
            >
            <span class="num">${observed ? i18n.t("tasks.duration.observed") : this.duration(task.times.total_ms)}</span>
            <span class="wide"
                ><span class="result"
                    ><span class="dot ${this.dot(task)}" aria-hidden="true"></span>${this.stateText(task)}${result ? ` · ${result}` : ""}</span
                >${times ? html`<div class="muted small">${times}</div>` : nothing}</span
            >
            <span
                >${
                    route
                        ? html`<a
                              class="link"
                              href=${routePath(route, this.ctx.platform.basePath)}
                              aria-label=${i18n.t("tasks.details_label", { task: `${this.label(task)} · ${this.scope(task)}` })}
                              @click=${(e: MouseEvent) => followLink(this.ctx, e, route)}
                              >${i18n.t("tasks.details")}</a
                          >`
                        : nothing
                }</span
            >
        </li>`;
    }
}
