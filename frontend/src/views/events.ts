// "Ereignisse": the persistent event history. Chronological (newest
// first), loaded page by page, filterable by period, type, instance and device. Related
// events share a correlation id and are shown as one group; observed facts and suspected
// causes are marked apart (certainty). Texts are translated from the details.

import { css, html, nothing, type TemplateResult } from "lit";
import type { DeviceEntry, DiagnosticEventInfo, EventPage } from "../api/types.ts";
import { appLink, deviceLink } from "../components/links.ts";
import { Pager } from "../components/pager.ts";
import { SafeElement } from "../components/safe-element.ts";
import { select } from "../components/ui.ts";
import type { AppContext } from "../context.ts";
import type { Translator } from "../i18n.ts";
import { shared } from "../styles.ts";
import { loadingLine } from "./actions.ts";
import { codeText } from "./coordinator.ts";
import { deviceName } from "./device-format.ts";
import { versionText } from "./firmware-format.ts";

/** Event types of the core (EventType); the filter offers exactly these. */
export const EVENT_TYPES = [
    "communication_interrupted",
    "test_failed",
    "mass_outage",
    "infrastructure_problem",
    "capture_disturbed",
    "z2m_restarted",
    "zha_restarted",
    "collector_restarted",
    "coordinator_reset",
    "planned_interruption",
    "recovery_action",
    "stabilized",
    "data_gap",
    "rating_changed",
    "pairing_failed",
    "address_changed",
    "capability_changed",
    "transport_failure",
    "stack_status",
    "recording_stopped",
    "firmware_changed",
];
/** Periods of the filter in hours (0: everything kept). */
export const EVENT_PERIODS = [24, 168, 720, 0];

interface SummaryInput {
    ctx: AppContext;
    i18n: Translator;
    d: Record<string, unknown>;
    e: DiagnosticEventInfo;
}
/** Translated summary of one event type; ``null`` keeps the English summary of the core. */
type SummaryRule = (input: SummaryInput) => string | null;

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

function hex(v: unknown, digits: number): string {
    const n = num(v);
    return n === null ? "?" : `0x${n.toString(16).padStart(digits, "0").toUpperCase()}`;
}

function duration(i18n: Translator, ms: unknown): string {
    const value = typeof ms === "number" && Number.isFinite(ms) ? ms : 0;
    if (value < 120_000) return i18n.withUnit(Math.round(value / 1000), "unit.s");
    return i18n.withUnit(Math.round(value / 60_000), "unit.minutes");
}

function capabilityChanged({ i18n, d }: SummaryInput): string | null {
    const name = String(d.capability ?? "");
    const state = String(d.state ?? "");
    if (!name || !i18n.has(`caps.state.${state}`)) return null;
    // A state that lasted past the start of a run: "unknown" then means the source is
    // there but cannot be read right now, unlike "not supported".
    const key = i18n.has(`caps.event_state.${state}`) ? `caps.event_state.${state}` : `caps.state.${state}`;
    return i18n.t("event.summary.capability_changed", {
        capability: i18n.textOr(`capability.${name}`, name),
        state: i18n.t(key),
    });
}

function dataGap({ i18n, d }: SummaryInput): string | null {
    const missing = num(d.missing_batches);
    if (missing !== null) return i18n.t("event.summary.data_gap_batches", { count: missing });
    if (d.source === "storage_buffer")
        return i18n.t("event.summary.data_gap_storage", {
            observations: num(d.dropped_observations) ?? 0,
            events: num(d.dropped_events) ?? 0,
        });
    const source = String(d.source ?? "");
    if (!i18n.has(`event.summary.data_gap.${source}`)) return null;
    return i18n.t(`event.summary.data_gap.${source}`, {
        duration: duration(i18n, (num(d.to) ?? 0) - (num(d.from) ?? 0)),
        count: num(d.dropped_messages) ?? num(d.dropped_events) ?? 0,
    });
}

function incident({ ctx, i18n, d, e }: SummaryInput): string | null {
    const kind = String(d.kind ?? "");
    if (!i18n.has(`infra.kind.${kind}`)) return null;
    const what = codeText(ctx, "infra.kind", kind);
    const cause = d.cause ? ` (${codeText(ctx, "sys.cause", String(d.cause))})` : "";
    const count = num(d.offline_together) ?? e.devices.length;
    const text = kind === "mass_outage" ? i18n.t("event.summary.mass_outage", { count }) : `${what}${cause}`;
    return d.phase === "end"
        ? i18n.t("event.summary.incident_end", { text, duration: duration(i18n, d.duration_ms) })
        : i18n.t("event.summary.incident_start", { text });
}

