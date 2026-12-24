// Response time chart: median and p95 per time slice as delivered by
// stats/series. Own small SVG component (no chart library). It only
// places the values of the core: gaps stay gaps, outages are marked with a cross and
// unrecorded periods with a hatch, so neither depends on colour.

import {
    css,
    html,
    LitElement,
    nothing,
    type PropertyValues,
    type SVGTemplateResult,
    svg,
    type TemplateResult,
} from "lit";
import type { SeriesPoint, SeriesResult } from "../api/metrics-types.ts";
import type { Translator } from "../i18n.ts";
import { segments, valueAxis } from "./chart-scale.ts";
import { cssProps } from "./css-props.ts";

const HEIGHT = 220;
const MARGIN = { top: 12, right: 12, bottom: 28, left: 60 };
/** Candidate distances of the time axis ticks. */
const TICK_STEPS = [5, 10, 15, 30, 60, 120, 180, 360, 720, 1440, 2880, 10080].map((minutes) => minutes * 60_000);
const DAY = 86_400_000;
/** A pointer drag shorter than this is a click, not a zoom selection. */
const BRUSH_MIN_PX = 8;
let nextId = 0;

/** A moment marked with a vertical line, e.g. a firmware change of the coordinator. */
export interface ChartMarker {
    at: number;
    /** Short text for the tooltip, the legend and screen readers. */
    label: string;
}

export class AzdRttChart extends LitElement {
    static override properties = {
        series: { attribute: false },
        i18n: { attribute: false },
        label: { type: String },
        markers: { attribute: false },
        width: { state: true },
        active: { state: true },
        tableOpen: { state: true },
        brush: { state: true },
    };
    series: SeriesResult | undefined;
    i18n!: Translator;
    /** Accessible name of the chart (e.g. "Antwortzeiten, letzte 24 Stunden"). */
    label = "";
    /** Moments drawn as vertical lines; those outside the shown range are left out. */
    markers: ChartMarker[] = [];
    width = 640;
    active: number | null = null;
    tableOpen = false;
    /** Pixel range being marked with the pointer (drag to zoom, as in Home Assistant). */
    brush: { from: number; to: number } | null = null;
    private brushPlot: { width: number; start: number; end: number } | null = null;
    private observer: ResizeObserver | null = null;
    private readonly uid = `azd-rtt-${nextId++}`;

