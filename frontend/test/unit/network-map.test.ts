// Display rules of the network map: search, filters, legend, fitting, labels, paths.

import assert from "node:assert/strict";
import { test } from "node:test";
import type { MapEdge, MapNode } from "../../src/api/network-map-types.ts";
import { parsePath, routePath } from "../../src/router.ts";
import {
    edgesByNode,
    fitTransform,
    legend,
    lockRemaining,
    NO_FILTERS,
    passes,
    pathEdgeIds,
    searchHits,
    styleCounts,
    visibleLabels,
    zoomAt,
} from "../../src/views/map-model.ts";

function node(ieee: string, patch: Partial<MapNode> = {}): MapNode {
    return {
        ieee,
        name: null,
        role: "router",
        manufacturer: null,
        model: null,
        x: 0,
        y: 0,
        pinned: false,
        settled: false,
        zone: "map",
        availability: "online",
        last_seen: null,
        area: null,
        parent: null,
        unattached: null,
        path: null,
        neighbor_state: "reported",
        table: null,
        rtg_unsupported: false,
        faded: false,
        ...patch,
    };
}

function edge(a: string, b: string, patch: Partial<MapEdge> = {}): MapEdge {
    const [x, y] = a < b ? [a, b] : [b, a];
    return {
        id: `${x}|${y}`,
        a: x,
        b: y,
        kind: "possible",
        sources: [],
        lqi: 120,
        lqi_by: {},
        measured: true,
        level: "good",
        weak: false,
        weak_below: 50,
        lqi_at: null,
        observed_at: null,
        age_ms: null,
        lqi_age_ms: null,
        relationship: null,
        reliability: null,
        estimated: false,
        rank: 0,
        faded: false,
        ...patch,
    };
}

test("map paths: list, instance and selection; invalid parts lead to the start view", () => {
    for (const route of [
        { view: "map" as const },
        { view: "map" as const, instanceId: "z2m" },
        { view: "map" as const, instanceId: "z2m", ieee: "0x00124b0000000001" },
    ]) {
        const path = routePath(route, "/azd");
        assert.deepEqual(parsePath(path, "/azd"), { route, known: true });
    }
    assert.equal(parsePath("/azd/map/z2m/not-an-ieee", "/azd").known, false);
    assert.equal(parsePath("/azd/map/z2m/0x00124b0000000001/x", "/azd").known, false);
});

test("search finds name, model and IEEE; routers come first", () => {
    const nodes = [
        node("0x02", { name: "Küche Sensor", role: "end_device", model: "SNZB-02" }),
        node("0x01", { name: "Küche Steckdose" }),
        node("0x03", { name: "Bad" }),
    ];
    assert.deepEqual(
        searchHits(nodes, "küche").map((n) => n.ieee),
        ["0x01", "0x02"],
    );
    assert.deepEqual(
        searchHits(nodes, "snzb").map((n) => n.ieee),
        ["0x02"],
    );
    assert.deepEqual(
        searchHits(nodes, "0x03").map((n) => n.ieee),
        ["0x03"],
    );
    assert.deepEqual(searchHits(nodes, "  "), []);
});

test("filters dim by role, category, router, signal and area", () => {
    const r = node("0xr", { name: "R" });
    const child = node("0xe", {
        role: "end_device",
        parent: { value: "0xr", reliability: "confirmed", source: "neighbor_table", observed_at: 1 },
        area: "Bad",
    });
    const far = node("0xf", {
        role: "end_device",
        path: {
            kind: "route_record",
            nodes: ["0xf", "0xr", "0xc"],
            observed_at: 1,
            gap: null,
            estimated: false,
            reliability: "confirmed",
        },
    });
    const edges = [
        edge("0xr", "0xe", { weak: true, lqi: 30, level: "weak" }),
        edge("0xr", "0xf", { measured: false, lqi: null }),
    ];
    const by = edgesByNode(edges);
    const cats = new Map([["0xe", "warning"]]);
    const f = (patch: Partial<typeof NO_FILTERS>) => ({ ...NO_FILTERS, ...patch });
    assert.equal(passes(child, f({ role: "router" }), cats, by), false);
    assert.equal(passes(r, f({ role: "router" }), cats, by), true);
    assert.equal(passes(child, f({ category: "warning" }), cats, by), true);
    assert.equal(passes(far, f({ category: "warning" }), cats, by), false);
    // "Über Router": own node, parent or a hop of the path.
    for (const n of [r, child, far]) assert.equal(passes(n, f({ router: "0xr" }), cats, by), true);
    assert.equal(passes(child, f({ signal: "weak" }), cats, by), true);
    assert.equal(passes(far, f({ signal: "weak" }), cats, by), false);
    assert.equal(passes(far, f({ signal: "unmeasured" }), cats, by), true);
    assert.equal(passes(child, f({ area: "Bad" }), cats, by), true);
    assert.equal(passes(r, f({ area: "Bad" }), cats, by), false);
});

