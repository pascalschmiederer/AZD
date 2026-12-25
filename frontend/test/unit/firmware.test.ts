// Firmware comparison texts and periods without a browser: missing values say why,
// differences carry sign and percentage, the chosen periods are equally long.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import type { CompareFigure } from "../../src/api/firmware-types.ts";
import { Translator } from "../../src/i18n.ts";
import {
    compareParams,
    diffText,
    localInput,
    parseLocalInput,
    presetTime,
    SETTLE_MS,
    sideText,
    versionText,
} from "../../src/views/firmware-format.ts";

const de = new Translator(
    "de",
    JSON.parse(readFileSync(new URL("../../src/locales/de.json", import.meta.url), "utf8")),
);

test("version text prefers release with revision, else what is known", () => {
    assert.equal(versionText(de, { type: "z", revision: "20261218", release: "1.0.5" }), "1.0.5 (20261218)");
    assert.equal(versionText(de, { type: "z", revision: "20261218", release: null }), "20261218");
    assert.equal(versionText(de, null), "unbekannt");
});

test("a side without a value names its state, never 0", () => {
    const empty = { reason: "x", value: null, n: 3, count: null };
    assert.equal(sideText(de, "%", { state: "insufficient_data", ...empty }), "zu wenig Daten");
    assert.equal(sideText(de, "%", { state: "not_available", ...empty }), "nicht verfügbar");
    assert.equal(sideText(de, "ms", { state: "ok", reason: null, value: 41.4, n: 50, count: null }), "41 ms");
    assert.equal(sideText(de, "per_day", { state: "ok", reason: null, value: 2.25, n: null, count: 3 }), "2,3 je Tag");
});

test("difference with sign and percentage", () => {
    const side = { state: "ok" as const, reason: null, n: 1, count: null };
    const figure: CompareFigure = {
        key: "response_median",
        unit: "ms",
        better: "lower",
        before: { ...side, value: 84 },
        after: { ...side, value: 41 },
        diff: -43,
        diff_pct: -51.2,
        verdict: "better",
    };
    assert.equal(diffText(de, figure), "−43 ms (−51,2 %)");
    assert.equal(diffText(de, { ...figure, diff: 2, diff_pct: null }), "+2 ms");
    assert.equal(diffText(de, { ...figure, diff: null }), "–");
});

test("periods: equally long around one time, after starts once settled, the past is checked", () => {
    const at = Date.UTC(2026, 11, 22, 12, 0);
    const now = at + 86_400_000;
    assert.deepEqual(compareParams("i", at, 3_600_000, now), {
        params: { instance_id: "i", before_from: at - 3_600_000, after_from: at + SETTLE_MS, span_ms: 3_600_000 },
    });
    assert.deepEqual(compareParams("i", at, 1, at + SETTLE_MS), { problem: "fw.problem.future" });
    assert.deepEqual(compareParams("i", null, 1, at), { problem: "fw.problem.time" });
    // Without a detected change the preset gives two complete periods.
    const preset = compareParams("i", presetTime(now, 3_600_000), 3_600_000, now);
    assert.ok("params" in preset);
    assert.equal(Number(preset.params.after_from) + 3_600_000, now);
    assert.equal(parseLocalInput("0002-12-20T12:00"), null);
    assert.equal(parseLocalInput(localInput(at)), at);
    assert.equal(parseLocalInput("gestern"), null);
});
