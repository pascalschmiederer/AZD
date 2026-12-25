// Key metric texts and chart helpers without a browser: missing values keep
// their state and reason and never turn into 0; provenance and period are named.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import type { Metric, SeriesPoint } from "../../src/api/metrics-types.ts";
import { segments, timeLabels, valueAxis } from "../../src/components/chart-scale.ts";
import { Translator } from "../../src/i18n.ts";
import { disturbanceParts, originText, reasonText, shortTime, showMetric } from "../../src/views/metric-format.ts";

const de = new Translator(
    "de",
    JSON.parse(readFileSync(new URL("../../src/locales/de.json", import.meta.url), "utf8")),
);

function metric(fields: Partial<Metric>): Metric {
    return {
        state: "ok",
        reason: null,
        unit: "ms",
        provenance: ["measured"],
        start: 0,
        end: 1,
        complete: true,
        incomplete_reason: null,
        ...fields,
    };
}

function point(start: number, p50: number | null, p95: number | null): SeriesPoint {
    const state = p50 === null ? "no_data" : "ok";
    return { start, end: start + 1, state, reason: null, n: 0, p50, p95, max: null, attempts: 0, unanswered: 0 };
}

test("a missing value shows its state and reason, never 0", () => {
    const cases: Array<[string, Metric]> = [
        ["response_time", metric({ state: "no_data", reason: "no request observed", p50: null, p95: null, n: 0 })],
        [
            "response_time",
            metric({ state: "insufficient_data", reason: "too few values (3 of 5)", n: 3, min_samples: 5 }),
        ],
        [
            "retries",
            metric({
                state: "not_supported",
                reason: "capability retries is not supported by this collector or adapter",
            }),
        ],
        [
            "stable_since",
            metric({ state: "unavailable", reason: "needs device ratings of the diagnosis engine (T-007c)" }),
        ],
        [
            "unanswered_requests",
            metric({ state: "insufficient_data", attempts: 2, min_samples: 5, count: 0, share: null }),
        ],
    ];
    for (const [key, m] of cases) {
        const shown = showMetric(de, key, m);
        assert.equal(shown.ok, false, key);
        assert.doesNotMatch(shown.value, /\d/, `${key}: ${shown.value}`);
        assert.ok(shown.detail.length > 0, key);
    }
    assert.equal(reasonText(de, cases[1]?.[1] as Metric), "3 von mindestens 5 Werten");
    assert.equal(reasonText(de, cases[2]?.[1] as Metric), "Sammler oder Coordinator liefern diesen Wert nicht.");
    assert.match(reasonText(de, cases[3]?.[1] as Metric), /Geräte bewertet/);
    assert.equal(showMetric(de, "stable_since", undefined).ok, false);
});

test("stable for: only the length of time, in its largest fitting unit", () => {
    const shown = showMetric(de, "stable_since", metric({ since: Date.now() - 5 * 3_600_000 }));
    assert.equal(shown.value, "5 Stunden");
    assert.equal(de.span(10_000), "1 Minute");
    assert.equal(de.span(3_600_000), "1 Stunde");
    assert.equal(de.span(3 * 86_400_000), "3 Tage");
});

test("values carry unit, reference amount, provenance and period", () => {
    const rtt = showMetric(de, "response_time", metric({ p50: 42, p95: 110.5, n: 120 }));
    assert.equal(rtt.value, "42 ms");
    assert.equal(rtt.detail, "Median · p95 110,5 ms · 120 Antworten");
    const timeouts = metric({ unit: "%", count: 2, attempts: 300, share: 0.7 });
    const lost = showMetric(
        de,
        "unanswered_requests",
        metric({ unit: "%", count: 3, attempts: 300, share: 1 }),
        timeouts,
    );
    assert.equal(lost.value, "1 %");
    assert.equal(lost.detail, "3 von 300 · davon 2 Zeitüberschreitungen");
    const origin = originText(de, metric({ provenance: ["derived", "estimated"], complete: false }), "24h");
    assert.equal(origin, "berechnet, geschätzt · letzte 24 h · Zeitraum nicht ganz aufgezeichnet");
    const dated = originText(de, metric({}), "1h", Date.UTC(2026, 11, 22, 18, 30));
    assert.match(dated, /^gemessen · letzte 1 h · Stand 22\.12\.26/);
});

