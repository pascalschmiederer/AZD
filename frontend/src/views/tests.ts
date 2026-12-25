// "Tests": device, router and wake-up tests, the end-to-end test, routing
// tables on demand and the background checks. Everything is decided by the core
// (test/status, task/get, test/failures); the page starts, cancels and shows. Nothing is
// sent without a click. Templates: input/entwuerfe/seiten/tests-*.

import { css, html, nothing, type TemplateResult } from "lit";
import {
    CODE_NAMES,
    type DevicesResult,
    type E2eResult,
    isTestType,
    resultOf,
    type TestAnswer,
    type TestFailures,
    type TestRow,
    type TestStart,
    type TestStatus,
    type WakeResult,
} from "../api/test-types.ts";
import { ApiCallError, type DeviceEntry, type TaskInfo } from "../api/types.ts";
import { cssProps } from "../components/css-props.ts";
import { appLink } from "../components/links.ts";
import { SafeElement } from "../components/safe-element.ts";
import { banner, inputChecked, inputValue, options as selectOptions } from "../components/ui.ts";
import type { AppContext } from "../context.ts";
import { mdiAccessPoint, mdiInformationOutline, mdiPlay, mdiSleep, mdiSpeedometer } from "../icons.ts";
import type { Route } from "../router.ts";
import { shared } from "../styles.ts";
import { ask, callErrorText, impactBadge, loadingLine, writeState } from "./actions.ts";
import { deviceName } from "./device-format.ts";
import { taskBarStyles, taskTypeLabel } from "./tasks.ts";

type Kind = "device" | "network" | "wake";
type Message = { phase: "ok" | "warn" | "bad"; text: string; route?: Route } | null;

const DAY_MS = 86_400_000;
const START: Record<Kind, string> = {
    device: "test/device/start",
    network: "test/network/start",
    wake: "test/wake/start",
};
/** Input errors of the core that send the user to the other test. */
const REDIRECTS = ["mains_device", "not_readable", "needs_collector", "no_routers"];
/** Codes that say why a device was not asked; shown as text, not as a radio code. */
const NOT_ASKED = ["not_readable", "needs_collector"];

/** Choice on the page; kept while the page is open. ``routers``: selection of the
 * router test (empty: all routers). */
const choice: { kind: Kind; ieee: string; routers: Set<string>; pickOpen: boolean } = {
    kind: "device",
    ieee: "",
    routers: new Set(),
    pickOpen: false,
};

// -- shared helpers (page and device detail) ---------------------------------------------

/** Stacks of the coordinator status in failure codes (``zstack:0xcd``). */
const STACK_NAMES: Readonly<Record<string, string>> = { zstack: "Z-Stack" };

/** Name of a failure code: protocol name plus the coordinator status ("NWK_NO_ROUTE (0xcd)"). */
export function codeName(code: string, status: string | null): string {
    const stack = status?.includes(":") ? status.split(":")[0] : null;
    // A coordinator status AZD does not classify ("other") is named by its stack.
    const name = CODE_NAMES[code] ?? (code === "other" && stack ? (STACK_NAMES[stack] ?? stack) : code);
    const hex = status?.includes(":") ? status.split(":").pop() : status;
    return hex ? `${name} (${hex})` : name;
}

/** Readable reason of a failure code; ``status``: coordinator status, if known. */
function codeText(ctx: AppContext, code: string, status: string | null = null): string {
    const { i18n } = ctx;
    if (code === "other" && status?.includes(":")) return i18n.t("tests.code.other_status");
    if (i18n.has(`tests.code.${code}`)) return i18n.t(`tests.code.${code}`);
    return i18n.textOr(`read.reason.${code}`, code);
}

/** How a device was asked: the collector's read channel or a visible fallback. */
function queryLine(ctx: AppContext, query: string | null | undefined): TemplateResult | typeof nothing {
    if (query !== "collector_read" && query !== "basic_read" && query !== "property") return nothing;
    return html`<p class="line">${ctx.i18n.t(`tests.query.${query}`)}</p>`;
}

function ms(ctx: AppContext, value: number | null | undefined): string {
    return value === null || value === undefined ? "–" : ctx.i18n.withUnit(Math.round(value), "unit.ms");
}

/** One chip per query: answer time, or the failure code. */
function answerChips(ctx: AppContext, answers: TestAnswer[]): TemplateResult {
    return html`<span class="answers">
        ${answers.map((a) =>
            a.ok
                ? html`<span class="chip ok">${ms(ctx, a.ms)}</span>`
                : NOT_ASKED.includes(a.code ?? "")
                  ? html`<span class="chip">${codeText(ctx, a.code ?? "")}</span>`
                  : html`<span class="chip bad" title=${codeText(ctx, a.code ?? "timeout", a.status)}
                        >${codeName(a.code ?? "timeout", a.status)}</span
                    >`,
        )}
    </span>`;
}

/** Text of the verdict by the device's profile. */
function verdictText(ctx: AppContext, row: TestRow): { cls: string; text: string } {
    const { i18n } = ctx;
    const v = row.verdict;
    if (!v) return { cls: "", text: "" };
    const flags = v.flags.map((f) => i18n.textOr(`tests.flag.${f}`, f));
    if (v.passed === false) return { cls: "bad", text: flags.join(" · ") || i18n.t("tests.verdict.failed") };
    if (v.insufficient) return { cls: "", text: i18n.t("tests.verdict.insufficient") };
    if (flags.length) return { cls: "warn", text: flags.join(" · ") };
    return { cls: "ok", text: i18n.t("tests.verdict.passed") };
}

/** Why a device did not answer: code, its meaning, and "probably offline". */
function reasonText(ctx: AppContext, row: TestRow): string {
    const { i18n } = ctx;
    if (!row.reason) return "";
    if (NOT_ASKED.includes(row.reason.code)) return codeText(ctx, row.reason.code);
    const parts = [codeName(row.reason.code, row.reason.status), codeText(ctx, row.reason.code, row.reason.status)];
    if (row.offline_suspected) parts.push(i18n.t("tests.offline_suspected"));
    return parts.join(" · ");
}

function hintsText(ctx: AppContext, row: TestRow): string {
    const { i18n } = ctx;
    return row.hints.map((h) => i18n.textOr(`tests.hint.${h.code}`, h.code)).join(" · ");
}

/** Readable text of a refused start. */
function refusalText(ctx: AppContext, answer: TestStart): string {
    const { i18n } = ctx;
    const reason = answer.reason ?? "unknown";
    const retry = answer.retry_at ? i18n.dateTime(answer.retry_at) : "–";
    const task = answer.task ? taskTypeLabel(i18n, answer.task.type) : "";
    return i18n.has(`tests.refused.${reason}`)
        ? i18n.t(`tests.refused.${reason}`, { time: retry, task })
        : i18n.t("tests.refused.other", { reason });
}

