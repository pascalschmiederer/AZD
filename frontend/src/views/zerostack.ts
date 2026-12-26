// ZeroStack: the setting row of Settings → System (check by click, switch only when
// confirmed) and the coordinator telemetry of one device for the diagnosis panel,
// the router card and "Route zum Coordinator". The values come from the coordinator itself
// and are always labelled "Coordinator (ZeroStack)"; its table is the coordinator's view at
// reading time and never mixed with hops AZD measured.

import { html, nothing, type TemplateResult } from "lit";
import { live } from "lit/directives/live.js";
import type { ZsDevice, ZsDevices, ZsTelemetry } from "../api/infrastructure-types.ts";
import { watchWhileRendering } from "../components/safe-element.ts";
import type { AppContext } from "../context.ts";
import { codeText } from "./coordinator.ts";

/** Telemetry of one device, or null; re-renders the calling view when it changes. */
function deviceTelemetry(ctx: AppContext, instanceId: string, ieee: string): ZsDevice | null {
    const state = watchWhileRendering(ctx.store.query<ZsDevices>("zerostack/devices", { instance_id: instanceId }));
    return state.data?.devices?.[ieee] ?? null;
}

/** Codes of the coordinator's own hints for a device (ZeroStack), empty without telemetry. */
export function zerostackNoteCodes(ctx: AppContext, instanceId: string, ieee: string): string[] {
    return deviceTelemetry(ctx, instanceId, ieee)?.notes ?? [];
}

/** Codes of the coordinator's hints per device of an instance (list rows). */
export function zerostackNotesOf(ctx: AppContext, instanceId: string): Map<string, string[]> {
    const state = watchWhileRendering(ctx.store.query<ZsDevices>("zerostack/devices", { instance_id: instanceId }));
    const out = new Map<string, string[]>();
    for (const [ieee, dev] of Object.entries(state.data?.devices ?? {})) if (dev.notes.length) out.set(ieee, dev.notes);
    return out;
}

/** The coordinator's hints as chips with their source, for the device page. */
export function zerostackNotes(ctx: AppContext, instanceId: string, ieee: string): TemplateResult | typeof nothing {
    const codes = zerostackNoteCodes(ctx, instanceId, ieee);
    if (!codes.length) return nothing;
    return html`<p class="small" data-zs-notes-source><strong>${ctx.i18n.t("zs.source")}</strong></p>
        <div class="chips" data-zs-notes>
            ${codes.map((n) => html`<span class="chip warn">${codeText(ctx, "zs.note", n)}</span>`)}
        </div>`;
}

export interface SafeRssi {
    rssi: number;
    /** When the coordinator's device table was read. */
    at: number;
}

/**
 * RSSI the coordinator measured for the last frame of a device, only when it is safe to
 * show next to an LQI: telemetry on, the table read recently, the device heard since the
 * coordinator started, and the same sender. ``sender`` is the node the frame came from
 * (a relay or the device); without it, only a device the coordinator hears directly.
 * Anything else gives null: then nothing about RSSI is shown at all.
 */
export function safeRssi(ctx: AppContext, instanceId: string, ieee: string, sender?: string | null): SafeRssi | null {
    const state = watchWhileRendering(ctx.store.query<ZsDevices>("zerostack/devices", { instance_id: instanceId }));
    // The core judges the freshness of the table by its own clock (no browser clock).
    if (state.data?.state !== "on" || state.data.topo_fresh !== true) return null;
    const topo = state.data.devices?.[ieee]?.topo;
    if (!topo || topo.age_s === null || typeof topo.rssi !== "number") return null;
    const hop = topo.last_hop === "self" ? ieee : topo.last_hop;
    if (hop === null || hop !== (sender === undefined ? ieee : sender)) return null;
    return { rssi: topo.rssi, at: topo.at };
}

/** " · RSSI −72 dBm" with its source as tooltip; nothing without a safe value. */
export function rssiText(
    ctx: AppContext,
    value: SafeRssi | null,
    now: number = Date.now(),
): TemplateResult | typeof nothing {
    if (!value) return nothing;
    const { i18n } = ctx;
    return html`<span class="rssi" data-rssi title=${i18n.t("rssi.source", { ago: i18n.ago(value.at, now) })}
        >${i18n.t("rssi.value", { value: i18n.withUnit(value.rssi, "unit.dbm") })}</span
    >`;
}

function dbm(ctx: AppContext, value: number | null | undefined): string | null {
    return value === null || value === undefined ? null : ctx.i18n.withUnit(value, "unit.dbm");
}

