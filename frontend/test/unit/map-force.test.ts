// Force layout of the network map: grouping, attraction of connected groups,
// determinism, fixed nodes, loose nodes and speed with 1,500 nodes.

import assert from "node:assert/strict";
import { test } from "node:test";
import type { MapEdge, MapNode } from "../../src/api/network-map-types.ts";
import {
    ForceLayout,
    type ForceLinkInput,
    type ForceNodeInput,
    forceLinks,
    neighbourhood,
} from "../../src/views/map-force.ts";
import { fitTransform, visibleLabels } from "../../src/views/map-model.ts";
import { routerTree, treePositions } from "../../src/views/map-tree.ts";
import {
    deviceParent,
    REAL_COORDINATOR,
    REAL_DEVICES,
    REAL_LOOSE,
    REAL_ROUTERS,
    realDevice,
    realMap,
    realRouter,
    routerUplink,
} from "../browser/network-map-real.ts";

const NOW = 1_800_000_000_000;

function settled(nodes: MapNode[], links: ForceLinkInput[], edges: readonly MapEdge[]): ForceLayout {
    // Like the map: arranged from scratch, the routers start as the tree of their paths.
    const spots = treePositions(nodes, edges);
    const input: ForceNodeInput[] = nodes.map((n) => {
        const { x, y } = spots.get(n.ieee) ?? n;
        return { id: n.ieee, role: n.role, x, y, fixed: false };
    });
    const centre = nodes.find((n) => n.role === "coordinator");
    const layout = new ForceLayout(input, links, centre);
    layout.start(0.3);
    layout.settle();
    return layout;
}

function at(layout: ForceLayout, id: string): { x: number; y: number } {
    const p = layout.position(id);
    assert.ok(p, id);
    return p;
}

type Spot = { x: number; y: number };

const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

test("end devices gather around their parent; connected routers lie closer (criterion 1)", () => {
    const { nodes, edges } = realMap(NOW);
    const layout = settled(nodes, forceLinks(nodes, edges), edges);
    const routers = Array.from({ length: REAL_ROUTERS }, (_, i) => realRouter(i));
    const hubs = [REAL_COORDINATOR, ...routers];
    let nearest = 0;
    let parentSum = 0;
    for (let i = 0; i < REAL_DEVICES; i++) {
        const p = at(layout, realDevice(i));
        const parent = deviceParent(i) < 0 ? REAL_COORDINATOR : realRouter(deviceParent(i));
        const own = dist(p, at(layout, parent));
        parentSum += own;
        const closest = hubs.reduce((best, h) => (dist(p, at(layout, h)) < dist(p, at(layout, best)) ? h : best));
        if (closest === parent) nearest += 1;
    }
    // Bundled: the parent is the nearest router for nearly every device, at a short distance.
    assert.ok(nearest / REAL_DEVICES >= 0.9, `parent nearest for ${nearest}/${REAL_DEVICES}`);
    assert.ok(parentSum / REAL_DEVICES < 80, `mean distance to the parent ${parentSum / REAL_DEVICES}`);
    // Connected router pairs are clearly closer than pairs without a link.
    const linked = new Set(edges.map((e) => e.id));
    let inSum = 0;
    let inCount = 0;
    let outSum = 0;
    let outCount = 0;
    const connected = routers.filter((_, i) => routerUplink(i) !== null);
    for (const a of connected)
        for (const b of connected) {
            if (a >= b) continue;
            const d = dist(at(layout, a), at(layout, b));
            if (linked.has(`${a}|${b}`)) {
                inSum += d;
                inCount += 1;
            } else {
                outSum += d;
                outCount += 1;
            }
        }
    assert.ok(inSum / inCount < 0.6 * (outSum / outCount), `linked ${inSum / inCount} vs ${outSum / outCount}`);
});

