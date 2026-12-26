// Routing of the fake server: routing/routers and routing/device in the layout of
// the core (docs/API.md "Routing analysis"). Invented values on the fixture devices (every
// third device is a router). Device 4: full route record path with three chains and a
// change; device 7: no route record (last hop only, parent unknown); device 10: parent
// presumed from an estimated hop count; router 6: frequent changes (view jumps to 2 h)
// and the only critical finding. ?routing=unsupported: collector without last hops;
// ?routing=empty: no path data; ?routing=few: answers, but nothing to compare;
// ?routing=failing: every routing command fails.

import type {
    ChainEntry,
    DeviceRouting,
    DirectionLink,
    PathSegment,
    PerformanceResult,
    RouteChange,
    RouteNode,
    RouterDevice,
    RoutersResult,
    RouterUsage,
    SectionLink,
    StripeRun,
} from "../../src/api/routing-types.ts";
import type { DeviceEntry } from "../../src/api/types.ts";
import { ApiCallError } from "../../src/api/types.ts";
import { COORDINATOR, HOME, ieee } from "./fixtures.ts";

export const ROUTING_COMMANDS = new Set(["routing/routers", "routing/device", "routing/performance"]);
const MIN = 60_000;
const HOUR = 60 * MIN;
const SPAN: Record<string, number> = {
    "1h": HOUR,
    "2h": 2 * HOUR,
    "24h": 24 * HOUR,
    "48h": 48 * HOUR,
    "7d": 7 * 24 * HOUR,
    "14d": 14 * 24 * HOUR,
};

export class FakeRouting {
    mode: string;
    readonly asked: Array<{ command: string; params: Record<string, unknown> }> = [];

    constructor(mode: string | null) {
        this.mode = mode ?? "";
    }

    answer(command: string, params: Record<string, unknown>, devices: DeviceEntry[], now: number): unknown {
        this.asked.push({ command, params });
        if (this.mode === "failing") throw new ApiCallError("unavailable", "storage is not ready yet");
        // Other instances: no path data at all (state no_data), like a core without frames.
        const mode = this.mode;
        if (params.instance_id !== HOME) this.mode = "empty";
        const names = new Map(devices.map((d) => [d.ieee, d]));
        const node = (id: string, device = ""): RouteNode => {
            if (id === "coordinator") return { id, ieee: COORDINATOR, name: null, kind: "coordinator" };
            const d = names.get(id);
            const role = d?.type === "Router" ? "router" : d ? "end_device" : null;
            return {
                id,
                ieee: id,
                name: d?.name ?? null,
                kind: id === device ? "device" : role === "router" ? "router" : "relay",
                role,
            };
        };
        try {
            if (command === "routing/routers") return this.routers(params, devices, node, now);
            if (command === "routing/performance") return this.performance(params, devices, node, now);
            const target = String(params.ieee ?? "");
            if (!names.has(target)) throw new ApiCallError("not_found", `unknown device ${target}`);
            return this.device(params, target, names.get(target) as DeviceEntry, node, now);
        } finally {
            this.mode = mode;
        }
    }

    private range(params: Record<string, unknown>, now: number, auto = false): [number, number, string] {
        const label = typeof params.period === "string" ? params.period : auto ? "2h" : "24h";
        return [now - (SPAN[label] ?? 24 * HOUR), now, label];
    }

