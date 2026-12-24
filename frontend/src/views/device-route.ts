// "Weg zum Coordinator" of the device page (draft input/entwuerfe/
// route/): the whole path device -> parent -> relays -> coordinator with provenance,
// source and age per section, the facts beside it, the history with one row per relay
// chain and the stripe "Last Hop passt/weicht ab", and the last changes. Everything
// comes from routing/device; this element only shows it.

import { css, html, nothing, type TemplateResult } from "lit";
import type { MetricPeriod } from "../api/metrics-types.ts";
import type {
    ChainEntry,
    DeviceRouting,
    LastHopRow,
    PathSegment,
    RouteChange,
    RouteNode,
    SectionLink,
} from "../api/routing-types.ts";
import { cssProps } from "../components/css-props.ts";
import { SafeElement } from "../components/safe-element.ts";
import { banner, type Column, dataTable } from "../components/ui.ts";
import type { SourceState } from "../data/source.ts";
import type { Translator } from "../i18n.ts";
import { mdiAlert, mdiInformationOutline } from "../icons.ts";
import { shared } from "../styles.ts";
import { loadingLine } from "./actions.ts";
import { duration } from "./diagnosis-format.ts";
import { lqiMark, lqiStyles } from "./lqi.ts";
import { PERIOD_EVENT, storedPeriod } from "./metric-cards.ts";
import {
    axisTicks,
    chainText,
    hopRange,
    hopsText,
    longestPhase,
    nodeName,
    position,
    reliabilityText,
    reliabilityTone,
    segmentOrigin,
    shareText,
    sourceName,
    splitRare,
    unknownReason,
} from "./routing-format.ts";
import { rssiText, safeRssi, zerostackDevice } from "./zerostack.ts";

/** Periods of the path view; "auto" lets the core choose 24 h or 2 h. */
/** Changes listed before "Alle n Wechsel anzeigen". */
const CHANGES_SHOWN = 5;

/**
 * Position of a mark on a time track. Set through the CSSOM (cssProps), because the
 * strict CSP of the test harness allows no inline style attributes.
 */
function place(from: number, to: number | null, start: number, end: number) {
    const left = position(from, start, end);
    return cssProps(
        to === null ? { left: `${left}%` } : { left: `${left}%`, width: `${position(to, start, end) - left}%` },
    );
}

/** Relay number from the hop position; unknown after a gap of unknown length. */
function relayLabel(i18n: Translator, before: Section | undefined): string {
    if (!before?.exact || (before.segment.unknown && before.segment.unknown_hops === null)) {
        return i18n.t("route.node.relay_unnumbered");
    }
    const covered = before.segment.unknown ? (before.segment.unknown_hops ?? 1) : 1;
    return i18n.t("route.node.relay", { n: i18n.number(before.hop + covered - 1) });
}

/** One drawn section between two nodes. */
interface Section {
    segment: PathSegment;
    /** Number of the first hop of the section (1 = from the device). */
    hop: number;
    /** False after a gap of unknown length: the numbers are not known then. */
    exact: boolean;
}

export class AzdDeviceRoute extends SafeElement {
    static override properties = {
        ...SafeElement.properties,
        instanceId: { type: String },
        ieee: { type: String },
        period: { state: true },
        selected: { state: true },
        allChanges: { state: true },
    };
    instanceId = "";
    ieee = "";
    /** The page's period, shared with the metrics (one control per page). */
    period: MetricPeriod = "24h";
    /** Index of a former chain shown in the path instead of the current one. */
    selected: number | null = null;
    allChanges = false;

