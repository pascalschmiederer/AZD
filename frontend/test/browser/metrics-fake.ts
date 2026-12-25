// Key metrics of the fake server: stats/summary and stats/series in the layout
// of the core (docs/API.md). Fixed values; the first instance has data (with one outage,
// one recording gap and slices with too few values), every other instance none.
// &metrics=empty: no data anywhere; &metrics=slow: answers take 600 ms (loading state);
// &metrics=disturbed: "stabil seit" with open disturbances.

import type { Metric, MetricPeriod, SeriesPoint, SeriesResult, SummaryResult } from "../../src/api/metrics-types.ts";
import { HOME } from "./fixtures.ts";

export const METRICS_COMMANDS = new Set(["stats/summary", "stats/series"]);
const SPAN: Record<MetricPeriod, number> = {
    "1h": 3_600_000,
    "24h": 86_400_000,
    "7d": 7 * 86_400_000,
    "14d": 14 * 86_400_000,
};
const WIDTH: Record<MetricPeriod, number> = {
    "1h": 300_000,
    "24h": 600_000,
    "7d": 2 * 3_600_000,
    "14d": 3 * 3_600_000,
};

function base(
    state: Metric["state"],
    reason: string | null,
    start: number,
    end: number,
    unit: string | null,
    provenance = ["measured"],
): Metric {
    return { state, reason, unit, provenance, start, end, complete: true, incomplete_reason: null };
}

export class FakeMetrics {
    readonly mode: string;
    /** Calls per command and period, to check what a view asked for. */
    readonly asked: Array<{ command: string; params: Record<string, unknown> }> = [];

    constructor(mode: string | null) {
        this.mode = mode ?? "";
    }

    async answer(command: string, params: Record<string, unknown>, now: number): Promise<unknown> {
        this.asked.push({ command, params });
        if (this.mode === "slow") await new Promise((resolve) => setTimeout(resolve, 600));
        const period = (params.period as MetricPeriod | undefined) ?? "24h";
        let end = Math.ceil(now / WIDTH[period]) * WIDTH[period];
        let start = end - SPAN[period];
        if (typeof params.from === "number" && typeof params.to === "number") {
            // A range marked in the chart: finest slices of the fake, aligned to them.
            start = Math.floor(params.from / WIDTH["24h"]) * WIDTH["24h"];
            end = Math.max(start + WIDTH["24h"], Math.ceil(params.to / WIDTH["24h"]) * WIDTH["24h"]);
        }
        const data = this.mode !== "empty" && params.instance_id === HOME;
        return command === "stats/summary"
            ? this.summary(params, period, start, end, data)
            : this.series(params, period, start, end, data);
    }

