// Grouping of the routers on the network map: every router hangs on the one router (or
// the coordinator) its messages most likely run over. That tree gives the start of the
// force layout: a sector per branch, neighbours with many links side by side, end
// devices on the outer side of their router. Pure computation, deterministic.

import type { MapEdge, MapNode } from "../api/network-map-types.ts";

/** Smallest distance between two rings of the tree (map units). */
const RING = 165;
/** Width a router needs on its ring, and what each of its end devices adds to it. */
const ROUTER_WIDTH = 105;
const DEVICE_WIDTH = 7;
const MAX_DEVICE_WIDTH = 75;
/** Branches spread at most this much wider than they need, so groups stay together. */
const SPREAD = 1.5;
/** Distance of an end device from its router at the start. */
const DEVICE_RADIUS = 40;
/** Cost of a hop: a path seen in use beats a merely possible link, a weak one comes last. */
const COST_PATH = 0.4;
const COST_OBSERVED = 1;
const COST_GOOD = 1.6;
const COST_UNMEASURED = 3;
const COST_WEAK = 4;
const COST_OLD = 20;

export interface Point {
    x: number;
    y: number;
}

/** Links between routers beside the tree: ``[a, b, weight]``. */
type Cross = [string, string, number];

const byId = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

function isHub(n: MapNode): boolean {
    return n.role === "router" || n.role === "coordinator";
}

function edgeCost(e: MapEdge): number {
    if (e.kind === "observed") return COST_OBSERVED;
    if (e.kind !== "possible") return COST_OLD;
    if (!e.measured) return COST_UNMEASURED;
    // Among measured links the stronger one wins.
    return e.weak ? COST_WEAK : COST_GOOD - Math.min(255, e.lqi ?? 0) / 1000;
}

/** Router -> the router or coordinator it hangs on (cheapest way to the coordinator). */
export function routerTree(nodes: readonly MapNode[], edges: readonly MapEdge[]): Map<string, string> {
    const hubs = new Set(nodes.filter(isHub).map((n) => n.ieee));
    const near = new Map<string, Map<string, number>>();
    const join = (a: string, b: string, cost: number): void => {
        if (a === b || !hubs.has(a) || !hubs.has(b)) return;
        for (const [from, to] of [
            [a, b],
            [b, a],
        ] as const) {
            const list = near.get(from) ?? new Map<string, number>();
            list.set(to, Math.min(cost, list.get(to) ?? Number.POSITIVE_INFINITY));
            near.set(from, list);
        }
    };
    for (const e of edges) join(e.a, e.b, edgeCost(e));
    for (const n of nodes) {
        const next = n.path?.nodes[1];
        // A gap right behind the router hides its real next hop.
        if (n.role === "router" && next && n.path?.gap?.after !== n.ieee) join(n.ieee, next, COST_PATH);
    }
    const parent = new Map<string, string>();
    const root = nodes.find((n) => n.role === "coordinator")?.ieee;
    if (root) shortestWays(root, near, parent);
    return parent;
}

/** Dijkstra from ``root``; ties go to the smaller id. */
function shortestWays(
    root: string,
    near: ReadonlyMap<string, ReadonlyMap<string, number>>,
    parent: Map<string, string>,
): void {
    const cost = new Map<string, number>([[root, 0]]);
    const open = new Set([root]);
    const done = new Set<string>();
    while (open.size) {
        let at = "";
        for (const id of open) {
            const d = (cost.get(id) ?? 0) - (cost.get(at) ?? Number.POSITIVE_INFINITY);
            if (at === "" || d < 0 || (d === 0 && id < at)) at = id;
        }
        open.delete(at);
        done.add(at);
        for (const [to, step] of near.get(at) ?? []) {
            if (done.has(to)) continue;
            const total = (cost.get(at) ?? 0) + step;
            const before = cost.get(to) ?? Number.POSITIVE_INFINITY;
            if (total < before || (total === before && at < (parent.get(to) ?? ""))) {
                cost.set(to, total);
                parent.set(to, at);
                open.add(to);
            }
        }
    }
}