function lastHopText(ctx: AppContext, value: string | null, names: Map<string, string>): string {
    if (value === "self") return ctx.i18n.t("zs.direct");
    if (value === null) return "–";
    return names.get(value) ?? value;
}

/** Hints of the former project (never a failure): link_retries, weak_signal, dup_repeats. */
function notes(ctx: AppContext, dev: ZsDevice): TemplateResult | typeof nothing {
    if (!dev.notes.length) return nothing;
    return html`<div class="chips" data-zs-notes>
        ${dev.notes.map((n) => html`<span class="chip warn">${codeText(ctx, "zs.note", n)}</span>`)}
    </div>`;
}

/** First hop: commands sent to the device, as the coordinator's extended confirms tell. */
function linkLine(ctx: AppContext, dev: ZsDevice): TemplateResult | typeof nothing {
    const { i18n } = ctx;
    const l = dev.link;
    if (!l) return nothing;
    const signal = l.rssi
        ? i18n.t("zs.ack_signal", {
              mean: dbm(ctx, l.rssi.mean) ?? "–",
              min: dbm(ctx, l.rssi.min) ?? "–",
              n: i18n.number(l.rssi.n),
          })
        : i18n.t("zs.ack_signal_none");
    return html`<li data-zs-link>
        ${i18n.t("zs.first_hop", {
            retried: i18n.number(l.retried),
            sent: i18n.number(l.sent),
            pct: l.retried_pct === null ? "–" : i18n.withUnit(l.retried_pct, "unit.percent"),
            noack: i18n.number(l.noack),
            aps: i18n.number(l.aps),
        })}
        · ${signal}
    </li>`;
}

function topoLine(ctx: AppContext, dev: ZsDevice, names: Map<string, string>): TemplateResult | typeof nothing {
    const { i18n } = ctx;
    const t = dev.topo;
    if (!t) return nothing;
    return html`<li data-zs-topo>
        ${i18n.t("zs.coordinator_view", {
            time: i18n.dateTime(t.at),
            last_hop: lastHopText(ctx, t.last_hop, names),
            hops: t.hops === null ? "–" : i18n.number(t.hops),
            rssi: dbm(ctx, t.rssi) ?? "–",
            lqi: i18n.number(t.lqi),
            age: t.age_s === null ? "–" : i18n.withUnit(t.age_s, "unit.s"),
        })}
    </li>`;
}

function dupLine(ctx: AppContext, dev: ZsDevice): TemplateResult | typeof nothing {
    if (!dev.dup) return nothing;
    return html`<li data-zs-dup>
        ${ctx.i18n.t("zs.duplicates", { aps: ctx.i18n.number(dev.dup.aps), nwk: ctx.i18n.number(dev.dup.nwk) })}
    </li>`;
}

/**
 * The coordinator's telemetry of one device; nothing without telemetry. ``mode`` picks
 * the parts: the diagnosis shows everything, the route only the coordinator's view of
 * the path, the router card the first hop and the coordinator's view.
 */
export function zerostackDevice(
    ctx: AppContext,
    instanceId: string,
    ieee: string,
    mode: "diagnosis" | "route" | "router",
    names: Map<string, string> = new Map(),
): TemplateResult | typeof nothing {
    const dev = deviceTelemetry(ctx, instanceId, ieee);
    if (!dev) return nothing;
    const parts =
        mode === "route"
            ? [topoLine(ctx, dev, names)]
            : mode === "router"
              ? [linkLine(ctx, dev), topoLine(ctx, dev, names)]
              : [linkLine(ctx, dev), topoLine(ctx, dev, names), dupLine(ctx, dev)];
    if (parts.every((p) => p === nothing)) return nothing;
    return html`<div data-zerostack>
        <p class="small"><strong>${ctx.i18n.t("zs.source")}</strong></p>
        <ul class="small">
            ${parts}
        </ul>
        ${mode === "route" ? html`<p class="muted small">${ctx.i18n.t("zs.view_note")}</p>` : notes(ctx, dev)}
    </div>`;
}

export interface ZsRowActions {
    canWrite: boolean;
    busy: boolean;
    /** Error of the last check or switch (the switch shows the original state again). */
    error: string | null;
    check(): void;
    toggle(on: boolean): void;
}

/** Why reading the device table or the duplicate counters failed, in words. */
function readError(ctx: AppContext, code: string): string {
    const status = /^status_(0x[0-9a-f]{2})$/.exec(code);
    if (status) return ctx.i18n.t("sys.zerostack.read_error.status", { status: status[1] ?? "" });
    return codeText(ctx, "sys.zerostack.read_error", code);
}

