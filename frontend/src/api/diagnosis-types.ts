// Answers of the diagnosis engine and the diagnostic profiles, as
// docs/API.md describes them. The core rates every device; the frontend only shows it.

/** `limited`: nothing conspicuous, but the backend cannot measure answers (instead of `ok`). */
export type Category = "critical" | "warning" | "watch" | "insufficient" | "limited" | "ok";
export const CATEGORIES: readonly Category[] = ["critical", "warning", "watch", "insufficient", "limited", "ok"];
/** Categories to choose from: `limited` only where some instance can have it. */
export function categoryChoices(instances: readonly { features?: readonly string[] }[]): Category[] {
    const limited = instances.some((i) => i.features && !i.features.includes("response_times"));
    return CATEGORIES.filter((c) => c !== "limited" || limited);
}

export type Severity = "critical" | "warning" | "watch" | "info";

export interface Reason {
    code: string;
    exclusion: string | null;
    severity: Severity;
    certainty: "observed" | "suspected";
    cause: string;
    values: Record<string, unknown>;
    reference: Record<string, unknown>;
    start: number;
    end: number;
    persistent: boolean | null;
    duration_ms: number | null;
    excluded_by?: string;
}

export interface ProfileRef {
    id: string | null;
    mode: "auto" | "manual" | "none";
    automatic: unknown;
}

export interface DeviceRating {
    ieee: string;
    name: string | null;
    role: string | null;
    category: Category;
    level: "critical" | "warning" | "normal";
    profile: ProfileRef;
    flags: string[];
    notes: string[];
    reasons: Reason[];
    excluded: Reason[];
    suppressed: string[];
    unrated: Array<{ aspect: string; reason: string }>;
    recommendations: Array<{ code: string; basis: Record<string, unknown>; start: number; end: number }>;
    evidence: { n: number; min_samples: number };
    /** Only there (false) when the backend cannot measure answers at all. */
    answers_measurable?: false;
    settling: { since: number; cause: string; remaining_ms: number; samples: number; min_samples: number } | null;
    /** Set while settling after a restart: the rating shown is the one from before it. */
    before_restart?: { restart_at: number; cause: string; start: number; end: number } | null;
    certainty: { observed: string[]; suspected: string[] };
    start: number;
    end: number;
}

/** `limited` is only there for an instance without measurable answers. */
export type Counts = Record<Exclude<Category, "limited">, number> & { limited?: number };

export interface Evaluation {
    instance_id: string;
    ieee: string | null;
    period: string | null;
    requested_start: number;
    requested_end: number;
    start: number;
    end: number;
    complete: boolean;
    gaps: unknown[];
    live: boolean;
    generated_at: number;
    counts: Counts;
    restart: { at: number; cause: string } | null;
    /** Devices shown with their rating from before the restart. */
    before_restart?: number;
    findings: Array<{ ieee: string; at: number; left_after_s: number }>;
    devices: DeviceRating[] | null;
}

// -- profiles ---------------------------------------------------------------------------

export interface FieldInfo {
    kind: "number" | "integer" | "boolean";
    default: number | boolean | null;
    min: number | null;
    max: number | null;
    unit: string | null;
    group: string;
    origin: string;
    origin_note: string;
}

export interface EffectiveValue {
    value: unknown;
    source: string;
    coupled_to?: string;
    inherited?: boolean;
}

export type Settings = Record<string, unknown>;
export type Effective = Record<string, EffectiveValue>;

export interface ProfileInfo {
    id: string;
    builtin: boolean;
    kind: "standard" | "fallback" | "own";
    name: string | null;
    settings: Settings;
    standard_settings: Settings;
    standard_origins: Record<string, string>;
    effective: Effective;
    devices: string[];
}

export interface DiagnosticsConfig {
    instance_id: string;
    fields: Record<string, FieldInfo>;
    warnings: string[];
    global: { settings: Settings; effective: Effective };
    instance: { settings: Settings; effective: Effective };
    profiles: ProfileInfo[];
    devices: Record<string, { profile: string; settings: Settings }>;
}

export interface DeviceProfile {
    ieee: string;
    name: string | null;
    profile: {
        id: string | null;
        mode: "auto" | "manual" | "none";
        automatic: { profile: string; reason: string; evidence: string[] };
    };
    settings: Settings;
    effective: Effective;
}

export interface EffectiveResult {
    instance_id: string;
    devices: DeviceProfile[];
}

export interface Suggestion {
    state: string;
    reason: string | null;
    basis: Record<string, unknown>;
    current: Effective;
    suggested: Record<string, number> | null;
    out_of_range: string[];
    ieee?: string;
    profile_id: string | null;
}

export interface SuggestionsResult {
    instance_id: string;
    start: number;
    end: number;
    devices: Suggestion[];
    profiles?: Suggestion[];
}