    static override styles = [
        shared,
        lqiStyles,
        css`
            .top {
                display: flex;
                flex-wrap: wrap;
                justify-content: space-between;
                align-items: flex-start;
                gap: 8px 16px;
                margin-bottom: 12px;
            }
            h2,
            h3 {
                margin: 0;
                font-weight: 500;
            }
            h2 {
                font-size: 1.15rem;
            }
            h3 {
                font-size: 1rem;
                margin: 20px 0 8px;
            }
            .track-label button:focus-visible {
                outline: 2px solid var(--primary-color, #03a9f4);
                outline-offset: 1px;
            }
            .banner {
                margin-bottom: 12px;
            }
            .layout {
                display: grid;
                grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr);
                gap: 16px 32px;
            }
            @media (max-width: 900px) {
                .layout {
                    grid-template-columns: minmax(0, 1fr);
                }
            }
            ol.path {
                list-style: none;
                margin: 0;
                padding: 0;
            }
            ol.path li.node {
                display: grid;
                grid-template-columns: 24px minmax(0, 1fr);
                gap: 0 10px;
            }
            .dot-node {
                width: 16px;
                height: 16px;
                border-radius: 50%;
                border: 2px solid var(--secondary-text-color, #616161);
                margin: 2px 0 0 2px;
                box-sizing: border-box;
                background: var(--card-background-color, #fff);
            }
            .dot-node.device {
                background: var(--primary-text-color, #212121);
                border-color: var(--primary-text-color, #212121);
            }
            .dot-node.parent {
                border-color: var(--primary-color, #03a9f4);
            }
            .dot-node.coordinator {
                background: color-mix(in srgb, var(--primary-color, #03a9f4) 30%, transparent);
                border-color: var(--primary-color, #03a9f4);
            }
            .dot-node.unknown {
                border-style: dashed;
            }
            .node-name {
                font-weight: 500;
                overflow-wrap: anywhere;
            }
            .node-name.unknown {
                font-style: italic;
            }
            .node-role {
                font-size: 0.8rem;
                color: var(--secondary-text-color, #616161);
                display: flex;
                flex-wrap: wrap;
                gap: 4px 8px;
                align-items: center;
            }
            .tag {
                display: inline-block;
                padding: 0 8px;
                border-radius: 10px;
                font-size: 0.75rem;
                background: color-mix(in srgb, var(--primary-color, #03a9f4) 16%, transparent);
                color: var(--primary-text-color, #212121);
            }
            .tag.info {
                background: color-mix(in srgb, var(--info-color, #039be5) 14%, transparent);
            }
            .tag.warn {
                background: color-mix(in srgb, var(--warning-color, #ffa600) 22%, transparent);
            }
            .section {
                display: grid;
                grid-template-columns: 24px minmax(0, 1fr);
                gap: 0 10px;
                margin: 4px 0 6px;
            }
            .section .line {
                justify-self: center;
                width: 2px;
                background: var(--divider-color, #d0d0d0);
                min-height: 100%;
            }
            .section .line.unknown {
                background: repeating-linear-gradient(
                    to bottom,
                    var(--divider-color, #c0c0c0) 0 4px,
                    transparent 4px 8px
                );
            }
            .section .body {
                padding: 6px 0;
                font-size: 0.875rem;
                overflow-wrap: anywhere;
            }
            .hop {
                font-size: 0.7rem;
                letter-spacing: 0.04em;
                color: var(--secondary-text-color, #616161);
                text-transform: uppercase;
            }
            .origin {
                display: inline-block;
                margin-top: 2px;
                padding: 0 6px;
                border: 1px solid var(--divider-color, #e0e0e0);
                border-radius: 6px;
                font-size: 0.75rem;
                color: var(--secondary-text-color, #616161);
            }
            .origin.warn {
                border-color: color-mix(in srgb, var(--warning-color, #ffa600) 60%, transparent);
            }
            .origin.info {
                border-style: dashed;
            }
            .claims {
                margin: 4px 0 0;
                padding-left: 18px;
                font-size: 0.8rem;
            }
            .reverse {
                color: var(--secondary-text-color, #616161);
                font-size: 0.8rem;
            }
            dl.facts {
                margin: 0;
            }
            .sub {
                display: block;
                font-size: 0.8rem;
                color: var(--secondary-text-color, #616161);
            }
            .tiles {
                display: grid;
                grid-template-columns: repeat(2, minmax(0, 1fr));
                gap: 8px;
                margin-top: 12px;
            }
            .tile {
                border-radius: 10px;
                padding: 10px 12px;
                background: var(--secondary-background-color, #f2f4f7);
            }
            .tile .label {
                font-size: 0.8rem;
                color: var(--secondary-text-color, #616161);
            }
            .tile .value {
                font-size: 1.4rem;
                line-height: 1.3;
            }
            .tile .sub {
                font-size: 0.75rem;
            }
            .rows {
                display: grid;
                gap: 6px;
            }
            .track-row {
                display: grid;
                grid-template-columns: minmax(160px, 0.8fr) minmax(0, 2fr);
                gap: 2px 16px;
                align-items: center;
            }
            @media (max-width: 700px) {
                .track-row {
                    grid-template-columns: minmax(0, 1fr);
                }
            }
            .track-label {
                font-size: 0.875rem;
                overflow-wrap: anywhere;
                min-width: 0;
            }
            .track-label button {
                font: inherit;
                text-align: left;
                padding: 0;
                border: none;
                background: none;
                color: inherit;
                cursor: pointer;
                overflow-wrap: anywhere;
            }
            .track-label button:hover {
                text-decoration: underline;
            }
            .track {
                position: relative;
                height: 18px;
                border-radius: 4px;
                background: var(--secondary-background-color, #f2f4f7);
                overflow: hidden;
            }
            .track.selected {
                outline: 2px solid var(--primary-color, #03a9f4);
            }
            .track .span {
                position: absolute;
                top: 3px;
                bottom: 3px;
                min-width: 3px;
                border-radius: 3px;
                background: var(--disabled-text-color, #9e9e9e);
            }
            .track .span.current {
                background: var(--primary-color, #03a9f4);
            }
            .track .span.unknown {
                background: repeating-linear-gradient(
                    135deg,
                    var(--disabled-text-color, #9e9e9e) 0 2px,
                    transparent 2px 6px
                );
            }
            .track .record {
                position: absolute;
                top: 50%;
                width: 6px;
                height: 6px;
                margin: -4px 0 0 -4px;
                border-radius: 50%;
                border: 1px solid var(--primary-text-color, #212121);
                background: var(--card-background-color, #fff);
            }
            .track .run {
                position: absolute;
                top: 3px;
                bottom: 3px;
                min-width: 2px;
            }
            .track .run.match,
            .legend .match {
                background: color-mix(in srgb, var(--success-color, #43a047) 60%, transparent);
            }
            .track .run.deviates,
            .legend .deviates {
                background: repeating-linear-gradient(
                    135deg,
                    var(--warning-color, #ffa600) 0 3px,
                    color-mix(in srgb, var(--warning-color, #ffa600) 55%, transparent) 3px 5px
                );
            }
            .track .run.no_route,
            .legend .no_route {
                background: var(--disabled-text-color, #bdbdbd);
            }
            .axis {
                position: relative;
                height: 18px;
                font-size: 0.75rem;
                color: var(--secondary-text-color, #616161);
            }
            .axis span {
                position: absolute;
                transform: translateX(-50%);
                white-space: nowrap;
            }
            .axis span:first-child {
                transform: none;
            }
            .axis span:last-child {
                transform: translateX(-100%);
            }
            .legend {
                display: flex;
                flex-wrap: wrap;
                gap: 6px 16px;
                font-size: 0.8rem;
                color: var(--secondary-text-color, #616161);
                margin-top: 8px;
            }
            .legend i {
                display: inline-block;
                width: 16px;
                height: 8px;
                border-radius: 2px;
                margin-right: 6px;
                vertical-align: middle;
            }
            .legend .current {
                background: var(--primary-color, #03a9f4);
            }
            .legend .former {
                background: var(--disabled-text-color, #9e9e9e);
            }
            .legend .unknown {
                background: repeating-linear-gradient(
                    135deg,
                    var(--disabled-text-color, #9e9e9e) 0 2px,
                    transparent 2px 6px
                );
            }
            details.rare summary {
                cursor: pointer;
                font-size: 0.875rem;
                padding: 4px 0;
            }
            table.changes td,
            table.changes th {
                overflow-wrap: anywhere;
            }
            .note {
                margin-top: 12px;
            }
        `,
    ];

