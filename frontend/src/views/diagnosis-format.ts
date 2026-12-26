// Texts of the diagnosis: verdict, category, cause sentence and the values that
// carry it, exactly as the diagnosis engine of the core returns them. Nothing
// is rated here; a missing value says "nicht gemessen" and never becomes 0.

import type { Category, Counts, DeviceRating, ProfileInfo, Reason } from "../api/diagnosis-types.ts";
import type { Translator } from "../i18n.ts";

export type Verdict = "none" | "attention" | "watch" | "limited" | "ok";

/** Head of the diagnosis: without any rated device there are "noch keine Werte". */
export function verdict(counts: Counts | null | undefined): Verdict {
    if (!counts) return "none";
    const limited = counts.limited ?? 0;
    const rated = counts.critical + counts.warning + counts.watch + limited + counts.ok;
    if (rated === 0) return "none";
    if (counts.critical + counts.warning > 0) return "attention";
    if (counts.watch > 0) return "watch";
    // "Everything fine" would claim answers nobody has measured.
    if (limited > 0) return "limited";
    return "ok";
}

/** Sum of the counts of several instances; null while one of them has none yet. */
export function addCounts(list: Array<Counts | null | undefined>): Counts | null {
    if (list.length === 0 || list.some((c) => !c)) return null;
    const total: Counts = { critical: 0, warning: 0, watch: 0, insufficient: 0, ok: 0 };
    for (const counts of list as Counts[]) {
        for (const key of ["critical", "warning", "watch", "insufficient", "ok"] as const) total[key] += counts[key];
        if (counts.limited !== undefined) total.limited = (total.limited ?? 0) + counts.limited;
    }
    return total;
}

/** Tone of the category chip; the text always names the category as well (not colour only). */
export function categoryTone(category: Category): string {
    return { critical: "bad", warning: "warn", watch: "watch", insufficient: "unknown", limited: "unknown", ok: "ok" }[
        category
    ];
}

/** Groups of the list, most urgent first. */
export type Group = "attention" | "watch" | "insufficient" | "limited" | "ok";
export function groupOf(category: Category): Group {
    if (category === "critical" || category === "warning") return "attention";
    return category;
}

function num(i18n: Translator, value: unknown, unitKey?: string): string {
    if (typeof value !== "number" || !Number.isFinite(value)) return i18n.t("diag.not_measured");
    return unitKey ? i18n.withUnit(value, unitKey) : i18n.number(value);
}

/** "45 min", "3,5 Stunden", "2 Tage". */
export function duration(i18n: Translator, ms: number): string {
    const minutes = ms / 60_000;
    if (minutes < 90) return i18n.withUnit(Math.max(1, Math.round(minutes)), "unit.minutes");
    if (minutes < 48 * 60) return i18n.withUnit(Math.round(minutes / 6) / 10, "unit.hours");
    return i18n.withUnit(Math.round(minutes / 144) / 10, "unit.days");
}

function ago(i18n: Translator, at: unknown, now: number): string {
    return typeof at === "number" ? i18n.ago(at, now) : i18n.t("diag.unknown_time");
}

/** Formatters handed to the parameter rules of the reasons. */
interface ParamFormat {
    i18n: Translator;
    now: number;
    num: (x: unknown, unitKey?: string) => string;
    ms: (x: unknown) => string;
    pct: (x: unknown) => string;
    /** A number of minutes as a duration, "nicht gemessen" when missing. */
    minutes: (x: unknown) => string;
}
type Values = Record<string, unknown>;
type ParamRule = (f: ParamFormat, v: Values, ref: Values) => Record<string, string>;

function span(f: ParamFormat, ms: unknown): string {
    return typeof ms === "number" ? duration(f.i18n, ms) : f.i18n.t("diag.unknown_time");
}

function when(f: ParamFormat, at: unknown): string {
    return typeof at === "number" ? f.i18n.dateTime(at) : f.i18n.t("diag.unknown_time");
}