    private summary(
        params: Record<string, unknown>,
        period: MetricPeriod,
        start: number,
        end: number,
        data: boolean,
    ): SummaryResult {
        const ok = (unit: string | null, fields: Record<string, unknown>): Metric => ({
            ...base("ok", null, start, end, unit),
            ...fields,
        });
        const none = (unit: string | null): Metric => base("no_data", "no request observed", start, end, unit);
        const response = data ? ok("ms", { n: 1204, min_samples: 5, p50: 42, p95: 110.5, max: 940 }) : none("ms");
        const unanswered = data ? ok("%", { attempts: 1210, count: 6, share: 0.5, min_samples: 5 }) : none("%");
        const timeouts = data ? ok("%", { attempts: 1210, count: 4, share: 0.3, min_samples: 5 }) : none("%");
        const retries = data
            ? base(
                  "not_supported",
                  "capability retries is not supported by this collector or adapter",
                  start,
                  end,
                  "count",
              )
            : none("count");
        // "stabil seit" from the ratings of the diagnosis engine: a real value; with
        // &metrics=disturbed devices and an infrastructure incident are open.
        const disturbedSince = Date.UTC(2026, 11, 22, 12, 52);
        const stable =
            this.mode === "disturbed" && data
                ? {
                      ...base("ok", null, start, end, null, ["derived"]),
                      since: null,
                      qualifier: null,
                      stable: false,
                      disturbed_since: disturbedSince,
                      rating_period: "24h",
                      open: [
                          {
                              type: "device_rating",
                              since: disturbedSince,
                              counts: { warning: 2, critical: 1 },
                              devices: {
                                  warning: ["0x00158d0000000004", "0x00158d0000000005"],
                                  critical: ["0x00158d0000000006"],
                              },
                          },
                          { type: "infrastructure", kind: "coordinator_unresponsive", since: disturbedSince },
                      ],
                  }
                : data
                  ? {
                        ...base("ok", null, start, end, null, ["derived"]),
                        since: Date.UTC(2026, 11, 19, 12, 0),
                        qualifier: "exact",
                        stable: true,
                    }
                  : {
                        ...base("insufficient_data", "less than 60 min of history", start, end, null, ["derived"]),
                        since: null,
                    };
        const device = {
            ieee: String(params.ieee ?? ""),
            metrics: {
                response_time: data
                    ? ok("ms", { n: 48, min_samples: 5, p50: 38.2, p95: 96 })
                    : base("insufficient_data", "too few values (3 of 5)", start, end, "ms"),
                unanswered_requests: unanswered,
                timeouts,
                retries,
                availability: data
                    ? {
                          ...ok("%", { intervals_with_data: 140, intervals_recorded: 144, share: 97.2 }),
                          provenance: ["derived"],
                      }
                    : base("no_data", "no observation in the period", start, end, "%", ["derived"]),
            },
        };
        if (!data) device.metrics.response_time = { ...device.metrics.response_time, n: 3, min_samples: 5 };
        return {
            instance_id: String(params.instance_id),
            ieee: (params.ieee as string | undefined) ?? null,
            period,
            requested_start: start,
            requested_end: end,
            start,
            end,
            complete: true,
            settings: { min_samples: 5 },
            network: {
                response_time: response,
                unanswered_requests: unanswered,
                timeouts,
                retries,
                stable_since: stable,
            },
            devices: params.include_devices === false ? null : params.ieee ? [device] : [],
        };
    }

    private series(
        params: Record<string, unknown>,
        period: MetricPeriod,
        start: number,
        end: number,
        data: boolean,
    ): SeriesResult {
        const width = WIDTH[period];
        const count = Math.round((end - start) / width);
        const points: SeriesPoint[] = [];
        for (let i = 0; i < count; i++) {
            const at = start + i * width;
            const wave = Math.round(10 * Math.sin(i / 3));
            let point: SeriesPoint = {
                start: at,
                end: at + width,
                state: "ok",
                reason: null,
                n: 40,
                p50: 40 + wave / 2,
                p95: 100 + wave,
                max: 180,
                attempts: 40,
                unanswered: 0,
            };
            if (!data)
                point = {
                    ...point,
                    state: "no_data",
                    reason: "no request observed",
                    n: 0,
                    p50: null,
                    p95: null,
                    max: null,
                    attempts: 0,
                };
            else if (i === Math.floor(count * 0.3))
                point = {
                    ...point,
                    state: "outage",
                    reason: "no answer to 6 requests",
                    n: 0,
                    p50: null,
                    p95: null,
                    max: null,
                    attempts: 6,
                    unanswered: 6,
                };
            else if (i > Math.floor(count * 0.5) && i <= Math.floor(count * 0.5) + Math.max(1, Math.floor(count / 12)))
                point = {
                    ...point,
                    state: "not_recorded",
                    reason: "recording gap: collector",
                    n: 0,
                    p50: null,
                    p95: null,
                    max: null,
                    attempts: 0,
                };
            else if (i === count - 3)
                point = {
                    ...point,
                    state: "insufficient_data",
                    reason: "too few values (2 of 5)",
                    n: 2,
                    p50: null,
                    p95: null,
                    max: null,
                    attempts: 2,
                };
            else if (i === Math.floor(count * 0.7)) point = { ...point, p95: 260, unanswered: 2, attempts: 42 };
            points.push(point);
        }
        return {
            instance_id: String(params.instance_id),
            ieee: (params.ieee as string | undefined) ?? null,
            period,
            start,
            end,
            requested_start: start,
            requested_end: end,
            resolution: period === "1h" || period === "24h" ? "5m" : "1h",
            point_ms: width,
            complete: !data,
            unit: "ms",
            provenance: ["measured"],
            min_samples: 5,
            devices: data ? 12 : 0,
            state: data ? "ok" : "no_data",
            reason: data ? null : "no response time measured in the period",
            points,
        };
    }
}