/** Parent of every end device as far as known. */
export function deviceParents(nodes: readonly MapNode[], edges: readonly MapEdge[]): Map<string, string> {
    const role = new Map(nodes.map((n) => [n.ieee, n]));
    const coordinator = nodes.find((n) => n.role === "coordinator")?.ieee;
    const out = new Map<string, string>();
    for (const n of nodes) {
        if (isHub(n)) continue;
        const value = n.parent?.value;
        const known = value === "coordinator" ? coordinator : value;
        if (known && role.has(known)) out.set(n.ieee, known);
    }
    const best = new Map<string, number>();
    for (const e of edges)
        for (const [me, other] of [
            [e.a, e.b],
            [e.b, e.a],
        ] as const) {
            const node = role.get(me);
            const hub = role.get(other);
            if (!node || !hub || isHub(node) || !isHub(hub) || node.parent?.value) continue;
            const cost = edgeCost(e);
            if (cost < (best.get(me) ?? Number.POSITIVE_INFINITY)) {
                best.set(me, cost);
                out.set(me, other);
            }
        }
    return out;
}

/** Start positions around ``centre`` for every router of the tree and its end devices. */
export function treePositions(
    nodes: readonly MapNode[],
    edges: readonly MapEdge[],
    centre: Point = { x: 0, y: 0 },
): Map<string, Point> {
    const out = new Map<string, Point>();
    const root = nodes.find((n) => n.role === "coordinator")?.ieee;
    if (!root) return out;
    const parent = routerTree(nodes, edges);
    const children = new Map<string, string[]>();
    for (const [id, up] of [...parent].sort((a, b) => byId(a[0], b[0])))
        children.set(up, [...(children.get(up) ?? []), id]);
    const devices = new Map<string, string[]>();
    for (const [id, up] of [...deviceParents(nodes, edges)].sort((a, b) => byId(a[0], b[0])))
        devices.set(up, [...(devices.get(up) ?? []), id]);
    orderBranches(root, parent, children, crossLinks(edges, parent, root));

    // From the root outwards, then back: how much of the circle each branch needs.
    const rings: string[][] = [[root]];
    for (let ring = rings[0]; ring?.length; ring = rings.at(-1)) {
        const next = ring.flatMap((id) => children.get(id) ?? []);
        if (!next.length) break;
        rings.push(next);
    }
    const width = (id: string): number =>
        ROUTER_WIDTH + Math.min(MAX_DEVICE_WIDTH, DEVICE_WIDTH * (devices.get(id)?.length ?? 0));
    const radius = rings.map((_, depth) => depth * RING);
    const wedge = new Map<string, number>();
    const measure = (): number => {
        for (let depth = rings.length - 1; depth > 0; depth--)
            for (const id of rings[depth] ?? []) {
                const below = (children.get(id) ?? []).reduce((sum, c) => sum + (wedge.get(c) ?? 0), 0);
                wedge.set(id, Math.max(width(id) / (radius[depth] ?? RING), below));
            }
        return (rings[1] ?? []).reduce((sum, id) => sum + (wedge.get(id) ?? 0), 0);
    };
    let used = measure();
    // Too much for one circle: all rings move out.
    if (used > 2 * Math.PI) {
        const grow = used / (2 * Math.PI);
        radius.forEach((r, depth) => {
            radius[depth] = r * grow;
        });
        used = measure();
    }

    out.set(root, centre);
    const spread = (id: string, middle: number, room: number, depth: number): void => {
        const below = children.get(id) ?? [];
        const need = below.reduce((sum, c) => sum + (wedge.get(c) ?? 0), 0);
        if (!need) return;
        const factor = depth === 0 ? room / need : Math.min(SPREAD, room / need);
        let angle = middle - (need * factor) / 2;
        for (const c of below) {
            const own = (wedge.get(c) ?? 0) * factor;
            const at = angle + own / 2;
            const r = radius[depth + 1] ?? RING;
            out.set(c, { x: centre.x + r * Math.cos(at), y: centre.y + r * Math.sin(at) });
            spread(c, at, own, depth + 1);
            angle += own;
        }
    };
    spread(root, -Math.PI / 2, 2 * Math.PI, 0);
    for (const [hub, list] of devices) {
        const at = out.get(hub);
        if (at) fan(list, at, centre, hub === root, out);
    }
    return out;
}