/** Text of a failed start; input errors of the core with a known prefix get their own text. */
function startErrorText(ctx: AppContext, err: unknown): string {
    const prefix = err instanceof ApiCallError ? (err.message.split(":")[0] ?? "") : "";
    if (REDIRECTS.includes(prefix)) return ctx.i18n.t(`tests.error.${prefix}`);
    return callErrorText(ctx, err);
}

async function startTest(ctx: AppContext, command: string, params: Record<string, unknown>): Promise<Message> {
    try {
        const answer = await ctx.platform.client.call<TestStart>(command, params);
        if (answer.started && answer.task)
            return {
                phase: "ok",
                text: ctx.i18n.t("tests.started"),
                route: { view: "tests", taskId: answer.task.id },
            };
        return {
            phase: "warn",
            text: refusalText(ctx, answer),
            route: answer.task ? { view: "tests", taskId: answer.task.id } : undefined,
        };
    } catch (err) {
        return { phase: "bad", text: startErrorText(ctx, err) };
    }
}

function renderMessage(ctx: AppContext, message: Message, task?: TaskInfo | null): TemplateResult | typeof nothing {
    if (!message) return nothing;
    const phase = message.phase === "ok" ? "confirmed" : message.phase === "warn" ? "pending" : "error";
    // A started test follows its task: "Test läuft", then "Test fertig" (real test 2026-12-23).
    const text =
        message.phase === "ok" && task
            ? ctx.i18n.t("tests.task_state", { state: ctx.i18n.t(`tasks.state.${task.state}`) })
            : message.text;
    return html`<p class="action-status ${phase}" role="status" aria-live="polite">
        ${text}
        ${message.route ? html` · ${appLink(ctx, message.route, ctx.i18n.t("tests.show"))}` : nothing}
    </p>`;
}

const styles = css`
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
    h3 {
        margin: 12px 0 4px;
        font-size: 1rem;
        font-weight: 500;
    }
    .answers {
        display: inline-flex;
        flex-wrap: wrap;
        gap: 4px;
    }
    .answers .chip {
        font-variant-numeric: tabular-nums;
    }
    .line {
        color: var(--secondary-text-color, #616161);
        font-size: 0.9rem;
        overflow-wrap: anywhere;
    }
    .buttons {
        display: flex;
        gap: 8px;
        flex-wrap: wrap;
        align-items: center;
        margin-top: 12px;
    }
    .verdict.ok {
        color: var(--success-color, #2e7d32);
    }
    .verdict.warn {
        color: color-mix(in srgb, var(--warning-color, #f9a825) 60%, var(--primary-text-color, #212121));
    }
    .verdict.bad {
        color: color-mix(in srgb, var(--error-color, #db4437) 70%, var(--primary-text-color, #212121));
    }
`;

// -- page "Tests" --------------------------------------------------------------------------

export class AzdTests extends SafeElement {
    static override properties = { ...SafeElement.properties, taskId: { type: String } };
    taskId = "";

    private message: Message = null;
    private showAll = false;
    private readonly cancelling = new Set<string>();
    /** A query is waiting for its answer: the waited time is shown and ticks. */
    private ticking = false;
    private timer: ReturnType<typeof setInterval> | null = null;
    /** Per task: server time ``since`` of the running query and the local time it was
     * first seen, so the waited time counts on the browser's clock. */
    private readonly seen = new Map<string, { since: number; local: number; base: number }>();
    /** Start of the failure period, fixed while the page is open (stable source key). */
    private readonly since = Math.floor((Date.now() - 7 * DAY_MS) / 3_600_000) * 3_600_000;

    static override styles = [
        shared,
        styles,
        taskBarStyles,
        css`
            .tiles {
                display: grid;
                grid-template-columns: repeat(3, minmax(0, 1fr));
                gap: 8px;
            }
            .tile {
                display: flex;
                flex-direction: column;
                gap: 4px;
                padding: 12px;
                border: 1px solid var(--divider-color, #e0e0e0);
                border-radius: 12px;
                background: none;
                color: var(--primary-text-color, #212121);
                font: inherit;
                text-align: left;
                cursor: pointer;
            }
            .tile[aria-pressed="true"] {
                border-color: var(--primary-color, #03a9f4);
                background: var(--sidebar-selected-background-color, rgba(3, 169, 244, 0.12));
            }
            .tile .small {
                color: var(--secondary-text-color, #616161);
            }
            .start {
                display: flex;
                flex-wrap: wrap;
                gap: 8px;
                align-items: center;
                margin-top: 12px;
            }
            .start select {
                min-height: 36px;
                min-width: 220px;
                max-width: 100%;
                font: inherit;
            }
            ul.list {
                list-style: none;
                margin: 0;
                padding: 0;
            }
            ul.list > li {
                padding: 12px 0;
                border-bottom: 1px solid var(--divider-color, #e0e0e0);
            }
            ul.list > li:last-child {
                border-bottom: none;
            }
            .row {
                display: flex;
                gap: 8px 16px;
                align-items: center;
                flex-wrap: wrap;
            }
            /* Text keeps at least 16em; a button that does not fit moves below it (phones). */
            .row .grow {
                flex: 1 1 16em;
                min-width: 0;
                overflow-wrap: anywhere;
            }
            .kpis {
                display: grid;
                grid-template-columns: repeat(4, minmax(0, 1fr));
                gap: 8px;
                margin: 8px 0 12px;
            }
            .kpi {
                padding: 8px 12px;
                border: 1px solid var(--divider-color, #e0e0e0);
                border-radius: 12px;
            }
            .kpi .value {
                font-size: 1.3rem;
                font-weight: 500;
                font-variant-numeric: tabular-nums;
            }
            table {
                width: 100%;
                border-collapse: collapse;
            }
            th,
            td {
                text-align: left;
                padding: 8px 8px 8px 0;
                border-bottom: 1px solid var(--divider-color, #e0e0e0);
                vertical-align: top;
                overflow-wrap: anywhere;
            }
            th {
                white-space: nowrap;
                color: var(--secondary-text-color, #616161);
                font-weight: 500;
                font-size: 0.9rem;
            }
            td.num {
                font-variant-numeric: tabular-nums;
                white-space: nowrap;
            }
            .medianbar {
                display: block;
                height: 6px;
                margin-top: 4px;
                border-radius: 3px;
                background: var(--primary-color, #03a9f4);
                max-width: 100%;
            }
            button.more {
                display: none;
            }
            .row.spaced {
                margin-top: 12px;
            }
            label.switch {
                display: inline-flex;
                gap: 8px;
                align-items: center;
                min-height: 36px;
            }
            @media (max-width: 700px) {
                .kpis {
                    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
                }
                .tiles {
                    grid-template-columns: minmax(0, 1fr);
                }
                table:not(.all) tr.fine {
                    display: none;
                }
                button.more {
                    display: inline-flex;
                }
                thead {
                    display: none;
                }
                tr {
                    display: grid;
                    grid-template-columns: minmax(0, 1fr) auto;
                    border-bottom: 1px solid var(--divider-color, #e0e0e0);
                }
                td {
                    border-bottom: none;
                }
                td.wide {
                    grid-column: 1 / -1;
                }
            }
        `,
    ];

