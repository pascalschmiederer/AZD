// Key metric texts and chart helpers without a browser: missing values keep
// their state and reason and never turn into 0; provenance and period are named.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import type { Metric, SeriesPoint } from "../../src/api/metrics-types.ts";
import { segments, valueAxis } from "../../src/components/chart-scale.ts";
import { Translator } from "../../src/i18n.ts";
import { originText, reasonText, showMetric } from "../../src/views/metric-format.ts";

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
    assert.equal(reasonText(de, cases[2]?.[1] as Metric), "Sammler oder Coordinator liefern diese Angabe nicht.");
    assert.match(reasonText(de, cases[3]?.[1] as Metric), /Diagnose/);
    assert.equal(showMetric(de, "stable_since", undefined).ok, false);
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
    assert.equal(lost.detail, "3 von 300 Anfragen · davon 2 Zeitüberschreitungen");
    const origin = originText(de, metric({ provenance: ["derived", "estimated"], complete: false }), "24h");
    assert.equal(origin, "berechnet, geschätzt · letzte 24 h · Zeitraum unvollständig aufgezeichnet");
    const dated = originText(de, metric({}), "1h", Date.UTC(2026, 11, 22, 18, 30));
    assert.match(dated, /^gemessen · letzte 1 h · Stand 22\.12\.26/);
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
