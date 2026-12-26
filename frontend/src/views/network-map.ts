// "Netzwerkkarte": the map of one instance with search, filters, legend, node
// detail and the map scan. Opening it never sends anything; "Aktualisieren"
// starts the scan as a task. Everything diagnostic comes from
// network_map/get and diagnostics/evaluate; templates input/entwuerfe/seiten/karte-*,
// karte_scan-*.

import { css, html, nothing, type TemplateResult } from "lit";
import { categoryChoices } from "../api/diagnosis-types.ts";
import type { MapEdge, MapNode, NetworkMapResult } from "../api/network-map-types.ts";
import type { InstanceStatus } from "../api/types.ts";
import { appLink } from "../components/links.ts";
import type { AzdMapCanvas, RestPosition } from "../components/map-canvas.ts";
import { SafeElement } from "../components/safe-element.ts";
import { facts, inputChecked, inputValue, select } from "../components/ui.ts";
import { hasFeature } from "../context.ts";
import type { Source } from "../data/source.ts";
import { mdiCrosshairsGps, mdiMagnifyMinusOutline, mdiMagnifyPlusOutline, mdiRefresh } from "../icons.ts";
import type { Route } from "../router.ts";
import { shared } from "../styles.ts";
import { callErrorText, loadingLine, writeState } from "./actions.ts";
import { deviceName } from "./device-format.ts";
import { evaluationOf } from "./diagnosis.ts";
import { mapLegend, mapLegendStyles } from "./map-legend.ts";
import {
    areasOf,
    edgesByNode,
    lockRemaining,
    type MapFilters,
    NO_FILTERS,
    passes,
    pathEdgeIds,
    searchHits,
} from "./map-model.ts";
import { type SafeRssi, safeRssi } from "./zerostack.ts";

/** While a scan runs, the map is read again after this long without an answer (ms). */
export const SCAN_REREAD_MS = 10_000;
/** Neighbour links per router: the choices of the select. */
const NEIGHBOR_CHOICES = [1, 2, 3, 5, 10] as const;
const NEIGHBORS_KEY = "azd.map.neighbors";
/** Kept while the page is open: selection per instance, search and filters. */
const memory = new Map<string, string | null>();
/** Device of the path last taken over per instance (a new deep link selects again). */
const applied = new Map<string, string>();
const view = { search: "", filters: { ...NO_FILTERS } as MapFilters, routes: false, skipOffline: false };
let mounts = 0;

/** Source of the map of an instance (also used by the Lovelace card). */
export function mapSource(
    store: { query<T>(c: string, p?: Record<string, unknown>): Source<T> },
    instanceId: string,
    neighbors: number | "all",
): Source<NetworkMapResult> {
    return store.query<NetworkMapResult>("network_map/get", { instance_id: instanceId, neighbors });
}

export class AzdNetworkMap extends SafeElement {
    static override properties = {
        ...SafeElement.properties,
        route: { attribute: false },
        message: { state: true },
        now: { state: true },
    };
    route: Route = { view: "map" };
    message: { tone: "error" | "info"; text: string } | null = null;
    now = Date.now();
    private timer: ReturnType<typeof setInterval> | null = null;
    private readonly mount = ++mounts;
    private readonly onKey = (event: KeyboardEvent) => {
        if (event.key === "Escape" && this.selectedFor(this.instanceId() ?? "")) {
            this.select(null);
        }
    };