    private instanceId(): string {
        return this.ctx.instanceId ?? this.ctx.store.status.state.data?.instances[0]?.id ?? "";
    }

    private devices(instanceId: string): DeviceEntry[] {
        return this.watch(this.ctx.store.query<DeviceEntry[]>("device/list", { instance_id: instanceId })).data ?? [];
    }

    private name(ieee: string): string {
        const device = this.devices(this.instanceId()).find((d) => d.ieee === ieee);
        return deviceName(this.ctx.i18n, device?.name ?? null, ieee);
    }

    override connectedCallback(): void {
        super.connectedCallback();
        this.timer = setInterval(() => {
            if (this.ticking) this.requestUpdate();
        }, 1000);
    }

    override disconnectedCallback(): void {
        super.disconnectedCallback();
        if (this.timer) clearInterval(this.timer);
        this.timer = null;
    }

    protected renderSafe(): TemplateResult {
        const { i18n, store } = this.ctx;
        const instanceId = this.instanceId();
        this.ticking = false;
        if (!instanceId) return html`<p class="muted">${i18n.t("state.loading")}</p>`;
        // Impact labels come from system/info.
        this.watch(store.query("system/info"));
        const state = this.watch(store.query<TestStatus>("test/status", { instance_id: instanceId }));
        const status = state.data;
        if (!status) return loadingLine(this.ctx, state.error, { failed: null, reason: "call" });
        const instances = store.status.state.data?.instances ?? [];
        const instance =
            !this.ctx.instanceId && instances.length > 1 ? instances.find((i) => i.id === instanceId)?.name : null;
        return html`<p class="muted">
                ${i18n.t("tests.intro")}${instance ? ` ${i18n.t("tests.instance", { name: instance })}` : ""}
            </p>
            <div class="stack ${state.stale ? "stale" : ""}">
                ${this.renderNotices(status)} ${this.renderStart(status, instanceId)} ${this.renderActive(status)}
                ${this.renderResult(status)} ${this.renderRecent(status)} ${this.renderMore(status, instanceId)}
                ${this.renderBackground(status)} ${this.renderFailures(instanceId)}
                <p class="muted small">
                    ${
                        status.channel === "collector"
                            ? i18n.t("tests.explain_collector")
                            : i18n.t("tests.explain", { channel: status.channel })
                    }
                </p>
            </div>`;
    }

    private renderNotices(status: TestStatus): TemplateResult | typeof nothing {
        const { i18n } = this.ctx;
        const mode = writeState(this.ctx);
        if (status.replay || mode === "replay") return banner("info", mdiInformationOutline, i18n.t("tests.replay"));
        if (mode === "read_only") return banner("info", mdiInformationOutline, i18n.t("tests.read_only"));
        return nothing;
    }

    // -- "Test starten" -------------------------------------------------------------------

    private options(instanceId: string, kind: Kind): DeviceEntry[] {
        const list = this.devices(instanceId).filter(
            (d) => d.in_inventory && d.type !== "Coordinator" && d.disabled !== true,
        );
        const wanted =
            kind === "wake"
                ? list.filter((d) => d.battery_powered === true)
                : list.filter((d) => d.battery_powered !== true);
        return wanted.sort((a, b) => (a.name ?? a.ieee).localeCompare(b.name ?? b.ieee));
    }

    /** Routers the router test may ask (like the core: mains powered, not disabled). */
    private routerOptions(instanceId: string): DeviceEntry[] {
        return this.options(instanceId, "device").filter((d) => d.type === "Router");
    }

    /** Chosen routers that still exist; empty: all routers. */
    private chosenRouters(instanceId: string): string[] {
        const known = new Set(this.routerOptions(instanceId).map((d) => d.ieee));
        return [...choice.routers].filter((ieee) => known.has(ieee));
    }

    private renderStart(status: TestStatus, instanceId: string): TemplateResult | typeof nothing {
        const { i18n } = this.ctx;
        if (writeState(this.ctx) !== "write" || status.replay) return nothing;
        const tile = (kind: Kind, icon: string, help: string) =>
            html`<button
                class="tile"
                aria-pressed=${choice.kind === kind ? "true" : "false"}
                @click=${() => {
                    choice.kind = kind;
                    choice.ieee = "";
                    this.message = null;
                    this.requestUpdate();
                }}
            >
                <strong><azd-icon .path=${icon}></azd-icon> ${i18n.t(`tests.kind.${kind}`)}</strong>
                <span class="small">${help}</span>
            </button>`;
        const devices = choice.kind === "network" ? [] : this.options(instanceId, choice.kind);
        if (choice.kind !== "network" && !devices.some((d) => d.ieee === choice.ieee))
            choice.ieee = devices[0]?.ieee ?? "";
        const retry = status.network_test_retry_at;
        const locked = choice.kind === "network" && retry !== null && retry > Date.now();
        const chosen = choice.kind === "network" ? this.chosenRouters(instanceId) : [];
        return html`<azd-card>
            <h2>${i18n.t("tests.start.title")}</h2>
            <div class="tiles" role="group" aria-label=${i18n.t("tests.start.kind")}>
                ${tile("device", mdiPlay, i18n.t("tests.kind.device_help", { queries: status.limits.queries }))}
                ${tile(
                    "network",
                    mdiAccessPoint,
                    i18n.t("tests.kind.network_help", { routers: status.routers, offline: status.routers_offline }),
                )}
                ${tile("wake", mdiSleep, i18n.t("tests.kind.wake_help", { samples: status.limits.wake_samples }))}
            </div>
            <div class="start">
                ${this.renderTarget(status, chosen, devices)}
                <button
                    class="btn"
                    ?disabled=${this.busy || locked || (choice.kind !== "network" && !choice.ieee)}
                    @click=${() => this.start(instanceId)}
                >
                    <azd-icon .path=${mdiPlay}></azd-icon>${i18n.t("tests.start.button")}
                    ${impactBadge(this.ctx, START[choice.kind])}
                </button>
            </div>
            <p class="line">
                ${this.radioText(status)}
                ${locked && retry ? html` · ${i18n.t("tests.refused.too_soon", { time: i18n.dateTime(retry) })}` : nothing}
            </p>
            ${this.renderKindNotes(status, instanceId)}
            ${renderMessage(this.ctx, this.message, this.startedTask())}
        </azd-card>`;
    }