/**
 * A reading that fails: paused with its next try (a collector that retries), only the
 * last failure while it still runs, or off for the run (a collector before retries).
 */
function readingState(
    ctx: AppContext,
    which: "topo" | "dup",
    off: boolean | null | undefined,
    error: string | null | undefined,
    retryAt: number | null | undefined,
): string[] {
    const { i18n } = ctx;
    const reason = error ? readError(ctx, error) : "–";
    if (off && retryAt) return [i18n.t(`sys.zerostack.${which}_paused`, { reason, time: i18n.dateTime(retryAt) })];
    if (off) return [i18n.t(`sys.zerostack.${which}_off`)];
    if (error) return [i18n.t(`sys.zerostack.${which}_failed`, { reason })];
    return [];
}

/** State text with details (granted bits, nodes, topology, overflow, failing readings). */
function stateDetails(ctx: AppContext, t: ZsTelemetry): string[] {
    const { i18n } = ctx;
    const out: string[] = [];
    if (t.state === "unavailable" && t.reason) out.push(codeText(ctx, "sys.zerostack.reason", t.reason));
    if (t.checked_at) out.push(i18n.t("sys.zerostack.checked", { time: i18n.dateTime(t.checked_at) }));
    if (t.check_error) out.push(i18n.t("sys.zerostack.check_failed"));
    if (t.state === "on") {
        if (t.nodes !== null && t.nodes !== undefined)
            out.push(i18n.t("sys.zerostack.nodes", { n: i18n.number(t.nodes) }));
        if (t.topo_at) out.push(i18n.t("sys.zerostack.topo", { time: i18n.dateTime(t.topo_at) }));
    }
    out.push(...readingState(ctx, "topo", t.topo_off, t.topo_error, t.topo_retry_at));
    out.push(...readingState(ctx, "dup", t.dup_off, t.dup_error, t.dup_retry_at));
    if (t.dup_overflow) out.push(i18n.t("sys.zerostack.overflow", { n: i18n.number(t.dup_overflow) }));
    return out;
}

/** The ZeroStack row of Settings → System. */
export function zerostackRow(
    ctx: AppContext,
    t: ZsTelemetry | undefined,
    name: string,
    actions: ZsRowActions,
): TemplateResult {
    const { i18n } = ctx;
    const telemetry: ZsTelemetry = t ?? { state: "unavailable", reason: null };
    const confirmed = telemetry.detected === "yes";
    const canCheck = telemetry.can_check === true;
    const tone = telemetry.state === "on" ? "ok" : ["error", "refused"].includes(telemetry.state) ? "warn" : "unknown";
    const details = stateDetails(ctx, telemetry);
    let control: TemplateResult | typeof nothing = nothing;
    if (!actions.canWrite) {
        control = html`<span class="muted small">${i18n.t("state.read_only")}</span>`;
    } else if (confirmed) {
        // The switch only for a confirmed ZeroStack; it starts off (opt-in). After "refused"
        // the core has switched the wish off; switching on again waits for a Z2M restart.
        control = html`<label class="switch">
            <input
                type="checkbox"
                data-zs-switch
                .checked=${live(telemetry.wanted === true)}
                ?disabled=${actions.busy}
                @change=${(e: Event) => actions.toggle((e.target as HTMLInputElement).checked)}
            />
            ${i18n.t("sys.zerostack.switch")}
        </label>`;
    } else if (canCheck && !confirmed) {
        control = html`<button class="btn secondary" data-zs-check ?disabled=${actions.busy} @click=${() => actions.check()}>
            ${i18n.t("sys.zerostack.check")}
        </button>`;
    }
    return html`<div class="row" data-zerostack-row>
        <span>
            <strong>${i18n.t("sys.zerostack")}${name}</strong>
            <div class="muted small">${i18n.t(confirmed ? "sys.zerostack.help_on" : "sys.zerostack.help")}</div>
            ${details.length ? html`<div class="small" data-zs-details>${details.join(" · ")}</div>` : nothing}
            ${actions.error ? html`<div class="error-box" role="alert">${actions.error}</div>` : nothing}
        </span>
        <span class="bg-controls">
            <span class="badge" data-zs-state
                ><span class="dot ${tone}"></span>${codeText(ctx, "sys.zerostack.state", telemetry.state)}</span
            >
            ${control}
        </span>
    </div>`;
}