test("groups keep room: minimum distances, short links, loose routers near the main group", () => {
    const { nodes, edges } = realMap(NOW);
    const links = forceLinks(nodes, edges);
    const layout = settled(nodes, links, edges);
    const role = new Map(nodes.map((n) => [n.ieee, n.role]));
    let minAll = Number.POSITIVE_INFINITY;
    let minHubs = Number.POSITIVE_INFINITY;
    for (const a of nodes)
        for (const b of nodes) {
            if (a.ieee >= b.ieee) continue;
            const d = dist(at(layout, a.ieee), at(layout, b.ieee));
            minAll = Math.min(minAll, d);
            if (role.get(a.ieee) !== "end_device" && role.get(b.ieee) !== "end_device") minHubs = Math.min(minHubs, d);
        }
    assert.ok(minAll >= 16, `closest nodes ${minAll}`);
    assert.ok(minHubs >= 60, `closest routers ${minHubs}`);
    // Springs shorten long links: no main path much longer than its rest length.
    const hub = (id: string) => role.get(id) !== "end_device";
    const longest = Math.max(
        ...links
            .filter((l) => !l.side && hub(l.a) && hub(l.b))
            .map((l) => dist(at(layout, l.a), at(layout, l.b)) / l.distance),
    );
    assert.ok(longest < 1.6, `longest main path: ${longest} times its rest length`);
    // Loose routers sit at the rim of the main group, not scattered far away.
    const centre = at(layout, REAL_COORDINATOR);
    const loose = new Set(Array.from({ length: REAL_LOOSE }, (_, i) => realRouter(REAL_ROUTERS - REAL_LOOSE + i)));
    const connectedReach = Math.max(
        ...nodes.filter((n) => !loose.has(n.ieee)).map((n) => dist(at(layout, n.ieee), centre)),
    );
    for (let i = REAL_ROUTERS - REAL_LOOSE; i < REAL_ROUTERS; i++) {
        const d = dist(at(layout, realRouter(i)), centre);
        assert.ok(d <= connectedReach * 1.15, `loose router ${i} at ${d}, group reach ${connectedReach}`);
    }
});

test("router labels hardly overlap at the fitted view (finding 2026-12-23)", () => {
    const { nodes, edges } = realMap(NOW);
    const layout = settled(nodes, forceLinks(nodes, edges), edges);
    const placed = nodes.map((n) => ({ ...n, ...at(layout, n.ieee) }));
    const t = fitTransform(placed, 1100, 700);
    const shown = visibleLabels(placed, t, null, new Set());
    const hubs = placed.filter((n) => n.role !== "end_device");
    const labelled = hubs.filter((n) => shown.has(n.ieee)).length;
    assert.ok(labelled / hubs.length >= 0.8, `labelled routers ${labelled}/${hubs.length} at zoom ${t.k}`);
});

test("the same input gives the same rest state, in any order (A9.8)", () => {
    const { nodes, edges } = realMap(NOW);
    const a = settled(nodes, forceLinks(nodes, edges), edges);
    const b = settled([...nodes].reverse(), forceLinks(nodes, [...edges].reverse()), [...edges].reverse());
    for (const n of nodes) assert.deepEqual(at(a, n.ieee), at(b, n.ieee));
});

test("fixed nodes do not move; the others settle around them", () => {
    const { nodes, edges } = realMap(NOW);
    const input = nodes.map((n, i) => ({ id: n.ieee, role: n.role, x: n.x, y: n.y, fixed: i % 2 === 0 }));
    const layout = new ForceLayout(input, forceLinks(nodes, edges), { x: 0, y: 0 });
    layout.start();
    layout.settle();
    assert.equal(layout.running, false);
    input.forEach((n) => {
        if (n.fixed) assert.deepEqual(at(layout, n.id), { x: n.x, y: n.y });
    });
    assert.ok(input.some((n) => !n.fixed && dist(at(layout, n.id), n) > 1));
});

test("a held node keeps the net moving; letting go comes to rest", () => {
    const { nodes, edges } = realMap(NOW);
    const links = forceLinks(nodes, edges);
    const layout = settled(nodes, links, edges);
    const router = realRouter(2);
    const around = neighbourhood(links, router, 2);
    assert.ok(around.size > 3 && around.size < nodes.length);
    const child = [...around].find((id) => id !== router && id.startsWith("0x00158d01"));
    assert.ok(child);
    const before = at(layout, child);
    layout.setFixed(router, true);
    const start = at(layout, router);
    layout.alphaTarget = 0.3;
    layout.start(0.3);
    for (let i = 0; i < 40; i++) {
        layout.place(router, start.x + 4 * i, start.y + 3 * i);
        layout.tick();
    }
    assert.ok(dist(at(layout, child), before) > 40, "the device followed its router");
    layout.alphaTarget = 0;
    const ticks = layout.settle();
    assert.equal(layout.running, false);
    assert.ok(ticks < 400, `came to rest after ${ticks} ticks`);
});

test("1,500 nodes settle quickly (criterion 4)", () => {
    const nodes: ForceNodeInput[] = [{ id: "c", role: "coordinator", x: 0, y: 0, fixed: false }];
    const links: ForceLinkInput[] = [];
    for (let i = 0; i < 1500; i++) {
        const router = i % 4 === 0;
        const a = i * 2.399963;
        const r = router ? 180 + (i % 5) * 140 : 400;
        nodes.push({
            id: `n${i}`,
            role: router ? "router" : "end_device",
            x: r * Math.cos(a),
            y: r * Math.sin(a),
            fixed: false,
        });
        const parent = router ? (i < 40 ? "c" : `n${(Math.floor(i / 4) - 10) * 4}`) : `n${Math.floor(i / 4) * 4}`;
        links.push({ a: `n${i}`, b: parent, distance: router ? 120 : 42, strength: router ? 0.5 : 1 });
    }
    const layout = new ForceLayout(nodes, links, { x: 0, y: 0 });
    const started = performance.now();
    layout.start();
    const ticks = layout.settle();
    const ms = performance.now() - started;
    assert.equal(layout.running, false);
    assert.ok(ms < 2000, `settling took ${ms} ms for ${ticks} ticks`);
    console.log(`1,500 nodes: ${ticks} ticks in ${Math.round(ms)} ms`);
});

