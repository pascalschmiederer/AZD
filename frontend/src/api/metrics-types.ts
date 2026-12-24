// Answers of stats/summary and stats/series (docs/API.md). The core
// computes every value; the frontend only shows them.

export const METRIC_PERIODS = ["1h", "24h", "7d", "14d"] as const;
export type MetricPeriod = (typeof METRIC_PERIODS)[number];

export type MetricState = "ok" | "insufficient_data" | "no_data" | "not_supported" | "not_countable" | "unavailable";

/** Fields every metric carries; the rest depends on the metric (catalog). */
export interface Metric {
    state: MetricState;
    reason: string | null;
    unit: string | null;
    provenance: string[];
    start: number | null;
    end: number | null;
    complete: boolean | null;
    incomplete_reason: string | null;
    [field: string]: unknown;
}

/** An open disturbance of ``stable_since`` (``open``): device ratings or an infrastructure incident. */
export type OpenDisturbance =
    | {
          type: "device_rating";
          since: number;
          counts: { warning: number; critical: number };
          devices: { warning: string[]; critical: string[] };
      }
    | { type: "infrastructure"; kind: string; since: number };

export interface SummaryResult {
    instance_id: string;
    ieee: string | null;
    period: MetricPeriod | null;
    requested_start: number;
    requested_end: number;
    start: number;
    end: number;
    complete: boolean;
    settings: { min_samples: number };
    network: Record<string, Metric>;
    devices: Array<{ ieee: string; metrics: Record<string, Metric> }> | null;
}

export type PointState = "ok" | "insufficient_data" | "no_data" | "outage" | "not_recorded";

export interface SeriesPoint {
    start: number;
    end: number;
    state: PointState;
    reason: string | null;
    n: number;
    p50: number | null;
    p95: number | null;
    max: number | null;
    attempts: number;
    unanswered: number;
}

export interface SeriesResult {
    instance_id: string;
    ieee: string | null;
    period: MetricPeriod | null;
    start: number;
    end: number;
    requested_start: number;
    requested_end: number;
    resolution: string;
    point_ms: number;
    complete: boolean;
    unit: string;
    provenance: string[];
    min_samples: number;
    devices: number;
    state: MetricState;
    reason: string | null;
    points: SeriesPoint[];
}
