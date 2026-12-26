// Key metrics and response time chart: the four cards of the overview
// (instance values) and the metrics block of the device page. Values come from
// stats/summary and stats/series of the core; the frontend computes nothing and shows
// missing values with their reason, never as 0. Each value names its provenance
// and period.

import { css, html, nothing, type TemplateResult } from "lit";
import type { FirmwareHistory } from "../api/firmware-types.ts";
import {
    METRIC_PERIODS,
    type Metric,
    type MetricPeriod,
    type SeriesResult,
    type SummaryResult,
} from "../api/metrics-types.ts";
import type { InstanceStatus } from "../api/types.ts";
import { appLink } from "../components/links.ts";
import type { ChartMarker } from "../components/rtt-chart.ts";
import { SafeElement } from "../components/safe-element.ts";
import type { Source, SourceState } from "../data/source.ts";
import type { Translator } from "../i18n.ts";
import {
    mdiAccessPoint,
    mdiCalendarCheckOutline,
    mdiCheckNetworkOutline,
    mdiMessageAlertOutline,
    mdiSync,
    mdiTimerOutline,
} from "../icons.ts";
import { shared } from "../styles.ts";
import { loadingLine } from "./actions.ts";
import { versionText } from "./firmware-format.ts";
import { originText, reasonText, showMetric } from "./metric-format.ts";

const PERIOD_KEY = "azd.metrics.period.v1";
/** Fired (bubbling, composed) when the user chooses another period. */
export const PERIOD_EVENT = "azd-period-changed";

/** Remember ``period`` for every view and tell the views around. */
export function choosePeriod(
    storage: { setItem(key: string, value: string): void } | null | undefined,
    period: MetricPeriod,
    from: EventTarget,
): void {
    try {
        storage?.setItem(PERIOD_KEY, period);
    } catch {
        // Only a convenience.
    }
    from.dispatchEvent(new CustomEvent(PERIOD_EVENT, { detail: period, bubbles: true, composed: true }));
}
/**
 * The metrics are read again this often while the page is visible, per period: a long
 * period changes little per minute and costs the core most (docs/DATENMODELL.md,
 * "Response time series"). Reconnects and returning to the page read at once (store).
 */
export const METRICS_REFRESH_MS: Record<MetricPeriod, number> = {
    "1h": 60_000,
    "24h": 300_000,
    "7d": 900_000,
    "14d": 900_000,
};

/**
 * The one period control of a page (segmented buttons, the same everywhere): it sets the
 * period for the whole page and every view.
 */
export function periodPicker(
    i18n: Translator,
    current: MetricPeriod,
    choose: (period: MetricPeriod) => void,
): TemplateResult {
    return html`<div class="periods" role="group" aria-label=${i18n.t("metrics.period")}>
        ${METRIC_PERIODS.map(
            (p) => html`<button
                type="button"
                data-period=${p}
                title=${i18n.t(`metrics.period.${p}`)}
                aria-pressed=${p === current ? "true" : "false"}
                @click=${() => choose(p)}
            >
                ${i18n.t(`metrics.period.button.${p}`)}
            </button>`,
        )}
    </div>`;
}

/** The same choice as one compact native select, for the header on phones. */
export function periodSelect(
    i18n: Translator,
    current: MetricPeriod,
    choose: (period: MetricPeriod) => void,
): TemplateResult {
    return html`<select
        class="plain period-select"
        aria-label=${i18n.t("metrics.period")}
        @change=${(e: Event) => choose((e.target as HTMLSelectElement).value as MetricPeriod)}
    >
        ${METRIC_PERIODS.map(
            (p) => html`<option value=${p} ?selected=${p === current}>${i18n.t(`metrics.period.button.${p}`)}</option>`,
        )}
    </select>`;
}

/** Last chosen period, shared by the overview, the diagnosis and the device page. */
export function storedPeriod(storage: { getItem(key: string): string | null } | undefined): MetricPeriod {
    try {
        const value = storage?.getItem(PERIOD_KEY);
        return METRIC_PERIODS.includes(value as MetricPeriod) ? (value as MetricPeriod) : "24h";
    } catch {
        return "24h";
    }
}