    private readonly onPeriod = (e: Event) => {
        this.period = (e as CustomEvent<MetricPeriod>).detail;
        this.selected = null;
    };

    override connectedCallback(): void {
        super.connectedCallback();
        this.period = storedPeriod(this.ctx?.platform.storage ?? undefined);
        window.addEventListener(PERIOD_EVENT, this.onPeriod);
    }

    override disconnectedCallback(): void {
        super.disconnectedCallback();
        window.removeEventListener(PERIOD_EVENT, this.onPeriod);
    }

    protected override willUpdate(changed: Map<PropertyKey, unknown>): void {
        // Lit may reuse the element for another device: its own choices do not carry over.
        if (
            (changed.has("ieee") && changed.get("ieee") !== undefined) ||
            (changed.has("instanceId") && changed.get("instanceId") !== undefined)
        ) {
            this.selected = null;
            this.allChanges = false;
        }
        super.willUpdate(changed);
    }

    private source(): SourceState<DeviceRouting> {
        const params: Record<string, unknown> = { instance_id: this.instanceId, ieee: this.ieee };
        // The page's period (one control per page). The default 24 h leaves the choice
        // to the core, which narrows to 2 h with frequent route changes.
        if (this.period !== "24h") params.period = this.period;
        return this.watch(this.ctx.store.query<DeviceRouting>("routing/device", params));
    }

    protected renderSafe(): TemplateResult {
        const { i18n } = this.ctx;
        const state = this.source();
        const data = state.data;
        return html`<azd-card>
            <div class="top">
                <div>
                    <h2>${i18n.t("route.title")}</h2>
                    <p class="muted small">
                        ${i18n.t("route.subtitle")}${data ? ` · ${i18n.t("state.as_of", { time: i18n.dateTime(data.generated_at) })}` : ""}
                    </p>
                </div>
            </div>
            ${data ? this.renderData(data, state.stale) : this.renderWaiting(state)}
        </azd-card>`;
    }

    private renderWaiting(state: SourceState<DeviceRouting>): TemplateResult {
        return loadingLine(this.ctx, state.error, { failed: "route.load_failed" });
    }

    private renderData(data: DeviceRouting, stale: boolean): TemplateResult {
        const { i18n } = this.ctx;
        const chain = this.selected === null ? undefined : data.history.chains[this.selected];
        return html`<div class=${stale ? "stale" : ""}>
            ${this.renderBanners(data, chain)}
            <div class="layout">
                <div>${chain ? this.renderChainPath(data, chain) : this.renderPath(data)}</div>
                <div>${this.renderFacts(data)} ${this.renderTiles(data)}</div>
            </div>
            ${zerostackDevice(this.ctx, this.instanceId, this.ieee, "route", this.deviceNames(this.instanceId))}
            ${this.renderHistory(data)} ${this.renderChanges(data.history.changes)}
            <p class="muted small note">${i18n.t("route.sources_note")}</p>
        </div>`;
    }

