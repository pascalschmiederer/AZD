// Force layout of the network map: connections pull like springs, nodes push each
// other away, end devices gather around their parent. Routers follow the tree of their
// main paths (map-tree.ts); the many other links between them hardly pull.
// Pure computation without DOM, deterministic (no chance: the same input gives the same
// rest state), unit tested. Repulsion uses a Barnes-Hut quadtree and collisions a grid,
// so 1,500 nodes settle within the time limit.

import type { MapEdge, MapNode, NodeRole } from "../api/network-map-types.ts";
import { routerTree, treePositions } from "./map-tree.ts";

export interface ForceNodeInput {
    id: string;
    role: NodeRole;
    x: number;
    y: number;
    /** Does not move (pinned, kept rest state, offline zone or the dragged node). */
    fixed: boolean;
}

export interface ForceLinkInput {
    a: string;
    b: string;
    /** Length of the spring at rest (map units). */
    distance: number;
    /** Stiffness from 0 to 1 (observed paths pull harder than possible links). */
    strength: number;
    /** A link between routers beside their main path: hardly pulls. */
    side?: boolean;
}

/** Below this "temperature" the simulation is at rest and stops. */
export const ALPHA_MIN = 0.001;
/** Ticks from a free start (alpha 1) to rest; large nets cool faster (time limit). */
export const SETTLE_TICKS = 240;
export const SETTLE_TICKS_LARGE = 130;
/** From this many nodes a net counts as large. */
export const LARGE_NET = 600;
/** Share of the speed kept per tick: low friction lets the net swing ("wabbelig"). */
const VELOCITY_KEEP = 0.62;
/** Barnes-Hut accuracy (theta²): larger is faster and coarser. */
const THETA2 = 0.81;
const DISTANCE_MIN2 = 1;
/** Repulsion ends at this distance, so far groups and loose nodes are not pushed away. */
const DISTANCE_MAX2 = 700 * 700;
/** Repulsion per role: routers keep room for their group and their label. */
const CHARGE: Record<NodeRole, number> = { coordinator: -700, router: -600, end_device: 0, unknown: 0 };
/** Repulsion between all nodes (spreads end devices around their router); short reach. */
const LEAF_CHARGE = -30;
const LEAF_DISTANCE = 150;
/** Collision radius per role (map units). */
const RADIUS: Record<NodeRole, number> = { coordinator: 16, router: 14, end_device: 9, unknown: 9 };
/** Smallest distance between two routers (room for the group and the label). */
const HUB_GAP = 115;
const COLLIDE_STRENGTH = 0.7;
/** Pull towards the centre; nodes without any connection are pulled harder (to the rim). */
const GRAVITY = 0.04;
const GRAVITY_LOOSE = 0.09;
/** Share of the stiffness of links between routers beside the main paths. */
const SIDE_SHARE = 0.03;
/** Spring lengths: between routers and from an end device to its router. */
export const ROUTER_DISTANCE = 150;
export const DEVICE_DISTANCE = 34;
/** Free start: repulsion starts at this share and is full after so many ticks. */
const UNFOLD_FLOOR = 0.05;
const UNFOLD_TICKS = 90;
/** A simulation whose fastest node moves less than this per tick is at rest. */
const REST_SPEED = 0.02;

interface Quad {
    x0: number;
    y0: number;
    size: number;
    children: Array<Quad | null> | null;
    /** Points of a leaf (more than one only when they coincide). */
    points: number[];
    charge: number;
    cx: number;
    cy: number;
}

export class ForceLayout {
    readonly ids: string[];
    readonly x: Float64Array;
    readonly y: Float64Array;
    readonly vx: Float64Array;
    readonly vy: Float64Array;
    readonly fixed: Uint8Array;
    private readonly index = new Map<string, number>();
    private readonly charge: Float64Array;
    private readonly radius: Float64Array;
    private readonly hub: Uint8Array;
    private readonly gravity: Float64Array;
    private readonly links: Array<{ a: number; b: number; distance: number; strength: number; bias: number }>;
    private readonly cx: number;
    private readonly cy: number;
    private readonly decay: number;
    alpha = 0;
    /** Kept above 0 while a node is dragged, so the net keeps moving. */
    alphaTarget = 0;
    /** Ticks run since the last start (for tests and limits). */
    ticks = 0;
    /** Free start: springs act before repulsion, so a tangled start can unfold. */
    private unfold = false;