    static override styles = [
        shared,
        mapLegendStyles,
        css`
            .layout {
                display: grid;
                grid-template-columns: minmax(0, 1fr) 320px;
                gap: 16px;
                align-items: start;
            }
            @media (max-width: 1000px) {
                .layout {
                    grid-template-columns: minmax(0, 1fr);
                }
            }
            /* Map above, legend below it in the same frame: the legend never covers a
               node (it used to lie over the lower edge, where the coordinator can sit). */
            .stage {
                display: flex;
                flex-direction: column;
                height: min(72vh, 820px);
                min-height: 380px;
                border: 1px solid var(--divider-color, #e0e0e0);
                border-radius: 12px;
                background: var(--card-background-color, #fff);
                overflow: hidden;
            }
            .area {
                position: relative;
                flex: 1 1 auto;
                min-height: 0;
            }
            @media (max-width: 600px) {
                .stage {
                    height: 62vh;
                }
            }
            .zoom {
                position: absolute;
                right: 10px;
                top: 10px;
                display: flex;
                flex-direction: column;
                gap: 6px;
            }
            .zoom button {
                width: 40px;
                height: 40px;
                border-radius: 8px;
                border: 1px solid var(--divider-color, #e0e0e0);
                background: var(--card-background-color, #fff);
                color: var(--primary-text-color, #212121);
                cursor: pointer;
                display: grid;
                place-items: center;
            }
            .under {
                flex: none;
                border-top: 1px solid var(--divider-color, #e0e0e0);
                padding: 6px 10px;
            }
            .scanbar {
                display: flex;
                flex-wrap: wrap;
                gap: 8px 16px;
                align-items: center;
                margin-bottom: 12px;
            }
            .scanbar .grow {
                flex: 1 1 260px;
                min-width: 0;
                overflow-wrap: anywhere;
            }
            label.check {
                display: inline-flex;
                gap: 6px;
                align-items: center;
                min-height: 40px;
            }
            progress {
                width: 100%;
                height: 8px;
            }
            .detail dl {
                display: grid;
                grid-template-columns: auto minmax(0, 1fr);
                gap: 6px 12px;
                margin: 0;
                font-size: 0.92rem;
            }
            .detail dt {
                color: var(--secondary-text-color, #616161);
            }
            .detail dd {
                margin: 0;
                overflow-wrap: anywhere;
            }
            .detail h2 {
                font-size: 1.1rem;
                margin: 0 0 8px;
                overflow-wrap: anywhere;
            }
            .detail .links {
                display: flex;
                flex-wrap: wrap;
                gap: 8px;
                margin-top: 12px;
            }
            .count {
                font-variant-numeric: tabular-nums;
                color: var(--secondary-text-color, #616161);
                white-space: nowrap;
            }
            .chain {
                margin: 0;
                padding-left: 18px;
            }
        `,
    ];

    override connectedCallback(): void {
        super.connectedCallback();
        this.dataset.mount = String(this.mount);
        window.addEventListener("keydown", this.onKey);
        this.timer = setInterval(() => {
            const result = this.result();
            if (result?.scan?.running || lockRemaining(result, Date.now()) > 0) this.now = Date.now();
            if (result?.scan?.running) this.rereadWhileScanning();
        }, 1000);
    }

    override disconnectedCallback(): void {
        super.disconnectedCallback();
        window.removeEventListener("keydown", this.onKey);
        if (this.timer) clearInterval(this.timer);
        this.timer = null;
    }

    /**
     * While a scan runs, the map is read again when no answer came for a while: the
     * end of a scan is pushed only once, and a push missed (link lost, page asleep)
     * must not leave a long finished scan shown as running until a reload.
     */
    private rereadWhileScanning(): void {
        const instanceId = this.instanceId();
        if (!this.ctx || !instanceId) return;
        const source = mapSource(this.ctx.store, instanceId, this.neighbors());
        const { loading, fetchedAt } = source.state;
        if (!loading && Date.now() - (fetchedAt ?? 0) >= SCAN_REREAD_MS) void source.refresh(true);
    }

    private instanceId(): string | undefined {
        if (this.route.instanceId) return this.route.instanceId;
        if (this.ctx.instanceId) return this.ctx.instanceId;
        return this.ctx.store.status.state.data?.instances[0]?.id;
    }

    private neighbors(): number | "all" {
        const stored = this.ctx.platform.storage?.getItem(NEIGHBORS_KEY);
        if (stored === "all") return "all";
        const value = Number(stored);
        return NEIGHBOR_CHOICES.includes(value as (typeof NEIGHBOR_CHOICES)[number]) ? value : 3;
    }

    private result(): NetworkMapResult | null {
        const instanceId = this.instanceId();
        if (!this.ctx || !instanceId) return null;
        return mapSource(this.ctx.store, instanceId, this.neighbors()).state.data ?? null;
    }

    private selectedFor(instanceId: string): string | null {
        // A device in the path wins once per new path (deep link from the Lovelace card or
        // the diagnosis); otherwise the remembered selection of the instance.
        const ieee = this.route.instanceId === instanceId ? this.route.ieee : undefined;
        if (ieee && applied.get(instanceId) !== ieee) {
            applied.set(instanceId, ieee);
            memory.set(instanceId, ieee);
        }
        return memory.get(instanceId) ?? null;
    }

    private select(ieee: string | null): void {
        const instanceId = this.instanceId();
        if (!instanceId) return;
        memory.set(instanceId, ieee);
        this.requestUpdate();
        if (ieee) this.canvas()?.reveal(ieee);
    }

    private canvas(): AzdMapCanvas | null {
        return this.renderRoot.querySelector("azd-map-canvas");
    }

