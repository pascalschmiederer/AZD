// Channel energy chart: relative energy 0-100 % of channels 11-26 as
// bars, one or two scans side by side. Own small SVG component: 16 fixed
// bars need no chart library. The operating channel is
// marked by a frame and the label "in Betrieb", so it does not depend on colour; a
// channel without a value gets no bar but "–". Wi-Fi channels 1, 6 and 11 are drawn as
// hatched frequency position below the axis (not measured). No red/yellow rating.

import { css, html, LitElement, nothing, type PropertyValues, type SVGTemplateResult, svg } from "lit";
import type { Translator } from "../i18n.ts";

export interface EnergySeries {
    label: string;
    values: Record<string, number | null>;
}

const CHANNELS = Array.from({ length: 16 }, (_, i) => 11 + i);
const MARGIN = { top: 34, right: 8, bottom: 52, left: 44 };
let nextId = 0;

export class AzdEnergyChart extends LitElement {
    static override properties = {
        series: { attribute: false },
        channel: { attribute: false },
        wifi: { attribute: false },
        i18n: { attribute: false },
        label: { type: String },
        height: { type: Number },
        compact: { type: Boolean },
        width: { state: true },
    };
    series: EnergySeries[] = [];
    /** Operating channel (null: unknown). */
    channel: number | null = null;
    wifi: Array<{ wifi: number; channels: number[] }> = [];
    i18n!: Translator;
    label = "";
    height = 260;
    /** Small variant of the overview: no value labels, no table. */
    compact = false;
    /** Measured width; 0 until the first measurement (nothing wider than the card is drawn). */
    width = 0;
    private observer: ResizeObserver | null = null;
    private readonly uid = `azd-energy-${nextId++}`;

    static override styles = css`
        :host {
            display: block;
            contain: inline-size;
            min-width: 0;
            --azd-energy: #4a90c2;
            --azd-energy-own: #0b5f97;
            --azd-energy-compare: #9e9e9e;
            color: var(--primary-text-color, #212121);
        }
        svg {
            display: block;
            overflow: visible;
        }
        .grid line {
            stroke: var(--divider-color, #e0e0e0);
        }
        text {
            fill: var(--secondary-text-color, #616161);
            font-size: 11px;
        }
        text.value {
            fill: var(--primary-text-color, #212121);
            font-size: 10px;
        }
        text.own {
            fill: var(--primary-text-color, #212121);
            font-weight: 600;
        }
        .s0 {
            fill: var(--azd-energy);
        }
        .s0.own {
            fill: var(--azd-energy-own);
        }
        .s1 {
            fill: var(--azd-energy-compare);
        }
        .frame {
            fill: none;
            stroke: var(--primary-text-color, #212121);
            stroke-width: 2;
        }
        .wifi rect {
            stroke: var(--secondary-text-color, #616161);
            stroke-width: 0.5;
        }
        .hatch-line {
            stroke: var(--secondary-text-color, #616161);
            stroke-width: 1;
            opacity: 0.5;
        }
        .legend {
            display: flex;
            flex-wrap: wrap;
            gap: 4px 16px;
            margin-top: 6px;
            font-size: 0.85rem;
            color: var(--secondary-text-color, #616161);
        }
        .legend span {
            display: inline-flex;
            align-items: center;
            gap: 6px;
        }
        .swatch {
            display: inline-block;
            width: 14px;
            height: 10px;
            border-radius: 2px;
        }
        .swatch.own {
            background: var(--azd-energy-own);
            outline: 2px solid var(--primary-text-color, #212121);
            outline-offset: -1px;
        }
        .swatch.s0 {
            background: var(--azd-energy);
        }
        .swatch.s1 {
            background: var(--azd-energy-compare);
        }
        .swatch.wifi {
            background: repeating-linear-gradient(
                45deg,
                transparent 0 3px,
                var(--secondary-text-color, #616161) 3px 4px
            );
            opacity: 0.6;
        }
        details {
            margin-top: 8px;
            font-size: 0.85rem;
        }
        summary {
            cursor: pointer;
            color: var(--primary-color, #03a9f4);
        }
        table {
            border-collapse: collapse;
            margin-top: 6px;
        }
        th,
        td {
            padding: 2px 10px 2px 0;
            text-align: right;
            font-variant-numeric: tabular-nums;
        }
        th:first-child,
        td:first-child {
            text-align: left;
        }
        .pending {
            min-height: 160px;
        }
    `;

    override connectedCallback(): void {
        super.connectedCallback();
        if (typeof ResizeObserver !== "undefined") {
            this.observer = new ResizeObserver((entries) => {
                const w = Math.round(entries[0]?.contentRect.width ?? 0);
                // Next frame: the new height must not land in this observation (WebKit loop warning).
                if (w > 0 && Math.abs(w - this.width) > 1) requestAnimationFrame(() => (this.width = w));
            });
            this.observer.observe(this);
        } else this.width = 600;
    }

    override disconnectedCallback(): void {
        super.disconnectedCallback();
        this.observer?.disconnect();
        this.observer = null;
    }

    protected override shouldUpdate(changed: PropertyValues): boolean {
        return Boolean(this.i18n) && super.shouldUpdate(changed);
    }

