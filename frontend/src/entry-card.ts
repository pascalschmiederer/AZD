// Lovelace card "AZD Netzwerkkarte" (HA only): the last stored topology of one
// instance, read-only. It never starts a scan, is readable for every HA user and
// follows profile changes without reloading (the core recomputes weak lines; the card
// reads again on diagnostics_changed). Removing the card ends its subscription.
// Loaded by HA through frontend.add_extra_js_url (custom_components/azd/panel.py), no
// manually created resource.

import { css, html, LitElement, nothing, type PropertyValues } from "lit";
import { HaClient, type HaConnection } from "./api/ha-client.ts";
import type { NetworkMapResult } from "./api/network-map-types.ts";
import type { ApiEvent } from "./api/types.ts";
import { onPlainClick } from "./components/links.ts";
import { AzdMapCanvas } from "./components/map-canvas.ts";
import { loadMessages, Translator } from "./i18n.ts";
import { define, defineElements, useHostElements } from "./platform/elements.ts";
import { type HaDevices, haDeviceLink } from "./platform/ha-devices.ts";
import { mapLegend, mapLegendStyles } from "./views/map-legend.ts";

interface Hass {
    connection: HaConnection;
    language?: string;
    locale?: { language?: string };
    devices?: HaDevices;
}

export interface CardConfig {
    type: string;
    /** Instance; the first one when missing. */
    instance_id?: string;
    /** Neighbour links per router (1-20 or "all"), 3 when missing. */
    neighbors?: number | "all";
    /** Height of the drawing in px (200-1200). */
    height?: number;
    title?: string;
}

/** Events after which the card reads again (debounced like the app store). */
const MAP_EVENTS = new Set(["network_map_changed", "diagnostics_changed", "diagnosis_updated"]);
const DEBOUNCE_MS = 500;
const PANEL_PATH = "/azd";

/** Checked config; throws like HA expects for an invalid card configuration. */
export function checkConfig(config: unknown): CardConfig {
    if (!config || typeof config !== "object") throw new Error("Invalid configuration");
    const c = config as Record<string, unknown>;
    if (
        c.instance_id !== undefined &&
        (typeof c.instance_id !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(c.instance_id))
    )
        throw new Error("instance_id must be an instance id");
    const n = c.neighbors;
    if (n !== undefined && n !== "all" && !(typeof n === "number" && Number.isInteger(n) && n >= 1 && n <= 20))
        throw new Error('neighbors must be 1-20 or "all"');
    const h = c.height;
    if (h !== undefined && !(typeof h === "number" && h >= 200 && h <= 1200))
        throw new Error("height must be 200-1200");
    if (c.title !== undefined && typeof c.title !== "string") throw new Error("title must be text");
    return { ...(c as unknown as CardConfig) };
}

export class AzdNetworkMapCard extends LitElement {
    static override properties = {
        hass: { attribute: false },
        data: { state: true },
        error: { state: true },
        selected: { state: true },
        i18n: { state: true },
    };
    hass: Hass | undefined;
    data: NetworkMapResult | null = null;
    error: string | null = null;
    selected: string | null = null;
    i18n: Translator | null = null;
    private config: CardConfig = { type: "custom:azd-network-map-card" };
    private client: HaClient | null = null;
    private unsubscribe: (() => void) | null = null;
    private timer: ReturnType<typeof setTimeout> | null = null;
    private instanceId: string | null = null;
    private language = "";
    private loading = false;
    /** A read was asked for while one ran: read once more afterwards. */
    private again = false;
    /** Changes with every new configuration; older answers are dropped. */
    private generation = 0;
    private stopLink: (() => void) | null = null;

    static override styles = [
        mapLegendStyles,
        css`
            :host {
                display: block;
            }
            .stage {
                position: relative;
                height: var(--azd-map-height, 360px);
                border-radius: 8px;
                overflow: hidden;
                border: 1px solid var(--divider-color, #e0e0e0);
            }
            .foot {
                display: flex;
                flex-wrap: wrap;
                gap: 6px 12px;
                align-items: center;
                margin-top: 8px;
                font-size: 0.9rem;
                color: var(--secondary-text-color, #616161);
            }
            .foot a {
                /* Underlined text colour: readable on every theme (primary colour is too light). */
                color: var(--primary-text-color, #212121);
                text-decoration: underline;
            }
            .error {
                color: var(--error-color, #db4437);
            }
        `,
    ];

    setConfig(config: unknown): void {
        this.config = checkConfig(config);
        this.instanceId = this.config.instance_id ?? null;
        this.data = null;
        this.generation += 1;
        if (this.client) void this.load();
    }

    getCardSize(): number {
        return Math.ceil((this.config.height ?? 360) / 50) + 2;
    }

    static getStubConfig(): Partial<CardConfig> {
        return {};
    }

    override connectedCallback(): void {
        // Inside HA: ha-card and ha-svg-icon render (set here, not on import).
        useHostElements(true);
        super.connectedCallback();
        this.start();
    }

    override disconnectedCallback(): void {
        super.disconnectedCallback();
        // A removed card ends its subscription.
        this.unsubscribe?.();
        this.unsubscribe = null;
        this.stopLink?.();
        this.stopLink = null;
        this.client?.close();
        this.client = null;
        if (this.timer) clearTimeout(this.timer);
        this.timer = null;
    }