function ratingChanged({ ctx, i18n, d }: SummaryInput): string {
    if (d.category === "removed") return i18n.t("event.summary.rating_removed");
    const level = (v: unknown) => codeText(ctx, "event.level", String(v ?? ""));
    return i18n.t("event.summary.rating_changed", { from: level(d.from_level), to: level(d.to_level) });
}

function pairingFailed({ i18n, d }: SummaryInput): string {
    // a missing duration is not "0 s".
    const seconds = num(d.left_after_s);
    return seconds === null
        ? i18n.t("event.summary.pairing_failed_unknown")
        : i18n.t("event.summary.pairing_failed", { seconds: i18n.number(seconds) });
}

function stabilized({ i18n, d }: SummaryInput): string {
    const minutes = num(d.stabilization_min);
    return minutes === null
        ? i18n.t("event.summary.stabilized_unknown")
        : i18n.t("event.summary.stabilized", { minutes });
}

function testFailed({ ctx, i18n, d }: SummaryInput): string {
    const test = codeText(ctx, "event.test", String(d.test ?? ""));
    return i18n.t("event.summary.test_failed", {
        test,
        // Failure codes of the tests themselves (no_route, mac_no_ack, ...) share
        // their texts with "Vom Gerät abrufen".
        reason: codeText(
            ctx,
            i18n.has(`event.test_reason.${String(d.reason ?? "")}`) ? "event.test_reason" : "read.reason",
            String(d.reason ?? ""),
        ),
    });
}

/** One rule per event type (a Map, so that unknown types never hit Object.prototype). */
const SUMMARY_RULES = new Map<string, SummaryRule>([
    ["capability_changed", capabilityChanged],
    ["collector_restarted", ({ i18n }) => i18n.t("event.summary.collector_restarted")],
    [
        "address_changed",
        ({ i18n, d }) => i18n.t("event.summary.address_changed", { from: hex(d.from_nwk, 4), to: hex(d.to_nwk, 4) }),
    ],
    ["data_gap", dataGap],
    ["infrastructure_problem", incident],
    ["mass_outage", incident],
    ["capture_disturbed", incident],
    ["communication_interrupted", incident],
    ["z2m_restarted", ({ i18n }) => i18n.t("event.summary.z2m_restarted")],
    ["zha_restarted", ({ i18n }) => i18n.t("event.summary.zha_restarted")],
    [
        "coordinator_reset",
        ({ ctx, i18n, d }) =>
            i18n.t("event.summary.coordinator_reset", {
                reason: codeText(ctx, "event.reset_reason", String(d.reason_name ?? "unknown")),
            }),
    ],
    [
        "transport_failure",
        ({ ctx, i18n, d }) =>
            i18n.t("event.summary.transport_failure", {
                layer: codeText(ctx, "event.transport_layer", String(d.source ?? "")),
                status: hex(d.status, 2),
            }),
    ],
    [
        "stack_status",
        ({ ctx, i18n, d }) =>
            i18n.t("event.summary.stack_status", {
                status: codeText(ctx, "event.stack_status", String(d.status_name ?? "unknown")),
            }),
    ],
    ["rating_changed", ratingChanged],
    ["pairing_failed", pairingFailed],
    [
        "planned_interruption",
        ({ i18n, d }) =>
            i18n.t(
                d.restored === false
                    ? "event.summary.planned_interruption_failed"
                    : "event.summary.planned_interruption",
                { duration: duration(i18n, d.duration_ms) },
            ),
    ],
    [
        "recovery_action",
        ({ i18n, d }) =>
            i18n.t(d.restored === false ? "event.summary.recovery_action_failed" : "event.summary.recovery_action"),
    ],
    ["stabilized", stabilized],
    ["test_failed", testFailed],
    [
        "firmware_changed",
        ({ i18n, d }) =>
            i18n.t("event.summary.firmware_changed", {
                from: firmwareText(i18n, d, "from"),
                to: firmwareText(i18n, d, "to"),
            }),
    ],
]);

/** Translated text of an event from its details; unknown types keep the English summary of the core. */
export function eventSummary(ctx: AppContext, e: DiagnosticEventInfo): string {
    const rule = SUMMARY_RULES.get(e.type);
    return rule?.({ ctx, i18n: ctx.i18n, d: e.details ?? {}, e }) ?? e.summary;
}