    override render() {
        const { i18n } = this;
        if (this.width === 0) return html`<div class="pending"></div>`;
        const w = Math.max(240, this.width);
        const h = this.height;
        const plotW = w - MARGIN.left - MARGIN.right;
        const plotH = h - MARGIN.top - MARGIN.bottom;
        const slot = plotW / CHANNELS.length;
        const n = Math.max(1, this.series.length);
        const barW = Math.max(2, (slot * 0.72) / n);
        const y = (v: number) => MARGIN.top + plotH - (Math.min(100, Math.max(0, v)) / 100) * plotH;
        const x = (c: number) => MARGIN.left + (c - 11) * slot;
        const showValues = !this.compact && barW >= 14;
        const bars: SVGTemplateResult[] = [];
        for (const c of CHANNELS) {
            const own = c === this.channel;
            this.series.forEach((s, i) => {
                const v = s.values[String(c)];
                const bx = x(c) + (slot - barW * n) / 2 + i * barW;
                if (v === null || v === undefined) {
                    if (i === 0)
                        bars.push(svg`<text x=${x(c) + slot / 2} y=${MARGIN.top + plotH - 4} text-anchor="middle"
                            >–</text>`);
                    return;
                }
                const top = y(v);
                bars.push(svg`<rect class="s${i} ${own && i === 0 ? "own" : ""}" x=${bx} y=${top}
                    width=${barW - 1} height=${MARGIN.top + plotH - top} rx="2"></rect>`);
                if (own && i === 0)
                    bars.push(svg`<rect class="frame" x=${bx - 1} y=${top - 1} width=${barW + 1}
                        height=${MARGIN.top + plotH - top + 1} rx="2"></rect>`);
                if (showValues)
                    bars.push(svg`<text class="value" x=${bx + barW / 2} y=${top - 3} text-anchor="middle"
                        >${Math.round(v)}</text>`);
            });
            if (own)
                bars.push(svg`<text class="own" x=${x(c) + slot / 2} y=${MARGIN.top - 20} text-anchor="middle"
                    >${i18n.t("radio.chart.own_short")}</text>`);
        }
        const ticks = [0, 25, 50, 75, 100];
        const axisY = MARGIN.top + plotH;
        const wifiY = axisY + 26;
        return html`<svg
                width=${w}
                height=${h}
                role="img"
                aria-label=${this.label}
            >
                <defs>
                    <pattern id=${`${this.uid}-hatch`} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                        <line class="hatch-line" x1="0" y1="0" x2="0" y2="6"></line>
                    </pattern>
                </defs>
                <g class="grid">
                    ${ticks.map(
                        (t) => svg`<line x1=${MARGIN.left} x2=${w - MARGIN.right} y1=${y(t)} y2=${y(t)}></line>
                            <text x=${MARGIN.left - 6} y=${y(t) + 4} text-anchor="end">${t} %</text>`,
                    )}
                </g>
                ${bars}
                ${CHANNELS.map(
                    (c) => svg`<text class=${c === this.channel ? "own" : ""} x=${x(c) + slot / 2} y=${axisY + 16}
                        text-anchor="middle">${slot >= 16 || c % 5 === 0 || c === this.channel ? c : ""}</text>`,
                )}
                ${
                    this.wifi.length
                        ? svg`<g class="wifi">
                              <text x=${MARGIN.left - 6} y=${wifiY + 12} text-anchor="end">${i18n.t("radio.chart.wifi_short")}</text>
                              ${this.wifi.map((band) => {
                                  const first = Math.min(...band.channels);
                                  const last = Math.max(...band.channels);
                                  const bx = x(first) + 2;
                                  const bw = x(last) + slot - 2 - bx;
                                  return svg`<rect x=${bx} y=${wifiY} width=${bw} height="16" rx="3" fill=${`url(#${this.uid}-hatch)`}></rect>
                                      <text x=${bx + bw / 2} y=${wifiY + 12} text-anchor="middle"
                                          >${i18n.t("radio.chart.wifi_channel", { n: band.wifi })}</text>`;
                              })}
                          </g>`
                        : nothing
                }
            </svg>
            <div class="legend">
                ${
                    this.channel !== null
                        ? html`<span><i class="swatch own"></i>${i18n.t("radio.chart.own", { channel: this.channel })}</span>`
                        : nothing
                }
                ${this.series.map((s, i) => html`<span><i class="swatch s${i}"></i>${s.label}</span>`)}
                ${this.wifi.length ? html`<span><i class="swatch wifi"></i>${i18n.t("radio.chart.wifi")}</span>` : nothing}
            </div>
            ${this.compact ? nothing : this.renderTable()}`;
    }

    private renderTable() {
        const { i18n } = this;
        const cell = (v: number | null | undefined) =>
            v === null || v === undefined ? i18n.t("radio.not_measured") : i18n.withUnit(v, "unit.percent");
        return html`<details>
            <summary>${i18n.t("radio.chart.table")}</summary>
            <table>
                <thead>
                    <tr>
                        <th scope="col">${i18n.t("radio.channel")}</th>
                        ${this.series.map((s) => html`<th scope="col">${s.label}</th>`)}
                    </tr>
                </thead>
                <tbody>
                    ${CHANNELS.map(
                        (c) => html`<tr>
                            <th scope="row">${c}${c === this.channel ? ` (${i18n.t("radio.chart.own_short")})` : ""}</th>
                            ${this.series.map((s) => html`<td>${cell(s.values[String(c)])}</td>`)}
                        </tr>`,
                    )}
                </tbody>
            </table>
        </details>`;
    }
}
