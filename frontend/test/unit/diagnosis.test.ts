// Diagnosis texts and paths without a browser: the verdict follows the counts of
// the core, every cause sentence names values, limit and period, a missing value
// says "nicht gemessen", and every stop has its own path.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import type { Reason } from "../../src/api/diagnosis-types.ts";
import { Translator } from "../../src/i18n.ts";
import { parentRoute, parsePath, routePath } from "../../src/router.ts";
import { addCounts, keyValue, reasonSentence, verdict } from "../../src/views/diagnosis-format.ts";

const de = new Translator(
    "de",
    JSON.parse(readFileSync(new URL("../../src/locales/de.json", import.meta.url), "utf8")),
);

function reason(fields: Partial<Reason>): Reason {
    return {
        code: "slow",
        exclusion: "slow",
        severity: "warning",
        certainty: "observed",
        cause: "device_response",
        values: {},
        reference: {},
        start: 0,
        end: 1,
        persistent: null,
        duration_ms: null,
        ...fields,
    };
}

test("without any rated device the verdict is 'noch keine Werte', never 'in Ordnung' (F-555)", () => {
    assert.equal(verdict(null), "none");
    assert.equal(verdict({ critical: 0, warning: 0, watch: 0, ok: 0, insufficient: 12 }), "none");
    assert.equal(verdict({ critical: 0, warning: 1, watch: 3, ok: 9, insufficient: 0 }), "attention");
    assert.equal(verdict({ critical: 0, warning: 0, watch: 3, ok: 9, insufficient: 0 }), "watch");
    assert.equal(verdict({ critical: 0, warning: 0, watch: 0, ok: 9, insufficient: 2 }), "ok");
    // One instance still loading: no sum, no number.
    assert.equal(addCounts([{ critical: 1, warning: 0, watch: 0, ok: 0, insufficient: 0 }, undefined]), null);
});

test("the cause sentence names values, limit, duration and period (A7.20)", () => {
    const text = reasonSentence(
        de,
        reason({
            values: { p50: 620, p95: 1400, n: 230 },
            reference: { response_ms: 400, response_p95_ms: 1000 },
            persistent: true,
            duration_ms: 45 * 60_000,
        }),
        "Zeitraum: letzte 24 h",
    );
    assert.equal(
        text,
        "Antwortet langsam: Median 620 ms, p95 1.400 ms bei 230 Antworten; Grenze 400 ms bzw. 1.000 ms. Anhaltend seit 45 min. Zeitraum: letzte 24 h",
    );
});

test("a missing value is 'nicht gemessen' and a suspicion is marked (G6, G12)", () => {
    const text = reasonSentence(
        de,
        reason({
            code: "weak_signal",
            severity: "watch",
            certainty: "suspected",
            values: { lqi_mean: 31, rssi_mean: null, n: 40, transmits_reliably: false },
            reference: { min_lqi: 50, min_rssi: -85 },
        }),
        "",
    );
    assert.match(text, /LQI im Mittel 31, RSSI nicht gemessen; Grenze LQI 50 bzw. RSSI -85 dBm/);
    assert.match(text, /\(Vermutung\)$/);
});

test("failures name their most common error class (F-561)", () => {
    const r = reason({
        code: "failing",
        severity: "critical",
        values: { attempts: 12, failed: 9, failed_pct: 75, error_classes: ["no_route"] },
        reference: { failing_pct: 50, min_attempts: 4 },
    });
    assert.match(
        reasonSentence(de, r, ""),
        /9 von 12 Anfragen unbeantwortet \(75 %\).*Häufigste Fehlerart: keine Route\./,
    );
    assert.equal(keyValue(de, r), "9 von 12 unbeantwortet");
});

