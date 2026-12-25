// Network map of the fake server: network_map/get, scan, layout in the layout of
// the core (docs/API.md "Network map"). Positions are invented on rings like the core's
// layout; the view only draws them. ?map=slow delays network_map/get by 1.5 s;
// ?map=empty: no tables yet; ?mapnodes=<n> builds a network of n devices (load test).
// ?map=real: a network shaped like the user's (network-map-real.ts); the test
// sets ``extra`` to add devices. Rest states of the force layout are kept like the core
// (network_map/layout/settle, node field ``settled``).
// ?map=z2m: no query channel of the collector (``channel.streamed: false``): the scan is
// Zigbee2MQTT's own map ("nicht gestreamt", everything at the end), an offline router
// without position sits in the offline zone and one path has a gap.
// A scan runs on timers and pushes network_map_changed like the core. A test may set
// ``hold``: the scan then runs until the test ends it with ``end`` (optionally without
// the closing push, like a push lost on the way).

import type { MapEdge, MapNode, MapScan, NetworkMapResult } from "../../src/api/network-map-types.ts";
import type { ApiEvent, DeviceEntry, TaskInfo } from "../../src/api/types.ts";
import { ApiCallError } from "../../src/api/types.ts";
import { COORDINATOR, HOME, ieee as ieeeOf } from "./fixtures.ts";
import { realMap } from "./network-map-real.ts";
import type { FakeTasks } from "./tasks-fake.ts";

export const MAP_COMMANDS = new Set([
    "network_map/get",
    "network_map/scan",
    "network_map/layout/move",
    "network_map/layout/settle",
    "network_map/layout/reset",
    "network_map/unsupported/reset",
]);
export const MAP_IMPACTS: Record<string, string> = {
    "network_map/scan": "active",
    "network_map/layout/move": "none",
    "network_map/layout/settle": "none",
    "network_map/layout/reset": "none",
    "network_map/unsupported/reset": "none",
};
const LOCK_MS = 600_000;
/** Offline router of ?map=z2m (a router of the fixtures). */
export const OFFLINE_ROUTER = ieeeOf(6);

export class FakeNetworkMap {
    /** Changeable from a test (``azdTest.server.map.mode = "slow"``). */
    mode: string;
    readonly sent: Array<{ command: string; params: Record<string, unknown> }> = [];
    private readonly count: number;
    private moved = new Map<string, [number, number]>();
    /** Kept rest states of the force layout (``settled``). */
    private rested = new Map<string, [number, number]>();
    /** ?map=real: devices added by a test (a new device appears). */
    extra = 0;
    private scan: MapScan | null = null;
    /** The scan does not end by itself; the test ends it with ``end``. */
    hold = false;
    /** Task list of the fake server: a scan is a running task there, like in the core. */
    tasks: FakeTasks | null = null;
    private nextScanAt: number | null = null;
    private timer: ReturnType<typeof setTimeout> | null = null;
    /** Answers of network_map/get so far (the view must not send anything when opened). */
    gets = 0;

    private readonly push: (event: ApiEvent) => void;

    constructor(mode: string | null, count: string | null, push: (event: ApiEvent) => void) {
        this.push = push;
        this.mode = mode ?? "";
        this.count = Number(count ?? "0");
    }

    async answer(command: string, params: Record<string, unknown>, devices: DeviceEntry[]): Promise<unknown> {
        if (command === "network_map/get") {
            this.gets += 1;
            if (this.mode === "slow") await new Promise((resolve) => setTimeout(resolve, 1500));
            return this.get(String(params.instance_id ?? HOME), devices, params.neighbors);
        }
        this.sent.push({ command, params });
        if (command === "network_map/scan") return this.start(params);
        if (command === "network_map/layout/move") {
            this.moved.set(String(params.ieee), [Number(params.x), Number(params.y)]);
            this.changed("layout");
            return { ieee: params.ieee, x: params.x, y: params.y, pinned: true };
        }
        if (command === "network_map/layout/settle") {
            let stored = 0;
            for (const p of (params.positions as Array<{ ieee: string; x: number; y: number }>) ?? []) {
                if (this.moved.has(p.ieee)) continue;
                this.rested.set(p.ieee, [p.x, p.y]);
                stored += 1;
            }
            if (stored) this.changed("layout");
            return { stored };
        }
        if (command === "network_map/layout/reset") {
            this.moved.clear();
            this.rested.clear();
            this.changed("layout");
            return { reset: true, kept: 0 };
        }
        return { forgotten: 0 };
    }