function relayParams(f: ParamFormat, v: Values): Record<string, string> {
    const flags = Array.isArray(v.relay_flags) ? v.relay_flags : [];
    return {
        relay: typeof v.relay_name === "string" && v.relay_name ? v.relay_name : String(v.relay ?? "?"),
        flags: flags.map((flag) => reasonTitle(f.i18n, String(flag))).join(", "),
        lqi: f.num(v.lqi_mean),
    };
}

/** Parameters of the sentence per reason code (a Map, so that unknown codes stay empty). */
const PARAMS = new Map<string, ParamRule>([
    [
        "slow",
        (f, v, ref) => ({
            p50: f.ms(v.p50),
            p95: f.ms(v.p95),
            n: f.num(v.n),
            limit: f.ms(ref.response_ms),
            limit95: f.ms(ref.response_p95_ms),
        }),
    ],
    [
        "watch",
        (f, v, ref) => ({
            p50: f.ms(v.p50),
            p95: f.ms(v.p95),
            n: f.num(v.n),
            limit: f.ms(ref.watch_ms),
            limit95: f.ms(ref.watch_p95_ms),
        }),
    ],
    [
        "failing",
        (f, v, ref) => ({
            failed: f.num(v.failed),
            attempts: f.num(v.attempts),
            pct: f.pct(v.failed_pct),
            limit: f.pct(ref.failing_pct),
            min: f.num(ref.min_attempts),
        }),
    ],
    [
        "unreliable",
        (f, v, ref) => ({
            failed: f.num(v.failed),
            attempts: f.num(v.attempts),
            pct: f.pct(v.failed_pct),
            retry: f.pct(v.retry_pct),
            limit: f.pct(ref.failed_pct),
            limit_retry: f.pct(ref.retry_pct),
        }),
    ],
    [
        "losing_reports",
        (f, v, ref) => ({ missed: f.num(v.missed), pct: f.pct(v.missed_pct), limit: f.pct(ref.lost_pct) }),
    ],
    ["held_back", (f, v, ref) => ({ p50: f.ms(v.p50), n: f.num(v.n), limit: f.ms(ref.held_back_ms) })],
    [
        "weak_signal",
        (f, v, ref) => ({
            lqi: f.num(v.lqi_mean),
            rssi: f.num(v.rssi_mean, "unit.dbm"),
            limit: f.num(ref.min_lqi),
            limit_rssi: f.num(ref.min_rssi, "unit.dbm"),
        }),
    ],
    [
        "far",
        (f, v, ref) => ({
            typical: f.num(v.typical, "unit.hops"),
            mean: f.num(v.mean, "unit.hops"),
            n: f.num(v.n),
            limit: f.num(ref.max_hops, "unit.hops"),
        }),
    ],
    [
        "route_unstable",
        (f, v, ref) => ({
            changes: f.num(v.changes),
            per_hour: f.num(v.max_per_hour),
            limit: f.num(ref.route_changes),
        }),
    ],
    [
        "route_flapping",
        (f, v, ref) => ({
            changes: f.num(v.changes),
            window: f.minutes(ref.flapping_window_min),
            limit: f.num(ref.flapping_changes),
        }),
    ],
    ["path_varies", (f, v) => ({ share: f.pct(v.top_share_pct), frames: f.num(v.frames), hops: f.num(v.last_hops) })],
    ["slow_route", relayParams],
    ["behind_weak_relay", relayParams],
    ["route_search", (f, v, ref) => ({ count: f.num(v.confirms), limit: f.ms(ref.route_search_ms) })],
    ["dup_repeats", (f, v, ref) => ({ count: f.num(v.repeats), limit: f.num(ref.min_repeats) })],
    ["offline", (f, v) => ({ since: ago(f.i18n, v.since ?? v.last_seen, f.now) })],
    [
        "missing_reports",
        (f, v, ref) => ({ last: ago(f.i18n, v.last_seen, f.now), interval: f.minutes(ref.report_interval_min) }),
    ],
    [
        "was_offline",
        (f, v) => ({
            count: f.num(v.count),
            total: span(f, v.total_ms),
            duration: span(f, v.last_ms),
            from: when(f, v.last_start),
            to: when(f, v.last_end),
        }),
    ],
    [
        "low_availability",
        (f, v, ref) => ({
            share: f.pct(v.share),
            with: f.num(v.intervals_with_data),
            recorded: f.num(v.intervals_recorded),
            limit: f.pct(ref.min_availability_pct),
        }),
    ],
    [
        "rejoins",
        (f, v, ref) => ({ count: f.num(v.count), total: f.num(v.total ?? v.count), limit: f.num(ref.rejoins) }),
    ],
    [
        "unpowered",
        (f, v) => ({ last: ago(f.i18n, v.last_seen, f.now), failed: f.num(v.failed), no_route: f.num(v.no_route) }),
    ],
    [
        "long_silent",
        (f, v) => ({
            duration: typeof v.silent_ms === "number" ? duration(f.i18n, v.silent_ms) : f.i18n.t("diag.unknown_time"),
        }),
    ],
    ["unpowered_router", (f, v) => ({ devices: f.num(v.devices) })],
    ["address_changes", (f, v) => ({ count: f.num(v.count) })],
    ["pairing_failed", (f, v) => ({ after: f.num(v.left_after_s, "unit.s") })],
    ["insufficient_data", (f, v) => ({ n: f.num(v.n), min: f.num(v.min_samples) })],
    [
        "settling",
        (f, v) => ({
            remaining:
                typeof v.remaining_ms === "number" ? duration(f.i18n, v.remaining_ms) : f.i18n.t("diag.unknown_time"),
            n: f.num(v.samples_since),
            min: f.num(v.min_samples),
        }),
    ],
]);

