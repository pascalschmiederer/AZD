// Page "Performance": how fast the answers came back over which way. Medians and p95 per
// way back (last hop of the answer), per hop count and before and after a route change come
// from routing/performance of the core; the page only names and draws them. Ways are
// compared within one device only: other devices use other routers.

import { css, html, nothing, type TemplateResult } from "lit";
import type { MetricPeriod } from "../api/metrics-types.ts";
import type { PerformanceDevice, PerformanceResult, RouteNode, Timing, WayTiming } from "../api/routing-types.ts";
import type { InstanceStatus } from "../api/types.ts";
import { cssProps } from "../components/css-props.ts";
import { deviceLink } from "../components/links.ts";
import { SafeElement } from "../components/safe-element.ts";
import { banner, type Column, dataTable } from "../components/ui.ts";
import { chosenInstances, hasFeature } from "../context.ts";
import type { Translator } from "../i18n.ts";
import { mdiChevronRight, mdiInformationOutline } from "../icons.ts";
import { shared } from "../styles.ts";
import { loadingLine } from "./actions.ts";
import { deviceName } from "./device-format.ts";
import { nodeName, scaleOf, shareText } from "./routing-format.ts";

/** A gap at the start shorter than this is only the rhythm of deleting old values. */
const RETENTION_SLACK_MS = 3_600_000;

/** "121 ms", from one second on "13,1 s". */
export function durationText(i18n: Translator, ms: number): string {
    return ms >= 1000 ? i18n.withUnit(ms / 1000, "unit.s") : i18n.withUnit(Math.round(ms), "unit.ms");
}

/** Signed difference of two medians as they are shown: "+18 ms", "−31 ms". */
export function differenceText(i18n: Translator, before: number, after: number): string {
    const value = Math.round(after) - Math.round(before);
    return `${value > 0 ? "+" : value < 0 ? "−" : "±"}${durationText(i18n, Math.abs(value))}`;
}

/** Share rounded down, so "652 of 653" never reads 100 %. */
export function knownShare(answers: PerformanceResult["answers"]): number | null {
    return answers.total ? Math.floor((answers.with_last_hop / answers.total) * 1000) / 10 : null;
}

export class AzdPerformance extends SafeElement {
    static override properties = { ...SafeElement.properties, period: { type: String } };
    period: MetricPeriod = "24h";