    /** Cancel of the scan task (task/cancel of the tasks fake is answered there). */
    cancel(taskId: string): boolean {
        if (!this.scan?.running || this.scan.task_id !== taskId) return false;
        this.finish("cancelled");
        return true;
    }

    private changed(reason: string): void {
        this.push({ api_version: 1, type: "network_map_changed", data: { instance_id: HOME, reason, at: Date.now() } });
    }

    private estimate(routers: number): NetworkMapResult["scan_estimate"] {
        const bound = (routes: boolean) =>
            (this.z2m ? Math.max(120, (routers + 1) * 26) : Math.max(120, Math.ceil(routers / 2) * 45)) *
            (routes ? 2 : 1);
        return { routers, max_s: bound(false), max_routes_s: bound(true) };
    }

    /** No query channel of the collector: Zigbee2MQTT's own map. */
    private get z2m(): boolean {
        return this.mode === "z2m";
    }

    private start(params: Record<string, unknown>): unknown {
        const mode = this.z2m ? "not_streamed" : "streamed";
        if (this.scan?.running)
            return { started: false, reason: "already_running", task: { id: this.scan.task_id }, mode };
        if (this.nextScanAt && this.nextScanAt > Date.now()) throw new ApiCallError("unavailable", "too_soon");
        const total = 4;
        const now = Date.now();
        const taskId =
            this.tasks?.start(
                "network_map",
                { routes: params.routes === true, mode },
                this.z2m ? { done: 0, total, mode } : { done: 0, total },
            ) ?? "map-task-1";
        this.scan = {
            running: true,
            task_id: taskId,
            source: this.z2m ? "z2m_request" : "azd_scan",
            mode,
            routes: params.routes === true,
            started_at: now,
            finished_at: null,
            state: "running",
            done: 0,
            total,
            current: this.z2m
                ? { ieee: null, query: "z2m_networkmap", page: null, attempt: 1, since: now, timeout_ms: 600_000 }
                : { ieee: COORDINATOR, query: "lqi", page: 0, attempt: 1, since: now, timeout_ms: 15_000 },
            last_answer: null,
        };
        this.changed("scan");
        if (this.hold) return { started: true, task: { id: taskId }, mode };
        if (this.z2m) {
            // Not streamed: no progress per router, the whole map comes at the end.
            this.timer = setTimeout(() => {
                const scan = this.scan;
                if (!scan?.running) return;
                scan.done = total;
                scan.last_answer = { ieee: null, at: Date.now() };
                this.finish("succeeded");
            }, 1500);
            return { started: true, task: { id: taskId }, mode };
        }
        const step = this.mode === "fastscan" ? 150 : 700;
        this.timer = setInterval(() => {
            const scan = this.scan;
            if (!scan?.running) return;
            scan.done = (scan.done ?? 0) + 1;
            scan.last_answer = { ieee: scan.current?.ieee ?? null, at: Date.now() };
            // Streamed: the task counts every router too, like the core's progress.
            this.tasks?.progress(scan.task_id ?? "", { done: scan.done, total, mode: "streamed" });
            if ((scan.done ?? 0) >= total) {
                this.finish("succeeded");
                return;
            }
            scan.current = {
                ieee: ieeeOf((scan.done ?? 0) * 3),
                query: "lqi",
                page: 0,
                attempt: 1,
                since: Date.now(),
                timeout_ms: 15_000,
            };
            this.changed("query");
        }, step);
        return { started: true, task: { id: taskId }, mode };
    }

    /** End a held scan; ``push: false`` drops the closing event (lost on the way). */
    end(state: string, push = true): void {
        if (!this.scan?.running) return;
        if (state === "succeeded") {
            this.scan.done = this.scan.total;
            this.scan.last_answer = { ieee: null, at: Date.now() };
        }
        this.finish(state, push);
    }

    private finish(state: string, push = true): void {
        if (this.timer) clearTimeout(this.timer);
        this.timer = null;
        const scan = this.scan;
        if (!scan) return;
        const now = Date.now();
        this.scan = {
            ...scan,
            running: false,
            state,
            finished_at: now,
            current: null,
            routers: scan.total,
            answered: scan.done ?? 0,
            failed: 0,
        };
        this.nextScanAt = now + LOCK_MS;
        if (push) this.changed("scan");
        const reason =
            state === "cancelled"
                ? { code: "user", status: null }
                : state === "failed"
                  ? { code: "timeout", status: null }
                  : null;
        this.tasks?.finish(scan.task_id ?? "", state as TaskInfo["state"], reason, push);
    }

