// Diagnosis texts and paths without a browser: the verdict follows the counts of
// the core, every cause sentence names values, limit and period, a missing value
// says "nicht gemessen", and every stop has its own path.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { categoryChoices, type DeviceRating, type Reason } from "../../src/api/diagnosis-types.ts";
import { Translator } from "../../src/i18n.ts";
import { parentRoute, parsePath, routePath } from "../../src/router.ts";
import {
    addCounts,
    beforeRestartText,
    deviceStatus,
    hintTitles,
    keyValue,
    reasonSentence,
    verdict,
} from "../../src/views/diagnosis-format.ts";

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
    // A backend without measurable answers: never "Alles in Ordnung", also beside a full one.
    const full = { critical: 0, warning: 0, watch: 0, ok: 9, insufficient: 2 };
    const limited = { critical: 0, warning: 0, watch: 0, ok: 0, insufficient: 1, limited: 4 };
    assert.equal(verdict(limited), "limited");
    assert.deepEqual(addCounts([full, limited]), { ...full, insufficient: 3, limited: 4 });
    assert.equal(verdict(addCounts([full, limited])), "limited");
    assert.equal("limited" in (addCounts([full]) ?? {}), false);
    const all = ["critical", "warning", "watch", "insufficient", "ok"];
    assert.deepEqual(categoryChoices([{}, { features: ["response_times"] }]), all);
    assert.ok(categoryChoices([{ features: ["response_times"] }, { features: [] }]).includes("limited"));
});