    protected renderSafe(): TemplateResult {
        const { i18n } = this.ctx;
        const instanceId = this.instanceId();
        if (!instanceId) return html`<azd-card><p class="muted">${i18n.t("devices.no_instances")}</p></azd-card>`;
        const state = this.watch(mapSource(this.ctx.store, instanceId, this.neighbors()));
        const data = state.data;
        if (!data) return loadingLine(this.ctx, state.error, { failed: "map.load_failed", reason: "call" });
        // Rendered with data: the mount signal of this opening.
        queueMicrotask(() => {
            this.dataset.ready = String(this.mount);
        });
        // Impact labels of the actions come from system/info (render again when it arrives).
        this.watch(this.ctx.store.query("system/info"));
        const evaluation = this.watch(evaluationOf(this.ctx, instanceId, "24h")).data;
        const categories = new Map<string, string>((evaluation?.devices ?? []).map((d) => [d.ieee, d.category]));
        const badges = new Map<string, "warning" | "critical">();
        for (const [ieee, category] of categories)
            if (category === "warning" || category === "critical") badges.set(ieee, category);
        const edgesOf = edgesByNode(data.edges);
        const filtered = view.filters !== NO_FILTERS && Object.values(view.filters).some(Boolean);
        // Filters leave nodes out together with their links; the search only
        // highlights its hits and dims the rest, so the way to a hit stays visible.
        const hidden = filtered
            ? new Set(data.nodes.filter((n) => !passes(n, view.filters, categories, edgesOf)).map((n) => n.ieee))
            : null;
        const shown = hidden?.size ? data.nodes.filter((n) => !hidden.has(n.ieee)) : data.nodes;
        let selected = this.selectedFor(instanceId);
        if (selected && hidden?.has(selected)) {
            // A filtered-out selection is cleared (not shown in the detail any more).
            memory.set(instanceId, null);
            selected = null;
        }
        const node = data.nodes.find((n) => n.ieee === selected);
        const hitsList = searchHits(shown, view.search);
        const hits = new Set(hitsList.map((n) => n.ieee));
        const dimmed = view.search.trim() ? new Set(shown.filter((n) => !hits.has(n.ieee)).map((n) => n.ieee)) : null;
        const highlight = pathEdgeIds(node);
        // RSSI only on links to the coordinator, for a device it hears directly (ZeroStack).
        const coordinator = data.nodes.find((n) => n.role === "coordinator")?.ieee;
        const rssiOf = new Map<string, SafeRssi>();
        for (const e of coordinator ? data.edges : []) {
            const other = e.a === coordinator ? e.b : e.b === coordinator ? e.a : null;
            const value = other ? safeRssi(this.ctx, instanceId, other) : null;
            if (other && value) rssiOf.set(other, value);
        }
        const replay = this.ctx.store.status.state.data?.mode === "replay";
        return html`${replay ? html`<p><span class="chip warn">${i18n.t("map.replay")}</span></p>` : nothing}
            ${this.renderScanBar(data)}
            ${this.message ? html`<div class="banner ${this.message.tone}" role=${this.message.tone === "error" ? "alert" : "status"}>${this.message.text}</div>` : nothing}
            ${this.renderTools(data, hitsList.length, selected, hitsList)}
            <div class="layout">
                <div class="stage">
                    <div class="area">
                        <azd-map-canvas
                            .nodes=${data.nodes}
                            .edges=${data.edges}
                            .selected=${selected}
                            .highlight=${highlight}
                            .dimmed=${dimmed}
                            .excluded=${hidden}
                            .hits=${hits}
                            .badges=${badges}
                            ?movable=${writeState(this.ctx) === "write"}
                            label=${i18n.t("map.canvas_label", { nodes: data.nodes.length, edges: data.edges.length })}
                            .describeNode=${(n: MapNode) => this.describeNode(data, n)}
                            .describeEdge=${(e: MapEdge) => this.describeEdge(data, e, rssiOf)}
                            @node-select=${(e: CustomEvent<{ ieee: string | null }>) => this.select(e.detail.ieee)}
                            @node-move=${(e: CustomEvent<{ ieee: string; x: number; y: number }>) => void this.move(instanceId, e.detail)}
                            @layout-settle=${(e: CustomEvent<{ positions: RestPosition[] }>) => void this.keepRest(instanceId, e.detail.positions)}
                        ></azd-map-canvas>
                        <div class="zoom">
                            <button aria-label=${i18n.t("map.zoom_in")} @click=${() => this.canvas()?.zoom(1.3)}>
                                <azd-icon .path=${mdiMagnifyPlusOutline}></azd-icon>
                            </button>
                            <button aria-label=${i18n.t("map.zoom_out")} @click=${() => this.canvas()?.zoom(1 / 1.3)}>
                                <azd-icon .path=${mdiMagnifyMinusOutline}></azd-icon>
                            </button>
                            <button aria-label=${i18n.t("map.fit")} @click=${() => this.canvas()?.fit(true)}>
                                <azd-icon .path=${mdiCrosshairsGps}></azd-icon>
                            </button>
                        </div>
                    </div>
                    <div class="under">${mapLegend(this.ctx.i18n, data.edges)}</div>
                </div>
                <azd-card class="detail">${node ? this.renderDetail(data, node, categories) : this.renderSummary(data, shown)}</azd-card>
            </div>`;
    }

