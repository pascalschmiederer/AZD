// Answers of firmware/history and firmware/compare (docs/API.md "Firmware comparison").

/** Firmware of the coordinator as Zigbee2MQTT reports it in bridge/info. */
export interface FirmwareVersion {
    type: string | null;
    revision: string | null;
    release: string | null;
}

export interface FirmwareChange {
    at: number;
    from: FirmwareVersion;
    to: FirmwareVersion;
    event_id: string;
}

export interface FirmwareHistory {
    instance_id: string;
    current: FirmwareVersion | null;
    since: number | null;
    /** Newest first. */
    changes: FirmwareChange[];
}

export type CompareSideState = "ok" | "insufficient_data" | "no_data" | "not_available";
export type CompareVerdict = "better" | "worse" | "unchanged" | "insufficient_data" | "not_available";
export type CompareUnit = "ms" | "%" | "per_request" | "per_day";

export interface CompareSide {
    state: CompareSideState;
    reason: string | null;
    /** Only with state "ok". */
    value: number | null;
    n: number | null;
    count: number | null;
}

export interface CompareFigure {
    key: string;
    unit: CompareUnit;
    better: "lower";
    before: CompareSide;
    after: CompareSide;
    diff: number | null;
    diff_pct: number | null;
    verdict: CompareVerdict;
}

export interface ComparePeriod {
    from: number;
    to: number;
    /** End, at most now. */
    until: number;
    coverage_pct: number;
    recorded_ms: number;
    complete: boolean;
    gaps: number;
}

export interface FirmwareCompare {
    instance_id: string;
    span_ms: number;
    at: number;
    change: FirmwareChange | null;
    before: ComparePeriod;
    after: ComparePeriod;
    limits: {
        min_coverage_pct: number;
        min_requests: number;
        min_sent: number;
        min_events: number;
        threshold_pct: number;
    };
    figures: CompareFigure[];
    counts: Record<CompareVerdict, number>;
}
