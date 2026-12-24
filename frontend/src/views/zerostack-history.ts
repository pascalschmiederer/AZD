// ZeroStack history below the setting row in Settings → System: what the coordinator
// reported over 1 h to 14 d (stored by the core in 5-minute buckets). Totals, the share of
// retried frames per bucket as small bars, and the devices with the most retries. All
// values come from the coordinator (ZeroStack) and are labelled that way.

import { html, nothing, svg, type TemplateResult } from "lit";
import type { ZsHistory } from "../api/infrastructure-types.ts";
import type { MetricPeriod } from "../api/metrics-types.ts";
import { watchWhileRendering } from "../components/safe-element.ts";
import type { AppContext } from "../context.ts";
import { periodPicker } from "./metric-cards.ts";

function pct(ctx: AppContext, value: number | null): string {
    return value === null ? "–" : ctx.i18n.withUnit(value, "unit.percent");
}

/** Bars of the retried share per bucket; the highest bar is the highest share. */
function bars(ctx: AppContext, data: ZsHistory): TemplateResult | typeof nothing {
    const values = data.buckets.map((b) => b.retried_pct);
    const max = Math.max(0, ...values.map((v) => v ?? 0));
    if (!values.some((v) => v !== null)) return nothing;
    const slots = Math.max(1, Math.round((data.end - data.start) / data.resolution_ms));
    const scale = Math.max(max, 5);
    const label = ctx.i18n.t("sys.zerostack.history.chart", {
        step: ctx.i18n.withUnit(data.resolution_ms / 60_000, "unit.minutes"),
        max: pct(ctx, max),
    });
    return html`<svg class="zs-bars" data-zs-bars viewBox="0 0 ${slots} 40" preserveAspectRatio="none" role="img" aria-label=${label}>
        ${data.buckets.map((b) => {
            if (b.retried_pct === null) return nothing;
            const x = Math.floor((b.t - data.start) / data.resolution_ms);
            const h = Math.max(0.5, (40 * b.retried_pct) / scale);
            return svg`<rect x=${x} y=${40 - h} width="0.8" height=${h}></rect>`;
        })}
    </svg>`;
}

/**
 * History block for one instance; ``period`` is chosen by the caller and kept there.
 * ``names`` maps IEEE addresses to device names.
 */
export function zerostackHistory(
    ctx: AppContext,
    instanceId: string,
    period: MetricPeriod,
    choose: (period: MetricPeriod) => void,
    names: Map<string, string>,
): TemplateResult {
    const { i18n } = ctx;
    const state = watchWhileRendering(
        ctx.store.query<ZsHistory>("zerostack/history", { instance_id: instanceId, period }),
    );
    const data = state.data;
    let body: TemplateResult | typeof nothing = nothing;
    if (state.error && !data) {
        body = html`<div class="muted small">${i18n.t("sys.zerostack.history.unavailable")}</div>`;
    } else if (data && data.summary.sent === 0 && data.summary.topo_n === 0) {
        body = html`<div class="muted small" data-zs-history-empty>${i18n.t("sys.zerostack.history.empty")}</div>`;
    } else if (data) {
        const s = data.summary;
        const parts = [
            i18n.t("sys.zerostack.history.summary", {
                sent: i18n.number(s.sent),
                retried: pct(ctx, s.retried_pct),
                noack: pct(ctx, s.noack_pct),
            }),
        ];
        if (s.rssi_mean !== null)
            parts.push(
                i18n.t("sys.zerostack.history.rssi", {
                    mean: i18n.withUnit(s.rssi_mean, "unit.dbm"),
                    min: i18n.withUnit(s.rssi_min ?? s.rssi_mean, "unit.dbm"),
                }),
            );
        if (s.dup_aps + s.dup_nwk > 0)
            parts.push(i18n.t("sys.zerostack.history.dup", { n: i18n.number(s.dup_aps + s.dup_nwk) }));
        const devices = data.devices ?? [];
        body = html`<div class="small" data-zs-history-summary>${parts.join(" · ")}</div>
            ${bars(ctx, data)}
            ${
                data.purged_before && data.purged_before > data.start
                    ? html`<div class="muted small">${i18n.t("sys.zerostack.history.incomplete", { time: i18n.dateTime(data.purged_before) })}</div>`
                    : nothing
            }
            ${
                data.instance.dropped
                    ? html`<div class="muted small" data-zs-history-dropped>${i18n.t("sys.zerostack.history.dropped", { n: i18n.number(data.instance.dropped) })}</div>`
                    : nothing
            }
            ${
                devices.length
                    ? html`<div class="small"><strong>${i18n.t("sys.zerostack.history.worst")}</strong></div>
                          <ul class="small zs-worst" data-zs-history-devices>
                              ${devices.slice(0, 5).map(
                                  (d) =>
                                      html`<li>${i18n.t("sys.zerostack.history.device", {
                                          name: names.get(d.ieee) ?? d.ieee,
                                          retried: pct(ctx, d.retried_pct),
                                          noack: pct(ctx, d.noack_pct),
                                          sent: i18n.number(d.sent),
                                      })}</li>`,
                              )}
                          </ul>`
                    : nothing
            }`;
    }
    return html`<div class="zs-history" data-zs-history>
        <div class="zs-history-head">
            <strong class="small">${i18n.t("sys.zerostack.history")}</strong>
            ${periodPicker(i18n, period, choose)}
        </div>
        ${body}
    </div>`;
}
