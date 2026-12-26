// Texts and small helpers of the routing views: the path of a device, its
// history and the router usage. Every value comes from routing/device and
// routing/routers of the core; these helpers only name it.

import type {
    ChainEntry,
    DeviceRouting,
    LqiLevel,
    PathSegment,
    PerformanceResult,
    Reliability,
    RouteNode,
    RoutersResult,
} from "../api/routing-types.ts";
import type { Translator } from "../i18n.ts";
import { deviceName } from "./device-format.ts";

/** Tone of a fixed LQI level: only "weak" gets the warning colour. */
export function lqiTone(level: LqiLevel | null | undefined): "warn" | "ok" | "unknown" {
    if (!level) return "unknown";
    return level === "weak" ? "warn" : "ok";
}

/** Filled bars (of four) of a LQI level; the level stays readable as text too. */
export function lqiBars(level: LqiLevel | null | undefined): number {
    return level ? { weak: 1, medium: 2, good: 3, strong: 4 }[level] : 0;
}

/** Name of a node of a path; never a raw address while a name is known. */
export function nodeName(i18n: Translator, node: RouteNode | null | undefined): string {
    if (!node) return i18n.t("route.node.unknown");
    if (node.kind === "direct") return i18n.t("perf.direct");
    if (node.kind === "coordinator") return i18n.t("route.node.coordinator");
    if (node.kind === "unresolved") return i18n.t("route.node.unresolved", { address: node.id.replace(/^nwk:/, "") });
    return deviceName(i18n, node.name, node.ieee ?? node.id);
}

/** "A → B → C" of a relay chain; without relays the device was heard directly. */
export function chainText(i18n: Translator, nodes: RouteNode[]): string {
    if (nodes.length === 0) return i18n.t("route.chain.direct");
    return nodes.map((n) => nodeName(i18n, n)).join(" → ");
}

/** Provenance of a section or the parent: measured, presumed, contradictory, unknown. */
export function reliabilityText(i18n: Translator, reliability: Reliability): string {
    return i18n.t(`route.reliability.${reliability}`);
}

export function sourceName(i18n: Translator, source: string | null | undefined): string {
    if (!source) return i18n.t("route.source.none");
    return i18n.textOr(`route.source.${source}`, source);
}

/** Why a value is unknown, from the core's reason code. */
export function unknownReason(i18n: Translator, reason: string | null | undefined): string {
    if (reason && i18n.has(`route.why.${reason}`)) return i18n.t(`route.why.${reason}`);
    return i18n.t("route.why.unknown");
}

/** Line under a section: provenance, source and age ("gemessen · Route Record · vor 3 min"). */
export function segmentOrigin(i18n: Translator, s: PathSegment, now: number): string {
    if (s.unknown) {
        return s.unknown_hops === null
            ? i18n.t("route.unknown_hops_none")
            : i18n.t("route.unknown_hops", { count: i18n.number(s.unknown_hops) });
    }
    const parts = [reliabilityText(i18n, s.reliability)];
    if (s.source) parts.push(sourceName(i18n, s.source));
    if (s.estimated) parts.push(i18n.t("route.estimated_hops"));
    if (s.observed_at !== null) parts.push(i18n.ago(s.observed_at, now));
    return parts.join(" · ");
}

/** Facts of the hop count: value, relays and whether it is measured or estimated. */
export function hopsText(i18n: Translator, data: DeviceRouting): string {
    const h = data.hops;
    if (h.state === "not_supported") return i18n.t("route.hops.not_supported");
    if (h.value === null) return i18n.t("route.hops.no_data");
    const relays = Math.max(0, h.value - 1);
    const value = i18n.t("route.hops.value", { hops: i18n.number(h.value), relays: i18n.number(relays) });
    return `${value} · ${i18n.t(`route.hops.source.${h.source ?? "estimated"}`)}`;
}