/** "1.0.5 (20261218)" from the ``from_*`` or ``to_*`` details of ``firmware_changed``. */
function firmwareText(i18n: Translator, d: Record<string, unknown>, side: "from" | "to"): string {
    const text = (key: string) => {
        const value = d[`${side}_${key}`];
        return typeof value === "string" ? value : null;
    };
    return versionText(i18n, { type: text("type"), revision: text("revision"), release: text("release") });
}
const PAGE_SIZE = 50;

const filter = { type: "", period: 168, instance: "", device: "" };

/** Events in list order, related ones (same correlation id) collected at their newest. */
export function groupEvents(events: DiagnosticEventInfo[]): DiagnosticEventInfo[][] {
    const groups: DiagnosticEventInfo[][] = [];
    const byId = new Map<string, DiagnosticEventInfo[]>();
    for (const event of events) {
        const id = event.correlation_id;
        const known = id ? byId.get(id) : undefined;
        if (known) {
            known.push(event);
            continue;
        }
        const group = [event];
        groups.push(group);
        if (id) byId.set(id, group);
    }
    return groups;
}

export class AzdEvents extends SafeElement {
    static override styles = [
        shared,
        css`
            .toolbar {
                flex-wrap: wrap;
            }
            ul.events {
                list-style: none;
                margin: 0;
                padding: 0;
            }
            ul.events > li {
                padding: 12px 0;
                border-bottom: 1px solid var(--divider-color, #e0e0e0);
            }
            ul.events > li:last-child {
                border-bottom: none;
            }
            .event {
                display: grid;
                grid-template-columns: minmax(140px, auto) minmax(0, 1fr);
                gap: 4px 16px;
            }
            ul.events > li.group {
                border-left: 4px solid var(--primary-color, #03a9f4);
                padding-left: 12px;
            }
            .group .event + .event {
                margin-top: 10px;
            }
            .group-head {
                font-size: 0.85rem;
                color: var(--secondary-text-color, #727272);
                margin-bottom: 6px;
            }
            @media (max-width: 600px) {
                .event {
                    grid-template-columns: minmax(0, 1fr);
                }
            }
            .devices {
                display: flex;
                flex-wrap: wrap;
                gap: 8px;
                font-size: 0.875rem;
            }
            .suspected {
                font-style: italic;
            }
            .more {
                margin-top: 12px;
                text-align: center;
            }
        `,
    ];

    /** Further pages ("load more"); the first page is the shared, live source. */
    private readonly pager = new Pager<EventPage, DiagnosticEventInfo>(this, "event/list", (page) => page.events);
    /** Start of the period, fixed per filter choice so the shared source stays the same. */
    private since = 0;
    private sinceKey = "";

    private params(): Record<string, unknown> {
        const params: Record<string, unknown> = { limit: PAGE_SIZE };
        const instance = this.ctx.instanceId ?? filter.instance;
        if (instance) params.instance_id = instance;
        if (filter.type) params.type = filter.type;
        if (filter.device && instance) params.ieee = filter.device;
        if (filter.period > 0) {
            // A replay keeps the time of its recording: the period counts back from the
            // core's clock there, not from the browser's.
            const status = this.watch(this.ctx.store.status).data;
            const replay = status?.mode === "replay" && status.generated_at !== undefined;
            const key = `${filter.period}:${replay ? "replay" : status ? "live" : "?"}`;
            if (key !== this.sinceKey) {
                this.sinceKey = key;
                const now = replay ? (status.generated_at as number) : Date.now();
                // Rounded to the minute: one request per filter, not per render.
                this.since = Math.floor((now - filter.period * 3_600_000) / 60_000) * 60_000;
            }
            params.from = this.since;
        } else this.sinceKey = "";
        return params;
    }

    protected renderSafe(): TemplateResult {
        const { i18n, store } = this.ctx;
        const params = this.params();
        this.pager.use(params);
        const state = this.watch(store.query<EventPage>("event/list", params));
        const first = state.data;
        const events = [...(first?.events ?? []), ...this.pager.older];
        return html`
            ${this.renderFilters()}
            <azd-card class=${state.stale ? "stale" : ""}>
                ${
                    !first
                        ? loadingLine(this.ctx, state.error, { unknown: null })
                        : events.length === 0
                          ? html`<p class="muted">${i18n.t("events.none")}</p>`
                          : html`<ul class="events">
                                ${groupEvents(events).map((group) => this.renderGroup(group))}
                            </ul>`
                }
                ${this.pager.renderMore(first, i18n.t("events.more"))}
            </azd-card>
            <p class="muted small">${i18n.t("events.explain")}</p>
        `;
    }

    private set(change: Partial<typeof filter>): void {
        Object.assign(filter, change);
        this.requestUpdate();
    }