const CARD_ICONS: Record<string, string> = {
    response_time: mdiTimerOutline,
    unanswered_requests: mdiMessageAlertOutline,
    retries: mdiSync,
    availability: mdiCheckNetworkOutline,
    stable_since: mdiCalendarCheckOutline,
    link_quality: mdiAccessPoint,
    signal_strength: mdiAccessPoint,
};

const metricStyles = css`
    .head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px 16px;
        flex-wrap: wrap;
        margin-bottom: 12px;
    }
    .head h2,
    .head h3 {
        margin: 0;
        font-size: 1.1rem;
        font-weight: 500;
    }
    .cards {
        display: grid;
        gap: 16px;
        grid-template-columns: repeat(4, minmax(0, 1fr));
    }
    @media (max-width: 1100px) {
        .cards {
            grid-template-columns: repeat(2, minmax(0, 1fr));
        }
    }
    @media (max-width: 480px) {
        .cards {
            grid-template-columns: minmax(0, 1fr);
        }
    }
    .tile {
        display: grid;
        grid-template-columns: auto minmax(0, 1fr);
        gap: 2px 12px;
        align-items: start;
        min-width: 0;
    }
    .tile azd-icon {
        grid-row: span 4;
        color: var(--secondary-text-color, #616161);
        --azd-icon-size: 24px;
        margin-top: 2px;
    }
    .tile .label {
        font-weight: 500;
    }
    .tile .value {
        font-size: 1.5rem;
        font-weight: 600;
        line-height: 1.2;
        overflow-wrap: anywhere;
    }
    .tile .value.none {
        font-size: 1.05rem;
        font-weight: 500;
        color: var(--secondary-text-color, #616161);
    }
    .tile .origin {
        font-size: 0.78rem;
    }
    .pair {
        display: grid;
        gap: 16px;
        grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
        margin-top: 16px;
        align-items: stretch;
    }
    @media (max-width: 1100px) {
        .pair {
            grid-template-columns: minmax(0, 1fr);
        }
    }
    .chart-note {
        margin: 8px 0 0;
    }
    .chart-zoom {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        margin: 0 0 8px;
    }
    .busy {
        opacity: 0.6;
    }
    .replay {
        margin-left: 8px;
    }
    .device-tiles {
        display: grid;
        gap: 12px;
        grid-template-columns: repeat(auto-fill, minmax(min(100%, 170px), 1fr));
        margin-bottom: 16px;
    }
    .device-tiles .tile {
        padding: 10px 12px;
        border-radius: 10px;
        background: var(--secondary-background-color, #f5f5f5);
    }
`;

/** Shared behaviour: period choice, sources, periodic refresh, loading and error states. */
/** Shortest range a chart selection zooms to (the finest stored values are 5 minutes). */
const ZOOM_MIN_MS = 30 * 60_000;

abstract class MetricsBase extends SafeElement {
    static override properties = {
        ...SafeElement.properties,
        period: { state: true },
        zoom: { state: true },
    };
    period: MetricPeriod = "24h";
    /** Range marked in the chart; the chart alone follows it, the cards keep the period. */
    zoom: { from: number; to: number } | null = null;
    private timer: ReturnType<typeof setInterval> | null = null;
    private lastRefresh = Date.now();

    protected abstract sources(): Array<Source<unknown>>;

    /** The page's period control changed: follow it. */
    private readonly onPeriod = (e: Event) => {
        const period = (e as CustomEvent<MetricPeriod>).detail;
        if (period === this.period) return;
        this.zoom = null;
        this.period = period;
    };

