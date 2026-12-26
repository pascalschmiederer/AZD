// Diagnosis engine and diagnostic profiles of the fake server: answers in the
// layout of the core (docs/API.md "Diagnosis profiles", "Diagnosis engine"). Field list,
// warnings and built-in profiles are copied from the core; the ratings are fixed per
// device and only follow the effective limits where a test needs it (device 3: answers
// in 300 ms, "watch" with the default limits, fine with the thermostat profile).
// &diag=empty: no device has enough values; &diag=slow: evaluations take 600 ms;
// &diag=hold: evaluations wait for `releaseEvaluations()` (ratings after the list);
// &diag=restart: Zigbee2MQTT restarted 5 min ago, the rated devices settle and show
// their rating from before the restart.

import { ApiCallError, type ApiEvent, type DeviceEntry } from "../../src/api/types.ts";
import { HOME } from "./fixtures.ts";

interface FakeField {
    kind: string;
    default: unknown;
    min: number | null;
    max: number | null;
    unit: string | null;
    group: string;
}
export const FIELDS: Record<string, FakeField> = {
    response_ms: { kind: "number", default: 400, min: 0, max: 60000, unit: "ms", group: "response_time" },
    response_p95_ms: { kind: "number", default: 1000, min: 0, max: 60000, unit: "ms", group: "response_time" },
    watch_ms: { kind: "number", default: 200, min: 0, max: 60000, unit: "ms", group: "response_time" },
    watch_p95_ms: { kind: "number", default: 500, min: 0, max: 60000, unit: "ms", group: "response_time" },
    failed_pct: { kind: "number", default: 10, min: 0, max: 100, unit: "%", group: "loss" },
    failing_pct: { kind: "number", default: 50, min: 0, max: 100, unit: "%", group: "loss" },
    lost_pct: { kind: "number", default: 2, min: 0, max: 100, unit: "%", group: "loss" },
    retry_pct: { kind: "number", default: 20, min: 0, max: 100, unit: "%", group: "retries" },
    link_retry_pct: { kind: "number", default: 30, min: 0, max: 100, unit: "%", group: "retries" },
    min_rssi: { kind: "number", default: -85, min: -130, max: 0, unit: "dBm", group: "signal" },
    min_lqi: { kind: "integer", default: 50, min: 0, max: 255, unit: "lqi", group: "signal" },
    max_hops: { kind: "integer", default: 4, min: 1, max: 32, unit: "hops", group: "hops" },
    report_interval_min: { kind: "integer", default: null, min: 1, max: 43200, unit: "min", group: "report_interval" },
    rejoins: { kind: "integer", default: 1, min: 1, max: 1000000, unit: "count", group: "rejoins" },
    route_changes: { kind: "integer", default: 20, min: 0, max: 1000000, unit: "count/h", group: "routing" },
    availability_check: { kind: "boolean", default: true, min: null, max: null, unit: null, group: "availability" },
    regularly_unpowered: {
        kind: "boolean",
        default: false,
        min: null,
        max: null,
        unit: null,
        group: "availability",
    },
    min_availability_pct: { kind: "number", default: null, min: 0, max: 100, unit: "%", group: "availability" },
    min_samples: { kind: "integer", default: 5, min: 1, max: 1000000, unit: "count", group: "samples" },
    background: { kind: "boolean", default: false, min: null, max: null, unit: null, group: "checks" },
};
export const WARNINGS = [
    "slow",
    "watch",
    "failing",
    "unreliable",
    "losing_reports",
    "held_back",
    "slow_route",
    "route_unstable",
    "path_varies",
    "far",
    "behind_weak_relay",
    "link_retries",
    "weak_signal",
    "dup_repeats",
    "rejoins",
    "address_changes",
    "silent",
    "offline",
    "not_answering",
];
export const BUILTIN: Array<{ id: string; kind: string; standard_settings: Record<string, unknown> }> = [
    { id: "router", kind: "standard", standard_settings: {} },
    { id: "light", kind: "standard", standard_settings: {} },
    { id: "switched_light", kind: "standard", standard_settings: { regularly_unpowered: true } },
    { id: "plug", kind: "standard", standard_settings: {} },
    { id: "motion", kind: "standard", standard_settings: { report_interval_min: 1500 } },
    { id: "climate_sensor", kind: "standard", standard_settings: { report_interval_min: 1500 } },
    { id: "door_window", kind: "standard", standard_settings: { report_interval_min: 1500 } },
    { id: "remote", kind: "standard", standard_settings: {} },
    {
        id: "thermostat",
        kind: "standard",
        standard_settings: { report_interval_min: 1500, response_ms: 1500, response_p95_ms: 25000 },
    },
    { id: "fallback_router", kind: "fallback", standard_settings: {} },
    { id: "fallback_mains", kind: "fallback", standard_settings: {} },
    { id: "fallback_battery", kind: "fallback", standard_settings: { report_interval_min: 1500 } },
];