    private renderFilters(): TemplateResult {
        const { i18n, store } = this.ctx;
        const instances = store.status.state.data?.instances ?? [];
        const instance = this.ctx.instanceId ?? filter.instance;
        const devices = instance
            ? (this.watch(store.query<DeviceEntry[]>("device/list", { instance_id: instance })).data ?? [])
            : [];
        return html`<div class="toolbar">
            ${select(
                i18n.t("events.filter.period"),
                String(filter.period),
                EVENT_PERIODS.map((p) => [String(p), i18n.t(`events.period.${p}`)]),
                (v) => this.set({ period: Number(v) }),
            )}
            ${select(
                i18n.t("events.filter.type"),
                filter.type || "",
                [
                    ["", i18n.t("events.filter.all")],
                    ...EVENT_TYPES.map((t) => [t, codeText(this.ctx, "event.type", t)] as const),
                ],
                (type) => this.set({ type }),
            )}
            ${
                !this.ctx.instanceId && instances.length > 1
                    ? select(
                          i18n.t("events.filter.instance"),
                          filter.instance || "",
                          [
                              ["", i18n.t("events.filter.all_instances")],
                              ...instances.map((i) => [i.id, i.name] as const),
                          ],
                          (v) => this.set({ instance: v, device: "" }),
                      )
                    : nothing
            }
            ${
                instance
                    ? select(
                          i18n.t("events.filter.device"),
                          filter.device || "",
                          [
                              ["", i18n.t("events.filter.all_devices")],
                              ...devices
                                  .map((d) => [d.ieee, deviceName(i18n, d.name, d.ieee)] as const)
                                  .sort((a, b) => a[1].localeCompare(b[1])),
                          ],
                          (device) => this.set({ device }),
                      )
                    : nothing
            }
        </div>`;
    }

    /** The core writes English summaries; known event types get a translated text from their details. */
    summary(e: DiagnosticEventInfo): string {
        return eventSummary(this.ctx, e);
    }

    private renderGroup(group: DiagnosticEventInfo[]): TemplateResult {
        const { i18n } = this.ctx;
        if (group.length === 1) return html`<li>${this.renderEvent(group[0] as DiagnosticEventInfo)}</li>`;
        const oldest = group[group.length - 1] as DiagnosticEventInfo;
        const newest = group[0] as DiagnosticEventInfo;
        return html`<li class="group" data-correlation=${newest.correlation_id ?? ""}>
            <div class="group-head">
                ${i18n.t("events.group", {
                    count: i18n.number(group.length),
                    from: i18n.dateTime(oldest.at),
                    to: i18n.dateTime(newest.at),
                })}
            </div>
            ${group.map((e) => this.renderEvent(e))}
        </li>`;
    }

    private renderEvent(e: DiagnosticEventInfo): TemplateResult {
        const { i18n } = this.ctx;
        const instances = this.ctx.store.status.state.data?.instances ?? [];
        const instance = instances.find((i) => i.id === e.instance_id);
        const names = e.devices.length ? this.deviceNames(e.instance_id) : new Map<string, string>();
        const type = codeText(this.ctx, "event.type", e.type);
        const suspected = e.certainty === "suspected";
        const shown = e.devices.slice(0, 20);
        return html`<div class="event" data-type=${e.type}>
            <div>
                <div><time datetime=${new Date(e.at).toISOString()}>${i18n.dateTime(e.at)}</time></div>
                <div class="muted small">${i18n.ago(e.at)}</div>
            </div>
            <div>
                <div><strong>${type}</strong>${instances.length > 1 && instance ? html` <span class="muted small">· ${instance.name}</span>` : nothing}</div>
                <div class=${suspected ? "suspected" : ""}>${this.summary(e)}</div>
                ${
                    e.type === "firmware_changed"
                        ? html`<div class="small">${appLink(this.ctx, { view: "diagnosis", stop: "coordinator" }, i18n.t("event.firmware.compare"))}</div>`
                        : nothing
                }
                <div class="muted small">${i18n.t(`event.certainty.${suspected ? "suspected" : "observed"}`)}</div>
                ${
                    shown.length
                        ? html`<div class="devices">
                              ${shown.map((ieee) =>
                                  deviceLink(
                                      this.ctx,
                                      e.instance_id,
                                      ieee,
                                      deviceName(i18n, names.get(ieee) ?? null, ieee),
                                  ),
                              )}
                              ${e.devices.length > shown.length ? html`<span class="muted">${i18n.t("events.more_devices", { count: i18n.number(e.devices.length - shown.length) })}</span>` : nothing}
                          </div>`
                        : nothing
                }
            </div>
        </div>`;
    }
}
