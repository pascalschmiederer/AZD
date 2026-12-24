// Card "Firmware-Vergleich" at the stop "Coordinator bis HA" of the diagnosis: the
// current coordinator firmware, the changes AZD has seen and the comparison of two
// equally long periods before and after an update. The values and ratings come from
// firmware/compare (docs/API.md "Firmware comparison"); this element only chooses the
// periods and shows the answer. Reading only: nothing is sent to the network.

import { css, html, nothing, type TemplateResult } from "lit";
import type {
    CompareFigure,
    ComparePeriod,
    FirmwareChange,
    FirmwareCompare,
    FirmwareHistory,
} from "../api/firmware-types.ts";
import type { InstanceStatus } from "../api/types.ts";
import { SafeElement } from "../components/safe-element.ts";
import { inputValue, options } from "../components/ui.ts";
import { shared } from "../styles.ts";
import { callErrorText, loadingLine } from "./actions.ts";
import {
    COMPARE_SPANS,
    compareParams,
    DEFAULT_SPAN,
    defaultPeriods,
    diffText,
    localInput,
    parseLocalInput,
    sideText,
    versionText,
} from "./firmware-format.ts";

const CUSTOM = "custom";

export class AzdFirmwareCompare extends SafeElement {
    static override properties = {
        ...SafeElement.properties,
        instance: { attribute: false },
        choice: { state: true },
        span: { state: true },
        beforeEnd: { state: true },
        afterStart: { state: true },
        params: { state: true },
        problem: { state: true },
    };
    instance!: InstanceStatus;
    /** Chosen change (its event id) or "custom"; empty: the newest change. */
    choice = "";
    span = DEFAULT_SPAN;
    /** Entered times (datetime-local text); empty: from the chosen change. */
    beforeEnd = "";
    afterStart = "";
    /** Parameters of the comparison shown; set by "Vergleichen". */
    params: Record<string, unknown> | null = null;
    problem = "";

    static override styles = [
        shared,
        css`
            .controls {
                display: grid;
                grid-template-columns: repeat(auto-fit, minmax(min(100%, 200px), 1fr));
                gap: 12px;
                align-items: end;
                margin: 12px 0;
            }
            .table-scroll {
                overflow-x: auto;
            }
            table {
                border-collapse: collapse;
                width: 100%;
                font-size: 0.9rem;
            }
            th,
            td {
                text-align: left;
                padding: 6px 8px;
                border-bottom: 1px solid var(--divider-color, #e0e0e0);
                vertical-align: top;
            }
            th {
                font-weight: 500;
                color: var(--secondary-text-color, #616161);
            }
            td.num,
            th.num {
                text-align: right;
                font-variant-numeric: tabular-nums;
                white-space: nowrap;
            }
            .verdict {
                font-weight: 500;
                white-space: nowrap;
            }
            .verdict.better {
                color: var(--success-color, #2e7d32);
            }
            .verdict.worse {
                color: var(--error-color, #c62828);
            }
            .verdict.none {
                color: var(--secondary-text-color, #616161);
                font-weight: 400;
            }
        `,
    ];

    protected renderSafe(): TemplateResult {
        const { i18n, store } = this.ctx;
        if (!this.instance) return html``;
        const state = this.watch(store.query<FirmwareHistory>("firmware/history", { instance_id: this.instance.id }));
        const history = state.data;
        return html`<azd-card .heading=${i18n.t("fw.title")} data-card="firmware">
            ${history ? this.renderBody(history) : loadingLine(this.ctx, state.error, { unknown: null })}
        </azd-card>`;
    }

    private chosenChange(history: FirmwareHistory): FirmwareChange | undefined {
        if (this.choice === CUSTOM) return undefined;
        return history.changes.find((c) => c.event_id === this.choice) ?? history.changes[0];
    }

    private renderBody(history: FirmwareHistory): TemplateResult {
        const { i18n } = this.ctx;
        const change = this.chosenChange(history);
        const span = COMPARE_SPANS[this.span] ?? (COMPARE_SPANS[DEFAULT_SPAN] as number);
        const defaults = change ? defaultPeriods(change.at) : null;
        const beforeEnd = this.beforeEnd || (defaults ? localInput(defaults.beforeEnd) : "");
        const afterStart = this.afterStart || (defaults ? localInput(defaults.afterStart) : "");
        const changeItems: Array<[string, string]> = history.changes.map((c) => [
            c.event_id,
            i18n.t("fw.change.option", {
                time: i18n.dateTime(c.at),
                from: versionText(i18n, c.from),
                to: versionText(i18n, c.to),
            }),
        ]);
        changeItems.push([CUSTOM, i18n.t("fw.change.custom")]);
        return html`
            <p data-fw-current>
                ${
                    history.current
                        ? i18n.t("fw.current", {
                              version: versionText(i18n, history.current),
                              type: history.current.type ?? "–",
                          })
                        : i18n.t("fw.current_unknown")
                }
                ${history.since ? html`<span class="muted small">· ${i18n.t("fw.since", { time: i18n.dateTime(history.since) })}</span>` : nothing}
            </p>
            ${history.changes.length === 0 ? html`<p class="muted small" data-fw-none>${i18n.t("fw.none")}</p>` : nothing}
            <form class="controls" @submit=${(e: Event) => this.compare(e, beforeEnd, afterStart, span)}>
                <label class="field"
                    >${i18n.t("fw.change")}
                    <select
                        name="change"
                        @change=${(e: Event) => {
                            this.choice = inputValue(e);
                            this.beforeEnd = "";
                            this.afterStart = "";
                        }}
                    >
                        ${options(changeItems, change?.event_id ?? CUSTOM)}
                    </select></label
                >
                <label class="field"
                    >${i18n.t("fw.span")}
                    <select name="span" @change=${(e: Event) => (this.span = inputValue(e))}>
                        ${options(
                            Object.keys(COMPARE_SPANS).map(
                                (key) => [key, i18n.t(`fw.span.${key}`)] as [string, string],
                            ),
                            this.span,
                        )}
                    </select></label
                >
                <label class="field"
                    >${i18n.t("fw.before_end")}<input
                        type="datetime-local"
                        name="before_end"
                        .value=${beforeEnd}
                        @change=${(e: Event) => (this.beforeEnd = inputValue(e))}
                /></label>
                <label class="field"
                    >${i18n.t("fw.after_start")}<input
                        type="datetime-local"
                        name="after_start"
                        .value=${afterStart}
                        @change=${(e: Event) => (this.afterStart = inputValue(e))}
                /></label>
                <div><button class="btn" type="submit">${i18n.t("fw.compare")}</button></div>
            </form>
            <p class="muted small">${i18n.t("fw.help", { settle: i18n.number(30) })}</p>
            ${this.problem ? html`<p class="error-box" role="alert">${this.problem}</p>` : nothing}
            ${this.params ? this.renderResult(this.params) : nothing}
        `;
    }