export const DIAGNOSIS_COMMANDS = new Set([
    "diagnostics/evaluate",
    "diagnostics/config",
    "diagnostics/effective",
    "diagnostics/suggestions",
    "diagnostics/global/update",
    "diagnostics/instance/update",
    "diagnostics/profile/save",
    "diagnostics/profile/reset",
    "diagnostics/profile/delete",
    "diagnostics/device/save",
    "diagnostics/device/reset",
    "diagnostics/suggestion/apply",
]);
const SPAN: Record<string, number> = {
    "1h": 3_600_000,
    "24h": 86_400_000,
    "7d": 7 * 86_400_000,
    "14d": 14 * 86_400_000,
};

type Settings = Record<string, unknown>;
interface Effective {
    value: unknown;
    source: string;
    coupled_to?: string;
    inherited?: boolean;
}

export class FakeDiagnosis {
    readonly mode: string;
    global: Settings = {};
    instance: Settings = {};
    profiles: Record<string, { name: string | null; settings: Settings }> = {};
    devices: Record<string, { profile: string; settings: Settings }> = {};
    readonly asked: Array<{ command: string; params: Record<string, unknown> }> = [];
    private counter = 0;
    /** Evaluations waiting in mode "hold". */
    private held: Array<() => void> = [];
    private holding = true;

    private readonly emit: (event: ApiEvent) => void;
    private readonly record: (command: string, params: Record<string, unknown>) => void;

    constructor(
        mode: string | null,
        emit: (event: ApiEvent) => void,
        record: (command: string, params: Record<string, unknown>) => void,
    ) {
        this.mode = mode ?? "";
        this.emit = emit;
        this.record = record;
    }

    private automatic(d: DeviceEntry): { profile: string; reason: string; evidence: string[] } {
        return d.type === "Router"
            ? { profile: "fallback_router", reason: "router_unclassified", evidence: [] }
            : { profile: "climate_sensor", reason: "category_climate", evidence: ["cluster:msTemperatureMeasurement"] };
    }

    private profileOf(d: DeviceEntry): { id: string | null; mode: "auto" | "manual" | "none" } {
        const stored = this.devices[d.ieee]?.profile ?? "auto";
        if (stored === "auto") return { id: this.automatic(d).profile, mode: "auto" };
        if (stored === "none") return { id: null, mode: "none" };
        return { id: stored, mode: "manual" };
    }

    private builtin(id: string) {
        return BUILTIN.find((p) => p.id === id);
    }

    /** Effective values of a chain of layers, most general first. */
    private resolve(layers: Array<[string, Settings]>): Record<string, Effective> {
        const out: Record<string, Effective> = {};
        for (const [key, field] of Object.entries(FIELDS)) {
            let found: Effective = { value: field.default, source: "default" };
            for (const [source, settings] of layers) if (key in settings) found = { value: settings[key], source };
            out[key] = found;
        }
        for (const [watch, response] of [
            ["watch_ms", "response_ms"],
            ["watch_p95_ms", "response_p95_ms"],
        ] as const) {
            const w = out[watch] as Effective;
            const r = out[response] as Effective;
            if (w.source === "default" && r.source !== "default")
                out[watch] = { value: r.value, source: r.source, coupled_to: response };
        }
        let excl: Effective = { value: [], source: "default", inherited: true };
        for (const [source, settings] of layers) {
            if (Array.isArray(settings.excluded_warnings) && settings.excluded_warnings_inherit !== true)
                excl = { value: settings.excluded_warnings, source, inherited: false };
        }
        const own = layers[layers.length - 1]?.[1] ?? {};
        excl.inherited = !(Array.isArray(own.excluded_warnings) && own.excluded_warnings_inherit !== true);
        out.excluded_warnings = excl;
        return out;
    }

