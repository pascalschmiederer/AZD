// Answers of energy_scan/* (docs/API.md "Energy scan and channel analysis"). The core decides
// availability, values, comparison and recommendation; the views only show them.

export interface EnergyAttention {
    code: "restart_failed" | "waiting_for_access";
    error: string | null;
    manual_steps: string;
    service: { kind: string; target: string | null } | null;
    since: number | null;
}

export interface EnergyInstanceStatus {
    instance_id: string;
    state: "available" | "unavailable" | "unsupported";
    reason: string | null;
    setup: EnergySetupPublic | null;
    coordinator: { type: string | null; channel: number | null; address: string | null; address_source: string };
    running_task: string | null;
    last_interruption_ms: number | null;
    attention: EnergyAttention | null;
    foreign_operation: { operation: string; expires_at: number } | null;
    scans: number;
}

export interface EnergyStatus {
    instances: EnergyInstanceStatus[];
    ways: string[];
    persistent: boolean;
}

export interface EnergySetupPublic {
    service: { kind: string; target: string | null } | null;
    coordinator: string | null;
}

export interface EnergyScanRecord {
    id: string;
    instance_id: string;
    name: string | null;
    at: number;
    local_hour: number;
    channel: number | null;
    coordinator_type: string | null;
    /** Relative energy 0-100 % per channel ("11".."26"); null = not measured. */
    values: Record<string, number | null>;
    sweeps: number;
    offline_ms: number | null;
    z2m_restored: boolean | null;
    quietest: number[];
}

export interface EnergyRecommendation {
    state: "insufficient" | "available";
    scans: number;
    required_scans: number;
    windows: number;
    required_windows: number;
    day_windows: number;
    channels: Array<{ channel: number; max: number; mean: number }>;
    automatic_change: false;
}

export interface EnergyList {
    scans: EnergyScanRecord[];
    max_scans: number;
    over_limit: boolean;
    recommendation: EnergyRecommendation;
    channels: number[];
    wifi_overlap: Array<{ wifi: number; channels: number[] }>;
}

export interface EnergyCompare {
    a: string;
    b: string;
    unit: string;
    rows: Array<{ channel: number; a: number; b: number; diff: number }>;
}

export interface EnergySettings {
    settings: Record<string, number | boolean>;
    instances: Record<string, EnergySetupPublic>;
    limits: Record<string, { min: number; max: number }>;
    ways: string[];
    candidates: Record<string, Array<{ target: string; name: string | null; state: string | null }>>;
}