    private compare(event: Event, beforeEnd: string, afterStart: string, span: number): void {
        event.preventDefault();
        const checked = compareParams(
            this.instance.id,
            parseLocalInput(beforeEnd),
            parseLocalInput(afterStart),
            span,
            Date.now(),
        );
        if ("problem" in checked) {
            this.problem = this.ctx.i18n.t(checked.problem);
            this.params = null;
            return;
        }
        this.problem = "";
        this.params = checked.params;
        void this.ctx.store.query("firmware/compare", checked.params).refresh();
    }

    private renderResult(params: Record<string, unknown>): TemplateResult {
        const { i18n } = this.ctx;
        const state = this.watch(this.ctx.store.query<FirmwareCompare>("firmware/compare", params));
        const data = state.data;
        if (!data) {
            if (state.error) return html`<p class="error-box" role="alert">${callErrorText(this.ctx, state.error)}</p>`;
            return loadingLine(this.ctx, null, { unknown: null });
        }
        const counts = data.counts;
        return html`<div data-fw-result aria-busy=${state.loading ? "true" : "false"}>
            <p role="status" data-fw-counts>
                <strong
                    >${i18n.t("fw.counts", {
                        better: i18n.number(counts.better),
                        worse: i18n.number(counts.worse),
                        unchanged: i18n.number(counts.unchanged),
                    })}</strong
                >
                ${
                    counts.insufficient_data + counts.not_available > 0
                        ? html`<span class="muted small">
                              · ${i18n.t("fw.counts_open", { count: i18n.number(counts.insufficient_data + counts.not_available) })}</span
                          >`
                        : nothing
                }
            </p>
            ${this.periodLine("fw.before", data.before)} ${this.periodLine("fw.after", data.after)}
            <div class="table-scroll" tabindex="0" role="region" aria-label=${i18n.t("fw.table")}>
                <table>
                    <thead>
                        <tr>
                            <th scope="col">${i18n.t("fw.col.figure")}</th>
                            <th scope="col" class="num">${i18n.t("fw.col.before")}</th>
                            <th scope="col" class="num">${i18n.t("fw.col.after")}</th>
                            <th scope="col" class="num">${i18n.t("fw.col.diff")}</th>
                            <th scope="col">${i18n.t("fw.col.verdict")}</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${data.figures.map((f) => this.row(f))}
                    </tbody>
                </table>
            </div>
            <p class="muted small">
                ${i18n.t("fw.rules", {
                    coverage: i18n.number(data.limits.min_coverage_pct),
                    requests: i18n.number(data.limits.min_requests),
                    events: i18n.number(data.limits.min_events),
                    threshold: i18n.number(data.limits.threshold_pct),
                })}
            </p>
        </div>`;
    }

    private periodLine(key: string, period: ComparePeriod): TemplateResult {
        const { i18n } = this.ctx;
        return html`<p class="small" data-fw-period=${key}>
            <strong>${i18n.t(key)}:</strong>
            ${i18n.t("fw.period", {
                from: i18n.dateTime(period.from),
                to: i18n.dateTime(period.until),
                coverage: i18n.withUnit(period.coverage_pct, "unit.percent"),
            })}
            ${period.until < period.to ? html` · <strong>${i18n.t("fw.running")}</strong>` : nothing}
            ${period.gaps > 0 ? html` · ${i18n.t("fw.gaps", { count: i18n.number(period.gaps) })}` : nothing}
        </p>`;
    }

    private row(f: CompareFigure): TemplateResult {
        const { i18n } = this.ctx;
        const rated = f.verdict === "better" || f.verdict === "worse" || f.verdict === "unchanged";
        return html`<tr data-figure=${f.key}>
            <th scope="row">${i18n.t(`fw.figure.${f.key}`)}</th>
            <td class="num">${sideText(i18n, f.unit, f.before)}</td>
            <td class="num">${sideText(i18n, f.unit, f.after)}</td>
            <td class="num">${diffText(i18n, f)}</td>
            <td><span class="verdict ${rated ? f.verdict : "none"}">${i18n.t(`fw.verdict.${f.verdict}`)}</span></td>
        </tr>`;
    }
}