    private profileLayers(id: string | null): Array<[string, Settings]> {
        const layers: Array<[string, Settings]> = [
            ["global", this.global],
            ["instance", this.instance],
        ];
        if (!id) return layers;
        const builtin = this.builtin(id);
        if (builtin) layers.push(["standard_profile", builtin.standard_settings]);
        layers.push(["profile", this.profiles[id]?.settings ?? {}]);
        return layers;
    }

    private deviceEffective(d: DeviceEntry): Record<string, Effective> {
        return this.resolve([
            ...this.profileLayers(this.profileOf(d).id),
            ["device", this.devices[d.ieee]?.settings ?? {}],
        ]);
    }

    private profileList(list: DeviceEntry[]) {
        const ids = [...BUILTIN.map((p) => p.id), ...Object.keys(this.profiles).filter((id) => !this.builtin(id))];
        return ids.map((id) => {
            const builtin = this.builtin(id);
            return {
                id,
                builtin: !!builtin,
                kind: builtin ? builtin.kind : "own",
                name: this.profiles[id]?.name ?? null,
                settings: this.profiles[id]?.settings ?? {},
                standard_settings: builtin?.standard_settings ?? {},
                standard_origins: {},
                effective: this.resolve(this.profileLayers(id)),
                devices: list.filter((d) => d.type !== "Coordinator" && this.profileOf(d).id === id).map((d) => d.ieee),
            };
        });
    }

    async answer(command: string, params: Record<string, unknown>, list: DeviceEntry[], now: number): Promise<unknown> {
        this.asked.push({ command, params });
        const own = params.instance_id === HOME;
        const devices = own ? list.filter((d) => d.type !== "Coordinator") : [];
        switch (command) {
            case "diagnostics/evaluate":
                if (this.mode === "slow") await new Promise((resolve) => setTimeout(resolve, 600));
                if (this.mode === "hold" && this.holding) await new Promise<void>((resolve) => this.held.push(resolve));
                return this.evaluate(params, devices, now);
            case "diagnostics/config":
                return {
                    instance_id: params.instance_id,
                    fields: FIELDS,
                    warnings: WARNINGS,
                    global: { settings: this.global, effective: this.resolve([["global", this.global]]) },
                    instance: {
                        settings: this.instance,
                        effective: this.resolve([
                            ["global", this.global],
                            ["instance", this.instance],
                        ]),
                    },
                    profiles: this.profileList(devices),
                    devices: this.devices,
                };
            case "diagnostics/effective":
                return {
                    instance_id: params.instance_id,
                    devices: devices
                        .filter((d) => !params.ieee || d.ieee === params.ieee)
                        .map((d) => ({
                            ieee: d.ieee,
                            name: d.name,
                            profile: { ...this.profileOf(d), automatic: this.automatic(d) },
                            settings: this.devices[d.ieee]?.settings ?? {},
                            effective: this.deviceEffective(d),
                        })),
                };
            case "diagnostics/suggestions":
                return this.suggestions(params, devices, now);
            default:
                return this.write(command, params, devices);
        }
    }

    /** Answers the waiting evaluations of mode "hold" and lets later ones through. */
    releaseEvaluations(): number {
        this.holding = false;
        const waiting = this.held;
        this.held = [];
        for (const resolve of waiting) resolve();
        return waiting.length;
    }