    static override styles = css`
        :host {
            display: block;
            /* The drawn width never widens the card: only the card decides (WebKit). */
            contain: inline-size;
            min-width: 0;
            --azd-chart-p95: #2b85e6;
            --azd-chart-p50: #00a888;
            color: var(--primary-text-color, #212121);
        }
        .brush {
            fill: var(--primary-color, #03a9f4);
            fill-opacity: 0.18;
            stroke: var(--primary-color, #03a9f4);
            stroke-opacity: 0.6;
        }
        .plot {
            position: relative;
            cursor: crosshair;
            user-select: none;
            touch-action: pan-y;
            /* Until the first measurement the drawing may be wider than the card. */
            overflow: hidden;
            outline: none;
            border-radius: 6px;
        }
        .plot:focus-visible {
            box-shadow: 0 0 0 2px var(--primary-color, #03a9f4);
        }
        svg {
            display: block;
        }
        .grid line {
            stroke: var(--divider-color, #e0e0e0);
            stroke-width: 1;
        }
        .axis text {
            fill: var(--secondary-text-color, #616161);
            font-size: 11px;
        }
        .p95 {
            fill: none;
            stroke: var(--azd-chart-p95);
            stroke-width: 2;
            stroke-linejoin: round;
        }
        .p50 {
            fill: none;
            stroke: var(--azd-chart-p50);
            stroke-width: 2;
            stroke-dasharray: 6 4;
            stroke-linejoin: round;
        }
        .dot95 {
            fill: var(--azd-chart-p95);
        }
        .dot50 {
            fill: var(--azd-chart-p50);
        }
        .outage {
            stroke: var(--error-color, #db4437);
            stroke-width: 2;
            stroke-linecap: round;
        }
        .few {
            fill: none;
            stroke: var(--secondary-text-color, #616161);
            stroke-width: 1.5;
        }
        .hatch-line {
            stroke: var(--secondary-text-color, #616161);
            stroke-width: 1;
            opacity: 0.45;
        }
        .cross {
            stroke: var(--secondary-text-color, #616161);
            stroke-width: 1;
        }
        .marker {
            stroke: var(--warning-color, #e65100);
            stroke-width: 2;
            stroke-dasharray: 2 3;
        }
        .marker-flag {
            fill: var(--warning-color, #e65100);
        }
        .tip {
            position: absolute;
            top: 4px;
            pointer-events: none;
            background: var(--card-background-color, #fff);
            color: var(--primary-text-color, #212121);
            border: 1px solid var(--divider-color, #e0e0e0);
            border-radius: 8px;
            padding: 6px 10px;
            font-size: 0.8rem;
            line-height: 1.4;
            box-shadow: 0 2px 6px rgb(0 0 0 / 15%);
            max-width: 240px;
            z-index: 1;
        }
        .tip strong {
            font-weight: 600;
        }
        .legend {
            display: flex;
            flex-wrap: wrap;
            gap: 4px 16px;
            margin-top: 8px;
            font-size: 0.85rem;
            color: var(--secondary-text-color, #616161);
        }
        .legend span {
            display: inline-flex;
            align-items: center;
            gap: 6px;
        }
        .key {
            display: inline-block;
            width: 22px;
            height: 10px;
        }
        .vh {
            position: absolute;
            width: 1px;
            height: 1px;
            overflow: hidden;
            clip: rect(0 0 0 0);
            white-space: nowrap;
        }
        details {
            margin-top: 8px;
            font-size: 0.85rem;
        }
        summary {
            cursor: pointer;
            color: var(--primary-color, #03a9f4);
            min-height: 32px;
            display: flex;
            align-items: center;
        }
        .table-scroll {
            overflow-x: auto;
            max-height: 320px;
            overflow-y: auto;
        }
        table {
            border-collapse: collapse;
            width: 100%;
        }
        th,
        td {
            text-align: left;
            padding: 4px 8px;
            border-bottom: 1px solid var(--divider-color, #e0e0e0);
            white-space: nowrap;
        }
        td.num,
        th.num {
            text-align: right;
        }
        th {
            font-weight: 500;
            color: var(--secondary-text-color, #616161);
            position: sticky;
            top: 0;
            background: var(--card-background-color, #fff);
        }
    `;

    override connectedCallback(): void {
        super.connectedCallback();
        if (typeof ResizeObserver !== "undefined") {
            this.observer = new ResizeObserver((entries) => {
                const width = Math.round(entries[0]?.contentRect.width ?? 0);
                if (width > 0 && Math.abs(width - this.width) > 1) this.width = width;
            });
            this.observer.observe(this);
        }
    }

    override disconnectedCallback(): void {
        super.disconnectedCallback();
        this.observer?.disconnect();
        this.observer = null;
    }

    protected override willUpdate(changed: PropertyValues): void {
        if (changed.has("series") && this.active !== null && this.active >= (this.series?.points.length ?? 0))
            this.active = null;
    }

    /** Missing value in the table: a dash for the eye, the word for screen readers. */
    private none(): TemplateResult {
        return html`<span aria-hidden="true">–</span><span class="vh">${this.i18n.t("value.missing")}</span>`;
    }

    private fmtMs(value: number): string {
        return this.i18n.withUnit(value, "unit.ms");
    }

    /** Length of the chosen period; the core widens it to whole intervals (a few minutes). */
    private requestedSpan(series: SeriesResult): number {
        return series.requested_end - series.requested_start;
    }

    private timeFormat(span: number): Intl.DateTimeFormat {
        return span <= DAY
            ? new Intl.DateTimeFormat(this.i18n.language, { hour: "2-digit", minute: "2-digit" })
            : new Intl.DateTimeFormat(this.i18n.language, { day: "2-digit", month: "2-digit" });
    }