    private get(instanceId: string, fixtures: DeviceEntry[], neighbors: unknown): NetworkMapResult {
        const now = Date.now();
        if (this.mode === "real" && instanceId === HOME) {
            const real = realMap(now, { extraDevices: this.extra });
            return this.result(instanceId, real.nodes, real.edges, now, neighbors);
        }
        const devices: Array<{
            ieee: string;
            name: string | null;
            router: boolean;
            offline: boolean;
            area: string | null;
        }> =
            instanceId !== HOME
                ? []
                : this.count > 0
                  ? Array.from({ length: this.count }, (_, i) => ({
                        ieee: ieeeOf(i),
                        name: `Gerät ${i + 1}`,
                        router: i % 4 === 0,
                        offline: false,
                        area: null,
                    }))
                  : fixtures.map((d) => ({
                        ieee: d.ieee,
                        name: d.name,
                        router: d.type === "Router",
                        // ?map=z2m: one router is offline (offline zone).
                        offline: d.availability === "offline" || (this.z2m && d.ieee === OFFLINE_ROUTER),
                        area: d.area ?? null,
                    }));
        const empty = this.mode === "empty" && !this.scan?.finished_at;
        const routers = devices.filter((d) => d.router);
        const nodes: MapNode[] = [];
        const edges: MapEdge[] = [];
        const base = (ieee: string, patch: Partial<MapNode>): MapNode => ({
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
            last_seen: now - 60_000,
            area: null,
            parent: null,
            unattached: null,
            path: null,
            neighbor_state: empty ? "no_scan" : "reported",
            table: null,
            rtg_unsupported: false,
            faded: this.scan?.running === true,
            ...patch,
        });
        const link = (a: string, b: string, kind: MapEdge["kind"], lqi: number | null, rank: number | null) => {
            const [x, y] = a < b ? [a, b] : [b, a];
            edges.push({
                id: `${x}|${y}`,
                a: x,
                b: y,
                kind,
                sources: [kind === "possible" ? "neighbor_table" : "route_record"],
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
                rank,
                faded: this.scan?.running === true,
            });
        };
        const pos = (ieee: string, x: number, y: number): [number, number] => this.moved.get(ieee) ?? [x, y];
        const [cx, cy] = pos(COORDINATOR, 0, 0);
        nodes.push(
            base(COORDINATOR, {
                role: "coordinator",
                name: "Coordinator",
                x: cx,
                y: cy,
                pinned: this.moved.has(COORDINATOR),
            }),
        );
        if (instanceId !== HOME) return this.result(instanceId, nodes, edges, now, neighbors);
        routers.forEach((r, i) => {
            const ring = 1 + Math.floor(i / 12);
            const angle = (i % 12) * ((2 * Math.PI) / 12) + ring * 0.3;
            const offline = r.offline;
            // Like the core: an offline router without a kept position sits in the
            // offline zone above the map (not stored).
            const inZone = offline && this.z2m && !this.moved.has(r.ieee);
            const [x, y] = inZone
                ? [-400, -520]
                : pos(r.ieee, Math.cos(angle) * (180 + ring * 140), Math.sin(angle) * (180 + ring * 140));
            nodes.push(
                base(r.ieee, {
                    name: r.name,
                    x,
                    y,
                    pinned: this.moved.has(r.ieee),
                    availability: offline ? "offline" : "online",
                    zone: inZone ? "offline" : "map",
                    area: r.area,
                    manufacturer: "SONOFF",
                    model: "ZBMINIR2",
                    table: empty
                        ? null
                        : {
                              // Like the core: a router that stopped answering keeps its
                              // previous table, the last query is marked failed.
                              status: "ok",
                              reason: offline || r.ieee === ieeeOf(3) ? "timeout" : null,
                              last_query:
                                  offline || r.ieee === ieeeOf(3) ? { status: "failed", reason: "timeout" } : null,
                              at: now - 600_000,
                              age_ms: 600_000,
                              source: this.z2m ? "z2m_request" : "azd_scan",
                              neighbors: 3,
                              routes_status: "not_asked",
                              routes_at: null,
                              active_routes: 0,
                          },
                }),
            );
            if (!empty) {
                const prev = i === 0 ? COORDINATOR : (routers[i - 1]?.ieee ?? COORDINATOR);
                link(r.ieee, prev, "possible", i % 5 === 2 ? 35 : i % 7 === 3 ? null : 90 + ((i * 29) % 140), 0);
                if (ring === 1) link(r.ieee, COORDINATOR, "possible", 160, 1);
            }
        });
        const ends = devices.filter((d) => !d.router);
        ends.forEach((d, i) => {
            const parent = routers.length ? routers[i % routers.length] : undefined;
            const anchor = nodes.find((n) => n.ieee === parent?.ieee) ?? nodes[0];
            const angle = (i * 2.4) % (2 * Math.PI);
            const [x, y] = pos(
                d.ieee,
                (anchor?.x ?? 0) + Math.cos(angle) * 58,
                (anchor?.y ?? 0) + Math.sin(angle) * 58,
            );
            const known = !empty && parent !== undefined && i % 6 !== 5;
            nodes.push(
                base(d.ieee, {
                    name: d.name,
                    role: "end_device",
                    x,
                    y,
                    pinned: this.moved.has(d.ieee),
                    area: d.area,
                    manufacturer: "LUMI",
                    model: "WSDCGQ11LM",
                    availability: d.offline ? "offline" : "online",
                    neighbor_state: empty ? "no_scan" : known ? "reported" : "not_reported",
                    parent: known
                        ? {
                              value: parent.ieee,
                              // The third end device: a later frame contradicts its route record.
                              reliability: i === 2 ? "possibly_stale" : "confirmed",
                              source: "neighbor_table",
                              observed_at: now - 600_000,
                          }
                        : { value: null, reliability: "unknown", source: null, observed_at: null },
                    unattached: known ? null : "no_parent",
                    path: known
                        ? {
                              kind: "route_record",
                              nodes: [d.ieee, parent.ieee, COORDINATOR],
                              observed_at: now - 120_000,
                              // ?map=z2m: the first end device's hops between its parent
                              // and the coordinator are unknown (gap of 2 hops).
                              gap: this.z2m && i === 0 ? { after: parent.ieee, before: COORDINATOR, hops: 2 } : null,
                              estimated: false,
                              reliability: "confirmed",
                          }
                        : null,
                }),
            );
            if (known) {
                link(d.ieee, parent.ieee, i % 3 === 0 ? "observed" : "possible", i % 8 === 1 ? 42 : 120, null);
                if (i % 9 === 4 && routers.length > 1) {
                    const other = routers[(i + 1) % routers.length];
                    if (other) link(d.ieee, other.ieee, "historical", null, null);
                }
            }
        });
        return this.result(instanceId, nodes, edges, now, neighbors);
    }