    private renderBanners(data: DeviceRouting, chain: ChainEntry | undefined): TemplateResult {
        const { i18n } = this.ctx;
        const out: TemplateResult[] = [];
        if (chain) {
            out.push(
                banner(
                    "info",
                    mdiInformationOutline,
                    html`${i18n.t("route.selected_banner", {
                        from: i18n.dateTime(chain.spans?.[chain.spans.length - 1]?.start ?? chain.first),
                        to: i18n.dateTime(chain.spans?.[chain.spans.length - 1]?.end ?? chain.last),
                    })}
                    <div><button class="btn secondary" type="button" @click=${() => (this.selected = null)}>${i18n.t("route.show_current")}</button></div>`,
                ),
            );
        }
        if (data.auto_period) {
            out.push(
                banner(
                    "warn",
                    mdiAlert,
                    i18n.t("route.auto_period", { changes: i18n.number(data.auto_period.changes) }),
                ),
            );
        }
        if (data.history.banner && data.history.deviating_pct !== null) {
            out.push(
                banner(
                    "info",
                    mdiInformationOutline,
                    i18n.t("route.deviates_banner", {
                        minutes: i18n.number(data.history.minutes_deviating),
                        pct: i18n.number(data.history.deviating_pct),
                    }),
                ),
            );
        }
        const hint = data.parent.hint;
        if (data.parent.applicable && hint?.code === "parent_unknown") {
            out.push(
                banner(
                    "info",
                    mdiInformationOutline,
                    i18n.t(
                        data.parent.child_entries?.state === "not_reported"
                            ? "route.parent_hint_tables"
                            : "route.parent_hint",
                        {
                            heard: hint.last_heard
                                ? i18n.ago(hint.last_heard, data.generated_at)
                                : i18n.t("diag.unknown_time"),
                        },
                    ),
                ),
            );
        }
        if (!data.history.complete && data.history.raw_from && data.history.raw_from > data.start) {
            out.push(
                banner(
                    "info",
                    mdiInformationOutline,
                    i18n.t("route.history_incomplete", { from: i18n.dateTime(data.history.raw_from) }),
                ),
            );
        }
        if (data.hops.state === "not_supported") {
            out.push(banner("info", mdiInformationOutline, i18n.t("route.not_supported")));
        }
        return html`${out}`;
    }

    /** Role line of a node: device type, parent (also presumed), relay number, target. */
    private nodeRole(
        data: DeviceRouting,
        node: RouteNode,
        index: number,
        last: boolean,
        before: Section | undefined,
    ): TemplateResult {
        const { i18n } = this.ctx;
        if (index === 0) {
            const role = data.role ? i18n.t(`route.role.${data.role}`) : i18n.t("route.role.unknown");
            return html`${i18n.t("route.node.device_line", { role })}`;
        }
        if (last && node.kind === "coordinator") return html`${i18n.t("route.node.target")}`;
        const parent = data.parent;
        const isParent = index === 1 && parent.applicable && parent.value !== null && parent.value === node.id;
        const lastHop = last
            ? nothing
            : data.last_hop.latest?.value === node.id
              ? html`<span>${i18n.t("route.node.last_hop")}</span>`
              : nothing;
        return html`${
            isParent
                ? html`<span class="tag ${parent.reliability === "suspected" ? "info" : ""}"
                      >${parent.reliability === "suspected" ? i18n.t("route.parent_presumed") : i18n.t("route.parent")}</span
                  >`
                : nothing
        }<span>${relayLabel(i18n, before)}</span>${lastHop}`;
    }

    private renderNodes(data: DeviceRouting, nodes: RouteNode[], sections: Section[]): TemplateResult {
        const { i18n } = this.ctx;
        return html`<ol class="path" aria-label=${i18n.t("route.path_label")}>
            ${nodes.map((node, index) => {
                const last = index === nodes.length - 1;
                const parent = index === 1 && data.parent.applicable && data.parent.value === node.id;
                const cls =
                    index === 0 ? "device" : node.kind === "coordinator" ? "coordinator" : parent ? "parent" : "";
                return html`<li class="node">
                        <span class="dot-node ${cls}" aria-hidden="true"></span>
                        <div>
                            <div class="node-name">${nodeName(i18n, node)}</div>
                            <div class="node-role">${this.nodeRole(data, node, index, last, sections[index - 1])}</div>
                        </div>
                    </li>
                    ${last ? nothing : this.renderSection(data, sections[index])}`;
            })}
        </ol>`;
    }

    private renderPath(data: DeviceRouting): TemplateResult {
        const path = data.path;
        let hop = 1;
        let exact = true;
        const sections = path.segments.map((segment) => {
            const section = { segment, hop, exact };
            if (segment.unknown && segment.unknown_hops === null) exact = false;
            hop += segment.unknown ? (segment.unknown_hops ?? 1) : 1;
            return section;
        });
        return this.renderNodes(data, path.nodes, sections);
    }