    // -- scan ----------------------------------------------------------------

    private renderScanBar(data: NetworkMapResult): TemplateResult {
        const { i18n } = this.ctx;
        const instance = this.ctx.store.status.state.data?.instances.find((i) => i.id === data.instance_id);
        if (!hasFeature(instance, "map_scan")) return this.renderPassiveState(data, instance);
        const scan = data.scan;
        const write = writeState(this.ctx);
        const lock = lockRemaining(data, this.now);
        const running = scan?.running === true;
        const status =
            running && scan
                ? this.renderScanProgress(data, scan)
                : html`<div class="grow">${this.renderLastScan(data)}</div>`;
        const controls = this.renderScanControls(data, write, running, lock);
        return html`<div class="scanbar">
                ${status}
                ${controls}
            </div>
            ${
                !running && write === "write"
                    ? html`<p class="muted small" data-scan-hint>
                          ${this.scanHint(data)}
                          ${data.channel.streamed ? nothing : html` ${i18n.t("map.scan.not_streamed_hint")}`}
                          ${lock > 0 ? html` <strong>${i18n.t("map.scan.locked", { min: Math.ceil(lock / 60_000) })}</strong>` : nothing}
                      </p>`
                    : nothing
            }`;
    }

    /** ZHA reads the tables by itself; AZD shows them and starts no scan. */
    private renderPassiveState(data: NetworkMapResult, instance: InstanceStatus | undefined): TemplateResult {
        const { i18n } = this.ctx;
        const at = data.tables.newest_at;
        return html`<div class="scanbar" data-passive>
            <div class="grow">
                <span class="muted"
                    >${
                        instance?.zha?.extended === false
                            ? i18n.t("map.zha.basic")
                            : at
                              ? i18n.t("map.zha.read", { time: i18n.dateTime(at), ago: i18n.ago(at, this.now) })
                              : i18n.t("map.zha.none")
                    }</span
                >
            </div>
        </div>`;
    }

    /** Duration before a scan: the routers asked and the bound the scan waits for at most. */
    private scanHint(data: NetworkMapResult): string {
        const { i18n } = this.ctx;
        const estimate = data.scan_estimate;
        const minutes = (s: number) => i18n.number(Math.max(1, Math.ceil(s / 60)));
        if (view.routes) return i18n.t("map.scan.routes_hint", { max: minutes(estimate.max_routes_s) });
        return i18n.t("map.scan.hint", { n: i18n.number(estimate.routers), max: minutes(estimate.max_s) });
    }

    /** Progress of the running scan: count, the query waited for, the last answer. Through
     *  Zigbee2MQTT itself there is no count until the end: said so instead of "0 of n". */
    private renderScanProgress(data: NetworkMapResult, scan: NonNullable<NetworkMapResult["scan"]>): TemplateResult {
        const { i18n } = this.ctx;
        const total = scan.total ?? 0;
        const done = scan.done ?? 0;
        const current = scan.current;
        const waiting = current ? Math.max(0, Math.round((this.now - current.since) / 1000)) : null;
        const counted = scan.mode !== "not_streamed";
        return html`<div class="grow" role="status">
            ${
                counted
                    ? html`<strong>${i18n.t("map.scan.progress", { done, total })}</strong>`
                    : html`<span class="chip">${i18n.t("map.scan.not_streamed")}</span>
                          <div class="small" data-no-progress>${i18n.t("map.scan.not_streamed_progress", { total })}</div>`
            }
            ${scan.state === "waiting" ? html`<div class="muted small">${i18n.t("map.scan.waiting_radio")}</div>` : nothing}
            ${
                current
                    ? html`<div class="muted small">
                          ${i18n.t(`map.scan.query.${current.query}`, {
                              name: current.ieee ? this.nameOf(data, current.ieee) : "",
                              attempt: current.attempt,
                          })}
                          · ${i18n.t("map.scan.wait", { s: waiting ?? 0, max: Math.round(current.timeout_ms / 1000) })}
                      </div>`
                    : nothing
            }
            ${
                scan.last_answer
                    ? html`<div class="muted small">
                          ${i18n.t("map.scan.last_answer", {
                              name: scan.last_answer.ieee
                                  ? this.nameOf(data, scan.last_answer.ieee)
                                  : i18n.t("map.scan.z2m"),
                              ago: i18n.ago(scan.last_answer.at, this.now),
                          })}
                      </div>`
                    : nothing
            }
            ${
                counted
                    ? html`<progress max=${Math.max(1, total)} .value=${done} aria-label=${i18n.t("map.scan.progress", { done, total })}></progress>`
                    : html`<progress aria-label=${i18n.t("map.scan.not_streamed")}></progress>`
            }
        </div>`;
    }

