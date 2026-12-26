// Answer of device/history (docs/API.md "Result device/history"): what happened to one
// device in a period, collected by the core from data it keeps anyway.

import type { RouteNode } from "./routing-types.ts";
import type { DiagnosticEventInfo } from "./types.ts";

interface Entry {
    at: number;
}

export interface EventEntry extends Entry {
    kind: "event";
    event: DiagnosticEventInfo;
}

export interface AvailabilityEntry extends Entry {
    kind: "availability";
    state: "online" | "offline";
    /** False: only found like this after a time nobody watched; the change may be older. */
    exact: boolean;
}

export interface RouteChangedEntry extends Entry {
    kind: "route_changed";
    from: RouteNode[];
    to: RouteNode[];
    hops_from: number;
    hops_to: number;
}

export interface ParentChangedEntry extends Entry {
    kind: "parent_changed";
    parent: RouteNode;
    previous: RouteNode | null;
    sources: string[];
}

/** Newer tables of a router ZHA read by itself (only with ZHA). */
export interface TablesChangedEntry extends Entry {
    kind: "tables_changed";
    added: RouteNode[];
    removed: RouteNode[];
    routes: { destination: RouteNode; from: RouteNode; to: RouteNode }[];
}

export interface JoinedEntry extends Entry {
    kind: "joined";
    parent: RouteNode;
}

export interface TestEntry extends Entry {
    kind: "test";
    task_id: string;
    test: "device_test" | "wake_test" | "network_test" | "e2e_test";
    state: string;
    answered: number | null;
    total: number | null;
    median_ms: number | null;
    /** Rating by the device's profile; null: not rated. */
    passed: boolean | null;
    reason: { code: string; status?: string | null } | null;
    task_reason: { code: string; status?: string | null } | null;
}

export type HistoryEntry =
    | EventEntry
    | AvailabilityEntry
    | RouteChangedEntry
    | ParentChangedEntry
    | TablesChangedEntry
    | JoinedEntry
    | TestEntry;

export interface DeviceHistory {
    instance_id: string;
    ieee: string;
    name: string | null;
    period: string | null;
    start: number;
    end: number;
    generated_at: number;
    entries: HistoryEntry[];
    truncated: boolean;
    joins_complete: boolean;
}
