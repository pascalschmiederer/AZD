// Legend of the network map: node shapes, the drawn kinds of connections
// with their counts and the line styles "schwach" and "nicht gemessen". Shared by the
// page and the Lovelace card.

import { css, html, nothing, type TemplateResult } from "lit";
import type { MapEdge } from "../api/network-map-types.ts";
import type { Translator } from "../i18n.ts";
import { legend, styleCounts } from "./map-model.ts";

export const mapLegendStyles = css`
    .legend {
        display: flex;
        flex-wrap: wrap;
        gap: 6px 14px;
        font-size: 0.85rem;
        align-items: center;
    }
    .legend .key {
        display: inline-flex;
        gap: 6px;
        align-items: center;
    }
    .legend svg {
        width: 28px;
        height: 12px;
        overflow: visible;
    }
    .legend line {
        stroke-width: 2.2;
    }
    .k-observed line {
        stroke: var(--primary-color, #03a9f4);
        stroke-width: 3;
    }
    .k-possible line {
        stroke: var(--success-color, #43a047);
    }
    .k-historical line {
        stroke: var(--secondary-text-color, #727272);
        stroke-dasharray: 2 3;
    }
    .k-unknown line {
        stroke: var(--disabled-text-color, #9e9e9e);
        stroke-dasharray: 10 4 2 4;
    }
    .k-weak line {
        stroke: var(--warning-color, #ffa600);
        stroke-dasharray: 7 5;
    }
    .k-unmeasured line {
        stroke: var(--disabled-text-color, #9e9e9e);
        stroke-dasharray: 1 5;
        stroke-width: 2.5;
        stroke-linecap: round;
    }
    .shape-key {
        fill: var(--card-background-color, #fff);
        stroke: var(--primary-text-color, #212121);
        stroke-width: 1.4;
    }
`;

const line = html`<svg viewBox="0 0 28 12" aria-hidden="true"><line x1="2" y1="6" x2="26" y2="6"></line></svg>`;

/** Legend rows: only what is drawn, counted from the drawn connections. */
export function mapLegend(i18n: Translator, edges: MapEdge[]): TemplateResult {
    const rows = legend(edges);
    const styles = styleCounts(edges);
    return html`<div class="legend" role="group" aria-label=${i18n.t("map.legend")}>
        <span class="key"
            ><svg viewBox="-14 -6 28 12" aria-hidden="true"><rect class="shape-key" x="-5" y="-5" width="10" height="10" rx="2"></rect></svg
            >${i18n.t("map.role.coordinator")}</span
        >
        <span class="key"
            ><svg viewBox="-14 -6 28 12" aria-hidden="true"><circle class="shape-key" r="5"></circle></svg>${i18n.t("map.role.router")}</span
        >
        <span class="key"
            ><svg viewBox="-14 -6 28 12" aria-hidden="true">
                <rect class="shape-key" x="-3.5" y="-3.5" width="7" height="7" transform="rotate(45)"></rect></svg
            >${i18n.t("map.role.end_device")}</span
        >
        ${rows.map(
            (r) =>
                html`<span class="key k-${r.kind}" data-kind=${r.kind} data-count=${r.count}
                    >${line}${i18n.t(`map.kind.${r.kind}`)} (${r.count})</span
                >`,
        )}
        ${styles.weak ? html`<span class="key k-weak">${line}${i18n.t("map.style.weak")} (${styles.weak})</span>` : nothing}
        ${styles.unmeasured ? html`<span class="key k-unmeasured">${line}${i18n.t("map.style.unmeasured")} (${styles.unmeasured})</span>` : nothing}
    </div>`;
}
