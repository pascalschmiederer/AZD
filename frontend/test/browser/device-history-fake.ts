// Fake of device/history like the core answers it: device 2 has one entry of every kind,
// device 3 none (empty state); other devices a rating change only.

import { ApiCallError, type DeviceEntry } from "../../src/api/types.ts";
import { HOME, ieee } from "./fixtures.ts";

export const HISTORY_COMMANDS = new Set(["device/history"]);

const MIN = 60_000;
const PERIODS: Record<string, number> = {
    "1h": 3600_000,
    "24h": 86_400_000,
    "7d": 7 * 86_400_000,
    "14d": 14 * 86_400_000,
};

function node(list: DeviceEntry[], index: number) {
    const d = list[index];
    return { id: ieee(index), ieee: ieee(index), name: d?.name ?? null, kind: "router", role: "router" };
}

export function deviceHistory(params: Record<string, unknown>, list: DeviceEntry[], now: number): unknown {
    const index = list.findIndex((d) => d.ieee === params.ieee);
    if (params.instance_id !== HOME || index < 0) throw new ApiCallError("not_found", "unknown device");
    const period = String(params.period ?? "24h");
    const start = now - (PERIODS[period] ?? 86_400_000);
    const rating = (at: number, from: string, to: string) => ({
        at,
        kind: "event",
        event: {
            id: `r-${index}-${at}`,
            instance_id: HOME,
            type: "rating_changed",
            at,
            certainty: "observed",
            summary: "rating changed",
            devices: [ieee(index)],
            details: { from_level: from, to_level: to, category: to },
            correlation_id: null,
        },
    });
    let entries: Array<Record<string, unknown>> = [];
    if (index === 2) {
        entries = [
            { at: now - 5 * MIN, kind: "availability", state: "online", exact: true },
            {
                at: now - 20 * MIN,
                kind: "test",
                task_id: "t-hist-1",
                test: "device_test",
                state: "succeeded",
                answered: 3,
                total: 3,
                median_ms: 42,
                passed: true,
                reason: null,
                task_reason: null,
            },
            rating(now - 40 * MIN, "normal", "warning"),
            {
                at: now - 50 * MIN,
                kind: "route_changed",
                from: [node(list, 0)],
                to: [node(list, 3), node(list, 0)],
                hops_from: 2,
                hops_to: 3,
            },
            {
                at: now - 55 * MIN,
                kind: "parent_changed",
                parent: node(list, 3),
                previous: node(list, 0),
                sources: ["route_record"],
            },
            { at: now - 58 * MIN, kind: "joined", parent: node(list, 3) },
            {
                at: now - 3 * 3600_000,
                kind: "test",
                task_id: "t-hist-2",
                test: "network_test",
                state: "succeeded",
                answered: 0,
                total: 3,
                median_ms: null,
                passed: false,
                reason: { code: "no_route", status: "zstack:0xcd" },
                task_reason: null,
            },
        ];
    } else if (index !== 3) {
        entries = [rating(now - 2 * 3600_000, "warning", "normal")];
    }
    entries = entries.filter((e) => (e.at as number) >= start);
    return {
        instance_id: HOME,
        ieee: ieee(index),
        name: list[index]?.name ?? null,
        period,
        start,
        end: now,
        generated_at: now,
        entries,
        truncated: false,
        joins_complete: period === "1h" || period === "24h",
    };
}
