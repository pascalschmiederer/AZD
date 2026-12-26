// Texts of the key metric cards: value, explaining line, reason and origin of a
// metric exactly as stats/summary delivers it. Missing values keep their state and
// reason and never become 0; every value names provenance and period.

import type { Metric, OpenDisturbance } from "../api/metrics-types.ts";
import type { Translator } from "../i18n.ts";
import type { Route } from "../router.ts";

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

/** One named open disturbance of "stabil seit", with where to look and the separator before it. */
export interface DisturbancePart {
    text: string;
    route: Route;
    sep: string;
}

interface Shown {
    value: string;
    detail: string;
    ok: boolean;
    /** "stabil seit" while disturbed: what is open, as links; ``tail`` follows them ("seit 13:52"). */
    parts?: DisturbancePart[];
    tail?: string;
}

/** "13:52" today, otherwise date and time without seconds. */
export function shortTime(i18n: Translator, ms: number, now: number = Date.now()): string {
    const day = (t: number) => new Date(t).toDateString();
    const options: Intl.DateTimeFormatOptions =
        day(ms) === day(now) ? { timeStyle: "short" } : { dateStyle: "short", timeStyle: "short" };
    return new Intl.DateTimeFormat(i18n.language, options).format(new Date(ms));
}

/**
 * The open disturbances of "stabil seit" in words, each leading to where it is seen:
 * "2 Geräte mit Warnung, 1 kritisch" to the diagnosis with exactly these devices, an
 * infrastructure incident ("Coordinator reagiert nicht") to the coordinator stop.
 */
export function disturbanceParts(i18n: Translator, open: readonly OpenDisturbance[] | undefined): DisturbancePart[] {
    const parts: DisturbancePart[] = [];
    for (const item of open ?? []) {
        const sep = parts.length ? " · " : "";
        if (item.type === "device_rating") {
            let first = true;
            for (const level of ["warning", "critical"] as const) {
                const count = item.counts[level] ?? 0;
                if (count === 0) continue;
                const key = !first && level === "critical" ? "critical_more" : count === 1 ? `${level}_one` : level;
                parts.push({
                    text: i18n.t(`metric.stable.${key}`, { count: i18n.number(count) }),
                    route: { view: "diagnosis", stop: "devices", filter: `open-${level}` },
                    sep: first ? sep : ", ",
                });
                first = false;
            }
        } else if (item.type === "infrastructure") {
            parts.push({
                text: i18n.textOr(`infra.kind.${item.kind}`, item.kind),
                route: { view: "diagnosis", stop: "coordinator" },
                sep,
            });
        }
    }
    return parts;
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
        case "link_quality":
        case "signal_strength":
            return {
                value: i18n.withUnit(metric.mean as number, key === "link_quality" ? "unit.lqi" : "unit.dbm"),
                detail: i18n.t("metric.signal.detail", { min: n(metric.min), max: n(metric.max), n: n(metric.n) }),
                ok: true,
            };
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
            if (metric.stable === false) {
                const parts = disturbanceParts(i18n, metric.open as OpenDisturbance[] | undefined);
                const since = metric.disturbed_since as number | null | undefined;
                const tail =
                    typeof since === "number" ? i18n.t("metric.stable.exact", { time: shortTime(i18n, since) }) : "";
                const named = parts.map((p) => p.sep + p.text).join("");
                return {
                    value: i18n.t("metric.stable.disturbed"),
                    detail: named
                        ? [named, tail].filter(Boolean).join(" · ")
                        : i18n.t("metric.stable.disturbed_detail"),
                    ok: true,
                    ...(named ? { parts, tail } : {}),
                };
            }
            return {
                value: i18n.span(Date.now() - (metric.since as number)),
                detail: i18n.t(metric.qualifier === "at_least" ? "metric.stable.at_least" : "metric.stable.exact", {
                    time: i18n.dateTime(metric.since as number),
                }),
                ok: true,
            };
        default:
            return { value: i18n.t("metric.state.unavailable"), detail: "", ok: false };
    }
}

/** "gemessen", plus "unvollständig" when the period has gaps; period and time stand once per page. */
export function originText(i18n: Translator, metric: Metric | undefined): string {
    if (!metric) return "";
    const origin = metric.provenance.map((p) => i18n.textOr(`provenance.${p}`, p)).join(", ");
    const parts = [origin];
    if (metric.complete === false) parts.push(i18n.t("metric.incomplete"));
    return parts.filter(Boolean).join(" · ");
}