    /** Four devices with several ways; the numbers follow a recording of a real network. */
    private performance(
        params: Record<string, unknown>,
        devices: DeviceEntry[],
        node: (id: string) => RouteNode,
        now: number,
    ): PerformanceResult {
        const [start, end, period] = this.range(params, now);
        const state = this.mode === "unsupported" ? "not_supported" : this.mode === "empty" ? "no_data" : "ok";
        const full = this.mode === "" && state === "ok";
        const direct: RouteNode = { id: "self", ieee: null, name: null, kind: "direct" };
        const routers = devices.filter((d) => d.type === "Router").map((d) => node(d.ieee));
        const [a, b, c] = routers as [RouteNode, RouteNode, RouteNode];
        const unknown: RouteNode = { id: "nwk:0x7ff1", ieee: null, name: null, kind: "unresolved" };
        const t = (n: number, p50: number | null = null, p95: number | null = null) => ({ n, p50, p95 });
        const others = devices.filter((d) => d.type !== "Router");
        type Row = [RouteNode, number, number?, number?];
        const device = (
            i: number,
            rows: Row[],
            result: "usual_is_fastest" | "about_equal" | "other_is_faster",
            best: RouteNode,
            gain_ms: number,
        ) => {
            const total = rows.reduce((sum, [, n]) => sum + n, 0);
            return {
                ieee: others[i]?.ieee ?? "",
                name: others[i]?.name ?? null,
                ways: rows.map(([last_hop, n, p50, p95]) => ({ last_hop, share: n / total, ...t(n, p50, p95) })),
                comparison: { result, last_hop: best, gain_ms },
            };
        };
        const change = (i: number, minutes: number, from: RouteNode, to: RouteNode, before: number, after: number) => ({
            at: now - minutes * MIN,
            ieee: others[i]?.ieee ?? "",
            name: others[i]?.name ?? null,
            from,
            to,
            before_ms: before,
            after_ms: after,
        });
        const search = (i: number, count: number, minutes: number, unpowered = false) => ({
            ieee: others[i]?.ieee ?? "",
            name: others[i]?.name ?? null,
            count,
            silent: unpowered ? count : 0,
            regularly_unpowered: unpowered,
            last: now - minutes * MIN,
        });
        return {
            instance_id: String(params.instance_id),
            period: period as PerformanceResult["period"],
            start,
            end,
            generated_at: now,
            complete: period !== "48h" && period !== "14d",
            gaps:
                period === "48h" || period === "14d"
                    ? [{ reason: "retention", from: start, to: start + 9 * HOUR }]
                    : [],
            basis: end - start > 48 * HOUR ? "hourly" : "raw",
            state,
            reason: null,
            settings: { min_answers: 10 },
            response_time: state === "no_data" ? t(0) : t(653, 55.8, 179.7),
            answers: {
                total: state === "no_data" ? 0 : 653,
                with_last_hop: state === "ok" ? 652 : 0,
                devices: state === "no_data" ? 0 : 29,
            },
            devices: full
                ? [
                      device(
                          0,
                          [
                              [a, 94, 120.9, 13129.5],
                              [b, 22, 90.1, 233.9],
                              [unknown, 4],
                          ],
                          "other_is_faster",
                          b,
                          30.8,
                      ),
                      device(
                          1,
                          [
                              [direct, 66, 39.3, 52.5],
                              [b, 44, 57, 81.4],
                              [c, 15, 51.2, 70.8],
                          ],
                          "usual_is_fastest",
                          direct,
                          0,
                      ),
                      device(
                          2,
                          [
                              [a, 78, 64.4, 94.1],
                              [b, 48, 60.8, 139.8],
                          ],
                          "about_equal",
                          b,
                          3.6,
                      ),
                      device(
                          3,
                          [
                              [direct, 106, 35.7, 49],
                              [b, 12, 51.1, 61.1],
                              [c, 8],
                          ],
                          "usual_is_fastest",
                          direct,
                          0,
                      ),
                  ]
                : [],
            devices_single_way: full ? 8 : 0,
            devices_too_few: full ? 17 : state === "ok" ? 29 : 0,
            hops:
                state === "ok"
                    ? [
                          { hops: 1, estimated: false, ...t(220, 36.1, 68) },
                          { hops: 2, estimated: true, ...t(247, 60, 138.1) },
                          { hops: 3, estimated: true, ...t(179, 108.5, 1520.9) },
                          { hops: 4, estimated: true, ...t(6) },
                      ]
                    : [],
            last_hops:
                state === "ok"
                    ? [
                          { last_hop: direct, devices: 10, ...t(226, 36.2, 66.3) },
                          { last_hop: a, devices: 20, ...t(201, 61.3, 144) },
                          { last_hop: b, devices: 11, ...t(127, 111.1, 1240) },
                          { last_hop: unknown, devices: 4, ...t(9) },
                      ]
                    : [],
            changes: {
                count: state === "ok" ? 113 : 0,
                devices: state === "ok" ? 17 : 0,
                timed_from: Math.max(start, end - 48 * HOUR),
                timed: full ? 2 : 0,
                items: full ? [change(1, 40, direct, b, 39.4, 57.4), change(0, 230, a, b, 120.9, 90.1)] : [],
            },
            route_searches: full
                ? { count: 19, unpowered: 8, devices: [search(0, 11, 30), search(2, 8, 700, true)] }
                : { count: 0, unpowered: 0, devices: [] },
        };
    }