    static override styles = [
        shared,
        css`
            :host {
                --azd-perf-p50: #00a888;
                --azd-perf-p95: #2b85e6;
            }
            .page {
                display: flex;
                flex-direction: column;
                gap: 16px;
            }
            .page + .page {
                margin-top: 32px;
            }
            h2 {
                margin: 0;
                font-size: 1.2rem;
                font-weight: 500;
            }
            p {
                margin: 0 0 8px;
            }
            .kpis {
                display: grid;
                grid-template-columns: repeat(4, minmax(0, 1fr));
                gap: 12px;
            }
            .kpi .value {
                font-size: 1.45rem;
                font-variant-numeric: tabular-nums;
            }
            .two {
                display: grid;
                grid-template-columns: repeat(2, minmax(0, 1fr));
                gap: 16px;
            }
            .legend {
                display: flex;
                flex-wrap: wrap;
                gap: 4px 16px;
                margin-bottom: 8px;
            }
            .legend span {
                display: inline-flex;
                align-items: center;
                gap: 6px;
            }
            .legend i {
                width: 10px;
                height: 10px;
                border-radius: 50%;
                background: var(--azd-perf-p50);
            }
            .legend i.p95 {
                width: 3px;
                height: 14px;
                border-radius: 2px;
                background: var(--azd-perf-p95);
            }
            /* Median (dot) to p95 (tick, or an arrow beyond the scale). */
            .range {
                position: relative;
                height: 18px;
                min-width: 90px;
                margin-right: 6px;
            }
            .range::before {
                content: "";
                position: absolute;
                inset: 8px 0 auto;
                height: 2px;
                background: var(--divider-color, #e0e0e0);
            }
            .range * {
                position: absolute;
            }
            .range .span {
                top: 7px;
                height: 4px;
                background: color-mix(in srgb, var(--azd-perf-p95) 45%, transparent);
            }
            .range .p50 {
                top: 4px;
                width: 10px;
                height: 10px;
                margin-left: -5px;
                border-radius: 50%;
                background: var(--azd-perf-p50);
            }
            .range .p95 {
                top: 2px;
                width: 3px;
                height: 14px;
                margin-left: -1px;
                border-radius: 2px;
                background: var(--azd-perf-p95);
            }
            .range .p95.over {
                top: 3px;
                width: 0;
                height: 0;
                margin-left: -4px;
                border: 6px solid transparent;
                border-right-width: 0;
                border-left: 9px solid var(--azd-perf-p95);
                border-radius: 0;
                background: none;
            }
            details {
                border-top: 1px solid var(--divider-color, #e0e0e0);
            }
            summary {
                display: grid;
                grid-template-columns: 20px minmax(0, 1.1fr) minmax(0, 1.3fr) minmax(0, 1.4fr);
                gap: 14px;
                align-items: center;
                padding: 12px 0;
                cursor: pointer;
                list-style: none;
                overflow-wrap: anywhere;
                --azd-icon-size: 20px;
            }
            summary::-webkit-details-marker {
                display: none;
            }
            details[open] > summary azd-icon {
                transform: rotate(90deg);
            }
            .body {
                padding: 0 0 14px 34px;
            }
            .body p {
                margin: 10px 0 0;
            }
            .faster {
                font-weight: 500;
            }
            .shares {
                display: flex;
                gap: 2px;
                height: 10px;
                border-radius: 5px;
                overflow: hidden;
            }
            .shares span {
                background: color-mix(in srgb, var(--primary-color, #03a9f4) 28%, transparent);
            }
            .shares span:first-child {
                background: var(--primary-color, #03a9f4);
            }
            .shares span:nth-child(2) {
                background: color-mix(in srgb, var(--primary-color, #03a9f4) 55%, transparent);
            }
            .rest {
                border-top: 1px solid var(--divider-color, #e0e0e0);
                padding-top: 12px;
                margin: 0;
            }
            table.data th:first-child,
            table.data td:first-child {
                padding-left: 0;
            }
            table.data td {
                overflow-wrap: anywhere;
            }
            table.data th.wide {
                width: 30%;
            }
            table.data .few {
                color: var(--secondary-text-color, #616161);
            }
            @media (max-width: 870px) {
                .kpis {
                    grid-template-columns: repeat(2, minmax(0, 1fr));
                }
                .two {
                    grid-template-columns: minmax(0, 1fr);
                }
            }
            @media (max-width: 600px) {
                summary {
                    grid-template-columns: 20px minmax(0, 1fr);
                    gap: 4px 10px;
                }
                summary > :nth-child(n + 3) {
                    grid-column: 2;
                }
                .body {
                    padding-left: 0;
                }
                /* One block per row: name, then short values side by side, the bar full width. */
                table.stack tr {
                    display: flex;
                    flex-wrap: wrap;
                    gap: 0 14px;
                    padding: 8px 0;
                }
                table.stack td.num {
                    text-align: left;
                }
                table.stack td:first-child,
                table.stack td.wide {
                    flex: 1 0 100%;
                }
                table.stack td:first-child {
                    font-weight: 500;
                }
                table.stack td:not([data-label])::before {
                    content: none;
                }
            }
        `,
    ];

    protected renderSafe(): TemplateResult {
        const { i18n } = this.ctx;
        const instances = chosenInstances(this.ctx).filter((i) => hasFeature(i, "response_times"));
        if (instances.length === 0)
            return html`<azd-card><p class="muted">${i18n.t("devices.no_instances")}</p></azd-card>`;
        return html`${instances.map((instance) => {
            const state = this.watch(
                this.ctx.store.query<PerformanceResult>("routing/performance", {
                    instance_id: instance.id,
                    period: this.period,
                }),
            );
            return html`<div class="page ${state.data && state.stale ? "stale" : ""}" data-instance=${instance.id}>
                ${instances.length > 1 ? html`<h2>${instance.name}</h2>` : nothing}
                ${
                    state.data
                        ? this.renderResult(instance, state.data)
                        : html`<azd-card>${loadingLine(this.ctx, state.error, { failed: "perf.load_failed" })}</azd-card>`
                }
            </div>`;
        })}`;
    }