    constructor(nodes: ForceNodeInput[], links: ForceLinkInput[], centre?: { x: number; y: number }) {
        // A fixed order makes the result independent of the order of the input.
        const sorted = [...nodes].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
        const n = sorted.length;
        this.decay = 1 - ALPHA_MIN ** (1 / (n > LARGE_NET ? SETTLE_TICKS_LARGE : SETTLE_TICKS));
        this.ids = sorted.map((node) => node.id);
        this.x = new Float64Array(n);
        this.y = new Float64Array(n);
        this.vx = new Float64Array(n);
        this.vy = new Float64Array(n);
        this.fixed = new Uint8Array(n);
        this.charge = new Float64Array(n);
        this.radius = new Float64Array(n);
        this.gravity = new Float64Array(n);
        this.hub = new Uint8Array(n);
        sorted.forEach((node, i) => {
            this.index.set(node.id, i);
            this.x[i] = node.x;
            this.y[i] = node.y;
            this.fixed[i] = node.fixed ? 1 : 0;
            this.charge[i] = CHARGE[node.role] ?? CHARGE.unknown;
            this.radius[i] = RADIUS[node.role] ?? RADIUS.unknown;
            this.hub[i] = isLeaf(node.role) ? 0 : 1;
        });
        const { kept, count, hubCount } = keepLinks(links, this.index, sorted);
        // Like d3: a link to a hub pulls the leaf, not the hub (bias by degree), and the
        // stiffness is shared among the links of a node. Between routers only router links
        // share it, so a router with many end devices still pulls its router neighbours.
        this.links = kept.map(({ a, b, distance, strength, hub }) => {
            const ca = count[a] ?? 1;
            const cb = count[b] ?? 1;
            // A filter can leave only side links, which hubCount leaves out: never divide by 0.
            const share = hub ? Math.sqrt(Math.max(1, Math.min(hubCount[a] ?? 1, hubCount[b] ?? 1))) : 1;
            return { a, b, distance, strength: strength / share, bias: ca / (ca + cb) };
        });
        // An end device follows its router only, so it may stay on the outer side.
        for (let i = 0; i < n; i++) this.gravity[i] = (count[i] ?? 0) === 0 ? GRAVITY_LOOSE : this.hub[i] ? GRAVITY : 0;
        const c = centre ?? meanOf(this.x, this.y);
        this.cx = c.x;
        this.cy = c.y;
    }

    get size(): number {
        return this.ids.length;
    }

    /** Still moving (not at rest or a node is held). */
    get running(): boolean {
        return this.alphaTarget > 0 || this.alpha >= ALPHA_MIN;
    }

    has(id: string): boolean {
        return this.index.has(id);
    }

    position(id: string): { x: number; y: number } | undefined {
        const i = this.index.get(id);
        return i === undefined ? undefined : { x: this.x[i] ?? 0, y: this.y[i] ?? 0 };
    }

    isFixed(id: string): boolean {
        const i = this.index.get(id);
        return i !== undefined && this.fixed[i] === 1;
    }

    setFixed(id: string, fixed: boolean): void {
        const i = this.index.get(id);
        if (i === undefined) return;
        this.fixed[i] = fixed ? 1 : 0;
        this.vx[i] = 0;
        this.vy[i] = 0;
    }

    /** Put a node somewhere (dragging); its speed is dropped. */
    place(id: string, x: number, y: number): void {
        const i = this.index.get(id);
        if (i === undefined) return;
        this.x[i] = x;
        this.y[i] = y;
        this.vx[i] = 0;
        this.vy[i] = 0;
    }

    /** Heat up: from ``alpha`` on the net moves again until it is at rest. */
    start(alpha = 1): void {
        this.alpha = Math.max(this.alpha, alpha);
        this.ticks = 0;
        this.unfold = alpha >= 0.9;
    }

    /** Go on where ``prev`` was (same temperature and phase), e.g. after new data. */
    continueFrom(prev: ForceLayout): void {
        this.alpha = prev.alpha;
        this.ticks = prev.ticks;
        this.unfold = prev.unfold;
    }