    /** Target of the test: the number of routers of the network test, or the device to test. */
    private renderTarget(status: TestStatus, chosen: string[], devices: DeviceEntry[]): TemplateResult {
        const { i18n } = this.ctx;
        if (choice.kind === "network")
            return html`<span class="grow" role="status"
                >${
                    chosen.length
                        ? i18n.t("tests.start.routers_chosen", { count: chosen.length })
                        : i18n.t("tests.start.routers", { count: status.routers })
                }</span
            >`;
        return html`<label>
            <span class="visually-hidden">${i18n.t("tests.start.device")}</span>
            <select
                aria-label=${i18n.t("tests.start.device")}
                .value=${choice.ieee}
                @change=${(e: Event) => {
                    choice.ieee = inputValue(e);
                    this.requestUpdate();
                }}
            >
                ${selectOptions(
                    devices.map((d) => [d.ieee, deviceName(i18n, d.name, d.ieee)]),
                    choice.ieee,
                )}
            </select>
        </label>`;
    }

    private radioText(status: TestStatus): string {
        const { i18n } = this.ctx;
        const radio = status.radio;
        if (!radio) return i18n.t("tests.radio.free");
        return i18n.t("tests.radio.busy", {
            task: taskTypeLabel(i18n, radio.type ?? ""),
            since: radio.since ? i18n.ago(radio.since) : "–",
        });
    }

    /** Router choice and note of the network test, free slots of the wake test. */
    private renderKindNotes(status: TestStatus, instanceId: string): TemplateResult | typeof nothing {
        const { i18n } = this.ctx;
        if (choice.kind === "network")
            return html`${this.renderRouterPick(instanceId)}
                <p class="line">${i18n.t("tests.start.network_note")}</p>`;
        if (choice.kind === "wake")
            return html`<p class="line">
                ${i18n.t("tests.wake.slots", { used: status.wake_slots.used, limit: status.wake_slots.limit })}
            </p>`;
        return nothing;
    }

    /** The task of the test started here, followed live; ``null`` without one. */
    private startedTask(): TaskInfo | null {
        const id = this.message?.phase === "ok" ? this.message.route?.taskId : undefined;
        if (!id) return null;
        return this.watch(this.ctx.store.query<TaskInfo>("task/get", { id })).data ?? null;
    }

    /** Selection of single routers for the router test (API: ``ieees``). */
    private renderRouterPick(instanceId: string): TemplateResult {
        const { i18n } = this.ctx;
        return html`<details
            class="pick"
            .open=${choice.pickOpen}
            @toggle=${(e: Event) => {
                choice.pickOpen = (e.target as HTMLDetailsElement).open;
            }}
        >
            <summary>${i18n.t("tests.start.pick_routers")}</summary>
            <p class="line">${i18n.t("tests.start.pick_hint")}</p>
            <azd-device-picker
                .i18n=${i18n}
                .devices=${this.routerOptions(instanceId)}
                .selected=${choice.routers}
                @selection-changed=${(e: CustomEvent<Set<string>>) => {
                    choice.routers = e.detail;
                    this.requestUpdate();
                }}
            ></azd-device-picker>
        </details>`;
    }

    private async start(instanceId: string): Promise<void> {
        if (this.busy) return;
        const { i18n } = this.ctx;
        if (choice.kind === "network") {
            const title = i18n.t("tests.network.confirm_title");
            if (
                !(await ask(this.ctx, {
                    title,
                    text: i18n.t("tests.network.confirm_text"),
                    confirm: i18n.t("tests.start.button"),
                }))
            )
                return;
        }
        const params: Record<string, unknown> = { instance_id: instanceId };
        if (choice.kind !== "network") params.ieee = choice.ieee;
        else {
            const chosen = this.chosenRouters(instanceId);
            if (chosen.length) params.ieees = chosen;
        }
        await this.run(START[choice.kind], params);
    }

    private async run(command: string, params: Record<string, unknown>): Promise<void> {
        this.message = null;
        await this.whileBusy(async () => {
            this.message = await startTest(this.ctx, command, params);
            if (this.message?.phase === "ok" && this.message.route) this.ctx.navigate(this.message.route);
        });
    }

    // -- running tests and the wake-up queue ------------------------------------------------

    private renderActive(status: TestStatus): TemplateResult {
        const { i18n } = this.ctx;
        const others = status.tasks.filter((t) => t.type !== "wake_test");
        const wake = [...status.tasks.filter((t) => t.type === "wake_test"), ...status.wake_reads];
        const card = (title: string, line: string, tasks: TaskInfo[]) =>
            tasks.length
                ? html`<azd-card>
                      <h2>${title}</h2>
                      ${line ? html`<p class="line">${line}</p>` : nothing}
                      <ul class="list">
                          ${tasks.map((t) => this.renderTask(t))}
                      </ul>
                  </azd-card>`
                : nothing;
        return html`${card(i18n.t("tests.running"), "", others)}
        ${card(
            i18n.t("tests.wake.title"),
            i18n.t("tests.wake.slots", { used: status.wake_slots.used, limit: status.wake_slots.limit }),
            wake,
        )}`;
    }

    private scope(task: TaskInfo): string {
        const ieee = task.target.ieee;
        if (typeof ieee === "string") return this.name(ieee);
        if (task.type === "network_test") {
            const count = task.target.devices;
            return task.target.selection === true && typeof count === "number"
                ? this.ctx.i18n.t("tests.scope.selection", { count })
                : this.ctx.i18n.t("tests.scope.routers");
        }
        return this.ctx.i18n.t("tasks.scope.network");
    }

    /** What the test is doing right now: waiting for the device, the radio, an answer. */
    private phaseText(task: TaskInfo): string {
        const { i18n } = this.ctx;
        const p = (task.progress ?? {}) as Record<string, unknown>;
        const until = typeof p.expires_at === "number" ? i18n.dateTime(p.expires_at) : "–";
        if (task.wait) return this.waitText(task.wait, until);
        const timeoutMs = typeof p.timeout_ms === "number" ? p.timeout_ms : null;
        const timeout = timeoutMs !== null ? ms(this.ctx, timeoutMs) : "–";
        // Waited time of the running query (not only its limit); ticks every second.
        const waitedMs =
            typeof p.since === "number"
                ? this.waited(task.id, p.since, (timeoutMs ?? 0) + Number(p.late_ms ?? 0))
                : null;
        if (waitedMs !== null) this.ticking = true;
        const waited = waitedMs !== null ? i18n.withUnit(Math.floor(waitedMs / 1000), "unit.s") : "–";
        if (p.phase === "answer") return i18n.t("tests.phase.answer", { waited, timeout, until });
        if (typeof p.ieee === "string" && typeof p.query === "number")
            return this.queryText(p, p.ieee, p.query, { waited, timeout, waitedMs, timeoutMs });
        return i18n.t(`tasks.state.${task.state}`);
    }