    protected override render(): TemplateResult {
        const series = this.series;
        if (!series || !this.i18n) return html``;
        const shown = series.points.some((p) => p.state !== "no_data");
        if (!shown) return html``;
        return html`${this.renderPlot(series)}${this.renderLegend(series)}${this.renderTable(series)}`;
    }

    private renderPlot(series: SeriesResult): TemplateResult {
        const { i18n } = this;
        const width = Math.max(this.width, 240);
        const plotW = width - MARGIN.left - MARGIN.right;
        const plotH = HEIGHT - MARGIN.top - MARGIN.bottom;
        const span = series.end - series.start;
        const x = (t: number) => MARGIN.left + ((t - series.start) / span) * plotW;
        const mid = (p: SeriesPoint) => x((p.start + p.end) / 2);
        const highest = Math.max(0, ...series.points.map((p) => p.p95 ?? 0));
        const axis = valueAxis(highest);
        const y = (v: number) => MARGIN.top + plotH - (v / axis.top) * plotH;
        const base = MARGIN.top + plotH;
        const ticksY: number[] = [];
        for (let v = 0; v <= axis.top + 1e-9; v += axis.step) ticksY.push(v);
        const maxTicks = Math.max(2, Math.floor(plotW / 80));
        const step = TICK_STEPS.find((s) => span / s <= maxTicks) ?? TICK_STEPS[TICK_STEPS.length - 1] ?? DAY;
        const offset = new Date(series.start).getTimezoneOffset() * 60_000;
        const ticksX: number[] = [];
        // Ticks on local clock times (whole hours, midnight).
        for (let t = Math.ceil((series.start - offset) / step) * step + offset; t <= series.end; t += step)
            ticksX.push(t);
        const format = this.timeFormat(this.requestedSpan(series));
        const line = (points: SeriesPoint[], key: "p50" | "p95") =>
            points.map((p, i) => `${i ? "L" : "M"}${mid(p).toFixed(1)},${y(p[key] as number).toFixed(1)}`).join("");
        const lines: SVGTemplateResult[] = [];
        for (const key of ["p95", "p50"] as const) {
            for (const part of segments(series.points, key)) {
                if (part.length === 1) {
                    const p = part[0] as SeriesPoint;
                    lines.push(
                        svg`<circle class=${key === "p95" ? "dot95" : "dot50"} cx=${mid(p)} cy=${y(p[key] as number)} r="3"></circle>`,
                    );
                } else lines.push(svg`<path class=${key} d=${line(part, key)}></path>`);
            }
        }
        const marks: SVGTemplateResult[] = [];
        for (const p of series.points) {
            const left = x(p.start);
            const w = Math.max(1, x(p.end) - left);
            if (p.state === "not_recorded")
                marks.push(
                    svg`<rect x=${left} y=${MARGIN.top} width=${w} height=${plotH} fill=${`url(#${this.uid}-hatch)`}></rect>`,
                );
            else if (p.state === "outage") {
                const cx = mid(p);
                const cy = base - 8;
                marks.push(
                    svg`<line class="outage" x1=${cx - 5} y1=${cy - 5} x2=${cx + 5} y2=${cy + 5}></line><line class="outage" x1=${cx - 5} y1=${cy + 5} x2=${cx + 5} y2=${cy - 5}></line>`,
                );
            } else if (p.state === "insufficient_data")
                marks.push(svg`<circle class="few" cx=${mid(p)} cy=${base - 8} r="3.5"></circle>`);
        }
        const markers = this.visibleMarkers(series).map(
            (m) =>
                svg`<g data-marker=${m.at}><title>${m.label}</title><line class="marker" x1=${x(m.at)} x2=${x(m.at)} y1=${MARGIN.top} y2=${base}></line><path class="marker-flag" d=${`M${x(m.at)},${MARGIN.top}l6,-4v8z`}></path></g>`,
        );
        const active = this.active !== null ? series.points[this.active] : undefined;
        const tipLeft = active ? Math.min(Math.max(mid(active) + 12, 0), width - 250) : 0;
        return html`<div
            class="plot"
            tabindex="0"
            role="img"
            aria-label=${this.describe(series)}
            @keydown=${(e: KeyboardEvent) => this.onKey(e, series)}
            @blur=${() => (this.active = null)}
            @pointerleave=${() => (this.active = null)}
            @pointermove=${(e: PointerEvent) => this.onPointer(e, series, plotW)}
            @pointerdown=${(e: PointerEvent) => this.onBrushStart(e, series, plotW)}
            @pointerup=${(e: PointerEvent) => this.onBrushEnd(e)}
            @pointercancel=${() => (this.brush = null)}
            @dblclick=${() => this.zoomTo(null)}
        >
            <svg width=${width} height=${HEIGHT} viewBox=${`0 0 ${width} ${HEIGHT}`} aria-hidden="true">
                <defs>
                    <pattern id=${`${this.uid}-hatch`} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                        <line class="hatch-line" x1="0" y1="0" x2="0" y2="6"></line>
                    </pattern>
                </defs>
                <g class="grid">
                    ${ticksY.map((v) => svg`<line x1=${MARGIN.left} x2=${MARGIN.left + plotW} y1=${y(v)} y2=${y(v)}></line>`)}
                </g>
                ${marks}
                ${markers}
                ${lines}
                <g class="axis">
                    ${ticksY.map((v) => svg`<text x=${MARGIN.left - 6} y=${y(v) + 4} text-anchor="end">${this.fmtMs(v)}</text>`)}
                    ${ticksX.map((t) => svg`<text x=${x(t)} y=${HEIGHT - 8} text-anchor="middle">${format.format(new Date(t))}</text>`)}
                </g>
                ${active ? svg`<line class="cross" x1=${mid(active)} x2=${mid(active)} y1=${MARGIN.top} y2=${base}></line>` : nothing}
                ${
                    this.brush
                        ? svg`<rect class="brush" x=${MARGIN.left + Math.min(this.brush.from, this.brush.to)} y=${MARGIN.top} width=${Math.abs(this.brush.to - this.brush.from)} height=${plotH}></rect>`
                        : nothing
                }
            </svg>
            ${active ? html`<div class="tip" style=${cssProps({ left: `${tipLeft}px` })} aria-hidden="true">${this.tipText(active, i18n)}</div>` : nothing}
        </div>
        <div class="vh" aria-live="polite">${active ? this.tipText(active, i18n) : ""}</div>`;
    }

    private plotX(event: PointerEvent, plotW: number): number {
        const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
        return Math.min(Math.max(event.clientX - rect.left - MARGIN.left, 0), plotW);
    }

    private onBrushStart(event: PointerEvent, series: SeriesResult, plotW: number): void {
        if (event.button !== 0 || event.pointerType === "touch") return;
        const at = this.plotX(event, plotW);
        this.brushPlot = { width: plotW, start: series.start, end: series.end };
        this.brush = { from: at, to: at };
        (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
    }

    private onBrushEnd(event: PointerEvent): void {
        const brush = this.brush;
        const plot = this.brushPlot;
        this.brush = null;
        this.brushPlot = null;
        if (!brush || !plot) return;
        const to = this.plotX(event, plot.width);
        const left = Math.min(brush.from, to);
        const right = Math.max(brush.from, to);
        if (right - left < BRUSH_MIN_PX) return; // a click, not a selection
        const time = (px: number) => Math.round(plot.start + (px / plot.width) * (plot.end - plot.start));
        this.zoomTo({ from: time(left), to: time(right) });
    }

    /** Ask the card for a range (``null``: back to the chosen period). */
    private zoomTo(range: { from: number; to: number } | null): void {
        this.dispatchEvent(new CustomEvent("chart-zoom", { detail: range, bubbles: true, composed: true }));
    }

    private onPointer(event: PointerEvent, series: SeriesResult, plotW: number): void {
        if (this.brush) this.brush = { ...this.brush, to: this.plotX(event, plotW) };
        const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
        const share = (event.clientX - rect.left - MARGIN.left) / plotW;
        if (share < 0 || share > 1) {
            this.active = null;
            return;
        }
        const at = series.start + share * (series.end - series.start);
        const index = series.points.findIndex((p) => p.start <= at && at < p.end);
        this.active = index < 0 ? series.points.length - 1 : index;
    }

    private onKey(event: KeyboardEvent, series: SeriesResult): void {
        const last = series.points.length - 1;
        const current = this.active ?? last + 1;
        let next: number | null = null;
        if (event.key === "ArrowLeft") next = Math.max(0, current - 1);
        else if (event.key === "ArrowRight") next = Math.min(last, this.active === null ? last : current + 1);
        else if (event.key === "Home") next = 0;
        else if (event.key === "End") next = last;
        else if (event.key === "Escape") {
            this.active = null;
            return;
        } else return;
        event.preventDefault();
        this.active = next;
    }

    /** Text of one slice: time, values, state; shown in the tooltip and the table. */
    private stateText(p: SeriesPoint, i18n: Translator): string {
        if (p.state === "insufficient_data")
            return i18n.t("chart.state.insufficient_data", {
                n: i18n.number(p.n),
                min: i18n.number(this.series?.min_samples ?? 0),
            });
        if (p.state === "outage") return i18n.t("chart.state.outage", { count: i18n.number(p.attempts) });
        if (p.state === "no_data" && p.attempts > 0) return i18n.t("chart.state.no_rtt");
        return i18n.t(`chart.state.${p.state}`);
    }

    private range(p: SeriesPoint): string {
        const span = this.series ? this.requestedSpan(this.series) : 0;
        const time = new Intl.DateTimeFormat(this.i18n.language, { hour: "2-digit", minute: "2-digit" });
        const day = new Intl.DateTimeFormat(this.i18n.language, { day: "2-digit", month: "2-digit" });
        const from =
            span > DAY
                ? `${day.format(new Date(p.start))} ${time.format(new Date(p.start))}`
                : time.format(new Date(p.start));
        return `${from} – ${time.format(new Date(p.end))}`;
    }

    private tipText(p: SeriesPoint, i18n: Translator): TemplateResult {
        return html`<div>${this.range(p)}</div>
            ${
                p.state === "ok"
                    ? html`<div><strong>${this.fmtMs(p.p95 as number)}</strong> ${i18n.t("chart.p95")}</div>
                          <div><strong>${this.fmtMs(p.p50 as number)}</strong> ${i18n.t("chart.median")}</div>
                          <div>${i18n.t("chart.answers", { n: i18n.number(p.n) })}</div>`
                    : html`<div><strong>${this.stateText(p, i18n)}</strong></div>`
            }
            ${p.unanswered > 0 && p.state !== "outage" ? html`<div>${i18n.t("chart.unanswered", { count: i18n.number(p.unanswered), attempts: i18n.number(p.attempts) })}</div>` : nothing}`;
    }

    /** Markers inside the drawn range, oldest first. */
    private visibleMarkers(series: SeriesResult): ChartMarker[] {
        return (this.markers ?? [])
            .filter((m) => m.at >= series.start && m.at <= series.end)
            .sort((a, b) => a.at - b.at);
    }

    private describe(series: SeriesResult): string {
        const { i18n } = this;
        const outages = series.points.filter((p) => p.state === "outage").length;
        const gaps = series.points.filter((p) => p.state === "not_recorded").length;
        const parts = [this.label];
        parts.push(i18n.t("chart.describe.marks", { outages: i18n.number(outages), gaps: i18n.number(gaps) }));
        for (const m of this.visibleMarkers(series))
            parts.push(i18n.t("chart.marker.at", { label: m.label, time: i18n.dateTime(m.at) }));
        parts.push(i18n.t("chart.describe.keys"));
        return parts.join(". ");
    }

    private renderLegend(series: SeriesResult): TemplateResult {
        const { i18n } = this;
        const has = (state: string) => series.points.some((p) => p.state === state);
        return html`<div class="legend">
            <span
                ><svg class="key" viewBox="0 0 22 10" aria-hidden="true">${svg`<line class="p95" x1="0" x2="22" y1="5" y2="5"></line>`}</svg
                >${i18n.t("chart.p95")}</span
            >
            <span
                ><svg class="key" viewBox="0 0 22 10" aria-hidden="true">${svg`<line class="p50" x1="0" x2="22" y1="5" y2="5"></line>`}</svg
                >${i18n.t("chart.median")}</span
            >
            ${
                has("outage")
                    ? html`<span
                          ><svg class="key" viewBox="0 0 22 10" aria-hidden="true">${svg`<line class="outage" x1="7" y1="1" x2="15" y2="9"></line><line class="outage" x1="7" y1="9" x2="15" y2="1"></line>`}</svg
                          >${i18n.t("chart.legend.outage")}</span
                      >`
                    : nothing
            }
            ${
                has("insufficient_data")
                    ? html`<span
                          ><svg class="key" viewBox="0 0 22 10" aria-hidden="true">${svg`<circle class="few" cx="11" cy="5" r="3.5"></circle>`}</svg
                          >${i18n.t("chart.legend.few", { min: i18n.number(series.min_samples) })}</span
                      >`
                    : nothing
            }
            ${
                has("not_recorded")
                    ? html`<span
                          ><svg class="key" viewBox="0 0 22 10" aria-hidden="true">
                              <defs>
                                  <pattern id=${`${this.uid}-key`} width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                                      ${svg`<line class="hatch-line" x1="0" y1="0" x2="0" y2="4"></line>`}
                                  </pattern>
                              </defs>
                              ${svg`<rect x="0" y="0" width="22" height="10" fill=${`url(#${this.uid}-key)`}></rect>`}</svg
                          >${i18n.t("chart.legend.not_recorded")}</span
                      >`
                    : nothing
            }
            ${
                this.visibleMarkers(series).length
                    ? html`<span data-legend="marker"
                          ><svg class="key" viewBox="0 0 22 10" aria-hidden="true">${svg`<line class="marker" x1="11" x2="11" y1="0" y2="10"></line>`}</svg
                          >${i18n.t("chart.legend.marker")}</span
                      >`
                    : nothing
            }
            <span>${i18n.t("chart.legend.gap")}</span>
        </div>`;
    }

    private renderTable(series: SeriesResult): TemplateResult {
        const { i18n } = this;
        const rows = series.points.filter((p) => p.state !== "no_data");
        return html`<details @toggle=${(e: Event) => (this.tableOpen = (e.target as HTMLDetailsElement).open)}>
            <summary>${i18n.t("chart.table")}</summary>
            ${
                this.tableOpen
                    ? html`<div class="table-scroll" tabindex="0" role="region" aria-label=${i18n.t("chart.table")}>
                          <table>
                              <thead>
                                  <tr>
                                      <th scope="col">${i18n.t("chart.col.time")}</th>
                                      <th scope="col" class="num">${i18n.t("chart.median")}</th>
                                      <th scope="col" class="num">${i18n.t("chart.p95")}</th>
                                      <th scope="col" class="num">${i18n.t("chart.col.answers")}</th>
                                      <th scope="col" class="num">${i18n.t("chart.col.unanswered")}</th>
                                      <th scope="col">${i18n.t("chart.col.state")}</th>
                                  </tr>
                              </thead>
                              <tbody>
                                  ${rows.map(
                                      (p) => html`<tr>
                                          <td>${this.range(p)}</td>
                                          <td class="num">${p.p50 === null ? this.none() : this.fmtMs(p.p50)}</td>
                                          <td class="num">${p.p95 === null ? this.none() : this.fmtMs(p.p95)}</td>
                                          <td class="num">${p.state === "not_recorded" ? this.none() : i18n.number(p.n)}</td>
                                          <td class="num">${p.state === "not_recorded" ? this.none() : i18n.number(p.unanswered)}</td>
                                          <td>${this.stateText(p, i18n)}</td>
                                      </tr>`,
                                  )}
                              </tbody>
                          </table>
                      </div>`
                    : nothing
            }
        </details>`;
    }
}