    private routers(
        params: Record<string, unknown>,
        devices: DeviceEntry[],
        node: (id: string) => RouteNode,
        now: number,
    ): RoutersResult {
        const [start, end, period] = this.range(params, now);
        const routers = devices.filter((d) => d.type === "Router");
        const others = devices.filter((d) => d.ieee !== ieee(1)); // device 1 is offline: no path data
        const state = this.mode === "unsupported" ? "not_supported" : this.mode === "empty" ? "no_data" : "ok";
        const entry = (d: DeviceEntry, share: number, total = 40): RouterDevice => ({
            ieee: d.ieee,
            name: d.name,
            share,
            count: Math.round(share * total),
            total,
            last_used: now - 5 * MIN,
            dependency: share >= 0.5 ? "dependent" : "occasional",
        });
        const link = (lqi: number | null) => ({
            state: lqi === null ? "no_data" : "ok",
            reason: lqi === null ? "no frame" : null,
            lqi_mean: lqi,
            level:
                lqi === null
                    ? null
                    : lqi < 50
                      ? ("weak" as const)
                      : lqi < 100
                        ? ("medium" as const)
                        : lqi < 150
                          ? ("good" as const)
                          : ("strong" as const),
            n: lqi === null ? 0 : 40,
        });
        const rtt = (p50: number | null) => ({
            state: p50 === null ? "no_data" : "ok",
            reason: null,
            p50,
            p95: p50 === null ? null : p50 * 2.4,
            n: p50 === null ? 0 : 30,
        });
        // Router 0 carries most devices (bottleneck), router 3 a few, router 6 depends on 0.
        const main = routers[0] as DeviceEntry;
        const second = routers[1] as DeviceEntry;
        const viaMain = others.filter((d, i) => d !== main && d !== second && i % 4 !== 3).slice(0, 14);
        const viaSecond = others.filter((d) => !viaMain.includes(d) && d !== main && d !== second).slice(0, 4);
        const usage = (
            r: DeviceEntry,
            list: RouterDevice[],
            lqi: number | null,
            ms: number | null,
            bottleneck: boolean,
        ): RouterUsage => ({
            ieee: r.ieee,
            name: r.name,
            role: "router",
            uses: list.filter((x) => x.dependency === "dependent").length,
            observed: list.length,
            occasional: list.filter((x) => x.dependency === "occasional").length,
            messages: list.reduce((n, x) => n + x.count, 0),
            last_used: now - 5 * MIN,
            bottleneck,
            critical_dependents: r === main ? 1 : 0,
            critical_hints: r === main ? 3 : 0,
            link: link(lqi),
            response_time: rtt(ms),
            devices: list,
        });
        const mainList = viaMain.map((d, i) => entry(d, i % 5 === 4 ? 0.3 : 0.8 + (i % 3) * 0.05));
        // One mains device has no other way than the main router (matches critical_dependents: 1).
        mainList[0] = { ...(mainList[0] as RouterDevice), critical: "finding" };
        const secondList = [
            ...viaSecond.map((d) => entry(d, 0.7)),
            ...viaMain.filter((_, i) => i % 5 === 4).map((d) => entry(d, 0.7)),
        ];
        const listed: RouterUsage[] = [usage(main, mainList, 172, 38, true), usage(second, secondList, 44, 120, false)];
        const without = routers.filter((r) => r !== main && r !== second);
        // Two direct devices; the main router stays above the bottleneck limit (more than 60 %).
        const withData = viaMain.length + viaSecond.length + 1;
        const result: RoutersResult = {
            instance_id: HOME,
            period: period as RoutersResult["period"],
            start,
            end,
            complete: true,
            generated_at: now,
            state,
            reason: state === "ok" ? null : "capability hops is not supported by this collector or adapter",
            settings: {
                dependency_min_share_pct: 50,
                dependency_min_messages: 10,
                dependency_max_age_h: 24,
                bottleneck_pct: 60,
            },
            routers: listed.map((r) => ({
                ...r,
                regularly_unpowered: this.mode === "unpowered" && r.ieee === second.ieee,
            })),
            without_observed_traffic: without.map((r, i) => ({
                ieee: r.ieee,
                name: r.name,
                note: i === 0 ? "seen_only_in_route_records" : "no_forwarded_traffic_observed",
                link: link(i === 1 ? null : 120 + i),
                response_time: rtt(i === 1 ? null : 30 + i),
            })),
            unresolved: [{ label: "nwk:0x7ff1", count: 3, devices: [entry(others[2] as DeviceEntry, 0.05, 60)] }],
            devices_with_path_data: withData,
            frames: withData * 40,
            direct_frames: 80,
            direct_share: 80 / (withData * 40),
            bottlenecks: [main.ieee],
            critical_dependencies: [
                {
                    ieee: routers[2]?.ieee ?? "",
                    name: routers[2]?.name ?? null,
                    role: "router",
                    level: "finding",
                    router: main.ieee,
                    router_name: main.name,
                },
                ...viaMain.slice(0, 3).map((d) => ({
                    ieee: d.ieee,
                    name: d.name,
                    role: "end_device",
                    level: "hint" as const,
                    router: main.ieee,
                    router_name: main.name,
                })),
            ],
        };
        if (state !== "ok") {
            result.routers = routers.map((r, i) => ({
                ...usage(r, [], 150 - i * 10, 40, false),
                uses: null,
                observed: null,
                occasional: null,
                messages: null,
                last_used: null,
                bottleneck: null,
                critical_dependents: null,
                critical_hints: null,
                devices: null,
            }));
            result.without_observed_traffic = [];
            result.unresolved = [];
            result.bottlenecks = [];
            result.critical_dependencies = [];
            result.devices_with_path_data = 0;
            result.frames = 0;
            result.direct_frames = 0;
            result.direct_share = null;
        }
        void node;
        return result;
    }