    /** The test waits for something outside it: a sleeping device, the radio, another reason. */
    private waitText(wait: NonNullable<TaskInfo["wait"]>, until: string): string {
        const { i18n } = this.ctx;
        if (wait.code === "device_asleep") {
            const sample = typeof wait.sample === "number" ? wait.sample : null;
            return sample !== null
                ? i18n.t("tests.phase.wake", { sample, samples: Number(wait.samples ?? 0), until })
                : i18n.t("tasks.wait.device_asleep", {
                      until: typeof wait.expires_at === "number" ? i18n.dateTime(wait.expires_at) : "–",
                  });
        }
        if (wait.code === "radio_busy")
            return i18n.t("tasks.wait.radio_busy", { task: taskTypeLabel(i18n, String(wait.type ?? "")) });
        return i18n.textOr(`tasks.wait.${wait.code}`, wait.code);
    }

    /** One query of the test is running. */
    private queryText(
        p: Record<string, unknown>,
        ieee: string,
        index: number,
        time: { waited: string; timeout: string; waitedMs: number | null; timeoutMs: number | null },
    ): string {
        const { i18n } = this.ctx;
        const { waitedMs, timeoutMs } = time;
        const query = {
            device: this.name(ieee),
            query: index,
            queries: Number(p.queries ?? 0),
            waited: time.waited,
            timeout: time.timeout,
        };
        const lateMs = typeof p.late_ms === "number" ? p.late_ms : 0;
        // After the time limit the query waits a little longer for a late message of
        // Zigbee2MQTT (not for routers already offline at the start).
        if (waitedMs !== null && timeoutMs !== null && lateMs > 0 && waitedMs > timeoutMs) {
            const left = Math.max(0, Math.ceil((timeoutMs + lateMs - waitedMs) / 1000));
            return i18n.t("tests.phase.query_late", { ...query, left: i18n.withUnit(left, "unit.s") });
        }
        return i18n.t("tests.phase.query", query);
    }

    /** Waited time of a query: counted locally from its first sighting; only that first
     * value comes from the clocks of server and browser, bounded by the longest wait. */
    private waited(taskId: string, since: number, longest: number): number {
        const now = Date.now();
        let entry = this.seen.get(taskId);
        if (entry?.since !== since) {
            entry = { since, local: now, base: Math.min(Math.max(0, now - since), longest) };
            this.seen.set(taskId, entry);
        }
        return entry.base + (now - entry.local);
    }

    private renderTask(task: TaskInfo): TemplateResult {
        const { i18n } = this.ctx;
        const progress = task.progress;
        const result = resultOf(task);
        const samples = result?.kind === "wake" ? (result.device.samples ?? []) : [];
        const label = `${taskTypeLabel(i18n, task.type)} · ${this.scope(task)}`;
        const route: Route = isTestType(task.type)
            ? { view: "tests", taskId: task.id }
            : { view: "device", instanceId: task.instance_id, ieee: String(task.target.ieee ?? "") };
        return html`<li>
            <div class="row">
                <div class="grow">
                    <strong>${label}</strong>
                    <span class="impact impact-${task.impact}" title=${i18n.t(`impact.${task.impact}.help`)}
                        >${i18n.t(`impact.${task.impact}`)}</span
                    >
                    <div class="line">
                        ${this.phaseText(task)} ·
                        ${i18n.t("tasks.started", { time: i18n.dateTime(task.started_at ?? task.created_at) })}
                    </div>
                    ${
                        task.type === "wake_test"
                            ? html`<div class="answers" role="group" aria-label=${i18n.t("tests.wake.samples")}>
                                  ${samples.map((s) =>
                                      s.ok
                                          ? html`<span class="chip ok">${ms(this.ctx, s.ms)}</span>`
                                          : html`<span class="chip bad">${codeName(s.code ?? "timeout", s.status)}</span>`,
                                  )}
                                  ${Array.from(
                                      { length: Math.max(0, (progress?.total ?? 0) - samples.length) },
                                      () => html`<span class="chip">${i18n.t("tests.wake.open")}</span>`,
                                  )}
                              </div>`
                            : nothing
                    }
                </div>
                <div class="buttons">
                    ${appLink(this.ctx, route, i18n.t("tests.details"), "btn secondary")} ${this.renderCancel(task, label)}
                </div>
            </div>
            ${
                progress && progress.total > 0
                    ? html`<progress
                          class="bar"
                          aria-label=${i18n.t("tasks.progress_label", { task: label })}
                          max=${progress.total}
                          .value=${progress.done}
                      ></progress>`
                    : nothing
            }
        </li>`;
    }

    private renderCancel(task: TaskInfo, label: string): TemplateResult | typeof nothing {
        const { i18n } = this.ctx;
        if (writeState(this.ctx) !== "write") return nothing;
        return html`<button
            class="btn secondary cancel"
            ?disabled=${this.cancelling.has(task.id)}
            aria-label=${i18n.t("tasks.cancel_label", { task: label })}
            @click=${() => this.cancel(task)}
        >
            ${i18n.t("tasks.cancel")}
        </button>`;
    }

    private async cancel(task: TaskInfo): Promise<void> {
        if (this.cancelling.has(task.id)) return;
        this.cancelling.add(task.id);
        this.requestUpdate();
        try {
            await this.ctx.platform.client.call("task/cancel", { id: task.id });
        } catch (err) {
            this.message = { phase: "bad", text: callErrorText(this.ctx, err) };
        } finally {
            this.cancelling.delete(task.id);
            this.requestUpdate();
        }
    }

    // -- result of one test -----------------------------------------------------------------

    private renderResult(status: TestStatus): TemplateResult | typeof nothing {
        const { i18n } = this.ctx;
        let task: TaskInfo | null = null;
        if (this.taskId) {
            const state = this.watch(this.ctx.store.query<TaskInfo>("task/get", { id: this.taskId }));
            if (!state.data)
                return html`<azd-card>${loadingLine(this.ctx, state.error, { failed: null, reason: "call" })}</azd-card>`;
            task = state.data;
        } else {
            task = status.recent[0] ?? null;
        }
        if (!task) return nothing;
        const result = resultOf(task);
        const running = task.state === "running" || task.state === "waiting";
        const heading = `${taskTypeLabel(i18n, task.type)} · ${this.scope(task)}`;
        const ended = task.finished_at
            ? i18n.t("tests.result.finished", { time: i18n.dateTime(task.finished_at) })
            : i18n.t(`tasks.state.${task.state}`);
        const reason =
            task.reason && task.state !== "succeeded"
                ? i18n.textOr(`tasks.reason.${task.reason.code}`, codeText(this.ctx, task.reason.code))
                : "";
        return html`<azd-card>
            <h2>${running ? i18n.t("tests.result.partial") : i18n.t("tests.result.title")} · ${heading}</h2>
            <p class="line">${ended}${reason ? ` · ${reason}` : ""}</p>
            ${
                !result
                    ? html`<p class="muted">${i18n.t("tests.result.none")}</p>`
                    : result.kind === "devices"
                      ? task.type === "device_test"
                          ? this.renderDevice(task, result)
                          : this.renderNetwork(result)
                      : result.kind === "wake"
                        ? this.renderWake(task, result)
                        : this.renderE2e(result)
            }
        </azd-card>`;
    }