    /** Fixed ratings per device index, worst first like the core. */
    private evaluate(params: Record<string, unknown>, devices: DeviceEntry[], now: number) {
        const period = String(params.period ?? "24h");
        const end = now;
        const start = end - (SPAN[period] ?? SPAN["24h"] ?? 0);
        const reason = (
            code: string,
            severity: string,
            values: Settings,
            reference: Settings,
            extra: Settings = {},
        ) => ({
            code,
            exclusion: code,
            severity,
            certainty: "observed",
            cause: code,
            values,
            reference,
            start,
            end,
            persistent: null,
            duration_ms: null,
            ...extra,
        });
        const rated = devices.map((d, i) => {
            const eff = this.deviceEffective(d);
            const excluded = (eff.excluded_warnings?.value as string[]) ?? [];
            const v = (k: string) => eff[k]?.value as number;
            let reasons: Array<ReturnType<typeof reason>> = [];
            let n = 120;
            if (this.mode === "empty") {
                n = 2;
            } else if (i === 0) {
                reasons = [
                    reason(
                        "failing",
                        "critical",
                        { attempts: 12, failed: 9, failed_pct: 75, retry_pct: 4, error_classes: ["no_route"] },
                        { failing_pct: v("failing_pct"), min_attempts: 4 },
                        { persistent: true, duration_ms: 95 * 60_000 },
                    ),
                ];
            } else if (i === 1) {
                reasons = [
                    reason(
                        "offline",
                        "critical",
                        { state: "offline", since: now - 3 * 3_600_000, last_seen: now - 3 * 3_600_000 },
                        { source: "z2m_availability" },
                        { persistent: true, duration_ms: 3 * 3_600_000 },
                    ),
                ];
            } else if (i === 2) {
                reasons = [
                    reason(
                        "unreliable",
                        "warning",
                        { attempts: 40, failed: 6, failed_pct: 15, retry_pct: 12, by: ["failures"] },
                        { failed_pct: v("failed_pct"), retry_pct: v("retry_pct"), min_attempts: 5 },
                        { persistent: true, duration_ms: 50 * 60_000 },
                    ),
                ];
            } else if (i === 3) {
                // 300 ms answers: "watch" with the default limits, fine under a thermostat profile.
                if (300 >= v("response_ms"))
                    reasons = [
                        reason(
                            "slow",
                            "warning",
                            { p50: 300, p95: 900, n: 60 },
                            { response_ms: v("response_ms"), response_p95_ms: v("response_p95_ms") },
                        ),
                    ];
                else if (300 >= v("watch_ms"))
                    reasons = [
                        reason(
                            "watch",
                            "watch",
                            { p50: 300, p95: 900, n: 60 },
                            { watch_ms: v("watch_ms"), watch_p95_ms: v("watch_p95_ms") },
                        ),
                    ];
            } else if (i >= 4 && i <= 9) {
                reasons = [
                    reason(
                        "weak_signal",
                        "watch",
                        { lqi_mean: 30 + i, rssi_mean: -88, n: 50, transmits_reliably: false },
                        { min_lqi: v("min_lqi"), min_rssi: v("min_rssi") },
                    ),
                ];
            } else if (i === 10 || i === 11) {
                n = 2;
                // Too few values, yet a hint (the case of the real test: "Zu wenig Daten" with
                // "Schwaches Signal" beside it).
                if (i === 10)
                    reasons = [
                        reason(
                            "weak_signal",
                            "info",
                            { lqi_mean: 41, rssi_mean: -89, n: 2, transmits_reliably: false },
                            { min_lqi: v("min_lqi"), min_rssi: v("min_rssi") },
                        ),
                    ];
            }
            const kept = reasons.filter((r) => !excluded.includes(r.exclusion));
            const dropped = reasons
                .filter((r) => excluded.includes(r.exclusion))
                .map((r) => ({ ...r, excluded_by: r.exclusion }));
            const severities = new Set(kept.map((r) => r.severity));
            const category = severities.has("critical")
                ? "critical"
                : severities.has("warning")
                  ? "warning"
                  : severities.has("watch")
                    ? "watch"
                    : n < 5
                      ? "insufficient"
                      : "ok";
            if (category === "insufficient")
                kept.unshift(
                    reason("insufficient_data", "info", { n, min_samples: 5 }, { min_samples: 5 }, { exclusion: null }),
                );
            const restartAt = now - 5 * 60_000;
            const settling =
                this.mode === "restart" && category !== "insufficient"
                    ? { since: restartAt, cause: "z2m_online", remaining_ms: 10 * 60_000, samples: 1, min_samples: 5 }
                    : null;
            if (settling)
                kept.push(
                    reason(
                        "settling",
                        "info",
                        { since: restartAt, remaining_ms: settling.remaining_ms, samples_since: 1, min_samples: 5 },
                        { settle_min: 15, min_samples: 5 },
                        { exclusion: null },
                    ),
                );
            return {
                ieee: d.ieee,
                name: d.name,
                role: d.type === "Router" ? "router" : "end_device",
                category,
                level: category === "critical" ? "critical" : category === "warning" ? "warning" : "normal",
                profile: { ...this.profileOf(d), automatic: this.automatic(d).profile },
                flags: kept.filter((r) => r.severity !== "info").map((r) => r.code),
                notes: [],
                reasons: kept,
                excluded: dropped,
                suppressed: [],
                unrated: i === 7 ? [{ aspect: "signal", reason: "signal_unrated" }] : [],
                recommendations: [],
                evidence: { n, min_samples: 5 },
                settling,
                before_restart: settling ? { restart_at: restartAt, cause: "z2m_online", start, end: restartAt } : null,
                certainty: { observed: kept.map((r) => r.code), suspected: [] },
                start,
                end,
            };
        });
        const order: Record<string, number> = { critical: 0, warning: 1, watch: 2, insufficient: 3, ok: 4 };
        rated.sort((a, b) => (order[a.category] ?? 9) - (order[b.category] ?? 9));
        const counts = { critical: 0, warning: 0, watch: 0, insufficient: 0, ok: 0 } as Record<string, number>;
        for (const r of rated) counts[r.category] = (counts[r.category] ?? 0) + 1;
        const chosen = params.ieee ? rated.filter((r) => r.ieee === params.ieee) : rated;
        if (params.ieee && chosen.length === 0) throw new ApiCallError("not_found", "unknown device");
        return {
            instance_id: params.instance_id,
            ieee: params.ieee ?? null,
            period,
            requested_start: start,
            requested_end: end,
            start,
            end,
            resolution: "5m",
            complete: true,
            gaps: [],
            live: true,
            generated_at: now,
            counts,
            restart: this.mode === "restart" ? { at: now - 5 * 60_000, cause: "z2m_online" } : null,
            before_restart: rated.filter((r) => r.before_restart).length,
            findings: [],
            settings: {},
            devices: params.include_devices === false ? null : chosen,
        };
    }