    /** Stop at once (the positions stay where they are). */
    stop(): void {
        this.alpha = 0;
        this.alphaTarget = 0;
        this.vx.fill(0);
        this.vy.fill(0);
    }

    /** Run up to ``max`` ticks or until at rest; returns the ticks run. */
    settle(max = SETTLE_TICKS * 4): number {
        let run = 0;
        while (this.running && run < max) {
            this.tick();
            run += 1;
        }
        return run;
    }

    /** One step of the simulation. */
    tick(): void {
        if (!this.running) return;
        this.alpha += (this.alphaTarget - this.alpha) * this.decay;
        this.ticks += 1;
        const alpha = this.alpha;
        // While unfolding, repulsion and collisions grow from weak to full strength.
        const ramp = this.unfold ? Math.min(1, UNFOLD_FLOOR + this.ticks / UNFOLD_TICKS) : 1;
        this.applyLinks(alpha);
        this.applyCharge(alpha * ramp);
        this.applyGravity(alpha);
        if (ramp >= 1) this.applyCollisions();
        let fastest = 0;
        const n = this.size;
        for (let i = 0; i < n; i++) {
            if (this.fixed[i]) {
                this.vx[i] = 0;
                this.vy[i] = 0;
                continue;
            }
            const vx = (this.vx[i] ?? 0) * VELOCITY_KEEP;
            const vy = (this.vy[i] ?? 0) * VELOCITY_KEEP;
            this.vx[i] = vx;
            this.vy[i] = vy;
            this.x[i] = (this.x[i] ?? 0) + vx;
            this.y[i] = (this.y[i] ?? 0) + vy;
            fastest = Math.max(fastest, Math.abs(vx), Math.abs(vy));
        }
        // Early rest: nothing moves any more although the temperature is not yet down.
        if (this.alphaTarget === 0 && (this.alpha < ALPHA_MIN || (this.alpha < 0.05 && fastest < REST_SPEED)))
            this.stop();
    }

    private applyLinks(alpha: number): void {
        const { x, y, vx, vy } = this;
        for (const link of this.links) {
            const { a, b } = link;
            let dx = (x[b] ?? 0) + (vx[b] ?? 0) - (x[a] ?? 0) - (vx[a] ?? 0);
            let dy = (y[b] ?? 0) + (vy[b] ?? 0) - (y[a] ?? 0) - (vy[a] ?? 0);
            if (dx === 0 && dy === 0) {
                dx = jiggle(a, b);
                dy = jiggle(b, a);
            }
            const length = Math.sqrt(dx * dx + dy * dy);
            const f = ((length - link.distance) / length) * alpha * link.strength;
            dx *= f;
            dy *= f;
            const toB = this.fixed[a] ? 1 : this.fixed[b] ? 0 : link.bias;
            vx[b] = (vx[b] ?? 0) - dx * toB;
            vy[b] = (vy[b] ?? 0) - dy * toB;
            vx[a] = (vx[a] ?? 0) + dx * (1 - toB);
            vy[a] = (vy[a] ?? 0) + dy * (1 - toB);
        }
    }

    private applyGravity(alpha: number): void {
        const n = this.size;
        for (let i = 0; i < n; i++) {
            if (this.fixed[i]) continue;
            const g = (this.gravity[i] ?? 0) * alpha;
            this.vx[i] = (this.vx[i] ?? 0) + (this.cx - (this.x[i] ?? 0)) * g;
            this.vy[i] = (this.vy[i] ?? 0) + (this.cy - (this.y[i] ?? 0)) * g;
        }
    }

    /**
     * Repulsion in two layers: routers push routers apart (room for their groups), and
     * every node pushes every node a little (devices spread around their router). A
     * router does not push end devices hard, so they stay bundled at their parent.
     */
    private applyCharge(alpha: number): void {
        const n = this.size;
        const hubs: number[] = [];
        for (let i = 0; i < n; i++) if (this.hub[i]) hubs.push(i);
        const hubTree = this.buildTree(hubs, this.charge);
        for (const i of hubs) {
            if (this.fixed[i]) continue;
            const [fx, fy] = this.pushOn(i, hubTree, this.charge, DISTANCE_MAX2);
            this.vx[i] = (this.vx[i] ?? 0) + fx * alpha;
            this.vy[i] = (this.vy[i] ?? 0) + fy * alpha;
        }
        this.applyNearCharge(alpha);
    }

