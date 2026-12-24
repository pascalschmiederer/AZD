// A network shaped like the user's real one (finding of 2026-12-23): 29 routers,
// 59 end devices, observed paths and possible links, some weak, four routers without any
// drawn connection and one router far out with its devices. Start positions follow the
// core's ring layout (coordinator in the middle, routers on rings by depth, end devices
// around their parent, loose routers on the outer halo). Pure, used by the fake server
// (?map=real) and the unit tests of the force layout.

import type { MapEdge, MapNode, NodeRole } from "../../src/api/network-map-types.ts";

export const REAL_COORDINATOR = "0x00124b0000000001";
export const REAL_ROUTERS = 29;
export const REAL_DEVICES = 59;
/** Routers without any drawn connection (as in the finding). */
export const REAL_LOOSE = 4;

export const realRouter = (i: number) => `0x00178801${i.toString(16).padStart(8, "0")}`;
export const realDevice = (i: number) => `0x00158d01${i.toString(16).padStart(8, "0")}`;

// Made-up names, no names from a real network.
const ROOMS = [
    "Decke Wohnraum",
    "Steckdose Büro",
    "Lampe Gästezimmer",
    "Repeater Diele",
    "Steckdose Garage",
    "Stehlampe Wohnraum",
    "Licht Treppe",
    "Decke Hobbyraum",
    "Lichtleiste Werkstatt",
    "Spiegel Bad",
];

/** Deterministic angle in [0, 2π) from an id (like the core's hash of the IEEE). */
function angle(id: string): number {
    let h = 2166136261;
    for (const ch of id) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
    return (h / 2 ** 32) * 2 * Math.PI;
}

/** Parent router of router ``i`` (``-1``: the coordinator, ``null``: loose). */
export function routerUplink(i: number): number | null {
    if (i >= REAL_ROUTERS - REAL_LOOSE) return null;
    if (i < 8) return -1;
    return Math.floor((i - 8) / 3);
}

/** Parent of end device ``i`` (router index, ``-1`` coordinator). */
export function deviceParent(i: number): number {
    if (i % 10 === 0) return -1;
    return (i * 7) % (REAL_ROUTERS - REAL_LOOSE);
}

export interface RealMap {
    nodes: MapNode[];
    edges: MapEdge[];
}

export function realMap(now: number, options: { extraDevices?: number } = {}): RealMap {
    const nodes: MapNode[] = [];
    const edges: MapEdge[] = [];
    const node = (ieee: string, role: NodeRole, name: string, x: number, y: number, patch: Partial<MapNode> = {}) =>
        nodes.push({
            ieee,
            name,
            role,
            manufacturer: null,
            model: null,
            x: Math.round(x * 10) / 10,
            y: Math.round(y * 10) / 10,
            pinned: false,
            settled: false,
            zone: "map",
            availability: "online",
            last_seen: now - 60_000,
            area: null,
            parent: null,
            unattached: null,
            path: null,
            neighbor_state: "reported",
            table: null,
            rtg_unsupported: false,
            faded: false,
            ...patch,
        });
    const link = (a: string, b: string, kind: MapEdge["kind"], lqi: number | null) => {
        const [x, y] = a < b ? [a, b] : [b, a];
        if (edges.some((e) => e.a === x && e.b === y)) return;
        edges.push({
            id: `${x}|${y}`,
            a: x,
            b: y,
            kind,
            sources: [kind === "observed" ? "route_record" : "neighbor_table"],
            lqi,
            lqi_by: { [a]: lqi },
            measured: lqi !== null,
            level: lqi === null ? null : lqi < 50 ? "weak" : lqi < 100 ? "medium" : lqi < 150 ? "good" : "strong",
            weak: lqi !== null && lqi < 50,
            weak_below: 50,
            lqi_at: lqi === null ? null : now - 600_000,
            observed_at: now - 120_000,
            age_ms: 120_000,
            lqi_age_ms: lqi === null ? null : 600_000,
            relationship: kind === "possible" ? "sibling" : null,
            reliability: "confirmed",
            estimated: false,
            rank: null,
            faded: false,
        });
    };
    const id = (i: number) => (i < 0 ? REAL_COORDINATOR : realRouter(i));
    node(REAL_COORDINATOR, "coordinator", "Coordinator", 0, 0);
    const depth = (i: number): number => {
        const up = routerUplink(i);
        return up === null ? 99 : up < 0 ? 1 : depth(up) + 1;
    };
    const pos = new Map<string, [number, number]>([[REAL_COORDINATOR, [0, 0]]]);
    for (let i = 0; i < REAL_ROUTERS; i++) {
        const d = depth(i);
        const r = d === 99 ? 180 + 3 * 140 + 120 : 180 + (d - 1) * 140;
        // Like the core: next to the router it hangs on, otherwise a hashed angle.
        const up0 = routerUplink(i);
        const anchor = up0 !== null && up0 >= 0 ? pos.get(realRouter(up0)) : undefined;
        const a = anchor
            ? Math.atan2(anchor[1], anchor[0]) + (angle(realRouter(i)) - Math.PI) * 0.15
            : angle(realRouter(i));
        pos.set(realRouter(i), [r * Math.cos(a), r * Math.sin(a)]);
        const [x, y] = pos.get(realRouter(i)) as [number, number];
        node(realRouter(i), "router", `${ROOMS[i % ROOMS.length]} ${Math.floor(i / ROOMS.length) + 1}`, x, y);
        const up = routerUplink(i);
        if (up !== null) {
            link(
                realRouter(i),
                id(up),
                i % 3 === 0 ? "observed" : "possible",
                i % 9 === 4 ? 38 : 80 + ((i * 37) % 150),
            );
            // Some cross links between routers (meshed groups).
            if (i % 4 === 1 && i + 5 < REAL_ROUTERS - REAL_LOOSE)
                link(realRouter(i), realRouter(i + 5), "possible", i % 8 === 1 ? 44 : 120);
        }
    }
    const devices = REAL_DEVICES + (options.extraDevices ?? 0);
    for (let i = 0; i < devices; i++) {
        const parent = id(deviceParent(i));
        const [px, py] = pos.get(parent) as [number, number];
        const a = angle(realDevice(i));
        node(
            realDevice(i),
            "end_device",
            `Sensor ${i + 1} ${ROOMS[(i * 3) % ROOMS.length]}`,
            px + 58 * Math.cos(a),
            py + 58 * Math.sin(a),
            {
                parent: { value: parent, reliability: "confirmed", source: "route_record", observed_at: now - 60_000 },
                path: {
                    kind: "route_record",
                    nodes: [realDevice(i), parent, REAL_COORDINATOR],
                    observed_at: now - 60_000,
                    gap: null,
                    estimated: false,
                    reliability: "confirmed",
                },
            },
        );
        link(realDevice(i), parent, i % 5 === 3 ? "possible" : "observed", i % 11 === 6 ? 30 : 140);
        // A few historical links to an earlier parent pull hardly at all.
        if (i % 9 === 4)
            link(realDevice(i), id((deviceParent(i) + 3) % (REAL_ROUTERS - REAL_LOOSE)), "historical", null);
    }
    return { nodes, edges };
}