    private renderResult(instance: InstanceStatus, r: PerformanceResult): TemplateResult {
        const { i18n } = this.ctx;
        const scale = scaleOf(r);
        const deleted = Math.max(0, ...r.gaps.filter((g) => g.reason === "retention").map((g) => g.to ?? 0));
        return html`${this.renderKpis(r)}
            ${
                deleted - r.start > RETENTION_SLACK_MS
                    ? html`<p class="muted small">${i18n.t(r.basis === "raw" ? "perf.data_from" : "perf.stored_from", { time: i18n.dateTime(deleted) })}</p>`
                    : nothing
            }
            ${
                r.state === "ok"
                    ? html`${this.renderDevices(instance, r, scale)}
                          <div class="two">${this.renderHops(r, scale)}${this.renderLastHops(r, scale)}</div>
                          ${this.renderChanges(instance, r)}`
                    : banner("info", mdiInformationOutline, i18n.t(`perf.state.${r.state}`))
            }
            ${this.renderSearches(instance, r)}`;
    }

    private renderKpis(r: PerformanceResult): TemplateResult {
        const { i18n } = this.ctx;
        const { p50, p95 } = r.response_time;
        const known = knownShare(r.answers);
        const missing = i18n.t("value.missing");
        const kpi = (key: string, value: string, detail: string) => html`<azd-card class="kpi" data-kpi=${key}>
            <div class="small muted">${i18n.t(`perf.kpi.${key}`)}</div>
            <div class="value">${value}</div>
            <div class="small muted">${detail}</div>
        </azd-card>`;
        const devices = (count: number) => i18n.t("perf.kpi.devices", { count: i18n.number(count) });
        const usable = r.state === "ok";
        return html`<div class="kpis">
            ${kpi(
                "rtt",
                p50 === null ? i18n.t("perf.too_few") : durationText(i18n, p50),
                p95 === null ? "" : i18n.t("perf.kpi.rtt_p95", { p95: durationText(i18n, p95) }),
            )}
            ${kpi(
                "known",
                known === null || r.state === "not_supported" ? missing : i18n.withUnit(known, "unit.percent"),
                r.state === "not_supported"
                    ? ""
                    : i18n.t("perf.kpi.known_of", {
                          known: i18n.number(r.answers.with_last_hop),
                          total: i18n.number(r.answers.total),
                      }),
            )}
            ${kpi("changes", usable ? i18n.number(r.changes.count) : missing, usable ? devices(r.changes.devices) : "")}
            ${kpi(
                "searches",
                i18n.number(r.route_searches.count - r.route_searches.unpowered),
                [
                    devices(
                        r.route_searches.devices.filter((d) => !d.regularly_unpowered || d.count > d.silent).length,
                    ),
                    ...(r.route_searches.unpowered
                        ? [i18n.t("perf.kpi.unpowered", { count: i18n.number(r.route_searches.unpowered) })]
                        : []),
                ].join(" · "),
            )}
        </div>`;
    }

    /** Median and p95 on the common scale; the numbers stand beside it. */
    private range(t: Timing, scale: number): TemplateResult | string {
        if (t.p50 === null || t.p95 === null) return "";
        const at = (ms: number) => `${Math.min(100, (ms / scale) * 100)}%`;
        const width = `${Math.min(100, (t.p95 / scale) * 100) - Math.min(100, (t.p50 / scale) * 100)}%`;
        return html`<div class="range" aria-hidden="true">
            <span class="span" style=${cssProps({ left: at(t.p50), width })}></span>
            ${t.p50 > scale ? nothing : html`<span class="p50" style=${cssProps({ left: at(t.p50) })}></span>`}
            <span class="p95 ${t.p95 > scale ? "over" : ""}" style=${cssProps({ left: at(t.p95) })}></span>
        </div>`;
    }

    /** Columns every timing table ends with: answers, bar, median, p95. */
    private timingColumns<R extends Timing>(scale: number): Array<Column<R>> {
        const { i18n } = this.ctx;
        const value = (ms: number | null) => (ms === null ? "–" : durationText(i18n, ms));
        return [
            { label: i18n.t("perf.col.answers"), cls: "num", named: true, cell: (r) => i18n.number(r.n) },
            {
                label: i18n.t("perf.col.range"),
                cls: "wide",
                cell: (r) =>
                    r.p50 === null ? html`<span class="few">${i18n.t("perf.too_few")}</span>` : this.range(r, scale),
            },
            { label: i18n.t("perf.col.median"), cls: "num", named: true, cell: (r) => value(r.p50) },
            { label: i18n.t("perf.col.p95"), cls: "num", named: true, cell: (r) => value(r.p95) },
        ];
    }