    private renderDevice(task: TaskInfo, result: DevicesResult): TemplateResult {
        const { i18n } = this.ctx;
        const row = result.rows[0];
        if (!row) return html`<p class="muted">${i18n.t("tests.result.none")}</p>`;
        const verdict = verdictText(this.ctx, row);
        const hints = hintsText(this.ctx, row);
        return html`<p>${answerChips(this.ctx, row.answers)}</p>
            <p>
                ${i18n.t("tests.result.answered", { answered: row.answered, total: row.total })} ·
                ${i18n.t("tests.result.median", { value: ms(this.ctx, row.median_ms) })}
                ${verdict.text ? html` · <span class="verdict ${verdict.cls}">${verdict.text}</span>` : nothing}
            </p>
            ${row.reason ? html`<p class="line">${reasonText(this.ctx, row)}</p>` : nothing}
            ${hints ? html`<p class="line">${i18n.t("tests.result.hint", { text: hints })}</p>` : nothing}
            ${queryLine(this.ctx, row.query)}
            ${row.channel_lost ? html`<p class="line">${i18n.t("tests.query.channel_lost")}</p>` : nothing}
            <div class="buttons">
                ${
                    writeState(this.ctx) === "write" && task.state !== "running" && task.state !== "waiting"
                        ? html`<button
                              class="btn secondary"
                              ?disabled=${this.busy}
                              @click=${() => this.run("test/device/start", { instance_id: task.instance_id, ieee: row.ieee })}
                          >
                              ${i18n.t("tests.again")} ${impactBadge(this.ctx, "test/device/start")}
                          </button>`
                        : nothing
                }
                ${appLink(this.ctx, { view: "device", instanceId: task.instance_id, ieee: row.ieee }, i18n.t("tests.open_device"), "btn secondary")}
            </div>`;
    }

    private renderNetwork(result: DevicesResult): TemplateResult {
        const { i18n } = this.ctx;
        const codes = Object.entries(result.no_answer_reasons).sort((a, b) => b[1] - a[1]);
        const top = codes[0];
        const slowest = Math.max(1, ...result.rows.map((r) => r.median_ms ?? 0));
        const fine = result.rows.filter((r) => r.total > 0 && r.answered === r.total).length;
        const kpi = (label: string, value: string, sub = "") =>
            html`<div class="kpi">
                <div class="small muted">${label}</div>
                <div class="value">${value}</div>
                ${sub ? html`<div class="small muted">${sub}</div>` : nothing}
            </div>`;
        return html`<div class="kpis">
                ${kpi(i18n.t("tests.kpi.answers"), `${result.answered}/${result.total}`)}
                ${kpi(i18n.t("tests.kpi.median"), ms(this.ctx, result.median_ms))}
                ${kpi(i18n.t("tests.kpi.slowest"), ms(this.ctx, result.slowest_ms))}
                ${kpi(
                    i18n.t("tests.kpi.unanswered"),
                    String(result.unanswered),
                    top ? `${codeName(top[0].split("|")[0] ?? "", top[0].split("|")[1] ?? null)} · ${top[1]}` : "",
                )}
            </div>
            <table class=${this.showAll ? "all" : ""}>
                <thead>
                    <tr>
                        <th>${i18n.t("tests.col.router")}</th>
                        <th>${i18n.t("tests.col.queries", { count: result.queries })}</th>
                        <th>${i18n.t("tests.col.median")}</th>
                        <th>${i18n.t("tests.col.result")}</th>
                    </tr>
                </thead>
                <tbody>
                    ${result.rows.map((row) => {
                        const verdict = verdictText(this.ctx, row);
                        const ok = row.total > 0 && row.answered === row.total;
                        return html`<tr class=${ok ? "fine" : ""}>
                            <td>
                                ${this.name(row.ieee)}
                                ${
                                    row.query === "basic_read" || row.query === "property"
                                        ? html`<div class="small muted" title=${i18n.t(`tests.query.${row.query}`)}>
                                              ${i18n.t(`tests.query.${row.query}_short`)}
                                          </div>`
                                        : nothing
                                }
                            </td>
                            <td class="wide">${answerChips(this.ctx, row.answers)}</td>
                            <td class="num">
                                ${ms(this.ctx, row.median_ms)}
                                ${
                                    row.median_ms !== null
                                        ? html`<span
                                              class="medianbar"
                                              aria-hidden="true"
                                              style=${cssProps({ width: `${Math.round((100 * row.median_ms) / slowest)}%` })}
                                          ></span>`
                                        : nothing
                                }
                            </td>
                            <td class="wide">
                                ${row.answered}/${row.total}${row.reason ? ` ${reasonText(this.ctx, row)}` : ""}
                                ${verdict.text ? html`<div class="verdict small ${verdict.cls}">${verdict.text}</div>` : nothing}
                            </td>
                        </tr>`;
                    })}
                </tbody>
            </table>
            ${
                fine
                    ? html`<button
                          class="btn secondary more"
                          aria-expanded=${this.showAll ? "true" : "false"}
                          @click=${() => {
                              this.showAll = !this.showAll;
                              this.requestUpdate();
                          }}
                      >
                          ${this.showAll ? i18n.t("tests.network.fewer") : i18n.t("tests.network.all", { count: fine, queries: result.queries })}
                      </button>`
                    : nothing
            }`;
    }

    private renderWake(task: TaskInfo, result: WakeResult): TemplateResult {
        const { i18n } = this.ctx;
        const row = result.device;
        const verdict = verdictText(this.ctx, row);
        return html`<ul class="list">
                ${(row.samples ?? []).map(
                    (s, n) => html`<li class="row">
                        <span class="grow">${i18n.t("tests.wake.sample", { n: n + 1 })}</span>
                        ${
                            s.ok
                                ? html`<span class="chip ok">${ms(this.ctx, s.ms)}</span>`
                                : html`<span class="chip bad">${codeName(s.code ?? "timeout", s.status)}</span>`
                        }
                        <span class="line"
                            >${i18n.t("tests.wake.sample_times", {
                                wake: ms(this.ctx, s.wake_wait_ms),
                                radio: ms(this.ctx, s.radio_wait_ms),
                            })}</span
                        >
                    </li>`,
                )}
            </ul>
            <p>
                ${i18n.t("tests.result.answered", { answered: result.answered, total: result.samples })} ·
                ${i18n.t("tests.result.median", { value: ms(this.ctx, row.median_ms) })}
                ${verdict.text ? html` · <span class="verdict ${verdict.cls}">${verdict.text}</span>` : nothing}
            </p>
            <p class="line">${i18n.t("tests.wake.note")}</p>
            <div class="buttons">
                ${appLink(this.ctx, { view: "device", instanceId: task.instance_id, ieee: row.ieee }, i18n.t("tests.open_device"), "btn secondary")}
            </div>`;
    }