    /** The short-reach repulsion between all nodes, pairwise over a grid of cells. */
    private applyNearCharge(alpha: number): void {
        const max2 = LEAF_DISTANCE * LEAF_DISTANCE;
        const c = LEAF_CHARGE * alpha;
        const cell = LEAF_DISTANCE;
        const grid = gridOf(this.x, this.y, cell);
        // The pair loop is written out in both callers: a shared loop with a callback per
        // pair made settling a large net about a third slower.
        for (let i = 0; i < this.size; i++) {
            const gx = Math.floor((this.x[i] ?? 0) / cell);
            const gy = Math.floor((this.y[i] ?? 0) / cell);
            for (let ox = -1; ox <= 1; ox++) {
                for (let oy = -1; oy <= 1; oy++) {
                    const list = grid.get(cellKey(gx + ox, gy + oy));
                    if (!list) continue;
                    for (const j of list) if (j > i) this.nearChargePair(i, j, c, max2);
                }
            }
        }
    }

    private nearChargePair(i: number, j: number, c: number, max2: number): void {
        if (this.fixed[i] && this.fixed[j]) return;
        const xi = this.x[i] ?? 0;
        const yi = this.y[i] ?? 0;
        let dx = (this.x[j] ?? 0) - xi;
        let dy = (this.y[j] ?? 0) - yi;
        if (dx === 0 && dy === 0) {
            dx = jiggle(i, j);
            dy = jiggle(j, i);
        }
        let l = dx * dx + dy * dy;
        if (l >= max2) return;
        if (l < DISTANCE_MIN2) l = Math.sqrt(DISTANCE_MIN2 * l);
        const fx = (dx * c) / l;
        const fy = (dy * c) / l;
        if (!this.fixed[i]) {
            this.vx[i] = (this.vx[i] ?? 0) + fx;
            this.vy[i] = (this.vy[i] ?? 0) + fy;
        }
        if (!this.fixed[j]) {
            this.vx[j] = (this.vx[j] ?? 0) - fx;
            this.vy[j] = (this.vy[j] ?? 0) - fy;
        }
    }

    /** Barnes-Hut sum of the repulsion of ``root`` on node ``i``. */
    private pushOn(i: number, root: Quad | null, charges: Float64Array, max2: number): [number, number] {
        if (!root) return [0, 0];
        const xi = this.x[i] ?? 0;
        const yi = this.y[i] ?? 0;
        let fx = 0;
        let fy = 0;
        const stack: Quad[] = [root];
        while (stack.length) {
            const quad = stack.pop() as Quad;
            if (quad.charge === 0) continue;
            // The whole cell is out of reach: skip it without looking inside.
            const bx = Math.max(quad.x0 - xi, 0, xi - quad.x0 - quad.size);
            const by = Math.max(quad.y0 - yi, 0, yi - quad.y0 - quad.size);
            if (bx * bx + by * by >= max2) continue;
            let dx = quad.cx - xi;
            let dy = quad.cy - yi;
            let l = dx * dx + dy * dy;
            if (quad.children) {
                if ((quad.size * quad.size) / THETA2 < l) {
                    // Far enough: the whole cell acts as one body.
                    if (l < max2) {
                        if (l < DISTANCE_MIN2) l = Math.sqrt(DISTANCE_MIN2 * l);
                        fx += (dx * quad.charge) / l;
                        fy += (dy * quad.charge) / l;
                    }
                    continue;
                }
                for (const child of quad.children) if (child) stack.push(child);
                continue;
            }
            for (const j of quad.points) {
                if (j === i) continue;
                dx = (this.x[j] ?? 0) - xi;
                dy = (this.y[j] ?? 0) - yi;
                if (dx === 0 && dy === 0) {
                    dx = jiggle(i, j);
                    dy = jiggle(j, i);
                }
                l = dx * dx + dy * dy;
                if (l >= max2) continue;
                if (l < DISTANCE_MIN2) l = Math.sqrt(DISTANCE_MIN2 * l);
                const c = charges[j] ?? 0;
                fx += (dx * c) / l;
                fy += (dy * c) / l;
            }
        }
        return [fx, fy];
    }

