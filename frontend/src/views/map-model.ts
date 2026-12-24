// Display rules of the network map: search, filters, legend, fitting and labels.
// Pure functions without DOM, unit tested. Diagnostic facts (kinds, LQI levels, weakness,
// paths, positions) come from the core; this only decides what is drawn how.

import type { EdgeKind, MapEdge, MapNode, NetworkMapResult } from "../api/network-map-types.ts";

export interface MapFilters {
    role: "" | "router" | "end_device";
    /** Diagnosis category ("" all). */
    category: string;
    /** Only devices whose path or parent runs over this router. */
    router: string;
    signal: "" | "weak" | "unmeasured";
    area: string;
}

export const NO_FILTERS: MapFilters = { role: "", category: "", router: "", signal: "", area: "" };

export interface Transform {
    k: number;
    x: number;
    y: number;
}

/** Zoom limits of the map. */
export const MIN_ZOOM = 0.08;
export const MAX_ZOOM = 6;
/** From this zoom on end devices are labelled. */
export const LABEL_ZOOM = 1.6;
/** Screen size of a label (font 12 px). */
const CHAR_PX = 6.6;
const LABEL_H = 15;

export function clampZoom(k: number): number {
    return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, k));
}

/** Search over name, manufacturer, model and IEEE. */
export function matches(node: MapNode, query: string): boolean {
    const q = query.trim().toLowerCase();
    if (!q) return false;
    return [node.name, node.manufacturer, node.model, node.ieee].some((v) => v?.toLowerCase().includes(q));
}

/** Nodes that match the search, in a stable order (routers first, then by name). */
export function searchHits(nodes: MapNode[], query: string): MapNode[] {
    const rank = { coordinator: 0, router: 1, end_device: 2, unknown: 3 };
    return nodes
        .filter((n) => matches(n, query))
        .sort((a, b) => rank[a.role] - rank[b.role] || (a.name ?? a.ieee).localeCompare(b.name ?? b.ieee));
}

/** Whether a node passes the filters (filtered-out nodes are dimmed, not removed). */
export function passes(
    node: MapNode,
    filters: MapFilters,
    categories: ReadonlyMap<string, string>,
    edgesOf: ReadonlyMap<string, MapEdge[]>,
): boolean {
    if (filters.role && node.role !== filters.role) return false;
    if (filters.category && categories.get(node.ieee) !== filters.category) return false;
    if (filters.area && node.area !== filters.area) return false;
    if (filters.router) {
        const via = node.ieee === filters.router || node.parent?.value === filters.router;
        if (!via && !node.path?.nodes.includes(filters.router)) return false;
    }
    if (filters.signal) {
        const edges = edgesOf.get(node.ieee) ?? [];
        if (filters.signal === "weak" && !edges.some((e) => e.weak)) return false;
        if (filters.signal === "unmeasured" && !edges.some((e) => !e.measured)) return false;
    }
    return true;
}

export function edgesByNode(edges: MapEdge[]): Map<string, MapEdge[]> {
    const out = new Map<string, MapEdge[]>();
    for (const e of edges) {
        for (const id of [e.a, e.b]) {
            const list = out.get(id);
            if (list) list.push(e);
            else out.set(id, [e]);
        }
    }
    return out;
}

/** Legend rows: only kinds that are drawn, counted from the drawn edges. */
export function legend(edges: MapEdge[]): Array<{ kind: EdgeKind; count: number }> {
    const counts = new Map<EdgeKind, number>();
    for (const e of edges) counts.set(e.kind, (counts.get(e.kind) ?? 0) + 1);
    const order: EdgeKind[] = ["observed", "possible", "historical", "unknown"];
    return order.filter((k) => (counts.get(k) ?? 0) > 0).map((kind) => ({ kind, count: counts.get(kind) ?? 0 }));
}

/** Extra legend rows for line styles that are drawn (weak, not measured). */
export function styleCounts(edges: MapEdge[]): { weak: number; unmeasured: number } {
    let weak = 0;
    let unmeasured = 0;
    for (const e of edges) {
        if (e.weak) weak += 1;
        if (!e.measured && e.kind === "possible") unmeasured += 1;
    }
    return { weak, unmeasured };
}

/** Ids of the connections of a node's known path to the coordinator. */
export function pathEdgeIds(node: MapNode | undefined): Set<string> {
    const out = new Set<string>();
    const path = node?.path;
    if (!path) return out;
    for (let i = 0; i + 1 < path.nodes.length; i++) {
        const a = path.nodes[i] as string;
        const b = path.nodes[i + 1] as string;
        if (path.gap && path.gap.after === a && path.gap.before === b) continue;
        out.add(a < b ? `${a}|${b}` : `${b}|${a}`);
    }
    return out;
}