    private renderE2e(result: E2eResult): TemplateResult {
        const { i18n } = this.ctx;
        const s = result.sections;
        const item = (key: string, value: number | null, missing = "") =>
            html`<li class="row">
                <span class="grow">${i18n.t(`tests.e2e.${key}`)}</span>
                <span>${value === null ? missing || "–" : ms(this.ctx, value)}</span>
            </li>`;
        return html`<p>
                ${
                    result.ok
                        ? html`<span class="chip ok">${i18n.t("tests.e2e.ok")}</span>`
                        : html`<span class="chip bad">${codeName(result.answer.code ?? "timeout", result.answer.status)}</span>
                              ${codeText(this.ctx, result.answer.code ?? "timeout", result.answer.status)}`
                }
                · ${this.name(result.ieee)}
            </p>
            <ul class="list">
                ${item("total", s.total_ms)} ${item("radio", s.radio_ms, i18n.t("tests.e2e.radio_missing"))}
                ${item("z2m_mqtt", s.z2m_mqtt_ms)} ${item("azd", s.azd_ms)}
            </ul>
            <p class="line">${i18n.t("tests.e2e.mqtt_note")}</p>`;
    }

    // -- recent, e2e, routing tables ----------------------------------------------------------

    private renderRecent(status: TestStatus): TemplateResult {
        const { i18n } = this.ctx;
        return html`<azd-card>
            <h2>${i18n.t("tests.recent")}</h2>
            ${
                status.recent.length
                    ? html`<ul class="list">
                          ${status.recent.map((t) => {
                              const result = resultOf(t);
                              const count =
                                  result?.kind === "devices"
                                      ? `${result.answered}/${result.total}`
                                      : result?.kind === "wake"
                                        ? `${result.answered}/${result.samples}`
                                        : result?.kind === "e2e"
                                          ? ms(this.ctx, result.sections.total_ms)
                                          : "";
                              const dot =
                                  t.state === "succeeded"
                                      ? result?.kind === "devices" && result.unanswered
                                          ? "warn"
                                          : "ok"
                                      : t.state === "cancelled"
                                        ? "unknown"
                                        : "bad";
                              return html`<li class="row">
                                  <span class="dot ${dot}" aria-hidden="true"></span>
                                  <span class="grow"
                                      >${taskTypeLabel(i18n, t.type)} · ${this.scope(t)} · ${i18n.t(`tasks.state.${t.state}`)}${count ? ` · ${count}` : ""}</span
                                  >
                                  ${appLink(this.ctx, { view: "tests", taskId: t.id }, i18n.dateTime(t.finished_at ?? t.created_at))}
                              </li>`;
                          })}
                      </ul>`
                    : html`<p class="muted">${i18n.t("tests.recent_none")}</p>`
            }
            <p>${appLink(this.ctx, { view: "tasks", tasksTab: "history" }, i18n.t("tests.all_history"))}</p>
        </azd-card>`;
    }

    private renderMore(status: TestStatus, instanceId: string): TemplateResult | typeof nothing {
        const { i18n } = this.ctx;
        if (writeState(this.ctx) !== "write" || status.replay) return nothing;
        const routes = async () => {
            const title = i18n.t("tests.routes.confirm_title");
            if (
                !(await ask(this.ctx, {
                    title,
                    text: i18n.t("tests.routes.confirm_text"),
                    confirm: i18n.t("tests.routes.button"),
                }))
            )
                return;
            await this.call("network_map/scan", { instance_id: instanceId, routes: true }, () => {
                this.message = { phase: "ok", text: i18n.t("tests.routes.started"), route: { view: "map" } };
            });
        };
        return html`<azd-card>
            <h2>${i18n.t("tests.more.title")}</h2>
            <div class="row">
                <div class="grow">
                    <strong>${i18n.t("tests.e2e.title")}</strong>
                    <div class="line">
                        ${
                            status.e2e_target
                                ? i18n.t("tests.e2e.help", { device: this.name(status.e2e_target) })
                                : i18n.t("tests.e2e.no_target")
                        }
                    </div>
                </div>
                <button
                    class="btn secondary"
                    ?disabled=${this.busy || !status.e2e_target}
                    @click=${() => this.run("test/e2e/start", { instance_id: instanceId })}
                >
                    <azd-icon .path=${mdiSpeedometer}></azd-icon>${i18n.t("tests.e2e.button")}
                    ${impactBadge(this.ctx, "test/e2e/start")}
                </button>
            </div>
            <div class="row spaced">
                <div class="grow">
                    <strong>${i18n.t("tests.routes.title")}</strong>
                    <div class="line">${i18n.t("tests.routes.help")}</div>
                </div>
                <button class="btn secondary" ?disabled=${this.busy} @click=${routes}>
                    ${i18n.t("tests.routes.button")} ${impactBadge(this.ctx, "network_map/scan")}
                </button>
            </div>
        </azd-card>`;
    }

    // -- background checks -------------------------------------------------------

    private renderBackground(status: TestStatus): TemplateResult {
        const { i18n } = this.ctx;
        const b = status.background;
        const editable = writeState(this.ctx) === "write" && !status.replay;
        const paused = b.paused
            ? i18n.textOr(`tests.background.paused.${b.paused}`, b.paused)
            : i18n.t("tests.background.checking");
        const last = b.last
            ? i18n.t("tests.background.last", {
                  device: this.name(b.last.ieee),
                  time: i18n.dateTime(b.last.at),
                  result: b.last.ok ? ms(this.ctx, b.last.ms) : codeName(b.last.code ?? "timeout", b.last.status),
              })
            : "";
        return html`<azd-card>
            <h2>${i18n.t("tests.background.title")}</h2>
            <label class="switch">
                <input
                    type="checkbox"
                    .checked=${b.enabled}
                    ?disabled=${!editable || this.busy}
                    @change=${(e: Event) => this.setBackground(inputChecked(e))}
                />
                ${i18n.t("tests.background.switch")}
            </label>
            <p class="line">
                ${i18n.t("tests.background.state", {
                    interval: i18n.withUnit(b.interval_s, "unit.s"),
                    candidates: b.candidates ?? "–",
                    checks: b.checks,
                })}
                · ${paused}
            </p>
            ${last ? html`<p class="line">${last}</p>` : nothing}
            <p class="muted small">
                ${i18n.t("tests.background.explain")}
                ${i18n.t(b.persistent ? "tests.background.kept" : "tests.background.memory")}
            </p>
        </azd-card>`;
    }

    private async setBackground(on: boolean): Promise<void> {
        await this.call("operations/settings/update", { background_checks: on ? 1 : 0 }, () =>
            this.ctx.store.query<TestStatus>("test/status", { instance_id: this.instanceId() }).refresh(),
        );
    }