    private buildTree(members: readonly number[], charges: Float64Array): Quad | null {
        if (members.length === 0) return null;
        let minX = Number.POSITIVE_INFINITY;
        let minY = Number.POSITIVE_INFINITY;
        let maxX = Number.NEGATIVE_INFINITY;
        let maxY = Number.NEGATIVE_INFINITY;
        for (const i of members) {
            const xi = this.x[i] ?? 0;
            const yi = this.y[i] ?? 0;
            if (xi < minX) minX = xi;
            if (yi < minY) minY = yi;
            if (xi > maxX) maxX = xi;
            if (yi > maxY) maxY = yi;
        }
        const size = Math.max(maxX - minX, maxY - minY, 1) * 1.0001;
        const root = quad(minX, minY, size);
        for (const i of members) this.insert(root, i, 0);
        this.accumulate(root, charges);
        return root;
    }

    private insert(node: Quad, i: number, depth: number): void {
        let q = node;
        let d = depth;
        for (;;) {
            if (!q.children) {
                if (q.points.length === 0 || d >= 32) {
                    q.points.push(i);
                    return;
                }
                const first = q.points[0] as number;
                if (this.x[first] === this.x[i] && this.y[first] === this.y[i]) {
                    q.points.push(i); // coincident points share a leaf
                    return;
                }
                // Split: the points of the leaf move one level down.
                const moved = q.points;
                q.points = [];
                q.children = [null, null, null, null];
                for (const j of moved) this.insertChild(q, j, d);
            }
            const half = q.size / 2;
            const right = (this.x[i] ?? 0) >= q.x0 + half ? 1 : 0;
            const below = (this.y[i] ?? 0) >= q.y0 + half ? 1 : 0;
            const k = right + 2 * below;
            const children = q.children as Array<Quad | null>;
            let child = children[k] ?? null;
            if (!child) {
                child = quad(q.x0 + right * half, q.y0 + below * half, half);
                children[k] = child;
            }
            q = child;
            d += 1;
        }
    }

    private insertChild(q: Quad, j: number, depth: number): void {
        const half = q.size / 2;
        const right = (this.x[j] ?? 0) >= q.x0 + half ? 1 : 0;
        const below = (this.y[j] ?? 0) >= q.y0 + half ? 1 : 0;
        const k = right + 2 * below;
        const children = q.children as Array<Quad | null>;
        let child = children[k] ?? null;
        if (!child) {
            child = quad(q.x0 + right * half, q.y0 + below * half, half);
            children[k] = child;
        }
        this.insert(child, j, depth + 1);
    }

    private accumulate(q: Quad, charges: Float64Array): void {
        let charge = 0;
        let weight = 0;
        let sx = 0;
        let sy = 0;
        if (q.children) {
            for (const child of q.children) {
                if (!child) continue;
                this.accumulate(child, charges);
                const w = Math.abs(child.charge);
                charge += child.charge;
                weight += w;
                sx += child.cx * w;
                sy += child.cy * w;
            }
        } else {
            for (const j of q.points) {
                const c = charges[j] ?? 0;
                const w = Math.abs(c);
                charge += c;
                weight += w;
                sx += (this.x[j] ?? 0) * w;
                sy += (this.y[j] ?? 0) * w;
            }
        }
        q.charge = charge;
        q.cx = weight ? sx / weight : q.x0 + q.size / 2;
        q.cy = weight ? sy / weight : q.y0 + q.size / 2;
    }

    /** Overlapping nodes push each other apart (grid of cells, predicted positions). */
    private applyCollisions(): void {
        const n = this.size;
        const px = new Float64Array(n);
        const py = new Float64Array(n);
        for (let i = 0; i < n; i++) {
            px[i] = (this.x[i] ?? 0) + (this.vx[i] ?? 0);
            py[i] = (this.y[i] ?? 0) + (this.vy[i] ?? 0);
        }
        const cell = HUB_GAP;
        const grid = gridOf(px, py, cell);
        for (let i = 0; i < n; i++) {
            const gx = Math.floor((px[i] ?? 0) / cell);
            const gy = Math.floor((py[i] ?? 0) / cell);
            for (let ox = -1; ox <= 1; ox++) {
                for (let oy = -1; oy <= 1; oy++) {
                    const list = grid.get(cellKey(gx + ox, gy + oy));
                    if (!list) continue;
                    for (const j of list) if (j > i) this.collidePair(i, j, px, py);
                }
            }
        }
    }