test("springs: observed pull harder than possible; end devices tie to their parent", () => {
    const { nodes, edges } = realMap(NOW);
    const links = forceLinks(nodes, edges);
    const observed = edges.find(
        (e) => e.kind === "observed" && e.a.startsWith("0x00178801") && e.b.startsWith("0x00178801"),
    );
    const possible = edges.find((e) => e.kind === "possible" && e.measured && !e.weak);
    const find = (id: string | undefined) => links.find((l) => [l.a, l.b].sort().join("|") === id);
    assert.ok((find(observed?.id)?.strength ?? 0) > (find(possible?.id)?.strength ?? 1));
    // A device with a parent but no drawn connection still gets its spring.
    const lone = nodes.find((n) => n.role === "end_device");
    assert.ok(lone);
    const only = forceLinks(nodes, []).filter((l) => l.a === lone.ieee || l.b === lone.ieee);
    assert.equal(only.length, 1);
});

/** Do the segments a-b and c-d cross? */
function crosses(a: Spot, b: Spot, c: Spot, d: Spot): boolean {
    const side = (p: Spot, q: Spot, r: Spot) => (r.y - p.y) * (q.x - p.x) > (q.y - p.y) * (r.x - p.x);
    return side(a, c, d) !== side(b, c, d) && side(a, b, c) !== side(a, b, d);
}

test("routers group by their main path, even in a net where everybody hears everybody", () => {
    const real = realMap(NOW);
    const routers = Array.from({ length: REAL_ROUTERS - REAL_LOOSE }, (_, i) => realRouter(i));
    const known = new Set(real.edges.map((e) => e.id));
    const sample = real.edges[0] as MapEdge;
    // Every router also has weaker possible links across the whole net.
    const extra: MapEdge[] = [];
    routers.forEach((a, i) => {
        for (const step of [3, 7, 11]) {
            const [x, y] = [a, routers[(i + step) % routers.length] as string].sort() as [string, string];
            if (known.has(`${x}|${y}`)) continue;
            known.add(`${x}|${y}`);
            extra.push({
                ...sample,
                id: `${x}|${y}`,
                a: x,
                b: y,
                kind: "possible",
                measured: true,
                weak: true,
                lqi: 40,
            });
        }
    });
    const edges = [...real.edges, ...extra];
    const tree = routerTree(real.nodes, edges);
    assert.equal(tree.size, routers.length);
    const layout = settled(real.nodes, forceLinks(real.nodes, edges), edges);
    const paths = [...tree].map(([a, b]) => [at(layout, a), at(layout, b), a, b] as const);
    let crossed = 0;
    paths.forEach(([a, b, ia, ib], i) => {
        for (const [c, d, ic, id] of paths.slice(i + 1))
            if (new Set([ia, ib, ic, id]).size === 4 && crosses(a, b, c, d)) crossed += 1;
    });
    assert.ok(crossed <= 2, `${crossed} main paths cross`);
});

test("the path a router uses decides its group, not the strongest neighbour", () => {
    const { nodes, edges } = realMap(NOW);
    const router = realRouter(9);
    const via = realRouter(5);
    const moved = nodes.map((n) =>
        n.ieee === router
            ? {
                  ...n,
                  path: {
                      kind: "route_record" as const,
                      nodes: [router, via, REAL_COORDINATOR],
                      observed_at: NOW,
                      gap: null,
                      estimated: false,
                      reliability: "confirmed",
                  },
              }
            : n,
    );
    assert.equal(routerTree(nodes, edges).get(router), realRouter(0));
    assert.equal(routerTree(moved, edges).get(router), via);
});

test("routers with only side links left by a filter keep valid positions", () => {
    const layout = new ForceLayout(
        ["a", "b"].map((id, i) => ({ id, role: "router" as const, x: i * 50, y: 0, fixed: false })),
        [{ a: "a", b: "b", distance: 150, strength: 0.02, side: true }],
    );
    layout.start(0.5);
    layout.settle();
    for (const id of ["a", "b"]) {
        const p = at(layout, id);
        assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y), `${id}: ${p.x}, ${p.y}`);
    }
});