    /** Cancel while scanning; otherwise the options and the start button (writers only). */
    private renderScanControls(
        data: NetworkMapResult,
        write: ReturnType<typeof writeState>,
        running: boolean,
        lock: number,
    ): TemplateResult {
        const { i18n } = this.ctx;
        const scan = data.scan;
        if (write !== "write")
            return html`<span class="muted small">${i18n.t(write === "replay" ? "map.scan.replay" : "map.scan.read_only")}</span>`;
        if (running)
            return html`<button class="btn secondary" ?disabled=${!!this.busy} @click=${() => void this.cancel(scan?.task_id ?? null)}>
                ${i18n.t("map.scan.cancel")}
            </button>`;
        return html`<label class="check"
                ><input
                    type="checkbox"
                    .checked=${view.routes}
                    @change=${(e: Event) => {
                        view.routes = inputChecked(e);
                        this.requestUpdate();
                    }}
                />${i18n.t("map.scan.routes")}</label
            >
            <label class="check" title=${data.channel.streamed ? "" : i18n.t("map.scan.skip_offline_z2m")}
                ><input
                    type="checkbox"
                    .checked=${view.skipOffline}
                    ?disabled=${!data.channel.streamed}
                    @change=${(e: Event) => {
                        view.skipOffline = inputChecked(e);
                        this.requestUpdate();
                    }}
                />${i18n.t("map.scan.skip_offline")}</label
            >
            <button class="btn" ?disabled=${!!this.busy || lock > 0} @click=${() => void this.scan(data.instance_id)}>
                <azd-icon .path=${mdiRefresh}></azd-icon>${i18n.t("map.scan.start")}
            </button>`;
    }

    private renderLastScan(data: NetworkMapResult): TemplateResult {
        const { i18n } = this.ctx;
        const scan = data.scan;
        if (!scan?.finished_at)
            return html`<span class="muted">${i18n.t(data.tables.count ? "map.scan.tables_only" : "map.scan.never")}</span>`;
        const failed = scan.state !== "succeeded";
        return html`<span class=${failed ? "chip warn" : "muted"}
            >${i18n.t(`map.source.${scan.source}`)} · ${i18n.dateTime(scan.finished_at)}
            (${i18n.ago(scan.finished_at, this.now)})${
                failed ? html` · ${i18n.textOr(`map.scan.state.${scan.state}`, scan.state)}` : nothing
            }${scan.mode === "not_streamed" ? html` · ${i18n.t("map.scan.not_streamed")}` : nothing}</span
        >`;
    }

    private async scan(instanceId: string): Promise<void> {
        this.message = null;
        const params = {
            instance_id: instanceId,
            routes: view.routes,
            ...(view.skipOffline ? { skip_offline: true } : {}),
        };
        await this.call(
            "network_map/scan",
            params,
            (result) => {
                if (!(result as { started: boolean }).started)
                    this.message = { tone: "info", text: this.ctx.i18n.t("map.scan.joined") };
            },
            `${this.ctx.i18n.t("map.scan.failed")} `,
        );
    }

    private async cancel(taskId: string | null): Promise<void> {
        if (!taskId) return;
        // Not guarded by ``busy``: a cancel must get through while the scan call itself is running.
        this.busy = true;
        try {
            await this.ctx.store.client.call("task/cancel", { id: taskId });
        } catch (err) {
            this.message = { tone: "error", text: callErrorText(this.ctx, err) };
        } finally {
            this.busy = false;
        }
    }

    /** Send ``command``; a failure becomes the message of the view (after ``failed``). */
    private async call(
        command: string,
        params: Record<string, unknown>,
        done?: (result: unknown) => void,
        failed = "",
    ): Promise<void> {
        await this.whileBusy(async () => {
            try {
                done?.(await this.ctx.store.client.call(command, params));
            } catch (err) {
                this.message = { tone: "error", text: `${failed}${callErrorText(this.ctx, err)}` };
            }
        });
    }