    protected override willUpdate(changed: PropertyValues<this>): void {
        // CSSOM instead of a style attribute (no inline styles; the test harness enforces a strict CSP).
        this.style.setProperty("--azd-map-height", `${this.config.height ?? 360}px`);
        if (changed.has("hass")) {
            this.start();
            const language = this.hass?.locale?.language || this.hass?.language || "en";
            if (language !== this.language) {
                this.language = language;
                void loadMessages(language).then(({ language: lang, messages }) => {
                    this.i18n = new Translator(lang, messages);
                });
            }
        }
    }

    /** Subscribe and read once; nothing is sent to the Zigbee network. */
    private start(): void {
        if (this.client || !this.hass || !this.isConnected) return;
        this.client = new HaClient(this.hass.connection);
        this.unsubscribe = this.client.subscribe((event) => this.onEvent(event));
        // Back after a lost HA connection: read again (changes may have been missed).
        this.stopLink = this.client.onLink((state) => {
            if (state === "connected") void this.load();
        });
        void this.load();
    }

    private onEvent(event: ApiEvent): void {
        if (!MAP_EVENTS.has(event.type)) return;
        const instance = event.data.instance_id;
        if (typeof instance === "string" && instance && this.instanceId && instance !== this.instanceId) return;
        if (this.timer) return;
        this.timer = setTimeout(() => {
            this.timer = null;
            void this.load();
        }, DEBOUNCE_MS);
    }

    private async load(): Promise<void> {
        const client = this.client;
        if (!client) return;
        if (this.loading) {
            this.again = true;
            return;
        }
        this.loading = true;
        const generation = this.generation;
        try {
            if (!this.instanceId) {
                const status = await client.call<{ instances: Array<{ id: string }> }>("system/status");
                this.instanceId = status.instances[0]?.id ?? null;
            }
            if (!this.instanceId) {
                this.error = "no_instance";
                return;
            }
            const data = await client.call<NetworkMapResult>("network_map/get", {
                instance_id: this.instanceId,
                neighbors: this.config.neighbors ?? 3,
            });
            if (generation !== this.generation) return;
            this.data = data;
            this.error = null;
        } catch (err) {
            if (generation === this.generation) this.error = err instanceof Error ? err.message : String(err);
        } finally {
            this.loading = false;
            if (this.again || generation !== this.generation) {
                this.again = false;
                void this.load();
            }
        }
    }

    private open(event: MouseEvent, href: string): void {
        onPlainClick(event, () => {
            window.history.pushState(null, "", href);
            window.dispatchEvent(new CustomEvent("location-changed", { detail: { replace: false } }));
        });
    }

    override render() {
        const zha = this.data?.nodes.some((n) => n.table?.source === "zha_topology");
        const i18n = zha ? this.i18n?.forZha() : this.i18n;
        if (!i18n) return nothing;
        const data = this.data;
        const title = this.config.title ?? i18n.t("map.card.title");
        let body: unknown;
        if (this.error && !data) {
            body = html`<p class="error" role="alert">
                ${this.error === "no_instance" ? i18n.t("devices.no_instances") : i18n.t("map.load_failed")}
            </p>`;
        } else if (!data) {
            body = html`<p aria-busy="true">${i18n.t("state.loading")}</p>`;
        } else {
            const node = data.nodes.find((n) => n.ieee === this.selected);
            const panel = `${PANEL_PATH}/map/${data.instance_id}${node ? `/${node.ieee}` : ""}`;
            const haLink = node ? haDeviceLink(this.hass?.devices, node.ieee) : null;
            body = html`<div class="stage">
                    <azd-map-canvas
                        .nodes=${data.nodes}
                        .edges=${data.edges}
                        .selected=${this.selected}
                        label=${i18n.t("map.canvas_label", { nodes: data.nodes.length, edges: data.edges.length })}
                        @node-select=${(e: CustomEvent<{ ieee: string | null }>) => {
                            this.selected = e.detail.ieee;
                        }}
                    ></azd-map-canvas>
                </div>
                ${mapLegend(i18n, data.edges)}
                <div class="foot">
                    ${node ? html`<strong>${node.name ?? node.ieee}</strong>` : nothing}
                    <span
                        >${
                            data.tables.newest_at
                                ? i18n.t("map.tables_age", {
                                      count: data.tables.count,
                                      ago: i18n.ago(data.tables.newest_at),
                                  })
                                : i18n.t("map.no_tables")
                        }</span
                    >
                    <a href=${panel} @click=${(e: MouseEvent) => this.open(e, panel)}>${i18n.t("map.card.open")}</a>
                    ${haLink ? html`<a href=${haLink} @click=${(e: MouseEvent) => this.open(e, haLink)}>${i18n.t("map.open_ha")}</a>` : nothing}
                </div>`;
        }
        return html`<azd-card heading=${title}>${body}</azd-card>`;
    }
}

defineElements();
define("azd-map-canvas", AzdMapCanvas);
define("azd-network-map-card", AzdNetworkMapCard);

// Card picker of the dashboard editor.
const host = window as unknown as { customCards?: Array<Record<string, unknown>> };
host.customCards = host.customCards ?? [];
const cards = host.customCards;
if (!cards.some((c) => c.type === "azd-network-map-card")) {
    cards.push({
        type: "azd-network-map-card",
        name: "AZD Netzwerkkarte / network map",
        description: "Zigbee network map of AZD (read-only, last stored state).",
        preview: false,
    });
}
