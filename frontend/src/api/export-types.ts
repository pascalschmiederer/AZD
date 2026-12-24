// Types of the export and the full recording (docs/API.md and docs/EXPORTFORMAT.md).

/** Sections of an export (``data`` of export/create), in the order of the format. */
export const EXPORT_DATA_KINDS = [
    "network",
    "devices",
    "groups",
    "availability",
    "state",
    "observations",
    "statistics",
    "events",
    "messages",
] as const;
export type ExportDataKind = (typeof EXPORT_DATA_KINDS)[number];

export const EXPORT_PERIODS = ["1h", "24h", "7d", "14d"] as const;
export type ExportPeriod = (typeof EXPORT_PERIODS)[number];

export type RecordingState = "idle" | "recording" | "stopped";
export type RecordingStopReason = "manual" | "duration" | "size";

/** Result of recording/status. */
export interface RecordingStatus {
    state: RecordingState;
    started_at: number | null;
    ends_at: number | null;
    stopped_at: number | null;
    stop_reason: RecordingStopReason | null;
    keep_until: number | null;
    /** null: every device of every instance; otherwise [instance_id, ieee] pairs. */
    devices: Array<[string, string]> | null;
    /** Instances with a complete export. */
    exported: string[];
    max_bytes: number | null;
    /** Estimated space of the protected raw values; null when it could not be read. */
    used_bytes: number | null;
    observations: number | null;
    persistent: boolean;
    load_error: string | null;
    last: {
        outcome: "exported" | "discarded" | "expired";
        started_at: number | null;
        stopped_at: number | null;
        stop_reason: RecordingStopReason | null;
        released_at: number | null;
    } | null;
    limits: { default_duration_h: number; max_duration_h: number; keep_days: number };
}

/** The parts of an export document the preview summarizes; the rest is shown as JSON. */
export interface ExportDocument {
    format: string;
    format_version: number;
    notice?: string;
    time: { mode: "relative" | "absolute"; unit: string; start: number; end: number };
    selection: {
        origin: string;
        data: string[];
        devices: string;
        presence_sensitive: string;
        switching: string;
        statistics_resolution: string | null;
    };
    devices?: Array<{ id: string; time_series: string; presence_sensitive: boolean; switching: boolean }>;
    groups?: unknown[];
    availability?: unknown[];
    state?: unknown[];
    observations?: Array<{ points: unknown[] }>;
    statistics?: { series: unknown[] };
    events?: unknown[];
    messages?: { items: unknown[] };
    omitted?: Record<string, number>;
    truncated?: string[];
    [key: string]: unknown;
}