    private async move(instanceId: string, detail: { ieee: string; x: number; y: number }): Promise<void> {
        try {
            await this.ctx.store.client.call("network_map/layout/move", {
                instance_id: instanceId,
                ...detail,
                pinned: true,
            });
        } catch (err) {
            this.canvas()?.revert(detail.ieee);
            this.message = { tone: "error", text: callErrorText(this.ctx, err) };
        }
    }

    /**
     * Keep the rest state of the force layout: one call per settling, only with
     * write permission and outside the replay. Without it the map settles again the same
     * way on the next opening (deterministic), so nothing is lost.
     */
    private async keepRest(instanceId: string, positions: RestPosition[]): Promise<void> {
        if (writeState(this.ctx) !== "write" || positions.length === 0) return;
        // The layout the rest state belongs to: the core drops it after a newer "Neu anordnen".
        const version = this.result()?.layout_version;
        try {
            await this.ctx.store.client.call("network_map/layout/settle", {
                instance_id: instanceId,
                positions,
                ...(version === undefined ? {} : { layout_version: version }),
            });
        } catch (err) {
            this.message = { tone: "error", text: callErrorText(this.ctx, err) };
        }
    }

    private async rearrange(instanceId: string): Promise<void> {
        // The view follows the new arrangement as it settles.
        await this.call("network_map/layout/reset", { instance_id: instanceId }, () => this.canvas()?.follow());
    }

    // -- tools: search, filters, neighbours ---------------------------------------------------

    private renderTools(
        data: NetworkMapResult,
        hitCount: number,
        selected: string | null,
        hits: MapNode[],
    ): TemplateResult {
        const { i18n } = this.ctx;
        const filters = view.filters;
        const set = (patch: Partial<MapFilters>) => {
            view.filters = { ...view.filters, ...patch };
            this.requestUpdate();
        };
        const routers = data.nodes
            .filter((n) => n.role === "router")
            .sort((a, b) => (a.name ?? a.ieee).localeCompare(b.name ?? b.ieee));
        const areas = areasOf(data.nodes);
        const index = selected ? hits.findIndex((n) => n.ieee === selected) : -1;
        const neighbors = this.neighbors();
        // One filter select with "all" first; the value "" removes the filter.
        const filter = (key: keyof MapFilters, items: ReadonlyArray<readonly [string, string]>) =>
            select(
                i18n.t(`map.filter.${key}`),
                String(filters[key] ?? ""),
                [["", i18n.t(`map.filter.${key}_all`)], ...items],
                (value) => set({ [key]: value }),
            );
        return html`<div class="toolbar">
            <input
                class="search"
                type="search"
                aria-label=${i18n.t("map.search")}
                placeholder=${i18n.t("map.search")}
                .value=${view.search}
                @input=${(e: Event) => {
                    view.search = inputValue(e);
                    const first = searchHits(data.nodes, view.search)[0];
                    if (first) this.select(first.ieee);
                    this.requestUpdate();
                }}
                @keydown=${(e: KeyboardEvent) => {
                    if (e.key !== "Enter" || hits.length === 0) return;
                    const next = hits[(index + 1) % hits.length];
                    if (next) this.select(next.ieee);
                }}
            />
            ${view.search.trim() ? html`<span class="count" aria-live="polite">${hitCount ? `${index + 1 > 0 ? index + 1 : 1}/${hitCount}` : i18n.t("map.no_hits")}</span>` : nothing}
            ${filter("role", [
                ["router", i18n.t("map.role.router")],
                ["end_device", i18n.t("map.role.end_device")],
            ])}
            ${filter(
                "category",
                categoryChoices(this.ctx.store.status.state.data?.instances ?? []).map(
                    (c) => [c, i18n.t(`diag.category.${c}`)] as const,
                ),
            )}
            ${filter(
                "router",
                routers.map((r) => [r.ieee, deviceName(i18n, r.name, r.ieee)] as const),
            )}
            ${filter("signal", [
                ["weak", i18n.t("map.filter.signal_weak")],
                ["unmeasured", i18n.t("map.filter.signal_unmeasured")],
            ])}
            ${
                areas.length
                    ? filter(
                          "area",
                          areas.map((a) => [a, a] as const),
                      )
                    : nothing
            }
            ${select(
                i18n.t("map.neighbors"),
                String(neighbors),
                [
                    ...NEIGHBOR_CHOICES.map((n) => [String(n), i18n.t("map.neighbors_n", { n })] as const),
                    ["all", i18n.t("map.neighbors_all")],
                ],
                (value) => {
                    this.ctx.platform.storage?.setItem(NEIGHBORS_KEY, value);
                    this.requestUpdate();
                },
            )}
            ${
                writeState(this.ctx) === "write"
                    ? html`<button class="btn secondary" ?disabled=${!!this.busy} @click=${() => void this.rearrange(data.instance_id)}>
                          ${i18n.t("map.rearrange")}
                      </button>`
                    : nothing
            }
        </div>`;
    }