    /** A former chain from the history: sections from its route records only. */
    private renderChainPath(data: DeviceRouting, chain: ChainEntry): TemplateResult {
        const first = data.path.nodes[0] ?? { id: data.ieee, ieee: data.ieee, name: data.name, kind: "device" };
        const coordinator = data.path.nodes[data.path.nodes.length - 1] ?? {
            id: "coordinator",
            ieee: null,
            name: null,
            kind: "coordinator",
        };
        const nodes = [first as RouteNode, ...chain.nodes, coordinator as RouteNode];
        const at = chain.record_times?.[chain.record_times.length - 1] ?? chain.last;
        const sections = nodes.slice(0, -1).map((from, index) => ({
            hop: index + 1,
            exact: true,
            segment: {
                from: from.id,
                to: nodes[index + 1]?.id ?? "",
                from_node: from,
                to_node: nodes[index + 1] as RouteNode,
                source: "route_record" as const,
                observed_at: at,
                age_ms: null,
                reliability: "confirmed" as const,
                claims: [],
                conflicts: [],
                unknown: false,
                unknown_hops: null,
                link: { state: "unknown" as const, reason: "needs_neighbor_or_routing_table" },
            },
        }));
        return this.renderNodes(data, nodes, sections);
    }

    private renderSection(data: DeviceRouting, section: Section | undefined): TemplateResult | typeof nothing {
        if (!section) return nothing;
        const { i18n } = this.ctx;
        const s = section.segment;
        const hops = s.unknown && s.unknown_hops && s.unknown_hops > 1;
        const label = !section.exact
            ? i18n.t("route.hop_label_unnumbered")
            : hops
              ? i18n.t("route.hops_label", {
                    from: i18n.number(section.hop),
                    to: i18n.number(section.hop + (s.unknown_hops ?? 1) - 1),
                })
              : i18n.t("route.hop_label", { n: i18n.number(section.hop) });
        const tone = reliabilityTone(s.reliability);
        return html`<li class="section" aria-label=${label}>
            <span class="line ${s.unknown ? "unknown" : ""}" aria-hidden="true"></span>
            <div class="body">
                <div class="hop">${label}</div>
                ${s.unknown ? html`<div>${i18n.t("route.section_unknown", { why: i18n.t(`route.why.${data.path.kind === "unknown" ? "no_path_data" : "no_route_record"}`) })}</div>` : this.renderLink(s.link, s, data.generated_at)}
                <span class="origin ${tone}">${segmentOrigin(i18n, s, data.generated_at)}</span>
                ${
                    s.reliability === "contradictory" && s.claims.length
                        ? html`<ul class="claims">
                              ${s.claims.map(
                                  (c) => html`<li>
                                      ${i18n.t("route.claim", {
                                          source: sourceName(i18n, c.source),
                                          value: this.valueName(data, c.value),
                                          time: i18n.ago(c.observed_at, data.generated_at),
                                      })}
                                  </li>`,
                              )}
                          </ul>`
                        : nothing
                }
            </div>
        </li>`;
    }

    /** Name of a claimed value; "self" means the device handed its frames over itself. */
    private valueName(data: DeviceRouting, value: string): string {
        const { i18n } = this.ctx;
        return value === "self" ? i18n.t("route.direct") : nodeName(i18n, this.nodeOf(data, value));
    }

    private nodeOf(data: DeviceRouting, id: string): RouteNode {
        const known = [
            ...data.path.nodes,
            ...(data.route?.relays ?? []),
            ...data.history.chains.flatMap((c) => c.nodes),
        ];
        return (
            known.find((n) => n.id === id) ??
            (id === "coordinator"
                ? { id, ieee: null, name: null, kind: "coordinator" }
                : {
                      id,
                      ieee: id.startsWith("0x") ? id : null,
                      name: null,
                      kind: id.startsWith("nwk:") ? "unresolved" : "relay",
                  })
        );
    }

    /**
     * LQI of a section with its source and age. The core gives the value and
     * its level; from neighbour tables also what each side reported about the other.
     */
    private renderLink(link: SectionLink, s: PathSegment, now: number): TemplateResult {
        const { i18n } = this.ctx;
        if (link.state === "ok" && typeof link.lqi === "number") {
            const receiver = nodeName(i18n, s.to_node);
            const sender = nodeName(i18n, s.from_node);
            // RSSI only for the section that ends at the coordinator, from the same sender.
            const rssi =
                s.to_node.kind === "coordinator"
                    ? safeRssi(this.ctx, this.instanceId, this.ieee, s.from_node.ieee)
                    : null;
            const head = html`${lqiMark(i18n, link.level)}
                <strong>${i18n.t("route.lqi_value", { value: i18n.number(link.lqi) })}</strong>
                ${link.level ? i18n.t(`route.lqi.${link.level}`) : nothing}${rssiText(this.ctx, rssi, now)}`;
            if (link.source === "neighbor_table") {
                const by = link.by ?? {};
                const view = (owner: RouteNode, heard: string, ownerName: string) => {
                    const value = by[owner.ieee ?? owner.id];
                    return typeof value === "number"
                        ? i18n.t("route.link.hears", { owner: ownerName, other: heard, value: i18n.number(value) })
                        : i18n.t("route.link.not_reported", { owner: ownerName, other: heard });
                };
                return html`<div>
                    ${head} · ${i18n.t("route.link.weaker")}
                    <div class="small">${view(s.to_node, sender, receiver)} · ${view(s.from_node, receiver, sender)}</div>
                    <div class="small muted">
                        ${i18n.t("route.link.table_origin", { ago: link.observed_at ? i18n.ago(link.observed_at, now) : i18n.t("diag.unknown_time") })}
                    </div>
                </div>`;
            }
            return html`<div>
                ${head} · ${i18n.t("route.receiver_hears", { receiver, sender })}
                <span class="reverse">· ${i18n.t("route.reverse_unknown")}</span>
                <div class="small muted">
                    ${i18n.t("route.link.coordinator_origin", { count: i18n.number(link.n ?? 0) })}
                </div>
            </div>`;
        }
        return html`<div>
            ${lqiMark(i18n, null)} ${i18n.t("route.signal_unknown")}
            <span class="muted">(${unknownReason(i18n, link.reason)})</span>
        </div>`;
    }