    private device(
        params: Record<string, unknown>,
        target: string,
        entry: DeviceEntry,
        node: (id: string, device?: string) => RouteNode,
        now: number,
    ): DeviceRouting {
        const index = Number.parseInt(target.slice(8), 16);
        const frequent = index === 6;
        const [start, end, period] = this.range(params, now, frequent && params.period === undefined);
        const router = entry.type === "Router";
        const n = (id: string) => node(id, target);
        const unsupported = this.mode === "unsupported";
        const empty = this.mode === "empty" || unsupported;
        const level = (lqi: number) => (lqi < 50 ? "weak" : lqi < 100 ? "medium" : lqi < 150 ? "good" : "strong");
        const reported = (lqi: number): DirectionLink => ({
            lqi,
            level: level(lqi),
            source: "neighbor_table",
            observed_at: now - 94 * MIN,
        });
        /** Last section: the coordinator's own view, back from the relay's neighbour table. */
        const heard = (lqi: number, count: number, back?: number): SectionLink => ({
            state: "ok",
            lqi,
            level: level(lqi),
            n: count,
            source: "coordinator",
            forward: { lqi, level: level(lqi), n: count, source: "coordinator" },
            backward: back === undefined ? null : reported(back),
        });
        const table = (there: number, back: number): SectionLink => ({
            state: "ok",
            lqi: Math.min(there, back),
            level: level(Math.min(there, back)),
            source: "neighbor_table",
            observed_at: now - 94 * MIN,
            forward: reported(there),
            backward: reported(back),
        });
        const seg = (a: string, b: string, extra: Partial<PathSegment> = {}): PathSegment => ({
            from: a,
            to: b,
            from_node: n(a),
            to_node: n(b),
            source: "route_record",
            observed_at: now - 26 * MIN,
            age_ms: 26 * MIN,
            reliability: "confirmed",
            claims: [],
            conflicts: [],
            unknown: false,
            unknown_hops: null,
            link: { state: "unknown", reason: "needs_neighbor_or_routing_table" },
            ...extra,
        });
        const chainOf = (
            relays: string[],
            spans: Array<[number, number]>,
            current = false,
            rare = false,
        ): ChainEntry => {
            const duration = spans.reduce((t, [a, b]) => t + (b - a), 0);
            return {
                relays,
                nodes: relays.map(n),
                hops: relays.length + 1,
                first: spans[0]?.[0] ?? start,
                last: spans[spans.length - 1]?.[1] ?? end,
                duration_ms: duration,
                records: spans.length + (current ? 1 : 0),
                periods: spans.length,
                frames: 10,
                frames_matching: 9,
                share: duration / (end - start),
                rare,
                current,
                spans: spans.map(([a, b]) => ({ start: a, end: b })),
                record_times: spans.map(([a]) => a),
            };
        };
        const stripe: StripeRun[] = [];
        for (let t = start; t < end; t += 15 * MIN) {
            const k = Math.floor((t - start) / (15 * MIN));
            stripe.push({
                state: k % 7 === 3 ? "deviates" : k % 2 ? "match" : "no_data",
                start: t,
                end: Math.min(end, t + 15 * MIN),
            });
        }
        const parentRelay = ieee(3);
        const lastRelay = ieee(0);
        let path: DeviceRouting["path"];
        let parent: DeviceRouting["parent"];
        let chains: ChainEntry[] = [];
        let changes: RouteChange[] = [];
        let route: DeviceRouting["route"] = null;
        const longName =
            "Ein ungewöhnlich langer Gerätename, der in schmalen Ansichten gekürzt werden muss und trotzdem lesbar bleibt";
        void longName;
        if (empty) {
            path = {
                kind: "unknown",
                route_superseded: false,
                reverse: "presumed_reverse",
                nodes: [n(target), n("coordinator")],
                segments: [
                    seg(target, "coordinator", {
                        source: null,
                        observed_at: null,
                        age_ms: null,
                        reliability: "unknown",
                        unknown: true,
                    }),
                ],
                last_hop_share: null,
            };
            parent = router
                ? { applicable: false, value: null, reliability: "unknown" }
                : {
                      applicable: true,
                      value: null,
                      reliability: "unknown",
                      certainty: null,
                      hint: { code: "parent_unknown", last_heard: null },
                  };
        } else if (index === 7 || index === 10) {
            // No route record: last hop only; device 10 by an estimated 2-hop count.
            const presumed = index === 10;
            const segments = presumed
                ? [
                      seg(target, lastRelay, {
                          source: "last_hop",
                          reliability: "suspected",
                          estimated: true,
                          observed_at: now - 3 * MIN,
                          age_ms: 3 * MIN,
                      }),
                      seg(lastRelay, "coordinator", {
                          source: "last_hop",
                          observed_at: now - 3 * MIN,
                          age_ms: 3 * MIN,
                      }),
                  ]
                : [
                      seg(target, lastRelay, {
                          source: null,
                          observed_at: null,
                          age_ms: null,
                          reliability: "unknown",
                          unknown: true,
                          unknown_hops: 2,
                          estimated: true,
                      }),
                      seg(lastRelay, "coordinator", {
                          source: "last_hop",
                          observed_at: now - 11 * MIN,
                          age_ms: 11 * MIN,
                          link: heard(132, 12),
                      }),
                  ];
            path = {
                kind: "last_hop",
                route_superseded: false,
                reverse: "presumed_reverse",
                nodes: [n(target), n(lastRelay), n("coordinator")],
                segments,
                last_hop_share: 0.67,
            };
            parent = presumed
                ? {
                      applicable: true,
                      value: lastRelay,
                      node: n(lastRelay),
                      source: "last_hop",
                      observed_at: now - 3 * MIN,
                      age_ms: 3 * MIN,
                      reliability: "suspected",
                      certainty: "suspected",
                      suspected_reason: "last_hop_estimated_two_hops",
                  }
                : {
                      applicable: true,
                      value: null,
                      reliability: "unknown",
                      certainty: null,
                      hint: { code: "parent_unknown", last_heard: now - 10 * MIN },
                  };
        } else if (frequent) {
            // Many changes: chains of a router that flips between equally good paths.
            const others = [ieee(0), ieee(3), ieee(9), ieee(12), ieee(15), ieee(18)];
            const spans = (offset: number): Array<[number, number]> =>
                Array.from(
                    { length: 6 },
                    (_, k) =>
                        [start + (k * 6 + offset) * 3 * MIN, start + (k * 6 + offset) * 3 * MIN + 2 * MIN] as [
                            number,
                            number,
                        ],
                );
            chains = others.map((r, k) =>
                chainOf(
                    k % 2 ? [r, ieee(0)] : [r],
                    k < 4 ? spans(k) : [[start + (40 + k) * MIN, start + (40 + k) * MIN + 30_000]],
                    k === 0,
                    k >= 4,
                ),
            );
            changes = Array.from({ length: 24 }, (_, k) => ({
                at: end - k * 4 * MIN,
                from: [n(others[(k + 1) % 4] as string)],
                to: [n(others[k % 4] as string)],
                hops_from: 2,
                hops_to: 2,
            }));
            path = {
                kind: "route_record",
                route_superseded: false,
                reverse: "presumed_reverse",
                nodes: [n(target), n(ieee(0)), n("coordinator")],
                segments: [seg(target, ieee(0)), seg(ieee(0), "coordinator", { link: heard(125, 30) })],
                last_hop_share: 0.48,
            };
            parent = { applicable: false, value: null, reliability: "unknown" };
            route = {
                relays: [n(ieee(0))],
                hops: 2,
                observed_at: now - MIN,
                first_seen: now - 2 * MIN,
                age_ms: MIN,
                records: 13,
                reliability: "confirmed",
                stale_reason: null,
            };
        } else {
            // Full path: device -> parent (3) -> relay (0) -> coordinator.
            const relays = router ? [lastRelay] : [parentRelay, lastRelay];
            const nodes = [target, ...relays, "coordinator"];
            path = {
                kind: "route_record",
                route_superseded: false,
                reverse: "presumed_reverse",
                nodes: nodes.map(n),
                segments: nodes
                    .slice(0, -1)
                    .map((a, i) =>
                        seg(
                            a,
                            nodes[i + 1] as string,
                            i === nodes.length - 2
                                ? { link: heard(114, 30, 148) }
                                : i === nodes.length - 3 && !router
                                  ? { link: table(127, 85) }
                                  : {},
                        ),
                    ),
                last_hop_share: 0.88,
            };
            parent = router
                ? { applicable: false, value: null, reliability: "unknown" }
                : {
                      applicable: true,
                      value: parentRelay,
                      node: n(parentRelay),
                      source: "route_record",
                      observed_at: now - 26 * MIN,
                      age_ms: 26 * MIN,
                      reliability: "confirmed",
                      certainty: "observed",
                  };
            route = {
                relays: relays.map(n),
                hops: relays.length + 1,
                observed_at: now - 26 * MIN,
                first_seen: now - 84 * MIN,
                age_ms: 26 * MIN,
                records: 3,
                reliability: "confirmed",
                stale_reason: null,
            };
            const mid = start + (end - start) * 0.4;
            chains = [
                chainOf(relays, [[mid + 12 * MIN, end]], true),
                chainOf([parentRelay, ieee(5), ieee(12), lastRelay], [[mid, mid + 9 * MIN]], false, true),
                chainOf([parentRelay, ieee(15)], [[mid + 9 * MIN, mid + 12 * MIN]], false, true),
            ];
            changes = [
                {
                    at: mid + 12 * MIN,
                    from: [n(parentRelay), n(ieee(15))],
                    to: relays.map(n),
                    hops_from: 3,
                    hops_to: relays.length + 1,
                },
                {
                    at: mid + 9 * MIN,
                    from: [n(parentRelay), n(ieee(5)), n(ieee(12)), n(lastRelay)],
                    to: [n(parentRelay), n(ieee(15))],
                    hops_from: 5,
                    hops_to: 3,
                },
            ];
        }
        const lastHops =
            index === 7
                ? [
                      {
                          value: lastRelay,
                          node: n(lastRelay),
                          count: 2,
                          first: start + HOUR,
                          last: now - 3 * MIN,
                          minutes: [start + HOUR, now - 3 * MIN],
                      },
                      {
                          value: ieee(3),
                          node: n(ieee(3)),
                          count: 1,
                          first: now - HOUR,
                          last: now - HOUR,
                          minutes: [now - HOUR],
                      },
                  ]
                : [];
        return {
            instance_id: HOME,
            ieee: target,
            name: entry.name,
            role: router ? "router" : "end_device",
            generated_at: now,
            live: true,
            period: period as DeviceRouting["period"],
            auto_period:
                frequent && params.period === undefined
                    ? { reason: "frequent_route_changes", changes: 24, window_ms: 2 * HOUR, short_view_changes: 20 }
                    : null,
            start,
            end,
            capabilities: {
                hops: unsupported ? "unsupported" : "available",
                route_records: "available",
                join_parent: "available",
            },
            hops: unsupported
                ? {
                      state: "not_supported",
                      reason: "capability hops is not supported",
                      value: null,
                      source: null,
                      estimated: null,
                      observed_at: null,
                  }
                : empty
                  ? {
                        state: "no_data",
                        reason: "no frame with a hop count",
                        value: null,
                        source: null,
                        estimated: null,
                        observed_at: null,
                    }
                  : {
                        state: "ok",
                        reason: null,
                        value: path.segments.reduce((t, s) => t + (s.unknown ? (s.unknown_hops ?? 1) : 1), 0),
                        source: index === 7 || index === 10 ? "estimated" : "route",
                        estimated: index === 7 || index === 10,
                        observed_at: now - 3 * MIN,
                        distribution: [
                            { hops: 3, count: 20, direct: 0, estimated: 20 },
                            { hops: 6, count: 2, direct: 0, estimated: 2 },
                        ],
                    },
            last_hop: {
                state: unsupported ? "not_supported" : empty ? "no_data" : "ok",
                latest: empty
                    ? null
                    : { value: lastRelay, name: node(lastRelay).name, observed_at: now - 3 * MIN, age_ms: 3 * MIN },
                total: empty ? 0 : 30,
                shares: [],
            },
            route,
            parent,
            path,
            history: {
                chains,
                rare_count: chains.filter((c) => c.rare).length,
                covered_ms: end - start,
                unknown_before: chains.length ? Math.round((end - start) * 0.4) : null,
                last_hops: lastHops,
                stripe: empty ? [] : stripe,
                minutes_with_frames: empty ? 0 : 43,
                minutes_deviating: empty ? 0 : 9,
                deviating_pct: empty ? null : 20.9,
                banner: !empty && index === 4,
                changes,
                complete: true,
            },
            route_searches: { count: index === 4 ? 2 : 0 },
        };
    }
}
