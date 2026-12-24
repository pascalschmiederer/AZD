// Texts of the key metric cards: value, explaining line, reason and origin of a
// metric exactly as stats/summary delivers it. Missing values keep their state and
// reason and never become 0; every value names provenance and period.

import type { Metric, MetricPeriod } from "../api/metrics-types.ts";
import type { Translator } from "../i18n.ts";

/** Core reasons (English) with a translation; others fall back to the text of the state. */
const REASONS: Record<string, string> = {
    "no request observed": "no_request",
    "no answered request in the period": "no_answer",
    "no recorded interval in the period": "not_recorded",
    "no observation in the period": "no_observation",
    "no retry count observed": "no_retries",
    "needs device ratings of the diagnosis engine (T-007c)": "needs_diagnosis",
    "recording gap without known end: unknown": "gap_open",
    "too few values in every time slice": "few_everywhere",
    "no request answered in the period": "no_answer",
    "no response time measured in the period": "no_rtt",
    "only for the whole instance and periods ending now": "stable_whole_only",
};

/** Text why a metric has no value: translated reason, counts where the core gives them. */
export function reasonText(i18n: Translator, metric: Metric): string {
    if (metric.state === "insufficient_data") {
        const n = (metric.n ?? metric.attempts ?? metric.requests ?? metric.counted) as number | undefined;
        const min = (metric.min_samples ?? metric.min_counted) as number | undefined;
        if (typeof n === "number" && typeof min === "number")
            return i18n.t("metric.reason.too_few", { n: i18n.number(n), min: i18n.number(min) });
    }
    if (metric.state === "not_supported") return i18n.t("metric.reason.not_supported");
    const key = metric.reason ? REASONS[metric.reason] : undefined;
    if (key) return i18n.t(`metric.reason.${key}`);
    if (metric.reason?.startsWith("capability ")) return i18n.t("metric.reason.not_supported");
    // "stabil seit" needs some history first (stable_min_history_min).
    const history = /^less than (\d+) min of history$/.exec(metric.reason ?? "");
    if (history) return i18n.t("metric.reason.short_history", { minutes: i18n.number(Number(history[1])) });
    return i18n.t(`metric.reason.state.${metric.state}`);
}

interface Shown {
    value: string;
    detail: string;
    ok: boolean;
}

function percent(i18n: Translator, value: unknown): string {
    return i18n.withUnit(value as number, "unit.percent");
}

function ms(i18n: Translator, value: unknown): string {
    return i18n.withUnit(value as number, "unit.ms");
}

/** Value and explaining line of one metric card. */
export function showMetric(i18n: Translator, key: string, metric: Metric | undefined, extra?: Metric): Shown {
    if (!metric)
        return {
            value: i18n.t("metric.state.unavailable"),
            detail: i18n.t("metric.reason.state.unavailable"),
            ok: false,
        };
    if (metric.state !== "ok" || (key === "stable_since" && metric.stable === null)) {
        return { value: i18n.t(`metric.state.${metric.state}`), detail: reasonText(i18n, metric), ok: false };
    }
    const n = (v: unknown) => i18n.number(v as number);
    switch (key) {
        case "response_time":
            return {
                value: ms(i18n, metric.p50),
                detail: i18n.t("metric.response_time.detail", { p95: ms(i18n, metric.p95), n: n(metric.n) }),
                ok: true,
            };
        case "unanswered_requests": {
            const timeouts = extra?.state === "ok" ? (extra.count as number | null) : null;
            const base = i18n.t("metric.unanswered.detail", { count: n(metric.count), attempts: n(metric.attempts) });
            return {
                value: percent(i18n, metric.share),
                detail:
                    timeouts !== null
                        ? `${base} · ${i18n.t("metric.unanswered.timeouts", { count: n(timeouts) })}`
                        : base,
                ok: true,
            };
        }
        case "retries":
            return {
                value: i18n.t("metric.retries.value", { rate: n(metric.rate) }),
                detail: i18n.t("metric.retries.detail", { total: n(metric.total), requests: n(metric.requests) }),
                ok: true,
            };
        case "availability":
            return {
                value: percent(i18n, metric.share),
                detail: i18n.t("metric.availability.detail", {
                    with: n(metric.intervals_with_data),
                    recorded: n(metric.intervals_recorded),
                }),
                ok: true,
            };
        case "stable_since":
            if (metric.stable === false)
                return {
                    value: i18n.t("metric.stable.disturbed"),
                    detail: i18n.t("metric.stable.disturbed_detail"),
                    ok: true,
                };
            return {
                value: i18n.ago(metric.since as number),
                detail: i18n.t(metric.qualifier === "at_least" ? "metric.stable.at_least" : "metric.stable.exact", {
                    time: i18n.dateTime(metric.since as number),
                }),
                ok: true,
            };
        default:
            return { value: i18n.t("metric.state.unavailable"), detail: "", ok: false };
    }
}

/** "gemessen · letzte 24 h · Stand 22.12.26, 18:30:00", plus "unvollständig" when the period has gaps. */
export function originText(i18n: Translator, metric: Metric | undefined, period: MetricPeriod, asOf?: number): string {
    if (!metric) return "";
    const origin = metric.provenance.map((p) => i18n.textOr(`provenance.${p}`, p)).join(", ");
    const parts = [origin, i18n.t(`metrics.period.short.${period}`)];
    if (asOf) parts.push(i18n.t("metric.as_of", { time: i18n.dateTime(asOf) }));
    if (metric.complete === false) parts.push(i18n.t("metric.incomplete"));
    return parts.filter(Boolean).join(" · ");
}