    private renderFacts(data: DeviceRouting): TemplateResult {
        const { i18n } = this.ctx;
        const route = data.route;
        const path = data.path;
        return html`<dl class="facts">
            <dt>${i18n.t("route.fact.path")}</dt>
            <dd>
                ${this.pathText(data)}
                <span class="sub">${i18n.t("route.fact.direction")}</span>
                ${
                    path.route_superseded && route
                        ? html`<span class="sub">${i18n.t("route.fact.superseded", { chain: chainText(i18n, route.relays) })}</span>`
                        : nothing
                }
            </dd>
            <dt>${i18n.t("route.fact.hops")}</dt>
            <dd>${hopsText(i18n, data)}</dd>
            <dt>${i18n.t("route.fact.parent")}</dt>
            <dd>${this.renderParent(data)}</dd>
            <dt>${i18n.t("route.fact.last_hop")}</dt>
            <dd>${this.renderLastHop(data)}</dd>
            <dt>${i18n.t("route.fact.signal")}</dt>
            <dd>${this.signalFact(data)}</dd>
            ${
                data.route_searches.count > 0
                    ? html`<dt>${i18n.t("route.fact.searches")}</dt>
                          <dd>${i18n.t("route.fact.searches_value", { count: i18n.number(data.route_searches.count) })}</dd>`
                    : nothing
            }
        </dl>`;
    }

    private pathText(data: DeviceRouting): string {
        const { i18n } = this.ctx;
        const route = data.route;
        if (data.path.kind === "route_record" && route)
            return i18n.t("route.fact.path_route", {
                time: i18n.dateTime(route.observed_at),
                ago: i18n.ago(route.observed_at, data.generated_at),
            });
        if (data.path.kind === "last_hop") return i18n.t("route.fact.path_last_hop");
        return i18n.t("route.fact.path_unknown");
    }

    /** Whether the newest last hop matches the route: the core decides staleness by time. */
    private fitsKey(data: DeviceRouting): string | null {
        const latest = data.last_hop.latest;
        const route = data.route;
        if (!latest || !route) return null;
        if (route.stale_reason) return "route.fact.differs";
        const routeLast = route.relays[route.relays.length - 1]?.id;
        if (latest.value === routeLast || (latest.value === "self" && !routeLast)) return "route.fact.fits";
        return latest.observed_at <= route.observed_at ? "route.fact.older" : "route.fact.differs_now";
    }

    private renderParent(data: DeviceRouting): TemplateResult | string {
        const { i18n } = this.ctx;
        const now = data.generated_at;
        const parent = data.parent;
        if (!parent.applicable) return i18n.t("route.fact.parent_na");
        if (parent.value !== null)
            return html`${nodeName(i18n, parent.node)}
                <span class="sub"
                    >${reliabilityText(i18n, parent.reliability)} · ${sourceName(i18n, parent.source)}${
                        parent.observed_at ? ` · ${i18n.ago(parent.observed_at, now)}` : ""
                    }</span
                >
                ${
                    parent.suspected_reason
                        ? html`<span class="sub">${i18n.t(`route.suspected.${parent.suspected_reason}`)}</span>`
                        : nothing
                }`;
        return html`${reliabilityText(i18n, parent.reliability)}
            <span class="sub"
                >${
                    parent.reliability === "contradictory"
                        ? (parent.claims ?? [])
                              .map((c) =>
                                  i18n.t("route.claim", {
                                      source: sourceName(i18n, c.source),
                                      value: this.valueName(data, c.value),
                                      time: i18n.ago(c.observed_at, now),
                                  }),
                              )
                              .join(" · ")
                        : i18n.t("route.fact.parent_none")
                }</span
            >`;
    }

    private renderLastHop(data: DeviceRouting): TemplateResult | string {
        const { i18n } = this.ctx;
        const latest = data.last_hop.latest;
        if (data.last_hop.state === "not_supported") return i18n.t("route.hops.not_supported");
        if (!latest) return i18n.t("route.hops.no_data");
        const fits = this.fitsKey(data);
        return html`${this.valueName(data, latest.value)} ·
            ${i18n.ago(latest.observed_at, data.generated_at)}
            ${fits === null ? nothing : html`<span class="sub">${i18n.t(fits)}</span>`}`;
    }

    /** How many sections of the path have a measured LQI. */
    private signalFact(data: DeviceRouting): TemplateResult {
        const { i18n } = this.ctx;
        const segments = data.path.segments;
        const measured = segments.filter((s) => s.link.state === "ok").length;
        if (segments.length && measured > 0) {
            return html`${i18n.t("route.fact.signal_measured", {
                count: i18n.number(measured),
                total: i18n.number(segments.length),
            })}`;
        }
        const reason = segments.find((s) => !s.unknown)?.link.reason ?? "needs_neighbor_or_routing_table";
        return html`${i18n.t("route.signal_unknown")}<span class="sub">${unknownReason(i18n, reason)}</span>`;
    }