/** Transform that shows every node in a ``width`` x ``height`` box ("Einpassen"). */
export function fitTransform(
    nodes: Array<{ x: number; y: number }>,
    width: number,
    height: number,
    pad = 40,
    /** Extra room left and right, so the names of outer nodes are not cut off. */
    padX = pad,
): Transform {
    if (nodes.length === 0 || width <= 0 || height <= 0) return { k: 1, x: width / 2, y: height / 2 };
    let minX = Number.POSITIVE_INFINITY;
    let minY = Number.POSITIVE_INFINITY;
    let maxX = Number.NEGATIVE_INFINITY;
    let maxY = Number.NEGATIVE_INFINITY;
    for (const n of nodes) {
        minX = Math.min(minX, n.x);
        minY = Math.min(minY, n.y);
        maxX = Math.max(maxX, n.x);
        maxY = Math.max(maxY, n.y);
    }
    const w = Math.max(1, maxX - minX);
    const h = Math.max(1, maxY - minY);
    const k = clampZoom(Math.min((width - 2 * padX) / w, (height - 2 * pad) / h, 2));
    return { k, x: width / 2 - ((minX + maxX) / 2) * k, y: height / 2 - ((minY + maxY) / 2) * k };
}

/** Transform centred on one point (mobile: around the selection or the coordinator). */
export function centreOn(point: { x: number; y: number }, width: number, height: number, k = 1.2): Transform {
    return { k, x: width / 2 - point.x * k, y: height / 2 - point.y * k };
}

/** Zoom by ``factor`` around the screen point ``(sx, sy)``. */
export function zoomAt(t: Transform, factor: number, sx: number, sy: number): Transform {
    const k = clampZoom(t.k * factor);
    const f = k / t.k;
    return { k, x: sx - (sx - t.x) * f, y: sy - (sy - t.y) * f };
}

/**
 * Labels that are shown, without overlaps on screen: coordinator and routers
 * always compete for a label, end devices only when selected, found or zoomed in.
 * Higher priority first: selection, search hits, coordinator, routers, end devices.
 */
export function visibleLabels(
    nodes: MapNode[],
    t: Transform,
    selected: string | null,
    hits: ReadonlySet<string>,
): Set<string> {
    const priority = (n: MapNode): number => {
        if (n.ieee === selected) return 0;
        if (hits.has(n.ieee)) return 1;
        if (n.role === "coordinator") return 2;
        if (n.role === "router") return 3;
        return 4;
    };
    const candidates = nodes
        .filter((n) => n.role !== "end_device" || n.ieee === selected || hits.has(n.ieee) || t.k >= LABEL_ZOOM)
        .sort((a, b) => priority(a) - priority(b) || a.ieee.localeCompare(b.ieee));
    const placed: Array<[number, number, number, number]> = [];
    const cell = 64;
    const grid = new Map<string, number[]>();
    const out = new Set<string>();
    for (const n of candidates) {
        const text = labelText(n);
        const w = text.length * CHAR_PX;
        const sx = n.x * t.k + t.x - w / 2;
        const sy = n.y * t.k + t.y + 12;
        const box: [number, number, number, number] = [sx, sy, sx + w, sy + LABEL_H];
        const keys: string[] = [];
        for (let gx = Math.floor(box[0] / cell); gx <= Math.floor(box[2] / cell); gx++)
            for (let gy = Math.floor(box[1] / cell); gy <= Math.floor(box[3] / cell); gy++) keys.push(`${gx},${gy}`);
        const overlaps = keys.some((key) =>
            (grid.get(key) ?? []).some((i) => {
                const o = placed[i] as [number, number, number, number];
                return box[0] < o[2] && box[2] > o[0] && box[1] < o[3] && box[3] > o[1];
            }),
        );
        // Selection and search hits are always labelled; others give way.
        if (overlaps && priority(n) > 1) continue;
        placed.push(box);
        for (const key of keys) {
            const list = grid.get(key);
            if (list) list.push(placed.length - 1);
            else grid.set(key, [placed.length - 1]);
        }
        out.add(n.ieee);
    }
    return out;
}

/** Label of a node (full name; shortened only with an ellipsis at 28 characters). */
export function labelText(node: MapNode): string {
    const name = node.name ?? node.ieee;
    return name.length > 28 ? `${name.slice(0, 27)}…` : name;
}

/** Remaining lock time of the next manual scan in ms (0 when free). */
export function lockRemaining(result: NetworkMapResult | null | undefined, now: number): number {
    const at = result?.next_scan_at;
    return at ? Math.max(0, at - now) : 0;
}

/** Areas present in the map (HA registry). */
export function areasOf(nodes: MapNode[]): string[] {
    return [...new Set(nodes.map((n) => n.area).filter((a): a is string => !!a))].sort((a, b) => a.localeCompare(b));
}