test("legend lists only drawn kinds with counts; weak and unmeasured only when present", () => {
    const edges = [
        edge("a", "b", { kind: "observed" }),
        edge("a", "c"),
        edge("a", "d", { measured: false, lqi: null }),
        edge("b", "c", { kind: "historical" }),
    ];
    assert.deepEqual(legend(edges), [
        { kind: "observed", count: 1 },
        { kind: "possible", count: 2 },
        { kind: "historical", count: 1 },
    ]);
    assert.deepEqual(styleCounts(edges), { weak: 0, unmeasured: 1 });
    assert.deepEqual(legend([]), []);
});

test("the path of the selection highlights its sections, not the unknown gap", () => {
    const n = node("0xe", {
        path: {
            kind: "last_hop",
            nodes: ["0xe", "0xr", "0xc"],
            observed_at: 1,
            gap: { after: "0xr", before: "0xc", hops: 4 },
            estimated: false,
            reliability: "confirmed",
        },
    });
    assert.deepEqual([...pathEdgeIds(n)], ["0xe|0xr"]);
    assert.equal(pathEdgeIds(undefined).size, 0);
});

test("fitting shows every node; zoom keeps the point under the pointer", () => {
    const t = fitTransform(
        [
            { x: -500, y: -100 },
            { x: 500, y: 300 },
        ],
        800,
        600,
    );
    for (const p of [
        { x: -500, y: -100 },
        { x: 500, y: 300 },
    ]) {
        const sx = p.x * t.k + t.x;
        const sy = p.y * t.k + t.y;
        assert.ok(sx >= 39 && sx <= 761 && sy >= 39 && sy <= 561, `${sx},${sy}`);
    }
    // A 0x0 box (hidden tab) yields no NaN.
    assert.ok(Number.isFinite(fitTransform([{ x: 1, y: 1 }], 0, 0).k));
    const z = zoomAt({ k: 1, x: 10, y: 20 }, 2, 100, 100);
    assert.equal((100 - z.x) / z.k, (100 - 10) / 1);
    assert.equal((100 - z.y) / z.k, (100 - 20) / 1);
});

test("labels never overlap; end devices only when selected, found or zoomed in", () => {
    const nodes = [
        node("0xc", { role: "coordinator", name: "Coordinator" }),
        node("0x1", { name: "Router eins", x: 2 }),
        node("0x2", { name: "Router zwei", x: 300 }),
        node("0x3", { name: "Sensor", role: "end_device", x: 300, y: 200 }),
    ];
    const t = { k: 1, x: 0, y: 0 };
    const shown = visibleLabels(nodes, t, null, new Set());
    assert.ok(shown.has("0xc") && shown.has("0x2"));
    assert.ok(!shown.has("0x1"), "overlaps the coordinator label");
    assert.ok(!shown.has("0x3"));
    assert.ok(visibleLabels(nodes, t, "0x3", new Set()).has("0x3"));
    assert.ok(visibleLabels(nodes, t, null, new Set(["0x3"])).has("0x3"));
    assert.ok(visibleLabels(nodes, { k: 2, x: 0, y: 0 }, null, new Set()).has("0x3"));
    // Selection wins over the coordinator.
    assert.ok(visibleLabels(nodes, t, "0x1", new Set()).has("0x1"));
});

test("remaining lock time of the scan", () => {
    assert.equal(lockRemaining(null, 0), 0);
    assert.equal(lockRemaining({ next_scan_at: 5000 } as never, 2000), 3000);
    assert.equal(lockRemaining({ next_scan_at: 1000 } as never, 2000), 0);
});
