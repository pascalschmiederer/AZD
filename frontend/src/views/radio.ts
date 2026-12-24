// Radio analysis: energy scan of channels 11-26, stored scans, comparison and
// the channel recommendation, plus the radio channel card of the overview.
// The core decides availability, values, comparison and recommendation; this view only
// shows them and asks before anything is stopped. Nothing changes the channel.

import { css, html, nothing, type PropertyValues, type TemplateResult } from "lit";
import type {
    EnergyCompare,
    EnergyInstanceStatus,
    EnergyList,
    EnergyScanRecord,
    EnergySettings,
    EnergyStatus,
} from "../api/energy-types.ts";
import type { InstanceStatus, TaskInfo, TaskList } from "../api/types.ts";
import type { DialogField, FormValues } from "../components/confirm-dialog.ts";
import type { EnergySeries } from "../components/energy-chart.ts";
import { appLink } from "../components/links.ts";
import { SafeElement } from "../components/safe-element.ts";
import { banner, facts, inputValue, options } from "../components/ui.ts";
import type { AppContext } from "../context.ts";
import { mdiAlert, mdiCogOutline, mdiDelete, mdiInformationOutline, mdiPencil } from "../icons.ts";
import { shared } from "../styles.ts";
import { ask, askForm, callErrorText, impactBadge, loadingLine, writeState } from "./actions.ts";

const START = "energy_scan/start";
/** Rows of the table "Größte Unterschiede". */
const DIFF_ROWS = 5;

/** Local time as ``YYYY_MM_DD_HH_MM_SS``: suggested name and label of unnamed scans. */
export function stampName(at: number): string {
    const d = new Date(at);
    const p = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}_${p(d.getMonth() + 1)}_${p(d.getDate())}_${p(d.getHours())}_${p(d.getMinutes())}_${p(d.getSeconds())}`;
}

export function scanName(_ctx: AppContext, scan: EnergyScanRecord): string {
    return scan.name ?? stampName(scan.at);
}

function seconds(ctx: AppContext, ms: number): string {
    return ctx.i18n.withUnit(Math.round(ms / 100) / 10, "unit.s");
}

/** "Eine Messung ist eine Momentaufnahme …" with quietest channels and the recommendation state. */
function meaningLine(ctx: AppContext, scan: EnergyScanRecord, list: EnergyList): string {
    const { i18n } = ctx;
    const rec = list.recommendation;
    const quiet = scan.quietest.join(", ");
    const parts = [i18n.t("radio.snapshot")];
    if (quiet) parts.push(i18n.t("radio.quietest", { channels: quiet }));
    if (rec.state === "available") {
        const best = rec.channels.map((c) => c.channel).join(", ");
        parts.push(i18n.t("radio.recommend.available", { channels: best, scans: rec.scans }));
    } else {
        parts.push(
            i18n.t("radio.recommend.missing", {
                scans: rec.scans,
                required: rec.required_scans,
                windows: rec.windows,
                required_windows: rec.required_windows,
            }),
        );
    }
    parts.push(i18n.t("radio.never_automatic"));
    return parts.join(" ");
}

export const radioStyles = css`
    .info-box {
        display: flex;
        gap: 10px;
        align-items: flex-start;
        margin-top: 12px;
    }
    .info-box azd-icon {
        flex: none;
        --azd-icon-size: 20px;
    }