/** Parameters of the sentence of one reason: values with units, limits of the profile. */
function params(i18n: Translator, r: Reason, now: number): Record<string, string> {
    const rule = PARAMS.get(r.code);
    if (!rule) return {};
    const format: ParamFormat = {
        i18n,
        now,
        num: (x, unitKey) => num(i18n, x, unitKey),
        ms: (x) => num(i18n, x, "unit.ms"),
        pct: (x) => num(i18n, x, "unit.percent"),
        minutes: (x) => (typeof x === "number" ? duration(i18n, x * 60_000) : i18n.t("diag.not_measured")),
    };
    return rule(format, r.values, r.reference);
}

/** Short name of a reason ("Antwortet langsam"). */
export function reasonTitle(i18n: Translator, code: string): string {
    return i18n.textOr(`diag.code.${code}`, code);
}

/**
 * One sentence per reason with cause, values and period:
 * "Antwortet langsam: Median 620 ms, p95 1.400 ms bei 230 Antworten. Seit 45 min."
 * With ``withLimits`` (the detail panel "Details und Grenzwerte") the limit of the profile
 * follows the values: "… bei 230 Antworten. Grenze 400 ms bzw. 1.000 ms. …"
 */
export function reasonSentence(
    i18n: Translator,
    r: Reason,
    period: string,
    now: number = Date.now(),
    withLimits = false,
): string {
    const p = params(i18n, r, now);
    let key = `diag.reason.${r.code}`;
    if (r.code === "weak_signal" && r.values.transmits_reliably === true) key = "diag.reason.weak_signal_reliable";
    if (r.code === "offline" && r.values.since == null && r.values.last_seen == null)
        key = "diag.reason.offline_unknown";
    if (r.code === "was_offline") {
        if (r.values.last_end == null) key = "diag.reason.was_offline_open";
        else if (Number(r.values.count) > 1) key = "diag.reason.was_offline_many";
    }
    if (r.code === "unpowered" && r.values.now !== true) key = "diag.reason.unpowered_before";
    else if (r.code === "unpowered" && r.values.last_seen == null) key = "diag.reason.unpowered_unknown";
    const parts = [i18n.textOr(key, i18n.t("diag.reason.other", { code: r.code }), p)];
    const limitKey = `diag.limit.${r.code}`;
    if (withLimits && i18n.has(limitKey)) parts.push(i18n.t(limitKey, p));
    const classes = r.values.error_classes;
    if (Array.isArray(classes) && classes.length > 0 && (r.code === "failing" || r.code === "unreliable")) {
        const names = classes.map((c) => i18n.textOr(`diag.error_class.${c}`, String(c)));
        parts.push(i18n.t("diag.error_help", { classes: names.join(", ") }));
    }
    if (r.persistent && typeof r.duration_ms === "number")
        parts.push(i18n.t("diag.persistent", { duration: duration(i18n, r.duration_ms) }));
    else if (r.persistent === false && typeof r.duration_ms === "number")
        parts.push(i18n.t("diag.short", { duration: duration(i18n, r.duration_ms) }));
    if (r.certainty === "suspected") parts.push(i18n.t("diag.suspected"));
    if (period) parts.push(period);
    return parts.join(" ");
}