    override connectedCallback(): void {
        super.connectedCallback();
        this.period = storedPeriod(this.ctx?.platform.storage ?? undefined);
        window.addEventListener(PERIOD_EVENT, this.onPeriod);
        this.timer = setInterval(() => {
            if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
            if (Date.now() - this.lastRefresh < METRICS_REFRESH_MS[this.period]) return;
            this.lastRefresh = Date.now();
            for (const source of this.sources()) void source.refresh();
        }, 30_000);
    }

    override disconnectedCallback(): void {
        super.disconnectedCallback();
        window.removeEventListener(PERIOD_EVENT, this.onPeriod);
        if (this.timer) clearInterval(this.timer);
        this.timer = null;
    }

    /** Parameters of the chart: the marked range or the chosen period. */
    protected chartRange(): Record<string, unknown> {
        return this.zoom ? { from: this.zoom.from, to: this.zoom.to } : { period: this.period };
    }

    private onZoom(range: { from: number; to: number } | null): void {
        if (range && range.to - range.from < ZOOM_MIN_MS) {
            const middle = (range.from + range.to) / 2;
            range = { from: Math.round(middle - ZOOM_MIN_MS / 2), to: Math.round(middle + ZOOM_MIN_MS / 2) };
        }
        this.zoom = range;
    }

    protected stateOf<T>(state: SourceState<T>): TemplateResult | null {
        if (state.data !== undefined) return null;
        return loadingLine(this.ctx, state.error, { failed: "metrics.load_failed" });
    }

    protected tile(key: string, label: string, metric: Metric | undefined, extra?: Metric): TemplateResult {
        const { i18n } = this.ctx;
        const shown = showMetric(i18n, key, metric, extra);
        return html`<div class="tile" data-metric=${key}>
            <azd-icon .path=${CARD_ICONS[key] ?? mdiTimerOutline}></azd-icon>
            <span class="label">${label}</span>
            <span class="value ${shown.ok ? "" : "none"}">${shown.value}</span>
            <span class="muted small"
                >${
                    shown.parts
                        ? html`${shown.parts.map((p) => html`${p.sep}${appLink(this.ctx, p.route, p.text)}`)}${
                              shown.tail ? ` · ${shown.tail}` : ""
                          }`
                        : shown.detail
                }</span
            >
            <span class="muted origin">${originText(i18n, metric)}</span>
        </div>`;
    }

    /** Time of the shown values, once for all tiles. */
    protected asOfText(asOf: number | undefined): TemplateResult | typeof nothing {
        const { i18n } = this.ctx;
        return asOf
            ? html`<span class="muted small" data-as-of>${i18n.t("state.as_of", { time: i18n.dateTime(asOf) })}</span>`
            : nothing;
    }

    /** Firmware changes of the coordinator as markers of the chart. */
    protected firmwareMarkers(instanceId: string): ChartMarker[] {
        const { i18n } = this.ctx;
        const history = this.watch(
            this.ctx.store.query<FirmwareHistory>("firmware/history", { instance_id: instanceId }),
        ).data;
        return (history?.changes ?? []).map((c) => ({
            at: c.at,
            label: i18n.t("chart.marker.firmware", { from: versionText(i18n, c.from), to: versionText(i18n, c.to) }),
        }));
    }