    /** Send ``command``; a failure becomes the message of the page. */
    private async call(command: string, params: Record<string, unknown>, done: () => unknown): Promise<void> {
        await this.whileBusy(async () => {
            try {
                await this.ctx.platform.client.call(command, params);
                await done();
            } catch (err) {
                this.message = { phase: "bad", text: callErrorText(this.ctx, err) };
            }
        });
    }

    // -- failure codes per device ------------------------------------------------------

    private renderFailures(instanceId: string): TemplateResult {
        const { i18n } = this.ctx;
        const state = this.watch(
            this.ctx.store.query<TestFailures>("test/failures", { instance_id: instanceId, since: this.since }),
        );
        const data = state.data;
        return html`<azd-card>
            <h2>${i18n.t("tests.failures.title")}</h2>
            ${
                !data
                    ? html`<p class="muted">${state.error ? callErrorText(this.ctx, state.error) : i18n.t("state.loading")}</p>`
                    : data.devices.length === 0
                      ? html`<p class="muted">${i18n.t("tests.failures.none", { tasks: data.tasks })}</p>`
                      : html`<ul class="list">
                            ${data.devices.map(
                                (d) => html`<li class="row">
                                    <span class="grow"
                                        >${appLink(this.ctx, { view: "device", instanceId, ieee: d.ieee }, this.name(d.ieee))}</span
                                    >
                                    <span class="answers">
                                        ${d.codes.map(
                                            (c) =>
                                                html`<span class="chip bad" title=${codeText(this.ctx, c.code, c.status)}
                                                    >${codeName(c.code, c.status)} × ${c.count}</span
                                                >`,
                                        )}
                                    </span>
                                </li>`,
                            )}
                        </ul>`
            }
            <p class="muted small">${i18n.t("tests.failures.explain")}</p>
        </azd-card>`;
    }
}

// -- device detail, tab "Verwaltung" -------------------------------------------------------

/** "Test starten" on the device page: device test for mains devices, wake-up test for battery devices. */
export class AzdDeviceTest extends SafeElement {
    static override properties = {
        ...SafeElement.properties,
        instanceId: { type: String },
        ieee: { type: String },
        battery: { type: Boolean },
    };
    instanceId = "";
    ieee = "";
    battery = false;
    private message: Message = null;

    static override styles = [
        shared,
        styles,
        css`
            .box {
                margin-top: 12px;
            }
            .buttons.flush {
                margin-top: 0;
            }
        `,
    ];

    protected renderSafe(): TemplateResult | typeof nothing {
        const { store } = this.ctx;
        if (writeState(this.ctx) !== "write" || !this.instanceId) return nothing;
        const status = this.watch(store.query<TestStatus>("test/status", { instance_id: this.instanceId })).data;
        const mine = status?.tasks.filter((t) => t.target.ieee === this.ieee) ?? [];
        // A battery device has both: the ping asks at once, the wake-up test measures.
        const types = this.battery ? (["device_test", "wake_test"] as const) : (["device_test"] as const);
        return html`<div class="box">
            ${types.map((type) => this.renderTest(type, mine.find((t) => t.type === type) ?? null, this.lastTest(status, type)))}
            ${renderMessage(this.ctx, this.message?.phase === "ok" ? null : this.message)}
        </div>`;
    }

    private renderTest(
        type: "wake_test" | "device_test",
        running: TaskInfo | null,
        finished: TaskInfo | null,
    ): TemplateResult {
        const { i18n } = this.ctx;
        const wake = type === "wake_test";
        const last = running ?? finished;
        const asleep = running?.wait?.code === "device_asleep";
        const text = wake ? "tests.device.wake_running" : asleep ? "tests.device.asleep" : "tests.device.running";
        return html`<div class="row buttons flush">
                ${running ? html`<span class="line">${i18n.t(text)}</span>` : this.renderStartButton(wake)}
                ${
                    running && this.battery
                        ? html`<button class="btn secondary" ?disabled=${this.busy} @click=${() => this.cancel(running, wake)}>
                              ${i18n.t(wake ? "tests.device.wake_cancel" : "tests.device.cancel")}
                          </button>`
                        : nothing
                }
                ${last ? appLink(this.ctx, { view: "tests", taskId: last.id }, i18n.t("tests.device.details")) : nothing}
            </div>
            ${running ? nothing : this.renderLast(last)}`;
    }

    /** The last finished test of this device, recent ones first. */
    private lastTest(status: TestStatus | null | undefined, type: "wake_test" | "device_test"): TaskInfo | null {
        return (
            status?.recent.find((t) => t.type === type && t.target.ieee === this.ieee) ??
            (status?.last[type]?.target.ieee === this.ieee ? status.last[type] : null) ??
            null
        );
    }

    private renderStartButton(wake: boolean): TemplateResult {
        const { i18n } = this.ctx;
        const command = wake ? "test/wake/start" : "test/device/start";
        return html`<button class="btn secondary" ?disabled=${this.busy} @click=${() => this.start(command)}>
            <azd-icon .path=${wake ? mdiSleep : mdiPlay}></azd-icon>${i18n.t(
                wake ? "tests.device.wake_button" : "tests.device.button",
            )}
            ${impactBadge(this.ctx, command)}
        </button>`;
    }

    /** Result line of the last test: time, answers and verdict. */
    private renderLast(last: TaskInfo | null): TemplateResult | typeof nothing {
        const { i18n } = this.ctx;
        const result = resultOf(last);
        const row = result?.kind === "devices" ? result.rows[0] : result?.kind === "wake" ? result.device : null;
        if (!row) return nothing;
        const verdict = verdictText(this.ctx, row);
        return html`<p class="line">
            ${i18n.t("tests.device.last", { time: i18n.dateTime(last?.finished_at ?? last?.created_at ?? 0) })}
            ${answerChips(this.ctx, row.answers)}
            ${i18n.t("tests.result.answered", { answered: row.answered, total: row.total })}
            ${verdict.text ? html` · <span class="verdict ${verdict.cls}">${verdict.text}</span>` : nothing}
        </p>`;
    }

    private async start(command: string): Promise<void> {
        if (this.busy) return;
        this.message = null;
        await this.whileBusy(async () => {
            this.message = await startTest(this.ctx, command, { instance_id: this.instanceId, ieee: this.ieee });
        });
    }

    private async cancel(task: TaskInfo, wake: boolean): Promise<void> {
        await this.whileBusy(async () => {
            try {
                if (wake)
                    await this.ctx.platform.client.call("test/wake/cancel", {
                        instance_id: this.instanceId,
                        ieee: this.ieee,
                    });
                else await this.ctx.platform.client.call("task/cancel", { id: task.id });
            } catch (err) {
                this.message = { phase: "bad", text: callErrorText(this.ctx, err) };
            }
        });
    }
}