test("routing reasons carry the values the core sends (T-008 codes, review)", () => {
    const unstable = reason({
        code: "route_unstable",
        severity: "watch",
        values: { changes: 9, max_per_hour: 5, complete: true },
        reference: { route_changes: 4, window: "sliding_hour" },
    });
    assert.equal(
        reasonSentence(de, unstable, ""),
        "Route wechselt häufig: bis zu 5 Wechsel in einer gleitenden Stunde (9 im Zeitraum); Grenze 4 je Stunde.",
    );
    const far = reason({
        code: "far",
        severity: "watch",
        values: { typical: 4, mean: 3.6, n: 50 },
        reference: { max_hops: 3 },
    });
    assert.match(reasonSentence(de, far, ""), /^Weiter Weg: typisch 4/);
    for (const code of ["route_flapping", "path_varies", "slow_route", "behind_weak_relay"]) {
        const text = reasonSentence(de, reason({ code, severity: "info", values: { relay_name: "Atelier" } }), "");
        assert.ok(!text.includes(code), `${code}: ${text}`);
    }
});

test("every stop has its own path; the panel and the editor lead back to the stop (A7.29)", () => {
    const base = "/azd";
    const devices = parsePath("/azd/diagnosis/devices", base);
    assert.deepEqual(devices, { route: { view: "diagnosis", stop: "devices" }, known: true });
    assert.deepEqual(parsePath("/azd/diagnosis", base).route, { view: "diagnosis", stop: "devices" });
    const filtered = parsePath("/azd/diagnosis/devices/critical", base).route;
    assert.equal(filtered.filter, "critical");
    assert.equal(routePath(filtered, base), "/azd/diagnosis/devices/critical");
    const panel = parsePath("/azd/diagnosis/devices/11111111-1111-4111-8111-111111111111/0x00158D0000000004", base);
    assert.equal(panel.known, true);
    assert.equal(panel.route.ieee, "0x00158d0000000004");
    assert.deepEqual(parentRoute(panel.route), { view: "diagnosis", stop: "devices" });
    // The profiles moved into the settings (real test 2026-12-23); the old path still works.
    assert.deepEqual(parsePath("/azd/diagnosis/profiles", base).route, { view: "settings", section: "profiles" });
    assert.deepEqual(parentRoute(parsePath("/azd/diagnosis/profiles", base).route), { view: "settings" });
    // a panel opened from a filtered list keeps the filter in its path and goes back to it.
    const behind = parsePath(
        "/azd/diagnosis/devices/critical/11111111-1111-4111-8111-111111111111/0x00158D0000000004",
        base,
    );
    assert.deepEqual(behind.route, {
        view: "diagnosis",
        stop: "devices",
        filter: "critical",
        instanceId: "11111111-1111-4111-8111-111111111111",
        ieee: "0x00158d0000000004",
    });
    assert.equal(
        routePath(behind.route, base),
        "/azd/diagnosis/devices/critical/11111111-1111-4111-8111-111111111111/0x00158d0000000004",
    );
    assert.deepEqual(parentRoute(behind.route), { view: "diagnosis", stop: "devices", filter: "critical" });
    const wrong = "/azd/diagnosis/devices/nonsense/11111111-1111-4111-8111-111111111111/0x00158D0000000004";
    assert.equal(parsePath(wrong, base).known, false);
    assert.equal(parsePath("/azd/diagnosis/devices/nonsense", base).known, false);
    assert.equal(parsePath("/azd/diagnosis/relays", base).known, false);
});

test("the category in the path is accepted in any spelling; paths built from it use lower case (T-030)", () => {
    const base = "/azd";
    const upper = parsePath("/azd/diagnosis/devices/Critical", base);
    assert.deepEqual(upper, { route: { view: "diagnosis", stop: "devices", filter: "critical" }, known: true });
    assert.equal(routePath(upper.route, base), "/azd/diagnosis/devices/critical");
    const panel = parsePath(
        "/azd/diagnosis/devices/WATCH/11111111-1111-4111-8111-111111111111/0x00158d0000000004",
        base,
    );
    assert.equal(panel.known, true);
    assert.equal(panel.route.filter, "watch");
    assert.equal(parsePath("/azd/diagnosis/devices/Nonsense", base).known, false);
});