    protected renderChart(
        state: SourceState<SeriesResult>,
        label: string,
        markers: ChartMarker[] = [],
    ): TemplateResult {
        const { i18n } = this.ctx;
        const waiting = this.stateOf(state);
        if (waiting) return waiting;
        const series = state.data as SeriesResult;
        const drawable = series.points.some((p) => p.state !== "no_data");
        return html`<div class=${state.loading || state.stale ? "busy" : ""} aria-busy=${state.loading ? "true" : "false"}>
            ${
                this.zoom
                    ? html`<p class="chart-zoom">
                          <span class="muted small">${i18n.t("chart.zoomed", { from: i18n.dateTime(this.zoom.from), to: i18n.dateTime(this.zoom.to) })}</span>
                          <button class="btn" @click=${() => this.onZoom(null)}>${i18n.t("chart.zoom_reset")}</button>
                      </p>`
                    : nothing
            }
            ${
                drawable
                    ? html`<azd-rtt-chart
                          .series=${series}
                          .markers=${markers}
                          .i18n=${i18n}
                          label=${label}
                          @chart-zoom=${(e: CustomEvent<{ from: number; to: number } | null>) => this.onZoom(e.detail)}
                      ></azd-rtt-chart>`
                    : nothing
            }
            ${drawable && !this.zoom ? html`<p class="muted small chart-note">${i18n.t("chart.zoom_hint")}</p>` : nothing}
            ${
                series.state !== "ok"
                    ? html`<p class="muted chart-note">
                          <strong>${i18n.t(`metric.state.${series.state}`)}</strong> –
                          ${reasonText(i18n, series as unknown as Metric)}
                      </p>`
                    : nothing
            }
            <p class="muted small chart-note">
                ${i18n.t("chart.note", { width: this.sliceText(series.point_ms) })}
                ${series.complete ? nothing : html` · <strong>${i18n.t("metric.incomplete")}</strong>`}
                ${state.stale ? html` · <strong>${i18n.t("state.stale")}</strong>` : nothing}
            </p>
        </div>`;
    }

    private sliceText(width: number): string {
        const { i18n } = this.ctx;
        const minutes = Math.round(width / 60_000);
        return minutes < 60 ? i18n.withUnit(minutes, "unit.minutes") : i18n.withUnit(minutes / 60, "unit.hours");
    }

    protected replayChip(): TemplateResult | typeof nothing {
        const { i18n, store } = this.ctx;
        return store.status.state.data?.mode === "replay"
            ? html`<span class="chip replay">${i18n.t("metrics.replay")}</span>`
            : nothing;
    }
}

/** Overview: four instance cards, then the chart next to the slotted infrastructure card. */
export class AzdMetricOverview extends MetricsBase {
    static override properties = {
        ...MetricsBase.properties,
        instance: { attribute: false },
        multiple: { type: Boolean },
    };
    instance!: InstanceStatus;
    /** More than one instance is shown: name it in the headings. */
    multiple = false;
    static override styles = [shared, metricStyles];

    private summary(): Source<SummaryResult> {
        return this.ctx.store.query<SummaryResult>("stats/summary", {
            instance_id: this.instance.id,
            period: this.period,
            include_devices: false,
        });
    }

    private series(): Source<SeriesResult> {
        return this.ctx.store.query<SeriesResult>("stats/series", {
            instance_id: this.instance.id,
            ...this.chartRange(),
        });
    }

    protected sources(): Array<Source<unknown>> {
        return this.instance ? [this.summary() as Source<unknown>, this.series() as Source<unknown>] : [];
    }

    protected renderSafe(): TemplateResult {
        const { i18n } = this.ctx;
        if (!this.instance) return html``;
        const summary = this.watch(this.summary());
        const series = this.watch(this.series());
        const name = this.multiple ? `${this.instance.name}: ` : "";
        const net = summary.data?.network;
        const waiting = this.stateOf(summary);
        const chartLabel = `${i18n.t("chart.title")}, ${i18n.t(`metrics.period.${this.period}`)}`;
        return html`
            <div class="head">
                <h2>${name}${i18n.t("metrics.title")}${this.replayChip()}</h2>
                ${this.asOfText(summary.data?.requested_end)}
            </div>
            ${
                waiting
                    ? html`<azd-card>${waiting}</azd-card>`
                    : html`<div class="cards ${summary.loading || summary.stale ? "busy" : ""}" aria-busy=${summary.loading ? "true" : "false"}>
                          <azd-card>${this.tile("response_time", i18n.t("metric.response_time"), net?.response_time)}</azd-card>
                          <azd-card
                              >${this.tile("unanswered_requests", i18n.t("metric.unanswered_requests"), net?.unanswered_requests, net?.timeouts)}</azd-card
                          >
                          <azd-card>${this.tile("retries", i18n.t("metric.retries"), net?.retries)}</azd-card>
                          <azd-card>${this.tile("stable_since", i18n.t("metric.stable_since"), net?.stable_since)}</azd-card>
                      </div>`
            }
            <div class="pair">
                <azd-card .heading=${`${name}${i18n.t("chart.title")}`}>${this.renderChart(series, chartLabel, this.firmwareMarkers(this.instance.id))}</azd-card>
                <slot name="side"></slot>
            </div>
        `;
    }
}