test("while disturbed, stable since names what is open and leads there", () => {
    const now = Date.UTC(2026, 11, 24, 12, 0);
    const disturbed = metric({
        unit: null,
        stable: false,
        since: null,
        disturbed_since: now - 30 * 60_000,
        open: [
            {
                type: "device_rating",
                since: now - 20 * 60_000,
                counts: { warning: 2, critical: 1 },
                devices: { warning: ["0x01", "0x02"], critical: ["0x03"] },
            },
            { type: "infrastructure", kind: "coordinator_unresponsive", since: now - 30 * 60_000 },
        ],
    });
    const shown = showMetric(de, "stable_since", disturbed);
    assert.equal(shown.value, "Gerade gestört");
    assert.match(shown.detail, /^2 Geräte mit Warnung, 1 kritisch · Coordinator reagiert nicht · seit /);
    assert.deepEqual(
        shown.parts?.map((p) => [p.sep, p.text, p.route]),
        [
            ["", "2 Geräte mit Warnung", { view: "diagnosis", stop: "devices", filter: "open-warning" }],
            [", ", "1 kritisch", { view: "diagnosis", stop: "devices", filter: "open-critical" }],
            [" · ", "Coordinator reagiert nicht", { view: "diagnosis", stop: "coordinator" }],
        ],
    );
    // One level alone names the devices itself; an unknown kind stays as delivered.
    const single = disturbanceParts(de, [
        {
            type: "device_rating",
            since: now,
            counts: { warning: 0, critical: 1 },
            devices: { warning: [], critical: ["0x03"] },
        },
        { type: "infrastructure", kind: "something_new", since: now },
    ]);
    assert.deepEqual(
        single.map((p) => p.sep + p.text),
        ["1 Gerät kritisch", " · something_new"],
    );
    // The time: only the clock on the same day, with the date otherwise.
    assert.match(shortTime(de, now - 60_000, now), /^\d{1,2}:\d{2}$/);
    assert.match(shortTime(de, now - 3 * 86_400_000, now), /^\d{2}\.\d{2}\.\d{2}, \d{1,2}:\d{2}$/);
    // Nothing named (source unknown): the general sentence stays.
    const unknown = showMetric(
        de,
        "stable_since",
        metric({ unit: null, stable: false, open: [], disturbed_since: now }),
    );
    assert.equal(unknown.detail, "Die Störung hält noch an.");
    assert.equal(unknown.parts, undefined);
});

test("the chart breaks its lines where a slice has no value", () => {
    const points = [point(0, 10, 20), point(1, 12, 25), point(2, null, null), point(3, 11, 21)];
    const parts = segments(points, "p95");
    assert.deepEqual(
        parts.map((part) => part.map((p) => p.start)),
        [[0, 1], [3]],
    );
    assert.deepEqual(segments([point(0, null, null)], "p50"), []);
});

test("the value axis ends on a round number above the highest value", () => {
    assert.deepEqual(valueAxis(110), { top: 150, step: 50 });
    assert.deepEqual(valueAxis(0), { top: 10, step: 2.5 });
    const { top, step } = valueAxis(4321);
    assert.ok(top >= 4321 && top / step <= 5);
});

test("time axis: no label twice in a row, the date where a day begins", () => {
    const hour = 3_600_000;
    const start = new Date(2026, 11, 24, 21, 0).getTime();
    const ticks = Array.from({ length: 10 }, (_, i) => start + i * 3 * hour);
    const labels = timeLabels(ticks, 3 * hour, true, "de");
    assert.deepEqual(labels.slice(0, 4), ["24.12. 21:00", "25.12.", "03:00", "06:00"]);
    for (const [i, label] of labels.entries()) assert.notEqual(label, labels[i + 1]);
    // Up to a day the clock is enough; from a day per tick on, the date.
    assert.equal(timeLabels(ticks, 3 * hour, false, "de")[0], "21:00");
    const days = Array.from({ length: 3 }, (_, i) => new Date(2026, 11, 20 + i).getTime());
    assert.deepEqual(timeLabels(days, 24 * hour, true, "de"), ["20.12.", "21.12.", "22.12."]);
});