    private result(
        instanceId: string,
        nodes: MapNode[],
        edges: MapEdge[],
        now: number,
        neighbors: unknown,
    ): NetworkMapResult {
        // Like the core: a dragged node is pinned, a kept rest state is "settled".
        for (const n of nodes) {
            const moved = this.moved.get(n.ieee);
            const rested = this.rested.get(n.ieee);
            if (moved) [n.x, n.y, n.pinned, n.settled] = [moved[0], moved[1], true, true];
            else if (rested && n.zone === "map") [n.x, n.y, n.settled] = [rested[0], rested[1], true];
        }
        const counts = { observed: 0, possible: 0, historical: 0, unknown: 0 };
        for (const e of edges) counts[e.kind] += 1;
        const tables = nodes.filter((n) => n.table).length;
        return {
            instance_id: instanceId,
            generated_at: now,
            coordinator: COORDINATOR,
            layout_version: 1,
            nodes,
            edges,
            edge_counts: counts,
            top_neighbors: neighbors === "all" ? null : Number(neighbors ?? 3),
            scan:
                this.scan ??
                (this.mode === "empty"
                    ? null
                    : {
                          running: false,
                          task_id: "old",
                          source: this.z2m ? "z2m_request" : "azd_scan",
                          mode: this.z2m ? "not_streamed" : "streamed",
                          routes: false,
                          started_at: now - 700_000,
                          finished_at: now - 600_000,
                          state: "succeeded",
                          routers: tables,
                          answered: tables,
                          failed: 0,
                      }),
            next_scan_at: this.nextScanAt && this.nextScanAt > now ? this.nextScanAt : null,
            min_interval_s: LOCK_MS / 1000,
            channel: this.z2m ? { streamed: false, reason: "no_query_channel" } : { streamed: true, reason: null },
            // Like the core: Z2M pattern with Z-Stack, (n + 1) x 26 s; streamed max(120, ceil(n/2) x 45) s.
            scan_estimate: this.estimate(nodes.filter((n) => n.role !== "end_device").length),
            tables: {
                count: tables,
                newest_at: tables ? now - 600_000 : null,
                oldest_at: tables ? now - 600_000 : null,
            },
            audit: {},
            rtg_unsupported: 0,
            last_seen_unit: "ms",
        };
    }
}