    // -- detail ----------------------------------------------------------------------

    private nameOf(data: NetworkMapResult, ieee: string): string {
        const node = data.nodes.find((n) => n.ieee === ieee);
        if (node?.role === "coordinator") return this.ctx.i18n.t("map.role.coordinator");
        return deviceName(this.ctx.i18n, node?.name ?? null, ieee);
    }

    /** Name, role and state of a node for screen readers and the tooltip. */
    private describeNode(data: NetworkMapResult, n: MapNode): string {
        const { i18n } = this.ctx;
        const parts = [this.nameOf(data, n.ieee), i18n.t(`map.role.${n.role}`)];
        if (n.availability === "offline") parts.push(i18n.t("map.availability.offline"));
        if (n.unattached) parts.push(i18n.t(`map.unattached.${n.unattached}`));
        return parts.join(", ");
    }

    /** Tooltip of a connection: kind, LQI per reporting side, age. */
    private describeEdge(data: NetworkMapResult, e: MapEdge, rssiOf: Map<string, SafeRssi>): string {
        const { i18n } = this.ctx;
        const coordinator = data.nodes.find((n) => n.role === "coordinator")?.ieee;
        // Only the link to the coordinator: the RSSI belongs to that one radio link.
        const rssi = e.a === coordinator ? rssiOf.get(e.b) : e.b === coordinator ? rssiOf.get(e.a) : undefined;
        const ends = `${this.nameOf(data, e.a)} – ${this.nameOf(data, e.b)}`;
        const lqi = Object.entries(e.lqi_by)
            .map(([by, v]) => i18n.t("map.edge.lqi_by", { name: this.nameOf(data, by), lqi: v ?? "–" }))
            .join(", ");
        const at = e.lqi_at ?? e.observed_at;
        return [
            ends,
            i18n.t(`map.kind.${e.kind}`),
            e.measured ? lqi : i18n.t("map.style.unmeasured"),
            rssi ? i18n.t("map.edge.rssi", { value: i18n.withUnit(rssi.rssi, "unit.dbm") }) : "",
            at ? i18n.ago(at, this.now) : "",
        ]
            .filter(Boolean)
            .join(" · ");
    }

    private renderSummary(data: NetworkMapResult, shown: MapNode[]): TemplateResult {
        const { i18n } = this.ctx;
        const roles = { coordinator: 0, router: 0, end_device: 0, unknown: 0 };
        for (const n of data.nodes) roles[n.role] += 1;
        // With a filter: "x of y" (shown of all).
        const visible = { coordinator: 0, router: 0, end_device: 0, unknown: 0 };
        for (const n of shown) visible[n.role] += 1;
        const count = (role: "router" | "end_device") =>
            shown.length === data.nodes.length
                ? roles[role]
                : i18n.t("map.x_of_y", { x: visible[role], y: roles[role] });
        const offline = data.nodes.filter((n) => n.zone === "offline").length;
        return html`<h2>${i18n.t("map.summary")}</h2>
            ${facts(
                [
                    [i18n.t("map.role.router"), count("router")],
                    [i18n.t("map.role.end_device"), count("end_device")],
                    [
                        i18n.t("map.tables"),
                        data.tables.newest_at
                            ? i18n.t("map.tables_age", {
                                  count: data.tables.count,
                                  ago: i18n.ago(data.tables.newest_at, this.now),
                              })
                            : i18n.t("map.no_tables"),
                    ],
                    !!offline && [i18n.t("map.offline_zone"), offline],
                    !!data.rtg_unsupported && [i18n.t("map.rtg_unsupported"), data.rtg_unsupported],
                ],
                "",
            )}
            <p class="muted small">${i18n.t("map.select_hint")}</p>`;
    }