    private renderTiles(data: DeviceRouting): TemplateResult {
        const { i18n } = this.ctx;
        const range = hopRange(data);
        const phase = longestPhase(data.history.chains);
        const changes = data.history.changes.length;
        const tile = (label: string, value: string, sub: string) =>
            html`<div class="tile"><div class="label">${label}</div><div class="value">${value}</div><div class="sub">${sub}</div></div>`;
        const missing = i18n.t("value.missing");
        return html`<div class="tiles">
            ${tile(i18n.t("route.tile.chains"), i18n.number(data.history.chains.length), i18n.t("route.tile.chains_sub"))}
            ${tile(
                i18n.t("route.tile.changes"),
                changes >= 50
                    ? i18n.t("route.tile.changes_many", { count: i18n.number(changes) })
                    : i18n.number(changes),
                i18n.t("route.tile.changes_sub", { period: this.periodName(data) }),
            )}
            ${tile(
                i18n.t("route.tile.hops"),
                range
                    ? range[0] === range[1]
                        ? i18n.number(range[0])
                        : `${i18n.number(range[0])}–${i18n.number(range[1])}`
                    : missing,
                i18n.t("route.tile.hops_sub"),
            )}
            ${tile(i18n.t("route.tile.phase"), phase === null ? missing : duration(i18n, phase), i18n.t("route.tile.phase_sub"))}
        </div>`;
    }

    private periodName(data: DeviceRouting): string {
        const { i18n } = this.ctx;
        return data.period ? i18n.t(`route.period.${data.period}`) : i18n.t("route.period.custom");
    }

    private renderHistory(data: DeviceRouting): TemplateResult {
        const { i18n } = this.ctx;
        const h = data.history;
        const { start, end } = data;
        const { common, rare } = splitRare(h.chains);
        const ticks = axisTicks(start, end);
        const lastHops = h.chains.length === 0 ? (h.last_hops ?? []) : [];
        return html`<h3>
                ${i18n.t("route.history")}
                <span class="muted small">${i18n.t("route.history_range", { from: i18n.dateTime(start), to: i18n.dateTime(end) })}</span>
            </h3>
            <div class="rows">
                ${
                    h.unknown_before && h.chains.length
                        ? this.trackRow(
                              html`${i18n.t("route.before_first")}<span class="sub">${duration(i18n, h.unknown_before)}</span>`,
                              html`<span class="span unknown" style=${place(start, start + h.unknown_before, start, end)}></span>`,
                              i18n.t("route.before_first"),
                          )
                        : nothing
                }
                ${common.map((c) => this.chainRow(data, c))}
                ${
                    rare.length
                        ? html`<details class="rare">
                              <summary>${i18n.t("route.rare", { count: i18n.number(rare.length) })}</summary>
                              <div class="rows">${rare.map((c) => this.chainRow(data, c))}</div>
                          </details>`
                        : nothing
                }
                ${lastHops.map((row) => this.lastHopRow(data, row))}
                ${
                    h.chains.length === 0 && lastHops.length === 0
                        ? html`<p class="muted">${i18n.t("route.history_empty")}</p>`
                        : nothing
                }
                ${h.minutes_with_frames > 0 && h.chains.length ? this.stripeRow(data) : nothing}
                ${this.trackRow(
                    html``,
                    html``,
                    "",
                    html`<div class="axis" aria-hidden="true">
                        ${ticks.map((t) => html`<span style=${place(t, null, start, end)}>${this.time(t, end - start)}</span>`)}
                    </div>`,
                )}
            </div>
            ${this.renderLegend(data, lastHops.length > 0)}`;
    }

    private time(at: number, span: number): string {
        const d = new Date(at);
        const options: Intl.DateTimeFormatOptions =
            span > 2 * 86_400_000 ? { day: "2-digit", month: "2-digit" } : { hour: "2-digit", minute: "2-digit" };
        return d.toLocaleString(this.ctx.i18n.language, options);
    }

    private trackRow(label: unknown, marks: unknown, aria: string, track?: TemplateResult): TemplateResult {
        return html`<div class="track-row">
            <div class="track-label">${label}</div>
            ${track ?? html`<div class="track" role="img" aria-label=${aria}>${marks}</div>`}
        </div>`;
    }