    private way(node: RouteNode): string {
        return nodeName(this.ctx.i18n, node);
    }

    private renderDevices(instance: InstanceStatus, r: PerformanceResult, scale: number): TemplateResult {
        const { i18n } = this.ctx;
        const min = i18n.number(r.settings.min_answers);
        return html`<azd-card .heading=${i18n.t("perf.devices.title")} data-part="devices">
            <div class="legend small muted">
                <span><i></i>${i18n.t("perf.col.median")}</span>
                <span><i class="p95"></i>${i18n.t("perf.col.p95")}</span>
                <span>${i18n.t("perf.legend.scale", { max: durationText(i18n, scale) })}</span>
            </div>
            ${
                r.devices.length
                    ? r.devices.map((d, i) => this.renderDevice(instance, d, scale, i === 0))
                    : html`<p class="muted">${i18n.t("perf.devices.none", { min })}</p>`
            }
            <p class="rest small muted">${i18n.t("perf.devices.rest", {
                single: i18n.number(r.devices_single_way),
                few: i18n.number(r.devices_too_few),
                min,
            })}</p>
        </azd-card>`;
    }

    private renderDevice(
        instance: InstanceStatus,
        d: PerformanceDevice,
        scale: number,
        first: boolean,
    ): TemplateResult {
        const { i18n } = this.ctx;
        const name = deviceName(i18n, d.name, d.ieee);
        const { result, last_hop, gain_ms } = d.comparison;
        const usual = d.ways[0];
        return html`<details data-ieee=${d.ieee} ?open=${first}>
            <summary>
                <azd-icon .path=${mdiChevronRight}></azd-icon>
                <span>${name}</span>
                <span>
                    <span class="shares" aria-hidden="true"
                        >${d.ways.map((w) => html`<span style=${cssProps({ flex: String(w.share) })}></span>`)}</span
                    >
                    <span class="small muted"
                        >${i18n.t("perf.devices.usage", {
                            way: usual ? this.way(usual.last_hop) : "",
                            count: i18n.number(d.ways.length),
                        })}</span
                    >
                </span>
                <span class="small ${result === "other_is_faster" ? "faster" : "muted"}"
                    >${i18n.t(`perf.compare.${result}`, { way: this.way(last_hop), gain: durationText(i18n, gain_ms) })}</span
                >
            </summary>
            <div class="body">
                <div class="table-scroll" tabindex="0" role="region" aria-label=${name}>
                    ${dataTable<WayTiming>(
                        "stack",
                        [
                            { label: i18n.t("perf.col.way"), cell: (w) => this.way(w.last_hop) },
                            {
                                label: i18n.t("perf.col.share"),
                                cls: "num",
                                named: true,
                                cell: (w) => shareText(i18n, w.share),
                            },
                            ...this.timingColumns<WayTiming>(scale),
                        ],
                        d.ways,
                    )}
                </div>
                <p class="small">${deviceLink(this.ctx, instance.id, d.ieee, i18n.t("perf.devices.open", { name }))}</p>
            </div>
        </details>`;
    }

    private renderHops(r: PerformanceResult, scale: number): TemplateResult {
        const { i18n } = this.ctx;
        return html`<azd-card .heading=${i18n.t("perf.hops.title")} data-part="hops">
            <p class="small muted">${i18n.t("perf.hops.basis")}</p>
            <div class="table-scroll" tabindex="0" role="region" aria-label=${i18n.t("perf.hops.title")}>
                ${dataTable<PerformanceResult["hops"][number]>(
                    "stack",
                    [
                        { label: i18n.t("perf.col.hops"), cell: (h) => i18n.number(h.hops), named: true },
                        ...this.timingColumns<PerformanceResult["hops"][number]>(scale),
                    ],
                    r.hops,
                )}
            </div>
        </azd-card>`;
    }

