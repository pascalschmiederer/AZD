// Home Assistant entry point: the custom panel element `azd-panel`.
// HA passes `hass`, `narrow`, `route` and `panel`; only this adapter reads them.

import { css, html, LitElement, nothing, type PropertyValues } from "lit";
import { HaClient, type HaConnection } from "./api/ha-client.ts";
import type { AzdApp } from "./components/app-shell.ts";
import { defineAll } from "./define.ts";
import { define, useHostElements } from "./platform/elements.ts";
import { type HaDevices, haDeviceLink } from "./platform/ha-devices.ts";
import { type Platform, safeStorage } from "./platform/platform.ts";

/** The part of HA's `hass` object the adapter uses. */
interface Hass {
    connection: HaConnection;
    language?: string;
    locale?: { language?: string };
    user?: { id?: string; is_admin?: boolean } | null;
    devices?: HaDevices;
    config?: { version?: string };
}

interface PanelInfo {
    url_path?: string;
    config?: Record<string, unknown>;
}

/** Whether HA's `ha-panel-custom` pads the panel by the safe area (HA 2026.11 without
 *  `handle_safe_area`): it then sets `padding-top: var(--safe-area-inset-top)` inline.
 *  HA may also set the padding later or through a style sheet, so the computed padding
 *  counts too when it covers the top inset. */
export function containerPadded(container: Element | null): boolean {
    if (!(container instanceof HTMLElement)) return false;
    if (container.style.paddingTop.includes("safe-area-inset-top")) return true;
    const inset = topInsetPx(container);
    if (inset <= 0) return false;
    const padding = Number.parseFloat(getComputedStyle(container).paddingTop) || 0;
    return padding >= inset - 0.5;
}

/** The top safe-area inset in pixels as HA names it (`--safe-area-inset-top`). */
function topInsetPx(near: HTMLElement): number {
    const probe = document.createElement("div");
    probe.style.cssText = "position:absolute;visibility:hidden;padding-top:var(--safe-area-inset-top, 0px)";
    near.append(probe);
    const px = Number.parseFloat(getComputedStyle(probe).paddingTop) || 0;
    probe.remove();
    return px;
}

export class AzdPanel extends LitElement {
    static override properties = {
        hass: { attribute: false },
        narrow: { type: Boolean },
        route: { attribute: false },
        panel: { attribute: false },
        platform: { state: true },
        padded: { type: Boolean, reflect: true },
    };
    hass: Hass | undefined;
    narrow = false;
    route: unknown;
    panel: PanelInfo | undefined;
    platform: Platform | null = null;
    /** HA's panel container already keeps clear of the safe area. */
    padded = false;
    private language = "";
    private containerObserver: MutationObserver | null = null;

    static override styles = css`
        :host {
            display: block;
            height: 100vh;
            height: 100dvh;
        }
        :host([padded]) {
            --azd-host-inset: calc(var(--safe-area-inset-top, 0px) + var(--safe-area-inset-bottom, 0px));
            height: calc(100vh - var(--azd-host-inset));
            height: calc(100dvh - var(--azd-host-inset));
        }
    `;

    override connectedCallback(): void {
        super.connectedCallback();
        this.watchContainer();
        this.setup();
    }

    /** HA can pad its container after the panel was attached: follow its style and class. */
    private watchContainer(): void {
        const container = this.parentElement;
        this.padded = containerPadded(container);
        this.containerObserver?.disconnect();
        if (!container || typeof MutationObserver === "undefined") return;
        this.containerObserver = new MutationObserver(() => {
            const padded = containerPadded(container);
            if (padded !== this.padded) this.padded = padded;
        });
        this.containerObserver.observe(container, { attributes: true, attributeFilter: ["style", "class"] });
    }

    override disconnectedCallback(): void {
        super.disconnectedCallback();
        this.containerObserver?.disconnect();
        this.containerObserver = null;
        // Leaving the panel: no subscription, timer or listener stays behind.
        this.platform?.client.close();
        this.platform = null;
    }

    protected override willUpdate(changed: PropertyValues<this>): void {
        if (changed.has("hass")) {
            this.setup();
            const language = this.currentLanguage();
            if (language !== this.language) {
                this.language = language;
                this.renderRoot?.querySelector<AzdApp>("azd-app")?.requestUpdate();
            }
        }
    }

    private currentLanguage(): string {
        return this.hass?.locale?.language || this.hass?.language || "en";
    }

    private setup(): void {
        const hass = this.hass;
        if (this.platform || !hass || !this.isConnected) return;
        useHostElements(true);
        const panel = this;
        const client = new HaClient(hass.connection);
        this.language = this.currentLanguage();
        this.platform = {
            userKey: this.hass?.user?.id ?? "",
            client,
            basePath: `/${this.panel?.url_path ?? "azd"}`,
            get language() {
                return panel.currentLanguage();
            },
            get canWrite() {
                return panel.hass?.user?.is_admin === true;
            },
            get narrow() {
                return panel.narrow;
            },
            get hostVersion() {
                return panel.hass?.config?.version;
            },
            storage: safeStorage(),
            announceLocation(replace: boolean) {
                window.dispatchEvent(new CustomEvent("location-changed", { detail: { replace } }));
            },
            deviceLink(ieee: string) {
                return haDeviceLink(panel.hass?.devices, ieee);
            },
            toggleHostMenu() {
                panel.dispatchEvent(new CustomEvent("hass-toggle-menu", { bubbles: true, composed: true }));
            },
        };
    }

    override render() {
        if (!this.platform) return nothing;
        // Not padded (HA with handle_safe_area or without the padding): the app keeps clear itself.
        return html`<azd-app embedded ?inset=${!this.padded} .platform=${this.platform} .narrow=${this.narrow}></azd-app>`;
    }
}

defineAll();
define("azd-panel", AzdPanel);
