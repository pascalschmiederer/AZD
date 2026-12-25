// Texts and periods of the firmware comparison, without a browser (unit tests). The
// values come from firmware/compare; nothing is computed here except the chosen periods.

import type { CompareFigure, CompareSide, FirmwareVersion } from "../api/firmware-types.ts";
import type { Translator } from "../i18n.ts";

const HOUR = 3_600_000;
/** Lengths of each compared period offered in the view. */
export const COMPARE_SPANS: Record<string, number> = {
    "6h": 6 * HOUR,
    "24h": 24 * HOUR,
    "3d": 72 * HOUR,
    "7d": 168 * HOUR,
    "14d": 336 * HOUR,
};
export const DEFAULT_SPAN = "24h";
/** The period after an update starts this much later: the network settles (routes, rejoins). */
export const SETTLE_MS = 30 * 60_000;

/** "1.0.5 (20261218)", the release or the revision alone, or "unbekannt". */
export function versionText(i18n: Translator, version: FirmwareVersion | null | undefined): string {
    const release = version?.release ?? null;
    const revision = version?.revision ?? null;
    if (release && revision) return `${release} (${revision})`;
    return release ?? revision ?? i18n.t("fw.unknown");
}

/** Preset time without a detected change: early enough that both periods are over. */
export function presetTime(now: number, span: number): number {
    return now - span - SETTLE_MS;
}

/** ``ms`` as the value of an ``<input type="datetime-local">`` (local time, minutes). */
export function localInput(ms: number): string {
    const d = new Date(ms);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** No Zigbee coordinator was updated before this. */
const EARLIEST_MS = Date.UTC(2010, 0, 1);

/** Value of a datetime-local input as UTC milliseconds; ``null`` if empty or invalid. */
export function parseLocalInput(value: string): number | null {
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
    const ms = new Date(value).getTime();
    // A half-typed year ("0002") is a valid date for the browser, but no update.
    return Number.isFinite(ms) && ms >= EARLIEST_MS ? ms : null;
}

/**
 * Parameters of firmware/compare for an update at ``at``, or the key of the text why it is
 * not valid: "before" ends at the update, "after" starts once the network has settled.
 */
export function compareParams(
    instanceId: string,
    at: number | null,
    span: number,
    now: number,
): { params: Record<string, unknown> } | { problem: string } {
    if (at === null) return { problem: "fw.problem.time" };
    const afterStart = at + SETTLE_MS;
    if (afterStart >= now) return { problem: "fw.problem.future" };
    return {
        params: { instance_id: instanceId, before_from: at - span, after_from: afterStart, span_ms: span },
    };
}

const UNIT_KEYS: Record<string, string> = {
    ms: "unit.ms",
    "%": "unit.percent",
    per_request: "fw.unit.per_request",
    per_day: "fw.unit.per_day",
};

/** A value with its unit; shares and rates with one decimal, durations whole. */
export function valueText(i18n: Translator, unit: string, value: number): string {
    const rounded = unit === "ms" ? Math.round(value) : unit === "per_request" ? Math.round(value * 100) / 100 : value;
    return i18n.withUnit(rounded, UNIT_KEYS[unit] ?? "unit.raw");
}

/** One side: the value, or why there is none ("zu wenig Daten", "nicht verfügbar"). */
export function sideText(i18n: Translator, unit: string, side: CompareSide): string {
    if (side.state === "ok" && side.value !== null) return valueText(i18n, unit, side.value);
    return i18n.t(`fw.state.${side.state}`);
}

/** "−12 ms (−30 %)" or "–" without a difference. */
export function diffText(i18n: Translator, figure: CompareFigure): string {
    if (figure.diff === null) return "–";
    const sign = (v: number) => (v > 0 ? "+" : v < 0 ? "−" : "±");
    const abs = valueText(i18n, figure.unit, Math.abs(figure.diff));
    const pct =
        figure.diff_pct === null
            ? ""
            : ` (${sign(figure.diff_pct)}${i18n.withUnit(Math.abs(figure.diff_pct), "unit.percent")})`;
    return `${sign(figure.diff)}${abs}${pct}`;
}