    private collidePair(i: number, j: number, px: Float64Array, py: Float64Array): void {
        if (this.fixed[i] && this.fixed[j]) return;
        const r = this.hub[i] && this.hub[j] ? HUB_GAP : (this.radius[i] ?? 0) + (this.radius[j] ?? 0);
        let dx = (px[i] ?? 0) - (px[j] ?? 0);
        let dy = (py[i] ?? 0) - (py[j] ?? 0);
        let l = dx * dx + dy * dy;
        if (l >= r * r) return;
        if (l === 0) {
            dx = jiggle(i, j);
            dy = jiggle(j, i);
            l = dx * dx + dy * dy;
        }
        const d = Math.sqrt(l);
        const push = ((r - d) / d) * COLLIDE_STRENGTH;
        dx *= push;
        dy *= push;
        const ri = this.radius[i] ?? 1;
        const rj = this.radius[j] ?? 1;
        // Small nodes give way to big ones; a fixed node does not move.
        const toI = this.fixed[i] ? 0 : this.fixed[j] ? 1 : (rj * rj) / (ri * ri + rj * rj);
        this.vx[i] = (this.vx[i] ?? 0) + dx * toI;
        this.vy[i] = (this.vy[i] ?? 0) + dy * toI;
        this.vx[j] = (this.vx[j] ?? 0) - dx * (1 - toI);
        this.vy[j] = (this.vy[j] ?? 0) - dy * (1 - toI);
    }
}

/** Node indices per grid cell (cells of ``cell`` map units, keyed by ``cellKey``). */
function gridOf(xs: Float64Array, ys: Float64Array, cell: number): Map<number, number[]> {
    const grid = new Map<number, number[]>();
    for (let i = 0; i < xs.length; i++) {
        const key = cellKey(Math.floor((xs[i] ?? 0) / cell), Math.floor((ys[i] ?? 0) / cell));
        const list = grid.get(key);
        if (list) list.push(i);
        else grid.set(key, [i]);
    }
    return grid;
}

interface KeptLink {
    a: number;
    b: number;
    distance: number;
    strength: number;
    hub: boolean;
}

/** Links between known, distinct nodes, each pair once, in a fixed order; with the number
 *  of links per node and of links between routers (and the coordinator) only. */