    private suggestions(params: Record<string, unknown>, devices: DeviceEntry[], now: number) {
        const item = (d: DeviceEntry, i: number) =>
            i === 3
                ? {
                      ieee: d.ieee,
                      profile_id: this.profileOf(d).id,
                      state: "suggested",
                      reason: null,
                      basis: { n: 420, p50: 300, p95: 900, start: now - 14 * 86_400_000, end: now },
                      current: {},
                      suggested: { response_ms: 700, response_p95_ms: 1000 },
                      out_of_range: [],
                  }
                : {
                      ieee: d.ieee,
                      profile_id: this.profileOf(d).id,
                      state: "insufficient_history",
                      reason: "less than 7 days of history",
                      basis: { n: 0 },
                      current: {},
                      suggested: null,
                      out_of_range: [],
                  };
        const all = devices.map(item);
        return {
            instance_id: params.instance_id,
            start: now - 14 * 86_400_000,
            end: now,
            devices: params.ieee ? all.filter((s) => s.ieee === params.ieee) : all,
            profiles: params.ieee ? undefined : [],
        };
    }

    /** Validation like the core: range, whole numbers, watch not above response. */
    private check(settings: Settings, path: string, chain: Array<[string, Settings]>): void {
        const problems: string[] = [];
        for (const [key, value] of Object.entries(settings)) {
            if (key === "excluded_warnings" || key === "excluded_warnings_inherit") continue;
            const field = FIELDS[key];
            if (!field) problems.push(`${path}.${key}: unknown field`);
            else if (field.kind !== "boolean") {
                if (typeof value !== "number") problems.push(`${path}.${key}: not a number`);
                else if (field.kind === "integer" && !Number.isInteger(value))
                    problems.push(`${path}.${key}: must be a whole number`);
                else if ((field.min !== null && value < field.min) || (field.max !== null && value > field.max))
                    problems.push(`${path}.${key}: outside ${field.min}..${field.max}`);
            }
        }
        const eff = this.resolve([...chain, ["x", settings]]);
        if ((eff.watch_ms?.value as number) > (eff.response_ms?.value as number))
            problems.push(`${path}: watch_ms is above response_ms`);
        if (problems.length) throw new ApiCallError("invalid_request", problems.join("; "));
    }