/** End devices of one router: in rows on its outer side, around the coordinator in a circle. */
function fan(list: readonly string[], hub: Point, centre: Point, round: boolean, out: Map<string, Point>): void {
    const outward = Math.atan2(hub.y - centre.y, hub.x - centre.x);
    const perRow = round ? 14 : 7;
    list.forEach((id, i) => {
        const row = Math.floor(i / perRow);
        const inRow = Math.min(perRow, list.length - row * perRow);
        const r = DEVICE_RADIUS + row * 24;
        const step = round ? (2 * Math.PI) / inRow : Math.min(0.5, Math.PI / inRow);
        const angle = outward + ((i % perRow) - (inRow - 1) / 2) * step;
        out.set(id, { x: hub.x + r * Math.cos(angle), y: hub.y + r * Math.sin(angle) });
    });
}

/** Router links that are not part of the tree, with their weight for the order. */
function crossLinks(edges: readonly MapEdge[], parent: ReadonlyMap<string, string>, root: string): Cross[] {
    const known = (id: string): boolean => id === root || parent.has(id);
    return edges
        .filter((e) => known(e.a) && known(e.b) && parent.get(e.a) !== e.b && parent.get(e.b) !== e.a)
        .map((e) => [e.a, e.b, 1 / edgeCost(e)]);
}

/** Order the branches of every router so that those with many links lie side by side. */
function orderBranches(
    root: string,
    parent: ReadonlyMap<string, string>,
    children: Map<string, string[]>,
    cross: readonly Cross[],
): void {
    const way = (id: string): string[] => {
        const out = [id];
        for (let up = parent.get(id); up; up = parent.get(up)) out.push(up);
        return out.reverse();
    };
    // Weight between two branches of the same router, where the ways of both ends part.
    const weight = new Map<string, number>();
    for (const [a, b, w] of cross) {
        const [wa, wb] = [way(a), way(b)];
        let i = 0;
        while (i < wa.length && i < wb.length && wa[i] === wb[i]) i++;
        const [x, y] = [wa[i], wb[i]];
        if (x === undefined || y === undefined) continue; // one lies above the other
        const key = x < y ? `${x}|${y}` : `${y}|${x}`;
        weight.set(key, (weight.get(key) ?? 0) + w);
    }
    const between = (a: string, b: string): number => weight.get(a < b ? `${a}|${b}` : `${b}|${a}`) ?? 0;
    for (const [id, list] of children) children.set(id, chain(list, between, id === root));
}

/** Greedy chain (most strongly linked next), then swaps while they bring links closer. */
function chain(list: readonly string[], between: (a: string, b: string) => number, round: boolean): string[] {
    const n = list.length;
    if (n < 3) return [...list];
    const left = [...list];
    const out = [left.shift() as string];
    while (left.length) {
        const last = out.at(-1) as string;
        let best = 0;
        for (let i = 1; i < left.length; i++)
            if (between(last, left[i] as string) > between(last, left[best] as string)) best = i;
        out.push(...left.splice(best, 1));
    }
    if (n > 40) return out; // large nets: the greedy order is good enough and fast
    const gap = (i: number, j: number): number => {
        const d = Math.abs(i - j);
        return round ? Math.min(d, n - d) : d;
    };
    const cost = (i: number, id: string, skip: number): number =>
        out.reduce((sum, other, j) => (j === i || j === skip ? sum : sum + between(id, other) * gap(i, j)), 0);
    for (let pass = 0, moved = true; moved && pass < 20; pass++) {
        moved = false;
        for (let i = 0; i < n; i++)
            for (let j = i + 1; j < n; j++) {
                const [a, b] = [out[i] as string, out[j] as string];
                if (cost(i, b, j) + cost(j, a, i) < cost(i, a, j) + cost(j, b, i) - 1e-9) {
                    out[i] = b;
                    out[j] = a;
                    moved = true;
                }
            }
    }
    return out;
}