function keepLinks(
    links: ForceLinkInput[],
    index: ReadonlyMap<string, number>,
    sorted: readonly ForceNodeInput[],
): { kept: KeptLink[]; count: Float64Array; hubCount: Float64Array } {
    const count = new Float64Array(sorted.length);
    const hubCount = new Float64Array(sorted.length);
    const seen = new Set<string>();
    const kept: KeptLink[] = [];
    for (const link of links) {
        const a = index.get(link.a);
        const b = index.get(link.b);
        if (a === undefined || b === undefined || a === b) continue;
        const key = a < b ? `${a}|${b}` : `${b}|${a}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const hub = !isLeaf(sorted[a]?.role) && !isLeaf(sorted[b]?.role);
        kept.push({ a, b, distance: link.distance, strength: link.strength, hub });
        count[a] = (count[a] ?? 0) + 1;
        count[b] = (count[b] ?? 0) + 1;
        if (hub && !link.side) {
            hubCount[a] = (hubCount[a] ?? 0) + 1;
            hubCount[b] = (hubCount[b] ?? 0) + 1;
        }
    }
    kept.sort((p, q) => p.a - q.a || p.b - q.b);
    return { kept, count, hubCount };
}

/** Mean position of all nodes (0, 0 without nodes). */
function meanOf(xs: Float64Array, ys: Float64Array): { x: number; y: number } {
    const n = xs.length;
    let sx = 0;
    let sy = 0;
    for (let i = 0; i < n; i++) {
        sx += xs[i] ?? 0;
        sy += ys[i] ?? 0;
    }
    return { x: n ? sx / n : 0, y: n ? sy / n : 0 };
}

function isLeaf(role: NodeRole | undefined): boolean {
    return role === "end_device" || role === "unknown";
}

function quad(x0: number, y0: number, size: number): Quad {
    return { x0, y0, size, children: null, points: [], charge: 0, cx: 0, cy: 0 };
}

function cellKey(gx: number, gy: number): number {
    // Unique for |gx|, |gy| < 2^20 (map units up to ±100,000 with cells of 20 and more).
    return (gx + 1_048_576) * 2_097_152 + (gy + 1_048_576);
}

/** Tiny deterministic offset for coincident points (instead of chance). */
function jiggle(a: number, b: number): number {
    return (((a * 7919 + b * 104_729) % 1000) / 1000 - 0.5) * 1e-6 || 1e-7;
}

/**
 * Springs of the map: drawn connections by kind and the known parent of an end device.
 * Observed paths pull hardest, possible links less (weak or unmeasured ones even less),
 * historical and unknown ones hardly at all. Between routers only the main path of each
 * router pulls, at the length the tree gives it; otherwise a well meshed net ends as one
 * tangle in which every router is held by all its neighbours at once.
 */
export function forceLinks(nodes: readonly MapNode[], edges: readonly MapEdge[]): ForceLinkInput[] {
    const role = new Map(nodes.map((n) => [n.ieee, n.role]));
    const coordinator = nodes.find((n) => n.role === "coordinator")?.ieee;
    const tree = routerTree(nodes, edges);
    const spots = treePositions(nodes, edges);
    const out = new Map<string, ForceLinkInput>();
    const add = (a: string, b: string, strength: number): void => {
        if (a === b || !role.has(a) || !role.has(b) || strength <= 0) return;
        const key = a < b ? `${a}|${b}` : `${b}|${a}`;
        const device = role.get(a) === "end_device" || role.get(b) === "end_device";
        const before = out.get(key);
        if (before && before.strength >= strength) return;
        if (device) {
            out.set(key, { a, b, distance: DEVICE_DISTANCE, strength });
        } else if (tree.get(a) === b || tree.get(b) === a) {
            const [p, q] = [spots.get(a), spots.get(b)];
            const distance = p && q ? Math.hypot(p.x - q.x, p.y - q.y) : ROUTER_DISTANCE;
            out.set(key, { a, b, distance, strength: Math.max(strength, 0.5) });
        } else {
            out.set(key, { a, b, distance: ROUTER_DISTANCE, strength: strength * SIDE_SHARE, side: true });
        }
    };
    for (const e of edges) add(e.a, e.b, edgeStrength(e));
    // The path of a router counts even if no connection is drawn for its first hop.
    for (const [id, up] of tree) add(id, up, 0.5);
    for (const n of nodes) {
        if (n.role !== "end_device") continue;
        const value = n.parent?.value;
        const parent = value === "coordinator" ? coordinator : value;
        if (parent) add(n.ieee, parent, 0.9);
    }
    return [...out.values()];
}

function edgeStrength(e: MapEdge): number {
    if (e.kind === "observed") return 1;
    if (e.kind === "possible") return !e.measured ? 0.4 : e.weak ? 0.5 : 0.7;
    if (e.kind === "historical") return 0.04;
    return 0.02;
}

/** Nodes within ``hops`` links of ``id`` (the part of the net that follows a drag). */
export function neighbourhood(links: readonly ForceLinkInput[], id: string, hops: number): Set<string> {
    const adjacent = new Map<string, string[]>();
    const join = (a: string, b: string): void => {
        const list = adjacent.get(a);
        if (list) list.push(b);
        else adjacent.set(a, [b]);
    };
    for (const l of links) {
        join(l.a, l.b);
        join(l.b, l.a);
    }
    const out = new Set([id]);
    let frontier = [id];
    for (let step = 0; step < hops; step++) {
        const next: string[] = [];
        for (const node of frontier)
            for (const other of adjacent.get(node) ?? [])
                if (!out.has(other)) {
                    out.add(other);
                    next.push(other);
                }
        frontier = next;
    }
    return out;
}