`;

export class AzdRadio extends SafeElement {
    static override properties = {
        ...SafeElement.properties,
        chosen: { state: true },
        shown: { state: true },
        picked: { state: true },
        problem: { state: true },
    };
    /** Instance chosen in this view when the header shows all. */
    chosen = "";
    /** Scan shown in "Kanalbelegung" ("": the newest). */
    shown = "";
    /** Scans chosen for the comparison (at most two). */
    picked: string[] = [];
    problem = "";

    static override styles = [
        shared,
        radioStyles,
        css`
            .page {
                display: grid;
                grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr);
                gap: 16px;
                align-items: start;
            }
            .page > .wide {
                grid-column: 1 / -1;
            }
            .col {
                display: grid;
                grid-template-columns: minmax(0, 1fr);
                gap: 16px;
                min-width: 0;
            }
            @media (max-width: 900px) {
                .page {
                    grid-template-columns: minmax(0, 1fr);
                }
            }
            .head {
                display: flex;
                flex-wrap: wrap;
                gap: 8px 16px;
                align-items: center;
                justify-content: space-between;
            }
            .head p {
                margin: 0;
            }
            .sub {
                margin: 0 0 8px;
            }
            ul.scans {
                list-style: none;
                margin: 0;
                padding: 0;
            }
            ul.scans li {
                display: grid;
                grid-template-columns: auto minmax(0, 1fr) auto;
                gap: 4px 10px;
                align-items: center;
                padding: 8px 4px;
                border-radius: 8px;
            }
            ul.scans li + li {
                border-top: 1px solid var(--divider-color, #e0e0e0);
            }
            ul.scans li.shown {
                background: var(--secondary-background-color, #f5f5f5);
            }
            ul.scans input {
                width: 20px;
                height: 20px;
            }
            button.name {
                all: unset;
                cursor: pointer;
                font-weight: 500;
                overflow-wrap: anywhere;
            }
            button.name:focus-visible {
                outline: 2px solid var(--primary-color, #03a9f4);
                outline-offset: 2px;
            }
            .tag {
                font-size: 0.75rem;
                padding: 0 6px;
                margin-left: 6px;
                border-radius: 8px;
                border: 1px solid var(--divider-color, #bdbdbd);
                font-weight: 400;
            }
            .row-tools {
                display: flex;
                gap: 4px;
            }
            table {
                width: 100%;
                border-collapse: collapse;
            }
            th,
            td {
                padding: 8px;
                border-bottom: 1px solid var(--divider-color, #e0e0e0);
                text-align: right;
            }
            th:first-child,
            td:first-child {
                text-align: left;
            }
            th {
                font-weight: 500;
                color: var(--secondary-text-color, #616161);
                overflow-wrap: anywhere;
                hyphens: auto;
            }
            @media (max-width: 480px) {
                th,
                td {
                    padding: 6px 4px;
                }
            }
            progress {
                width: 100%;
            }
        `,
    ];

    protected override willUpdate(changed: PropertyValues): void {
        super.willUpdate(changed);
        // Another instance in the header: the choices of the last one no longer apply.
        const id = this.instanceId();
        if (id !== this.lastInstance) {
            this.lastInstance = id;
            this.shown = "";
            this.picked = [];
        }
    }
    private lastInstance = "";

    private instances(): InstanceStatus[] {
        return this.ctx.store.status.state.data?.instances ?? [];
    }

    private instanceId(): string {
        if (!this.ctx) return "";
        const all = this.instances();
        const id = this.ctx.instanceId ?? this.chosen;
        return all.some((i) => i.id === id) ? id : (all[0]?.id ?? "");
    }

    protected renderSafe(): TemplateResult {
        const { i18n, store } = this.ctx;
        const id = this.instanceId();
        const statusState = this.watch(store.query<EnergyStatus>("energy_scan/status"));
        const status = statusState.data;
        const inst = status?.instances.find((i) => i.instance_id === id);
        if (!id) return html`<p class="muted">${i18n.t("devices.no_instances")}</p>`;
        if (!status || !inst) {
            return loadingLine(this.ctx, statusState.error, { failed: null, reason: "call" });
        }
        const listState = this.watch(store.query<EnergyList>("energy_scan/list", { instance_id: id }));
        const list = listState.data;
        const scans = list?.scans ?? [];
        const shown = scans.find((s) => s.id === this.shown) ?? scans[0];
        // The newer scan comes first; differences are "newer minus older".
        const picked = scans.filter((s) => this.picked.includes(s.id)).map((s) => s.id);
        return html`<div class="page">
            <azd-card class="wide">${this.renderHead(inst, status, list?.over_limit === true)}</azd-card>
            ${this.renderBanners(inst, list)}
            <div class="col">
                <azd-card .heading=${i18n.t("radio.occupancy")}>${this.renderOccupancy(inst, list, shown)}</azd-card>
                ${list && picked.length === 2 ? this.renderCompare(inst, list, picked as [string, string]) : nothing}
            </div>
            <div class="col">
                <azd-card .heading=${i18n.t("radio.saved")}>${this.renderSaved(list, shown, picked)}</azd-card>
                <azd-card .heading=${i18n.t("radio.meaning")}>${this.renderMeaning()}</azd-card>
            </div>
        </div>`;
    }

    private renderHead(inst: EnergyInstanceStatus, status: EnergyStatus, overLimit: boolean): TemplateResult {
        const { i18n } = this.ctx;
        const all = this.instances();
        const write = writeState(this.ctx) === "write";
        const ready =
            inst.state === "available" &&
            !inst.running_task &&
            !inst.attention &&
            !inst.foreign_operation &&
            !overLimit;
        const facts = [
            i18n.t("radio.head.scan"),
            inst.coordinator.channel !== null
                ? i18n.t("radio.head.channel", { channel: inst.coordinator.channel })
                : "",
            inst.coordinator.type ? i18n.t("radio.head.coordinator", { type: inst.coordinator.type }) : "",
        ].filter(Boolean);
        return html`<div class="head">
            <div>
                <p class="muted">${facts.join(" · ")}</p>
                ${
                    !this.ctx.instanceId && all.length > 1
                        ? html`<label
                              ><span class="visually-hidden">${i18n.t("radio.instance")}</span
                              ><select class="plain" @change=${(e: Event) => (this.chosen = inputValue(e))}>
                                  ${options(
                                      all.map((i) => [i.id, i.name]),
                                      inst.instance_id,
                                  )}
                              </select></label
                          >`
                        : nothing
                }
            </div>
            <div class="action-row">
                ${
                    write && status.ways.length > 0
                        ? html`<button class="btn secondary" @click=${() => this.setup(inst)}>
                              <azd-icon .path=${mdiCogOutline}></azd-icon>${i18n.t("radio.setup.open")}
                          </button>`
                        : nothing
                }
                ${
                    write
                        ? html`<button class="btn" ?disabled=${!ready || this.busy} @click=${() => this.start(inst)}>
                              ${i18n.t("radio.start")} ${impactBadge(this.ctx, START)}
                          </button>`
                        : nothing
                }
            </div>
        </div>
        ${this.problem ? html`<p class="error-box" role="alert">${this.problem}</p>` : nothing}`;
    }

    private renderBanners(inst: EnergyInstanceStatus, list: EnergyList | undefined): TemplateResult[] {
        const { i18n } = this.ctx;
        const out: TemplateResult[] = [];
        const note = (tone: "info" | "warn" | "error", text: unknown, role = "status") =>
            banner(tone, tone === "info" ? mdiInformationOutline : mdiAlert, text, { role, cls: "wide" });
        if (inst.attention) {
            const a = inst.attention;
            const target = a.service?.target ?? "";
            out.push(
                note(
                    "error",
                    html`<strong>${i18n.t(`radio.attention.${a.code}`, { target })}</strong><br />${i18n.t("radio.attention.steps")}
                        ${a.error ? html`<br /><span class="small">${a.error}</span>` : nothing}`,
                    "alert",
                ),
            );
        }
        const task = this.runningTask(inst);
        if (task) {
            const p = task.progress as {
                done: number;
                total: number;
                stage?: string;
                sweep?: number;
                sweeps?: number;
            } | null;
            const stage = p?.stage
                ? i18n.t(`radio.stage.${p.stage}`, { sweep: p.sweep ?? 0, sweeps: p.sweeps ?? 0 })
                : "";
            out.push(
                note(
                    "info",
                    html`${i18n.t("radio.running", { stage })}
                        ${p ? html`<progress aria-label=${i18n.t("radio.running_label")} max=${p.total} .value=${p.done}></progress>` : nothing}
                        ${appLink(this.ctx, { view: "tasks", tasksTab: "running" }, i18n.t("radio.to_tasks"), "")}`,
                ),
            );
        } else if (inst.state !== "available") {
            const reason = inst.reason ?? "";
            const text = i18n.textOr(`radio.reason.${reason}`, reason);
            out.push(note("info", i18n.t(`radio.state.${inst.state}`, { reason: text })));
        } else if (inst.foreign_operation) {
            out.push(note("warn", i18n.t("radio.foreign", { time: i18n.dateTime(inst.foreign_operation.expires_at) })));
        } else {
            const last = inst.last_interruption_ms;
            out.push(
                note(
                    "warn",
                    last !== null
                        ? i18n.t("radio.warn_last", { duration: seconds(this.ctx, last) })
                        : i18n.t("radio.warn"),
                ),
            );
        }
        if (list?.over_limit) out.push(note("warn", i18n.t("radio.over_limit", { max: list.max_scans })));
        return out;
    }

    private runningTask(inst: EnergyInstanceStatus): TaskInfo | undefined {
        if (!inst.running_task) return undefined;
        const tasks = this.watch(this.ctx.store.query<TaskList>("task/list")).data?.tasks ?? [];
        return tasks.find((t) => t.id === inst.running_task);
    }

    private renderOccupancy(
        inst: EnergyInstanceStatus,
        list: EnergyList | undefined,
        scan: EnergyScanRecord | undefined,
    ): TemplateResult {
        const { i18n } = this.ctx;
        if (!list) return loadingLine(this.ctx, null);
        if (!scan) return html`<p class="muted">${i18n.t("radio.none")}</p>`;
        const series: EnergySeries[] = [{ label: scanName(this.ctx, scan), values: scan.values }];
        return html`<p class="muted small sub">
                ${i18n.t("radio.scan_line", { name: scanName(this.ctx, scan), time: i18n.dateTime(scan.at) })}
            </p>
            <azd-energy-chart
                .i18n=${i18n}
                .series=${series}
                .channel=${scan.channel ?? inst.coordinator.channel}
                .wifi=${list.wifi_overlap}
                label=${i18n.t("radio.chart.label", { name: scanName(this.ctx, scan) })}
            ></azd-energy-chart>
            <div class="banner info info-box">
                <azd-icon .path=${mdiInformationOutline}></azd-icon>
                <div class="grow">${meaningLine(this.ctx, scan, list)}</div>
            </div>`;
    }

    private renderSaved(
        list: EnergyList | undefined,
        shown: EnergyScanRecord | undefined,
        picked: string[],
    ): TemplateResult {
        const { i18n } = this.ctx;
        if (!list) return loadingLine(this.ctx, null);
        const write = writeState(this.ctx) === "write";
        const line = (s: EnergyScanRecord) =>
            [
                i18n.dateTime(s.at),
                s.offline_ms !== null ? i18n.t("radio.offline", { duration: seconds(this.ctx, s.offline_ms) }) : "",
                s.channel !== null ? i18n.t("radio.head.channel", { channel: s.channel }) : "",
            ]
                .filter(Boolean)
                .join(" · ");
        return html`<p class="muted small sub">${i18n.t("radio.saved_help")}</p>
            ${
                list.scans.length === 0
                    ? html`<p class="muted">${i18n.t("radio.none")}</p>`
                    : html`<ul class="scans">
                          ${list.scans.map((s) => {
                              const on = picked.includes(s.id);
                              const name = scanName(this.ctx, s);
                              return html`<li class=${s.id === shown?.id ? "shown" : ""}>
                                  <input
                                      type="checkbox"
                                      aria-label=${i18n.t("radio.pick", { name })}
                                      .checked=${on}
                                      ?disabled=${!on && picked.length >= 2}
                                      @change=${() => (this.picked = on ? picked.filter((p) => p !== s.id) : [...picked, s.id])}
                                  />
                                  <div>
                                      <button class="name" aria-pressed=${s.id === shown?.id ? "true" : "false"} @click=${() => (this.shown = s.id)}>
                                          ${name}</button
                                      >${s.id === shown?.id ? html`<span class="tag">${i18n.t("radio.tag.shown")}</span>` : nothing}${
                                          on ? html`<span class="tag">${i18n.t("radio.tag.compare")}</span>` : nothing
                                      }
                                      <div class="muted small">${line(s)}</div>
                                  </div>
                                  ${
                                      write
                                          ? html`<div class="row-tools">
                                                <button class="icon-btn" aria-label=${i18n.t("radio.rename", { name })} @click=${() => this.rename(s)}>
                                                    <azd-icon .path=${mdiPencil}></azd-icon>
                                                </button>
                                                <button class="icon-btn" aria-label=${i18n.t("radio.delete", { name })} @click=${() => this.deleteScan(s, list)}>
                                                    <azd-icon .path=${mdiDelete}></azd-icon>
                                                </button>
                                            </div>`
                                          : html`<span></span>`
                                  }
                              </li>`;
                          })}
                      </ul>`
            }
            <p class="muted small">${i18n.t("radio.failed_not_saved")}</p>`;
    }

    private renderCompare(inst: EnergyInstanceStatus, list: EnergyList, [a, b]: [string, string]): TemplateResult {
        const scans = list.scans;
        const wifi = list.wifi_overlap;
        const { i18n } = this.ctx;
        const scanA = scans.find((s) => s.id === a) as EnergyScanRecord;
        const scanB = scans.find((s) => s.id === b) as EnergyScanRecord;
        const state = this.watch(this.ctx.store.query<EnergyCompare>("energy_scan/compare", { a, b }));
        const nameA = scanName(this.ctx, scanA);
        const nameB = scanName(this.ctx, scanB);
        const rows = state.data?.rows.slice(0, DIFF_ROWS) ?? [];
        return html`<azd-card .heading=${i18n.t("radio.compare")}>
            <p class="muted small sub">
                ${i18n.t("radio.compare_line", { a: nameA, at: i18n.dateTime(scanA.at), b: nameB, bt: i18n.dateTime(scanB.at) })}
            </p>
            <azd-energy-chart
                .i18n=${i18n}
                .series=${[{ label: nameA, values: scanA.values }, { label: nameB, values: scanB.values }]}
                .channel=${scanA.channel ?? inst.coordinator.channel}
                .wifi=${wifi}
                label=${i18n.t("radio.compare_chart", { a: nameA, b: nameB })}
            ></azd-energy-chart>
            <h3>${i18n.t("radio.diff_title")}</h3>
            ${
                state.error || !state.data
                    ? loadingLine(this.ctx, state.error, { failed: null, reason: "call" })
                    : html`<table>
                            <thead>
                                <tr>
                                    <th scope="col">${i18n.t("radio.channel")}</th>
                                    <th scope="col">${nameA}</th>
                                    <th scope="col">${nameB}</th>
                                    <th scope="col">${i18n.t("radio.diff", { unit: i18n.t("radio.unit.pp") })}</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${rows.map(
                                    (r) => html`<tr>
                                        <th scope="row">${i18n.t("radio.channel_n", { n: r.channel })}</th>
                                        <td>${i18n.withUnit(r.a, "unit.percent")}</td>
                                        <td>${i18n.withUnit(r.b, "unit.percent")}</td>
                                        <td>${r.diff > 0 ? "+" : ""}${i18n.number(r.diff)}</td>
                                    </tr>`,
                                )}
                            </tbody>
                        </table>`
            }
            <p class="muted small">${i18n.t("radio.diff_help")}</p>
        </azd-card>`;
    }

    private renderMeaning(): TemplateResult {
        const { i18n } = this.ctx;
        const items = ["quantity", "limits", "own", "after"];
        return facts(items.map((k) => [i18n.t(`radio.meaning.${k}`), i18n.t(`radio.meaning.${k}.text`)]));
    }

    // -- actions ---------------------------------------------------------------------------

    private async call(command: string, params: Record<string, unknown>): Promise<unknown> {
        this.busy = true;
        this.problem = "";
        try {
            return await this.ctx.platform.client.call(command, params);
        } catch (err) {
            this.problem = callErrorText(this.ctx, err);
            return null;
        } finally {
            this.busy = false;
            this.requestUpdate();
        }
    }

    private refresh(): void {
        const id = this.instanceId();
        void this.ctx.store.query("energy_scan/status").refresh();
        void this.ctx.store.query("energy_scan/list", { instance_id: id }).refresh();
    }

    private async start(inst: EnergyInstanceStatus): Promise<void> {
        const { i18n } = this.ctx;
        const tasks = this.ctx.store.query<TaskList>("task/list").state.data?.tasks ?? [];
        const busy = tasks.some(
            (t) => t.instance_id === inst.instance_id && t.impact !== "none" && t.impact !== "passive",
        );
        const last = inst.last_interruption_ms;
        const suggested = stampName(Date.now());
        const values = await askForm(this.ctx, {
            title: i18n.t("radio.confirm.title"),
            text:
                last !== null
                    ? i18n.t("radio.confirm.text_last", { duration: seconds(this.ctx, last) })
                    : i18n.t("radio.confirm.text"),
            notes: [
                i18n.t("radio.confirm.no_control"),
                i18n.t("radio.confirm.planned"),
                i18n.t("radio.confirm.restart"),
                busy ? i18n.t("radio.confirm.radio_busy") : i18n.t("radio.confirm.radio_free"),
            ],
            fields: [
                {
                    key: "name",
                    kind: "text",
                    label: i18n.t("radio.confirm.name"),
                    help: i18n.t("radio.confirm.name_help"),
                },
            ],
            initial: { name: suggested },
            confirm: i18n.t("radio.confirm.go"),
            danger: true,
            validate: (v) => (String(v.name ?? "").trim().length > 80 ? i18n.t("radio.name_too_long") : null),
        });
        if (!values) return;
        const name = String(values.name ?? "").trim();
        const params: Record<string, unknown> = { instance_id: inst.instance_id, confirm: true };
        // The unchanged suggestion is no own name: the scan stays subject to cleanup.
        if (name && name !== suggested) params.name = name;
        await this.call(START, params);
        this.refresh();
    }

    private async rename(scan: EnergyScanRecord): Promise<void> {
        const { i18n } = this.ctx;
        const values = await askForm(this.ctx, {
            title: i18n.t("radio.rename_title"),
            text: i18n.t("radio.rename_text"),
            fields: [{ key: "name", kind: "text", label: i18n.t("radio.confirm.name") }],
            initial: { name: scan.name ?? "" },
            confirm: i18n.t("action.save"),
            validate: (v) => (String(v.name ?? "").trim().length > 80 ? i18n.t("radio.name_too_long") : null),
        });
        if (!values) return;
        const name = String(values.name ?? "").trim();
        await this.call("energy_scan/rename", { id: scan.id, name: name || null });
        this.refresh();
    }

    private async deleteScan(scan: EnergyScanRecord, list: EnergyList): Promise<void> {
        const { i18n } = this.ctx;
        const ok = await ask(this.ctx, {
            title: i18n.t("radio.delete_title"),
            text: i18n.t("radio.delete_text", { name: scanName(this.ctx, scan), time: i18n.dateTime(scan.at) }),
            confirm: i18n.t("radio.delete_confirm"),
            danger: true,
        });
        if (!ok) return;
        if ((await this.call("energy_scan/delete", { id: scan.id })) === null) return;
        // deleting the shown scan shows the newest.
        if (this.shown === scan.id || (!this.shown && list.scans[0]?.id === scan.id)) this.shown = "";
        this.picked = this.picked.filter((p) => p !== scan.id);
        this.refresh();
    }

    /** Management access of this instance and the limits (admins). */
    private async setup(inst: EnergyInstanceStatus): Promise<void> {
        const { i18n } = this.ctx;
        const info = (await this.call("energy_scan/settings", {})) as EnergySettings | null;
        if (!info) return;
        const current = info.instances[inst.instance_id];
        const s = info.settings;
        const lim = (key: string) => info.limits[key] ?? { min: 0, max: 1000 };
        const addons = info.candidates.ha_supervisor ?? [];
        const fields = (v: FormValues): DialogField[] => {
            const out: DialogField[] = [
                {
                    key: "way",
                    kind: "select",
                    label: i18n.t("radio.setup.way"),
                    options: [
                        ["", i18n.t("radio.setup.way.none")],
                        ...info.ways.map((w): [string, string] => [w, i18n.t(`radio.setup.way.${w}`)]),
                    ],
                    help: i18n.t("radio.setup.way_help"),
                },
            ];
            if (v.way === "ha_supervisor")
                out.push(
                    addons.length > 0
                        ? {
                              key: "target",
                              kind: "select",
                              label: i18n.t("radio.setup.addon"),
                              options: addons.map((a): [string, string] => [
                                  a.target,
                                  `${a.name ?? a.target} (${a.target})`,
                              ]),
                          }
                        : { key: "target", kind: "text", label: i18n.t("radio.setup.addon"), required: true },
                );
            if (v.way)
                out.push({
                    key: "coordinator",
                    kind: "text",
                    label: i18n.t("radio.setup.coordinator"),
                    help: i18n.t("radio.setup.coordinator_help"),
                });
            out.push(
                { key: "max_scans", kind: "number", label: i18n.t("radio.setup.max_scans"), ...lim("max_scans") },
                {
                    key: "recommend_min_scans",
                    kind: "number",
                    label: i18n.t("radio.setup.min_scans"),
                    ...lim("recommend_min_scans"),
                },
                {
                    key: "recommend_min_windows",
                    kind: "number",
                    label: i18n.t("radio.setup.min_windows"),
                    ...lim("recommend_min_windows"),
                },
            );
            return out;
        };
        const service = current?.service;
        const values = await askForm(this.ctx, {
            title: i18n.t("radio.setup.title"),
            text: i18n.t("radio.setup.text"),
            fields,
            initial: {
                way: service?.kind ?? "",
                target: service?.target ?? addons[0]?.target ?? "",
                coordinator: current?.coordinator ?? "",
                max_scans: String(s.max_scans),
                recommend_min_scans: String(s.recommend_min_scans),
                recommend_min_windows: String(s.recommend_min_windows),
            },
            confirm: i18n.t("action.save"),
        });
        if (!values) return;
        const way = String(values.way ?? "");
        const target = String(values.target ?? "").trim();
        const coordinator = String(values.coordinator ?? "").trim() || null;
        const setup = way === "ha_supervisor" ? { service: { kind: way, addon: target }, coordinator } : null;
        const params: Record<string, unknown> = {
            instances: { [inst.instance_id]: setup },
            max_scans: Number(values.max_scans),
            recommend_min_scans: Number(values.recommend_min_scans),
            recommend_min_windows: Number(values.recommend_min_windows),
        };
        await this.call("energy_scan/settings/update", params);
        this.refresh();
    }
}

/** Radio channel card of the overview: the last stored scan; hidden without one. */
export class AzdRadioCard extends SafeElement {
    static override properties = { ...SafeElement.properties, instance: { attribute: false } };
    instance!: InstanceStatus;

    static override styles = [
        shared,
        radioStyles,
        css`
            :host([hidden]) {
                display: none;
            }
        `,
    ];

    private list(): EnergyList | undefined {
        return this.watch(this.ctx.store.query<EnergyList>("energy_scan/list", { instance_id: this.instance.id })).data;
    }

    protected override updated(changed: PropertyValues): void {
        super.updated(changed);
        if (this.ctx && this.instance) this.toggleAttribute("hidden", !this.list()?.scans.length);
    }

    protected renderSafe(): TemplateResult | typeof nothing {
        const { i18n } = this.ctx;
        const list = this.list();
        const scan = list?.scans[0];
        if (!list || !scan) return nothing;
        return html`<azd-card .heading=${i18n.t("radio.card.title")}>
            <p class="muted small">${i18n.t("radio.scan_line", { name: scanName(this.ctx, scan), time: i18n.dateTime(scan.at) })}</p>
            <azd-energy-chart
                compact
                height="160"
                .i18n=${i18n}
                .series=${[{ label: scanName(this.ctx, scan), values: scan.values }]}
                .channel=${scan.channel ?? this.instance.bridge?.network?.channel ?? null}
                .wifi=${list.wifi_overlap}
                label=${i18n.t("radio.chart.label", { name: scanName(this.ctx, scan) })}
            ></azd-energy-chart>
            <p class="small">${meaningLine(this.ctx, scan, list)}</p>
            ${appLink(this.ctx, { view: "radio" }, i18n.t("radio.card.open"), "btn secondary")}
        </azd-card>`;
    }
}
