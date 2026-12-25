// Pure helpers of the response time chart: axis scale and line segments.
// They only place values the core delivered; no statistics are computed here.

import type { SeriesPoint } from "../api/metrics-types.ts";

/** Rounded upper end and tick distance of the value axis (about four ticks). */
export function valueAxis(max: number): { top: number; step: number } {
    const raw = Math.max(max, 10) / 4;
    const power = 10 ** Math.floor(Math.log10(raw));
    const step = ([1, 2, 2.5, 5, 10].find((f) => f * power >= raw) ?? 10) * power;
    return { top: Math.ceil(Math.max(max, 10) / step) * step, step };
}

/** Line segments over neighbouring slices with a value; a slice without value breaks the line. */
export function segments(points: SeriesPoint[], key: "p50" | "p95"): SeriesPoint[][] {
    const out: SeriesPoint[][] = [];
    let current: SeriesPoint[] = [];
    for (const point of points) {
        if (point[key] === null) {
            if (current.length) out.push(current);
            current = [];
        } else current.push(point);
    }
    if (current.length) out.push(current);
    return out;
}

/**
 * Labels of the time axis: the clock while ticks lie less than a day apart, with the date
 * where a new day begins (and at the first tick of a range over several days).
 */
export function timeLabels(ticks: readonly number[], step: number, manyDays: boolean, language: string): string[] {
    const clock = new Intl.DateTimeFormat(language, { hour: "2-digit", minute: "2-digit" });
    const date = new Intl.DateTimeFormat(language, { day: "2-digit", month: "2-digit" });
    const day = (t: number): string => new Date(t).toDateString();
    return ticks.map((t, i) => {
        const at = new Date(t);
        if (step >= 86_400_000) return date.format(at);
        const midnight = at.getHours() === 0 && at.getMinutes() === 0;
        const before = ticks[i - 1];
        const newDay = before === undefined ? manyDays : day(before) !== day(t);
        if (!newDay) return clock.format(at);
        return midnight ? date.format(at) : `${date.format(at)} ${clock.format(at)}`;
    });
}
