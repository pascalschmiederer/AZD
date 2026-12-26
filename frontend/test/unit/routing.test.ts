// Routing texts and helpers without a browser: provenance is always named
// (measured, presumed, contradictory, unknown), missing values never turn into 0,
// LQI levels come from the core and are shown with text, and names beat addresses.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import type { ChainEntry, PathSegment, PerformanceResult, RoutersResult } from "../../src/api/routing-types.ts";
import { Translator } from "../../src/i18n.ts";
import {
    activeRouters,
    axisTicks,
    chainText,
    longestPhase,
    lqiBars,
    lqiTone,
    nodeName,
    position,
    reliabilityText,
    scaleOf,
    segmentOrigin,
    shareText,
    splitRare,
    unknownReason,
    usageShare,
} from "../../src/views/routing-format.ts";

const load = (code: string) =>
    new Translator(code, JSON.parse(readFileSync(new URL(`../../src/locales/${code}.json`, import.meta.url), "utf8")));
const de = load("de");
const en = load("en");

function chain(share: number | null, rare: boolean, spans: Array<[number, number]> = []): ChainEntry {
    return {
        relays: [],
        nodes: [],
        hops: 2,
        first: 0,
        last: 1,
        duration_ms: 1,
        records: 1,
        periods: 1,
        frames: 0,
        frames_matching: 0,
        share,
        rare,
        spans: spans.map(([start, end]) => ({ start, end })),
    };
}

test("every reliability has a text in both languages (presumed never reads as a fact)", () => {
    for (const r of ["confirmed", "possibly_stale", "contradictory", "unknown", "suspected"] as const) {
        assert.notEqual(reliabilityText(de, r), `route.reliability.${r}`);
        assert.notEqual(reliabilityText(en, r), `route.reliability.${r}`);
    }
    assert.equal(reliabilityText(de, "suspected"), "vermutet");
    assert.equal(reliabilityText(de, "confirmed"), "gemessen");
});

test("LQI levels: four fixed steps from the core, only 'weak' warns, none without a level", () => {
    assert.deepEqual(
        (["weak", "medium", "good", "strong"] as const).map((l) => [lqiBars(l), lqiTone(l)]),
        [
            [1, "warn"],
            [2, "ok"],
            [3, "ok"],
            [4, "ok"],
        ],
    );
    assert.equal(lqiBars(null), 0);
    assert.equal(lqiTone(undefined), "unknown");
});

test("names beat addresses; unresolved and coordinator are named, never guessed (A8.9, A8.2)", () => {
    assert.equal(nodeName(de, { id: "0x1", ieee: "0x1", name: "Flur", kind: "router" }), "Flur");
    assert.equal(nodeName(de, { id: "coordinator", ieee: null, name: null, kind: "coordinator" }), "Coordinator");
    assert.match(nodeName(de, { id: "nwk:0x7ff1", ieee: null, name: null, kind: "unresolved" }), /0x7ff1/);
    assert.equal(chainText(de, []), "direkt");
    assert.equal(
        chainText(de, [
            { id: "a", ieee: "a", name: "A", kind: "router" },
            { id: "b", ieee: "b", name: "B", kind: "router" },
        ]),
        "A → B",
    );
});

test("an unknown section says why and how many hops; a known one names source and age", () => {
    const base: PathSegment = {
        from: "d",
        to: "r",
        from_node: { id: "d", ieee: "d", name: "D", kind: "device" },
        to_node: { id: "r", ieee: "r", name: "R", kind: "router" },
        source: null,
        observed_at: null,
        age_ms: null,
        reliability: "unknown",
        claims: [],
        conflicts: [],
        unknown: true,
        unknown_hops: 3,
        link: { state: "unknown", reason: "needs_neighbor_or_routing_table" },
    };
    assert.equal(segmentOrigin(de, base, 0), "unbekannt (3 Hops)");
    const known = {
        ...base,
        unknown: false,
        unknown_hops: null,
        source: "last_hop" as const,
        reliability: "suspected" as const,
        estimated: true,
        observed_at: 0,
    };
    const text = segmentOrigin(de, known, 60_000);
    assert.match(text, /^vermutet · Last Hop am Coordinator · geschätzte Hop-Zahl · /);
    assert.equal(
        unknownReason(de, "needs_neighbor_or_routing_table"),
        "Neighbor Tables kommen erst mit dem Kartenscan",
    );
    assert.equal(unknownReason(de, "something_new"), "Grund unbekannt");
});

test("shares and positions: missing stays missing, small shares keep a decimal", () => {
    assert.equal(shareText(de, null), "nicht verfügbar");
    assert.equal(shareText(de, 0.004), "0,4 %");
    assert.equal(shareText(de, 0.6), "60 %");
    // Tiny shares never read as 0 %.
    assert.equal(shareText(de, 0.0002), "< 0,1 %");
    assert.equal(position(50, 0, 100), 50);
    assert.equal(position(-5, 0, 100), 0);
    assert.equal(position(500, 0, 100), 100);
    assert.equal(position(5, 10, 10), 0);
    assert.deepEqual(axisTicks(0, 400), [0, 100, 200, 300, 400]);
});

test("rare chains are folded, the longest phase comes from the spans (A8.22)", () => {
    const common = chain(0.9, false, [
        [0, 10],
        [20, 80],
    ]);
    const rare = chain(0.01, true, [[10, 11]]);
    assert.deepEqual(splitRare([common, rare]), { common: [common], rare: [rare] });
    assert.equal(longestPhase([common, rare]), 60);
    assert.equal(longestPhase([chain(null, false)]), null);
});

test("router card: only routers with traffic, usage relative to devices with path data (A8.26)", () => {
    const router = (ieee: string, observed: number | null) =>
        ({ ieee, observed }) as unknown as RoutersResult["routers"][number];
    const result = {
        state: "ok",
        devices_with_path_data: 8,
        routers: [router("a", 4), router("b", 0)],
    } as unknown as RoutersResult;
    assert.deepEqual(
        activeRouters(result).map((r) => r.ieee),
        ["a"],
    );
    // The order follows the bars (devices), not the number of dependent ones.
    const busy = { ...result, routers: [router("a", 4), router("c", 9), router("d", 6)] } as RoutersResult;
    assert.deepEqual(
        activeRouters(busy).map((r) => r.ieee),
        ["c", "d", "a"],
    );
    assert.equal(usageShare(result, 4), 0.5);
    assert.equal(usageShare(result, null), null);
    assert.equal(usageShare({ ...result, devices_with_path_data: 0 }, 4), null);
    assert.deepEqual(activeRouters({ ...result, state: "not_supported" }), []);
});

test("one slow way does not squeeze the bars of all others", () => {
    const hops = (...values: Array<[number | null, number | null]>) =>
        ({
            devices: [],
            last_hops: [],
            hops: values.map(([p50, p95], i) => ({ hops: i, estimated: false, n: 20, p50, p95 })),
        }) as unknown as PerformanceResult;
    // Values of a real network (10 last hops): one median of 926 ms, a few slow p95.
    const real: Array<[number, number]> = [
        [61, 171],
        [35, 75],
        [75, 138],
        [81, 178],
        [60, 949],
        [59, 152],
        [68, 1600],
        [926, 1900],
        [72, 381],
        [69, 895],
    ];
    assert.equal(scaleOf(hops(...real)), 250);
    // Slow everywhere: then the scale follows.
    assert.equal(scaleOf(hops([900, 2000], [950, 2100], [1000, 2200])), 5000);
    assert.equal(scaleOf(hops([null, null])), 100);
    assert.equal(scaleOf(hops()), 100);
});