    private changed(): void {
        this.emit({ api_version: 1, type: "diagnostics_changed", data: { instance_id: HOME } });
    }

    private write(command: string, params: Record<string, unknown>, devices: DeviceEntry[]): unknown {
        this.record(command, params);
        const settings = (params.settings ?? {}) as Settings;
        let result: unknown = {};
        switch (command) {
            case "diagnostics/global/update":
                this.check(settings, "diagnostics.global", []);
                this.global = settings;
                break;
            case "diagnostics/instance/update":
                this.check(settings, "diagnostics.instance", [["global", this.global]]);
                this.instance = settings;
                break;
            case "diagnostics/profile/save": {
                const id =
                    (params.profile_id as string | undefined) ?? `p-${(++this.counter).toString(16).padStart(8, "0")}`;
                const before = this.profiles[id] ?? { name: null, settings: {} };
                const next = {
                    name: params.name === undefined ? before.name : String(params.name) || null,
                    settings: params.settings === undefined ? before.settings : settings,
                };
                this.check(next.settings, `diagnostics.profiles.${id}`, this.profileLayers(null));
                this.profiles[id] = next;
                result = this.profileList(devices).find((p) => p.id === id);
                break;
            }
            case "diagnostics/profile/reset":
                delete this.profiles[String(params.profile_id)];
                break;
            case "diagnostics/profile/delete": {
                const id = String(params.profile_id);
                if (this.builtin(id)) throw new ApiCallError("invalid_request", "standard profiles cannot be deleted");
                const users = Object.entries(this.devices)
                    .filter(([, e]) => e.profile === id)
                    .map(([ieee]) => ieee);
                for (const ieee of users) (this.devices[ieee] as { profile: string }).profile = "none";
                delete this.profiles[id];
                result = { profile_id: id, devices: users };
                break;
            }
            case "diagnostics/device/save": {
                const ieee = String(params.ieee);
                const before = this.devices[ieee] ?? { profile: "auto", settings: {} };
                const next = {
                    profile: (params.profile as string | undefined) ?? before.profile,
                    settings: params.settings === undefined ? before.settings : settings,
                };
                const id = next.profile === "auto" ? "climate_sensor" : next.profile === "none" ? null : next.profile;
                this.check(next.settings, `diagnostics.devices.${ieee}`, this.profileLayers(id));
                this.devices[ieee] = next;
                break;
            }
            case "diagnostics/device/reset": {
                const entry = this.devices[String(params.ieee)];
                if (entry) entry.settings = {};
                break;
            }
            case "diagnostics/suggestion/apply": {
                const ieee = String(params.ieee);
                const before = this.devices[ieee] ?? { profile: "auto", settings: {} };
                this.devices[ieee] = {
                    ...before,
                    settings: { ...before.settings, response_ms: 700, response_p95_ms: 1000 },
                };
                result = { applied: { response_ms: 700, response_p95_ms: 1000 } };
                break;
            }
        }
        this.changed();
        return result;
    }
}