/** The one value that carries the cause, for the list row ("Median 620 ms"). */
export function keyValue(i18n: Translator, r: Reason | undefined, now: number = Date.now()): string {
    if (!r) return "";
    const p = params(i18n, r, now);
    const key = `diag.key.${r.code}`;
    return i18n.textOr(key, "", p);
}

/** The reason that decides the category (the core sorts the worst first). */
export function mainReason(device: DeviceRating): Reason | undefined {
    return device.reasons[0];
}

/** Reasons beyond the main one: every reason of a fine device (its hints), the rest otherwise. */
export function otherReasons(device: DeviceRating): Reason[] {
    return device.category === "ok" ? device.reasons : device.reasons.slice(1);
}

/** States, not hints: too few values and settling after a restart have their own texts. */
const STATE_CODES: ReadonlySet<string> = new Set(["insufficient_data", "settling"]);

function hintReasons(device: DeviceRating): Reason[] {
    return otherReasons(device).filter((r) => !STATE_CODES.has(r.code));
}

/**
 * Short names of everything a device carries beyond its main reason: further reasons and
 * hints of the rating, then the coordinator's own hints (ZeroStack, ``zsNotes``), each
 * name once. List row, side panel and device page show the same.
 */
export function hintTitles(i18n: Translator, device: DeviceRating, zsNotes: readonly string[] = []): string[] {
    const titles = [
        ...hintReasons(device).map((r) => reasonTitle(i18n, r.code)),
        ...zsNotes.map((n) => i18n.textOr(`zs.note.${n}`, n)),
    ];
    return [...new Set(titles)];
}

/** State for the head of the device page: the category when it needs attention, "hint"
 *  when only hints remain, ``null`` for an unremarkable device. */
export type DeviceStatus = "critical" | "warning" | "watch" | "hint";
export function deviceStatus(device: DeviceRating, zsNotes: readonly string[] = []): DeviceStatus | null {
    if (device.category === "critical" || device.category === "warning" || device.category === "watch")
        return device.category;
    return hintReasons(device).length > 0 || zsNotes.length > 0 ? "hint" : null;
}

/** Why a device shows an older rating: the one from before a restart, while it settles; "" otherwise. */
export function beforeRestartText(i18n: Translator, device: DeviceRating): string {
    const before = device.before_restart;
    if (!before) return "";
    return i18n.t("diag.before_restart.text", {
        time: i18n.dateTime(before.restart_at),
        cause: i18n.textOr(`diag.restart.${before.cause}`, before.cause),
    });
}

/** "Antworten: nicht gemessen" for every aspect the engine could not rate. */
export function unratedText(i18n: Translator, device: DeviceRating): string {
    return device.unrated
        .map((u) => {
            const aspect = i18n.textOr(`diag.aspect.${u.aspect}`, u.aspect);
            const why = i18n.textOr(`diag.unrated.${u.reason}`, u.reason);
            return i18n.t("diag.unrated_item", { aspect, reason: why });
        })
        .join(" · ");
}

/** Display name of a profile: own name, else the translated name of a built-in one. */
export function profileName(i18n: Translator, id: string | null, profiles?: ProfileInfo[]): string {
    if (!id) return i18n.t("diag.profile.none");
    const own = profiles?.find((p) => p.id === id)?.name;
    if (own) return own;
    return i18n.textOr(`diag.profile.${id}`, id);
}

/** Why a device got its automatic profile ("Heizkörperthermostat erkannt"). */
export function assignReason(i18n: Translator, reason: string | undefined): string {
    if (!reason) return "";
    return i18n.textOr(`diag.assign.${reason}`, reason);
}