/** Hops of the shortest and the longest chain seen ("3–6"), or null without data. */
export function hopRange(data: DeviceRouting): [number, number] | null {
    const values = [...data.history.chains.map((c) => c.hops), ...(data.hops.distribution ?? []).map((d) => d.hops)];
    if (values.length === 0) return null;
    return [Math.min(...values), Math.max(...values)];
}

/** Longest single span of any chain without a change (ms), or null without chains. */
export function longestPhase(chains: ChainEntry[]): number | null {
    const spans = chains.flatMap((c) => c.spans ?? []);
    if (spans.length === 0) return null;
    return Math.max(...spans.map((s) => s.end - s.start));
}

/** Common chains first; chains below 2 % of the time are "rare paths" (fixed). */
export function splitRare(chains: ChainEntry[]): { common: ChainEntry[]; rare: ChainEntry[] } {
    return { common: chains.filter((c) => !c.rare), rare: chains.filter((c) => c.rare) };
}

/** Share as "38 %" (no decimals below 10 % shown as "0,4 %"). */
export function shareText(i18n: Translator, share: number | null | undefined): string {
    if (share === null || share === undefined) return i18n.t("value.missing");
    const pct = share * 100;
    if (pct > 0 && pct < 0.05) return `< ${i18n.withUnit(0.1, "unit.percent")}`;
    const value = pct > 0 && pct < 10 ? Math.round(pct * 10) / 10 : Math.round(pct);
    return i18n.withUnit(value, "unit.percent");
}

/** Position of ``at`` within the period in percent, clamped to 0..100. */
export function position(at: number, start: number, end: number): number {
    if (end <= start) return 0;
    return Math.min(100, Math.max(0, ((at - start) / (end - start)) * 100));
}

/** Evenly spaced axis labels (times) for the history, 3 to 5 depending on the period. */
export function axisTicks(start: number, end: number, count = 4): number[] {
    if (end <= start) return [];
    const step = (end - start) / count;
    return Array.from({ length: count + 1 }, (_, i) => Math.round(start + i * step));
}

/** Routers the overview card shows: most devices first, like its bars; at most ``limit``. */
export function activeRouters(result: RoutersResult, limit = 5): RoutersResult["routers"] {
    if (result.state !== "ok") return [];
    return result.routers
        .filter((r) => (r.observed ?? 0) > 0)
        .sort((a, b) => (b.observed ?? 0) - (a.observed ?? 0) || (b.uses ?? 0) - (a.uses ?? 0))
        .slice(0, limit);
}

/** Usage of a router relative to the devices with path data (bottleneck basis). */
export function usageShare(result: RoutersResult, observed: number | null): number | null {
    if (observed === null || result.devices_with_path_data <= 0) return null;
    return observed / result.devices_with_path_data;
}

/** Ends of the common scale of all bars of the page "Performance". */
const SCALES = [100, 250, 500, 1000, 2500, 5000, 10_000];

/** Value below which the share `q` of the sorted values lies. */
function upTo(sorted: number[], q: number): number {
    return sorted[Math.max(0, Math.ceil(sorted.length * q) - 1)] ?? 0;
}

/**
 * Smallest scale that shows nine of ten medians with room beside them and half of the p95.
 * A few slow ways do not squeeze all others: they end in an arrow, the numbers stand beside.
 */
export function scaleOf(r: Pick<PerformanceResult, "devices" | "hops" | "last_hops">): number {
    const all = [...r.devices.flatMap((d) => d.ways), ...r.hops, ...r.last_hops];
    const sorted = (key: "p50" | "p95") =>
        all
            .map((t) => t[key])
            .filter((v) => v !== null)
            .sort((a, b) => a - b);
    const wanted = Math.max(upTo(sorted("p50"), 0.9) * 1.5, upTo(sorted("p95"), 0.5) * 1.25);
    return SCALES.find((s) => s >= wanted) ?? Math.ceil(wanted);
}