    private chainRow(data: DeviceRouting, c: ChainEntry): TemplateResult {
        const { i18n } = this.ctx;
        const index = data.history.chains.indexOf(c);
        const name = chainText(i18n, c.nodes);
        const sub = i18n.t("route.chain_line", {
            hops: i18n.number(c.hops),
            share: shareText(i18n, c.share),
            records: i18n.number(c.records),
            time: duration(i18n, c.duration_ms),
        });
        const selected = this.selected === index;
        const { start, end } = data;
        const marks = html`${(c.spans ?? []).map(
            (s) =>
                html`<span
                    class="span ${c.current ? "current" : ""}"
                    style=${place(s.start, s.end, start, end)}
                ></span>`,
        )}${(c.record_times ?? []).map((t) => html`<span class="record" style=${place(t, null, start, end)}></span>`)}`;
        const label = html`${
            c.current
                ? html`<span>${name}</span>`
                : html`<button type="button" aria-pressed=${selected ? "true" : "false"} title=${i18n.t("route.select_chain")} @click=${() => (this.selected = selected ? null : index)}>
                      ${name}
                  </button>`
        }
            ${c.current ? html`<span class="tag">${i18n.t("route.current")}</span>` : nothing}
            ${selected ? html`<span class="tag info">${i18n.t("route.selected")}</span>` : nothing}
            <span class="sub">${sub}</span>`;
        return html`<div class="track-row">
            <div class="track-label">${label}</div>
            <div class="track ${selected ? "selected" : ""}" role="img" aria-label=${`${name}: ${sub}`}>${marks}</div>
        </div>`;
    }

    /** Without route records only the last hops are known: one row per last hop. */
    private lastHopRow(data: DeviceRouting, row: LastHopRow): TemplateResult {
        const { i18n } = this.ctx;
        const { start, end } = data;
        const name =
            row.value === "self"
                ? i18n.t("route.direct")
                : i18n.t("route.via_last_hop", { name: nodeName(i18n, row.node) });
        const sub = i18n.t("route.last_hop_line", { count: i18n.number(row.count), time: i18n.dateTime(row.last) });
        return this.trackRow(
            html`${name}<span class="sub">${sub}</span>`,
            html`${row.minutes.map((m) => html`<span class="span" style=${place(m, m + 60_000, start, end)}></span>`)}`,
            `${name}: ${sub}`,
        );
    }

    private stripeRow(data: DeviceRouting): TemplateResult {
        const { i18n } = this.ctx;
        const h = data.history;
        const { start, end } = data;
        const sub = i18n.t("route.stripe_line", {
            minutes: i18n.number(h.minutes_with_frames),
            deviating: i18n.number(h.minutes_deviating),
        });
        return this.trackRow(
            html`${i18n.t("route.stripe")}<span class="sub">${sub}</span>`,
            html`${h.stripe
                .filter((r) => r.state !== "no_data")
                .map(
                    (r) =>
                        html`<span
                            class="run ${r.state}"
                            style=${place(r.start, r.end, start, end)}
                        ></span>`,
                )}`,
            `${i18n.t("route.stripe")}: ${sub}`,
        );
    }

    private renderLegend(data: DeviceRouting, lastHopsOnly: boolean): TemplateResult {
        const { i18n } = this.ctx;
        if (lastHopsOnly)
            return html`<div class="legend"><span><i class="former"></i>${i18n.t("route.legend.last_hop_minute")}</span><span>${i18n.t("route.legend.no_chain")}</span></div>`;
        if (data.history.chains.length === 0) return html``;
        return html`<div class="legend">
            <span><i class="current"></i>${i18n.t("route.legend.current")}</span>
            <span><i class="former"></i>${i18n.t("route.legend.former")}</span>
            <span>○ ${i18n.t("route.legend.record")}</span>
            <span><i class="unknown"></i>${i18n.t("route.legend.unknown")}</span>
            <span><i class="match"></i>${i18n.t("route.legend.match")}</span>
            <span><i class="deviates"></i>${i18n.t("route.legend.deviates")}</span>
            <span><i class="no_route"></i>${i18n.t("route.legend.no_route")}</span>
        </div>`;
    }

    private renderChanges(changes: RouteChange[]): TemplateResult | typeof nothing {
        const { i18n } = this.ctx;
        if (changes.length === 0) return nothing;
        const shown = this.allChanges ? changes : changes.slice(0, CHANGES_SHOWN);
        // How long the former chain held: back to the change before it.
        const rows = shown.map((c, i) => ({ c, before: changes[i + 1] }));
        type Row = (typeof rows)[number];
        const col = (key: string, cell: (row: Row) => unknown, cls?: string): Column<Row> => ({
            label: i18n.t(`route.changes.${key}`),
            cell,
            cls,
            named: true,
        });
        return html`<h3>${i18n.t("route.changes")}</h3>
            <div class="table-scroll">
                ${dataTable(
                    "changes stack",
                    [
                        col("time", ({ c }) => i18n.dateTime(c.at)),
                        col("from", ({ c }) => chainText(i18n, c.from)),
                        col("to", ({ c }) => chainText(i18n, c.to)),
                        col(
                            "held",
                            ({ c, before }) => (before ? duration(i18n, c.at - before.at) : i18n.t("value.missing")),
                            "num",
                        ),
                    ],
                    rows,
                )}
            </div>
            ${
                changes.length > CHANGES_SHOWN
                    ? html`<button class="link" type="button" aria-expanded=${this.allChanges ? "true" : "false"} @click=${() => (this.allChanges = !this.allChanges)}>
                          ${this.allChanges ? i18n.t("route.changes.less") : i18n.t("route.changes.all", { count: i18n.number(changes.length) })}
                      </button>`
                    : nothing
            }`;
    }
}