test("the cause sentence names values, duration and period; the detail panel adds the limit (A7.20, T-046)", () => {
    const slow = reason({
        values: { p50: 620, p95: 1400, n: 230 },
        reference: { response_ms: 400, response_p95_ms: 1000 },
        persistent: true,
        duration_ms: 45 * 60_000,
    });
    assert.equal(
        reasonSentence(de, slow, "Zeitraum: letzte 24 h"),
        "Antwortet langsam: Median 620 ms, p95 1.400 ms bei 230 Antworten. Seit 45 min. Zeitraum: letzte 24 h",
    );
    assert.equal(
        reasonSentence(de, slow, "Zeitraum: letzte 24 h", Date.now(), true),
        "Antwortet langsam: Median 620 ms, p95 1.400 ms bei 230 Antworten. Grenze 400 ms bzw. 1.000 ms. Seit 45 min. Zeitraum: letzte 24 h",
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
    assert.match(text, /LQI 31, RSSI nicht gemessen\./);
    assert.doesNotMatch(text, /Grenze/);
    assert.match(text, /\(vermutlich\)$/);
    const detailed = reasonSentence(
        de,
        reason({
            code: "weak_signal",
            severity: "watch",
            values: { lqi_mean: 31, rssi_mean: null, n: 40, transmits_reliably: false },
            reference: { min_lqi: 50, min_rssi: -85 },
        }),
        "",
        Date.now(),
        true,
    );
    assert.match(detailed, /Grenze LQI 50 bzw\. RSSI -85 dBm/);
});

test("failures name their most common error class (F-561)", () => {
    const r = reason({
        code: "failing",
        severity: "critical",
        values: { attempts: 12, failed: 9, failed_pct: 75, error_classes: ["no_route"] },
        reference: { failing_pct: 50, min_attempts: 4 },
    });
    assert.match(reasonSentence(de, r, ""), /9 von 12 Anfragen blieben ohne Antwort \(75 %\)\. Meist: keine Route\./);
    assert.match(reasonSentence(de, r, "", Date.now(), true), /\(75 %\)\. Grenze 50 % ab 4 Anfragen\./);
    assert.equal(keyValue(de, r), "9 von 12 ohne Antwort");
});

test("routing reasons carry the values the core sends (T-008 codes, review)", () => {
    const unstable = reason({
        code: "route_unstable",
        severity: "watch",
        values: { changes: 9, max_per_hour: 5, complete: true },
        reference: { route_changes: 4, window: "sliding_hour" },
    });
    assert.equal(reasonSentence(de, unstable, ""), "Route wechselt häufig: bis zu 5-mal pro Stunde (9 im Zeitraum).");
    assert.equal(
        reasonSentence(de, unstable, "", Date.now(), true),
        "Route wechselt häufig: bis zu 5-mal pro Stunde (9 im Zeitraum). Grenze 4 pro gleitende Stunde.",
    );
    const far = reason({
        code: "far",
        severity: "watch",
        values: { typical: 4, mean: 3.6, n: 50 },
        reference: { max_hops: 3 },
    });
    assert.match(reasonSentence(de, far, ""), /^Lange Route: meist 4/);
    for (const code of ["route_flapping", "path_varies", "slow_route", "behind_weak_relay"]) {
        const text = reasonSentence(de, reason({ code, severity: "info", values: { relay_name: "Atelier" } }), "");
        assert.ok(!text.includes(code), `${code}: ${text}`);
    }
});

function rated(category: DeviceRating["category"], reasons: Reason[]): DeviceRating {
    return { category, reasons } as DeviceRating;
}

test("list, panel and device page name the same hints: rating and coordinator, each once", () => {
    const tooFew = reason({ code: "insufficient_data", severity: "info" });
    const weak = reason({ code: "weak_signal", severity: "info" });
    // Too few values, a weak signal from the rating and the coordinator's hints.
    const device = rated("insufficient", [tooFew, weak]);
    assert.deepEqual(hintTitles(de, device, ["weak_signal", "link_retries"]), [
        "Schwaches Signal",
        "Coordinator-Retries",
    ]);
    assert.equal(deviceStatus(device, []), "hint");
    // Too few values alone is no hint and no status.
    assert.deepEqual(hintTitles(de, rated("insufficient", [tooFew])), []);
    assert.equal(deviceStatus(rated("insufficient", [tooFew])), null);
    // A fine device: its info reasons are hints; without any it has no status.
    assert.deepEqual(hintTitles(de, rated("ok", [weak])), ["Schwaches Signal"]);
    assert.equal(deviceStatus(rated("ok", [])), null);
    assert.equal(deviceStatus(rated("ok", []), ["dup_repeats"]), "hint");
    // Worse categories name themselves; the main reason is not repeated as a hint.
    const slow = reason({});
    assert.equal(deviceStatus(rated("warning", [slow])), "warning");
    assert.equal(deviceStatus(rated("critical", [slow])), "critical");
    assert.equal(deviceStatus(rated("watch", [slow, weak])), "watch");
    assert.deepEqual(hintTitles(de, rated("watch", [slow, weak])), ["Schwaches Signal"]);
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

test("a rating from before a restart names the restart; a current one says nothing", () => {
    const at = Date.UTC(2026, 11, 24, 10, 7);
    const device = { before_restart: { restart_at: at, cause: "z2m_online", start: 0, end: at } } as DeviceRating;
    const text = beforeRestartText(de, device);
    assert.match(text, /^Stand vor dem Neustart .+ \(Zigbee2MQTT\)\. Neue Bewertung folgt/);
    assert.equal(beforeRestartText(de, { before_restart: null } as DeviceRating), "");
    assert.equal(beforeRestartText(de, {} as DeviceRating), "");
});

test("a device without power: now, earlier or since an unknown time", () => {
    const now = Date.UTC(2026, 11, 26, 12);
    const text = (values: Record<string, unknown>) =>
        reasonSentence(
            de,
            { code: "unpowered", certainty: "suspected", values, reference: {}, persistent: null } as unknown as Reason,
            "",
            now,
        );
    assert.match(text({ now: true, last_seen: now - 7_200_000, failed: 12 }), /^Gerade ohne Strom, zuletzt gehört vor/);
    assert.match(text({ now: true, last_seen: null, failed: 12 }), /^Gerade ohne Strom\. .*: 12\. \(vermutlich\)$/);
    assert.match(text({ now: false, last_seen: now, failed: 3 }), /^War zeitweise ohne Strom/);
});

test("a past outage names its time, several their number", () => {
    const from = Date.UTC(2026, 11, 26, 5);
    const to = from + 5 * 3_600_000;
    const text = (values: Record<string, unknown>) =>
        reasonSentence(
            de,
            {
                code: "was_offline",
                certainty: "observed",
                values,
                reference: {},
                persistent: null,
            } as unknown as Reason,
            "",
        );
    const one = { count: 1, total_ms: 18_000_000, last_ms: 18_000_000, last_start: from, last_end: to };
    assert.equal(text(one), `War laut Zigbee2MQTT offline: ${de.dateTime(from)} bis ${de.dateTime(to)} (5 Stunden).`);
    assert.match(
        text({ ...one, count: 3, total_ms: 21_600_000 }),
        /3-mal offline, zusammen 6 Stunden\. Zuletzt .*\(5 Stunden\)\.$/,
    );
    assert.match(text({ ...one, last_end: null }), /offline seit .*, am Ende des Zeitraums noch immer\.$/);
});