/** Device page: metrics of one device and its response time chart. */
export class AzdMetricDevice extends MetricsBase {
    static override properties = {
        ...MetricsBase.properties,
        instanceId: { type: String },
        ieee: { type: String },
        signals: { type: Boolean },
    };
    instanceId = "";
    ieee = "";
    /** Signal values instead of answers, for a source that measures none (ZHA). */
    signals = false;
    static override styles = [shared, metricStyles];

    private summary(): Source<SummaryResult> {
        return this.ctx.store.query<SummaryResult>("stats/summary", {
            instance_id: this.instanceId,
            ieee: this.ieee,
            period: this.period,
        });
    }

    private series(): Source<SeriesResult> {
        return this.ctx.store.query<SeriesResult>("stats/series", {
            instance_id: this.instanceId,
            ieee: this.ieee,
            ...this.chartRange(),
        });
    }

    protected sources(): Array<Source<unknown>> {
        if (!this.ieee) return [];
        const summary = this.summary() as Source<unknown>;
        return this.signals ? [summary] : [summary, this.series() as Source<unknown>];
    }

    protected renderSafe(): TemplateResult {
        const { i18n } = this.ctx;
        const summary = this.watch(this.summary());
        if (this.signals) return this.renderSignals(summary);
        const series = this.watch(this.series());
        const m = summary.data?.devices?.[0]?.metrics;
        const waiting = this.stateOf(summary);
        const chartLabel = `${i18n.t("chart.title")}, ${i18n.t(`metrics.period.${this.period}`)}`;
        return html`<azd-card .heading=${i18n.t("metrics.device_title")}>
            <div class="head">
                ${this.asOfText(summary.data?.requested_end)}
                <span>${this.replayChip()}</span>
            </div>
            ${
                waiting ??
                html`<div class="device-tiles ${summary.loading || summary.stale ? "busy" : ""}" aria-busy=${summary.loading ? "true" : "false"}>
                    ${this.tile("response_time", i18n.t("metric.response_time"), m?.response_time)}
                    ${this.tile("unanswered_requests", i18n.t("metric.unanswered_requests"), m?.unanswered_requests, m?.timeouts)}
                    ${this.tile("retries", i18n.t("metric.retries"), m?.retries)}
                    ${this.tile("availability", i18n.t("metric.availability"), m?.availability)}
                </div>`
            }
            <h3>${i18n.t("chart.title")}</h3>
            ${this.renderChart(series, chartLabel, this.firmwareMarkers(this.instanceId))}
        </azd-card>`;
    }

    private renderSignals(summary: SourceState<SummaryResult>): TemplateResult {
        const { i18n } = this.ctx;
        const m = summary.data?.devices?.[0]?.metrics;
        return html`<azd-card .heading=${i18n.t("metrics.device_title")}>
            <div class="head">${this.asOfText(summary.data?.requested_end)}</div>
            ${
                this.stateOf(summary) ??
                html`<div class="device-tiles ${summary.loading || summary.stale ? "busy" : ""}" aria-busy=${summary.loading ? "true" : "false"}>
                    ${this.tile("availability", i18n.t("metric.availability"), m?.availability)}
                    ${this.tile("link_quality", i18n.t("metric.link_quality"), m?.link_quality)}
                    ${
                        m?.signal_strength && m.signal_strength.state !== "not_supported"
                            ? this.tile("signal_strength", i18n.t("metric.signal_strength"), m.signal_strength)
                            : nothing
                    }
                </div>`
            }
        </azd-card>`;
    }
}