    private renderDetail(
        data: NetworkMapResult,
        node: MapNode,
        categories: ReadonlyMap<string, string>,
    ): TemplateResult {
        const { i18n } = this.ctx;
        const instanceId = data.instance_id;
        const category = categories.get(node.ieee);
        const table = node.table;
        const haLink = this.ctx.platform.deviceLink?.(node.ieee) ?? null;
        const diagnosis: Route = { view: "diagnosis", stop: "devices", instanceId, ieee: node.ieee };
        const device: Route = { view: "device", instanceId, ieee: node.ieee };
        return html`<h2>${this.nameOf(data, node.ieee)}</h2>
            ${facts(
                [
                    [i18n.t("map.detail.role"), i18n.t(`map.role.${node.role}`)],
                    (node.manufacturer || node.model) && [
                        i18n.t("map.detail.model"),
                        [node.manufacturer, node.model].filter(Boolean).join(" · "),
                    ],
                    [
                        i18n.t("map.detail.availability"),
                        html`${i18n.t(`map.availability.${node.availability ?? "unknown"}`)}${
                            node.last_seen
                                ? html` · ${i18n.t("map.detail.last_seen", { ago: i18n.ago(node.last_seen, this.now) })}`
                                : nothing
                        }`,
                    ],
                    category && [i18n.t("map.detail.diagnosis"), i18n.t(`diag.category.${category}`)],
                    node.area && [i18n.t("map.detail.area"), node.area],
                    node.role === "end_device" && [i18n.t("map.detail.parent"), this.parentValue(data, node)],
                    node.unattached && [i18n.t("map.detail.note"), i18n.t(`map.unattached.${node.unattached}`)],
                    [i18n.t("map.detail.path"), this.pathValue(data, node)],
                    [i18n.t("map.detail.neighbors"), i18n.t(`map.neighbor_state.${node.neighbor_state}`)],
                    table && [i18n.t("map.detail.table"), this.tableValue(node, table)],
                ],
                "",
            )}
            <div class="links">
                ${appLink(this.ctx, diagnosis, i18n.t("map.open_diagnosis"), "btn secondary")}
                ${appLink(this.ctx, device, i18n.t("map.open_device"), "btn secondary")}
                ${haLink ? html`<a class="btn secondary" href=${haLink} target="_top">${i18n.t("map.open_ha")}</a>` : nothing}
            </div>`;
    }

    /** Parent of an end device with its source, or why it is not known. */
    private parentValue(data: NetworkMapResult, node: MapNode): TemplateResult | string {
        const { i18n } = this.ctx;
        if (!node.parent?.value)
            return i18n.t(
                node.parent?.reliability === "contradictory"
                    ? "map.detail.parent_contradictory"
                    : "map.detail.parent_unknown",
            );
        return html`${this.nameOf(data, node.parent.value)}
            <span class="muted small"
                >(${i18n.t(`map.source.${node.parent.source ?? "unknown"}`)}${
                    node.parent.observed_at ? html`, ${i18n.ago(node.parent.observed_at, this.now)}` : nothing
                }${
                    // Same wording as the device page when a later frame contradicts the route record.
                    node.parent.reliability === "possibly_stale"
                        ? html`, <span data-parent-stale>${i18n.t("route.reliability.possibly_stale")}</span>`
                        : nothing
                })</span
            >`;
    }

    /** Path to the coordinator as a chain, with its kind and age. */
    private pathValue(data: NetworkMapResult, node: MapNode): TemplateResult | string {
        const { i18n } = this.ctx;
        const path = node.path;
        if (!path) return i18n.t("map.path.none");
        return html`<ol class="chain">
                ${path.nodes.map((ieee) => html`<li>${this.nameOf(data, ieee)}</li>`)}
            </ol>
            <span class="muted small"
                >${i18n.t(`map.path.${path.kind}`)} · ${i18n.ago(path.observed_at, this.now)}${
                    path.estimated ? html` · ${i18n.t("map.path.estimated")}` : nothing
                }${path.gap?.hops ? html` · ${i18n.t("map.path.gap", { hops: path.gap.hops })}` : nothing}</span
            >`;
    }

    /** State of the neighbour table and the routes of a router. */
    private tableValue(node: MapNode, table: NonNullable<MapNode["table"]>): TemplateResult {
        const { i18n } = this.ctx;
        return html`${
            table.last_query
                ? html`<strong>${i18n.t(`map.table.${table.last_query.status}`)}</strong>
                      (${table.last_query.reason}) · ${i18n.t("map.table.data_from")}`
                : i18n.t(`map.table.${table.status}`)
        } · ${i18n.t("map.table.entries", { n: table.neighbors })} ·
            ${table.exact === false ? i18n.t("map.table.at_or_before", { ago: i18n.ago(table.at, this.now) }) : i18n.ago(table.at, this.now)} · ${i18n.t(`map.source.${table.source}`)}
            ${table.routes_status !== "not_asked" ? html`<br />${i18n.t(`map.routes.${table.routes_status}`, { n: table.active_routes })}` : nothing}
            ${node.rtg_unsupported ? html`<br />${i18n.t("map.routes.remembered")}` : nothing}`;
    }
}