    private renderLastHops(r: PerformanceResult, scale: number): TemplateResult {
        const { i18n } = this.ctx;
        type Row = PerformanceResult["last_hops"][number];
        const rows = r.last_hops.filter((h) => h.p50 !== null);
        const few = r.last_hops.length - rows.length;
        return html`<azd-card .heading=${i18n.t("perf.last_hops.title")} data-part="last-hops">
            <p class="small muted">${i18n.t("perf.last_hops.basis")}</p>
            <div class="table-scroll" tabindex="0" role="region" aria-label=${i18n.t("perf.last_hops.title")}>
                ${dataTable<Row>(
                    "stack",
                    [
                        { label: i18n.t("perf.col.last_hop"), cell: (h) => this.way(h.last_hop) },
                        {
                            label: i18n.t("perf.col.devices"),
                            cls: "num",
                            named: true,
                            cell: (h) => i18n.number(h.devices),
                        },
                        ...this.timingColumns<Row>(scale),
                    ],
                    rows,
                )}
            </div>
            ${few ? html`<p class="small muted">${i18n.t("perf.last_hops.rest", { count: i18n.number(few) })}</p>` : nothing}
        </azd-card>`;
    }

    private renderChanges(instance: InstanceStatus, r: PerformanceResult): TemplateResult {
        const { i18n } = this.ctx;
        const min = i18n.number(r.settings.min_answers);
        type Row = PerformanceResult["changes"]["items"][number];
        const num = (key: string, cell: (c: Row) => string): Column<Row> => ({
            label: i18n.t(`perf.col.${key}`),
            cls: "num",
            named: true,
            cell,
        });
        return html`<azd-card .heading=${i18n.t("perf.changes.title")} data-part="changes">
            <p class="small muted">${i18n.t("perf.changes.basis", {
                min,
                count: i18n.number(r.changes.count),
                timed: i18n.number(r.changes.timed),
            })}${r.changes.timed_from > r.start ? ` ${i18n.t("perf.changes.recent")}` : ""}</p>
            ${
                r.changes.items.length === 0
                    ? html`<p class="muted">${i18n.t("perf.changes.none", { min })}</p>`
                    : html`<div class="table-scroll" tabindex="0" role="region" aria-label=${i18n.t("perf.changes.title")}>
                          ${dataTable<Row>(
                              "stack",
                              [
                                  {
                                      label: i18n.t("perf.col.device"),
                                      cell: (c) =>
                                          deviceLink(this.ctx, instance.id, c.ieee, deviceName(i18n, c.name, c.ieee)),
                                  },
                                  { label: i18n.t("perf.col.time"), cell: (c) => i18n.dateTime(c.at) },
                                  {
                                      label: i18n.t("perf.col.change"),
                                      cell: (c) => `${this.way(c.from)} → ${this.way(c.to)}`,
                                  },
                                  num("before", (c) => durationText(i18n, c.before_ms)),
                                  num("after", (c) => durationText(i18n, c.after_ms)),
                                  num("difference", (c) => differenceText(i18n, c.before_ms, c.after_ms)),
                              ],
                              r.changes.items,
                          )}
                      </div>`
            }
        </azd-card>`;
    }

    private renderSearches(instance: InstanceStatus, r: PerformanceResult): TemplateResult {
        const { i18n } = this.ctx;
        type Row = PerformanceResult["route_searches"]["devices"][number];
        return html`<azd-card .heading=${i18n.t("perf.searches.title")} data-part="searches">
            <p class="small muted">${i18n.t("perf.searches.basis")}</p>
            ${
                r.route_searches.devices.length === 0
                    ? html`<p class="muted">${i18n.t("perf.searches.none")}</p>`
                    : html`<div class="table-scroll" tabindex="0" role="region" aria-label=${i18n.t("perf.searches.title")}>
                          ${dataTable<Row>(
                              "stack",
                              [
                                  {
                                      label: i18n.t("perf.col.device"),
                                      cell: (s) =>
                                          html`${deviceLink(this.ctx, instance.id, s.ieee, deviceName(i18n, s.name, s.ieee))}
                                          ${s.regularly_unpowered ? html`<span class="chip">${i18n.t("unpowered.chip")}</span>` : nothing}`,
                                  },
                                  {
                                      label: i18n.t("perf.col.count"),
                                      cls: "num",
                                      named: true,
                                      cell: (s) => i18n.number(s.count),
                                  },
                                  {
                                      label: i18n.t("perf.col.silent"),
                                      cls: "num",
                                      named: true,
                                      cell: (s) => i18n.number(s.silent),
                                  },
                                  {
                                      label: i18n.t("perf.col.last"),
                                      cls: "num",
                                      named: true,
                                      cell: (s) => i18n.dateTime(s.last),
                                  },
                              ],
                              r.route_searches.devices,
                          )}
                      </div>`
            }
        </azd-card>`;
    }
}
