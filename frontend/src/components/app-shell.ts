// App shell of the HA panel: AZD navigation, header, routing, data store,
// connection notice. Gets everything host-specific through the Platform object.

import { css, html, LitElement, nothing, type PropertyValues, type TemplateResult } from "lit";
import type { LinkState } from "../api/client.ts";
import type { MetricPeriod } from "../api/metrics-types.ts";
import type { TaskList } from "../api/types.ts";
import { type AppContext, chosenInstances, type Feature, hasFeature, isZha } from "../context.ts";
import { Store } from "../data/store.ts";
import { loadMessages, Translator } from "../i18n.ts";
import {
    mdiArrowLeft,
    mdiCloudOffOutline,
    mdiCogOutline,
    mdiDevices,
    mdiDotsHorizontal,
    mdiFormatListChecks,
    mdiGraphOutline,
    mdiMapMarkerPath,
    mdiMenu,
    mdiRefresh,
    mdiRouterWireless,
    mdiSineWave,
    mdiSpeedometer,
    mdiStethoscope,
    mdiTextBoxOutline,
    mdiTimelineTextOutline,
    mdiTimerOutline,
    mdiViewDashboardOutline,
} from "../icons.ts";
import { CACHE_PREFIX, type Platform } from "../platform/platform.ts";
import { Navigator, parentRoute, parsePath, type Route, routePath, type ViewId } from "../router.ts";
import { shared } from "../styles.ts";
import { choosePeriod, PERIOD_EVENT, periodPicker, periodSelect, storedPeriod } from "../views/metric-cards.ts";
import { taskProgress, taskTypeLabel } from "../views/tasks.ts";
import { backdropClose } from "./backdrop.ts";
import type { AzdConfirmDialog } from "./confirm-dialog.ts";
import { onPlainClick } from "./links.ts";
import { banner } from "./ui.ts";

/** Views in the bottom bar on phones (the rest is under "Mehr"). */
const BAR_KEYS: readonly string[] = ["nav.overview", "nav.devices", "nav.routers", "nav.diagnosis"];

/** Views whose content follows the period; the header shows the period control there. */
const PERIOD_VIEWS: ReadonlyArray<Route["view"]> = ["overview", "diagnosis", "device"];

/** Views that need one of these features; without it they leave the navigation (ZHA). */
const VIEW_FEATURES: Partial<Record<ViewId, readonly Feature[]>> = {
    performance: ["response_times"],
    radio: ["energy_scan"],
    tests: ["active_tests"],
    tasks: ["active_tests", "device_read", "energy_scan", "map_scan"],
    log: ["backend_log"],
};

export class AzdApp extends LitElement {
    static override properties = {
        platform: { attribute: false },
        narrow: { type: Boolean, reflect: true },
        route: { state: true },
        rev: { state: true },
        i18n: { state: true },
        link: { state: true },
        instanceId: { state: true },
        refreshing: { state: true },
        period: { state: true },
        performancePeriod: { state: true },
    };
    platform!: Platform;
    narrow = false;
    route: Route = { view: "overview" };
    rev = 0;
    i18n: Translator | null = null;
    link: LinkState = "connecting";
    instanceId: string | undefined = undefined;
    refreshing = false;
    /** Period of the page, shown in the header next to "Aktualisieren" (one control). */
    period: MetricPeriod = "24h";
    /** Period of the page "Performance", which only reaches as far back as raw values. */
    performancePeriod: MetricPeriod = "24h";

    private store: Store | null = null;
    private attachedTo: Platform | null = null;
    private navigator: Navigator | null = null;
    private readonly scrollPositions = new Map<string, number>();
    private unlisten: Array<() => void> = [];
    private loadingLanguage = "";
    private readonly onLocation = () => this.readLocation();
    private readonly onPeriod = (e: Event) => {
        this.period = (e as CustomEvent<MetricPeriod>).detail;
    };

    static override styles = [
        shared,
        css`
            :host {
                height: 100%;
                min-height: 100%;
                background: var(--primary-background-color, #f5f7fa);
                /* Safe area: applied exactly once. HA names the insets in
                   --safe-area-inset-*; elsewhere env() holds them. */
                --azd-inset-top: var(--safe-area-inset-top, env(safe-area-inset-top, 0px));
                --azd-inset-bottom: var(--safe-area-inset-bottom, env(safe-area-inset-bottom, 0px));
            }
            :host([embedded]:not([inset])) {
                /* HA's panel container is padded already (azd-panel checks that). */
                --azd-inset-top: 0px;
                --azd-inset-bottom: 0px;
            }
            .shell {
                display: flex;
                height: 100%;
                min-height: 100vh;
                min-height: 100dvh;
            }
            :host([embedded]) .shell {
                /* ha-panel-custom has no height of its own, so 100% would collapse to the
                   content; the panel always fills the viewport below nothing (own header). */
                min-height: 0;
                height: calc(100vh - var(--azd-host-inset, 0px));
                height: calc(100dvh - var(--azd-host-inset, 0px));
            }
            aside {
                width: 232px;
                flex: none;
                display: flex;
                flex-direction: column;
                gap: 4px;
                padding: 16px 12px calc(16px + var(--azd-inset-bottom));
                background: var(--sidebar-background-color, var(--card-background-color, #fff));
                border-right: 1px solid var(--divider-color, #e0e0e0);
            }
            .brand {
                display: flex;
                align-items: center;
                gap: 10px;
                padding: 4px 8px 20px;
                font-size: 1.5rem;
                font-weight: 700;
                color: var(--primary-text-color, #212121);
                --azd-icon-size: 36px;
            }
            .brand azd-icon {
                color: var(--primary-color, #03a9f4);
            }
            aside a {
                display: flex;
                align-items: center;
                gap: 14px;
                min-height: 44px;
                padding: 0 12px;
                border-radius: 10px;
                color: var(--sidebar-text-color, var(--primary-text-color, #212121));
                text-decoration: none;
                font-size: 1rem;
            }
            aside a azd-icon {
                color: var(--sidebar-icon-color, var(--secondary-text-color, #616161));
            }
            aside a[aria-current="page"] {
                background: var(--sidebar-selected-background-color, rgba(3, 169, 244, 0.12));
                color: var(--primary-color, #03a9f4);
                font-weight: 500;
            }
            aside a[aria-current="page"] azd-icon {
                color: var(--primary-color, #03a9f4);
            }
            aside a .count {
                margin-left: auto;
                min-width: 22px;
                padding: 0 7px;
                border-radius: 11px;
                background: var(--primary-color, #03a9f4);
                color: var(--text-primary-color, #fff);
                font-size: 0.8rem;
                line-height: 22px;
                text-align: center;
            }
            a.task-chip {
                display: inline-flex;
                align-items: center;
                gap: 6px;
                min-height: 32px;
                padding: 2px 12px;
                border-radius: 16px;
                border: 1px solid color-mix(in srgb, var(--primary-color, #03a9f4) 45%, transparent);
                background: color-mix(in srgb, var(--primary-color, #03a9f4) 10%, var(--card-background-color, #fff));
                color: var(--primary-color, #03a9f4);
                text-decoration: none;
                font-size: 0.9rem;
                white-space: nowrap;
                max-width: 100%;
                overflow: hidden;
                text-overflow: ellipsis;
                --azd-icon-size: 16px;
            }
            aside .spacer {
                flex: 1;
            }
            .main {
                flex: 1;
                min-width: 0;
                display: flex;
                flex-direction: column;
                height: 100vh;
                height: 100dvh;
            }
            :host([embedded]) .main {
                height: 100%;
            }
            header {
                display: flex;
                align-items: center;
                gap: 8px;
                min-height: 64px;
                padding: calc(8px + var(--azd-inset-top)) 24px 8px;
                flex-wrap: wrap;
            }
            header h1 {
                margin: 0;
                font-size: 1.75rem;
                font-weight: 700;
                line-height: 1.2;
                flex: 1 1 auto;
                min-width: 0;
                overflow: hidden;
                text-overflow: ellipsis;
                white-space: nowrap;
            }
            header .tools {
                display: flex;
                align-items: center;
                gap: 8px;
                flex-wrap: wrap;
            }
            select.plain {
                min-height: 40px;
                width: auto;
                max-width: 220px;
            }
            /* Period on phones: one compact select in the title line instead of the buttons. */
            select.period-select {
                display: none;
                flex: none;
                min-height: 40px;
                padding: 6px 8px 6px 12px;
                border-radius: 20px;
                color: var(--primary-color, #03a9f4);
            }
            /* Phones: bottom bar with the main views and "Mehr" (sheet with the rest). */
            .bottom-nav {
                display: none;
                flex: none;
                border-top: 1px solid var(--divider-color, #e0e0e0);
                background: var(--card-background-color, var(--primary-background-color, #fff));
                padding-bottom: var(--azd-inset-bottom);
            }
            .bottom-nav a,
            .bottom-nav button {
                flex: 1 1 0;
                min-width: 0;
                display: flex;
                flex-direction: column;
                align-items: center;
                gap: 2px;
                padding: 6px 2px 8px;
                border: 0;
                background: none;
                font: inherit;
                font-size: 0.75rem;
                color: var(--secondary-text-color, #616161);
                text-decoration: none;
                cursor: pointer;
                position: relative;
            }
            .bottom-nav .pill {
                display: flex;
                align-items: center;
                justify-content: center;
                width: 56px;
                height: 30px;
                border-radius: 15px;
                --azd-icon-size: 22px;
            }
            .bottom-nav .label {
                max-width: 100%;
                overflow: hidden;
                text-overflow: ellipsis;
                white-space: nowrap;
            }
            .bottom-nav [aria-current="page"] {
                color: var(--primary-color, #03a9f4);
            }
            .bottom-nav [aria-current="page"] .pill {
                background: var(--sidebar-selected-background-color, rgba(3, 169, 244, 0.12));
            }
            .bottom-nav .count {
                position: absolute;
                top: 2px;
                left: calc(50% + 10px);
                min-width: 16px;
                padding: 0 4px;
                border-radius: 8px;
                background: var(--primary-color, #03a9f4);
                color: var(--text-primary-color, #fff);
                font-size: 0.7rem;
                line-height: 16px;
            }
            dialog.more {
                position: fixed;
                inset: auto 0 calc(64px + var(--azd-inset-bottom)) 0;
                margin: 0;
                width: 100%;
                max-width: 100%;
                box-sizing: border-box;
                border: 0;
                border-radius: 20px 20px 0 0;
                padding: 10px 8px 8px;
                background: var(--card-background-color, var(--primary-background-color, #fff));
                color: var(--primary-text-color, #212121);
            }
            dialog.more::backdrop {
                background: rgba(0, 0, 0, 0.5);
            }
            dialog.more .grip {
                display: block;
                width: 36px;
                height: 4px;
                margin: 0 auto 6px;
                border-radius: 2px;
                background: var(--divider-color, #9e9e9e);
            }
            dialog.more a {
                display: flex;
                align-items: center;
                gap: 14px;
                min-height: 48px;
                padding: 0 14px;
                border-radius: 12px;
                color: var(--primary-text-color, #212121);
                text-decoration: none;
                --azd-icon-size: 22px;
            }
            dialog.more a[aria-current="page"] {
                background: var(--sidebar-selected-background-color, rgba(3, 169, 244, 0.12));
                color: var(--primary-color, #03a9f4);
            }
            dialog.more a .count {
                margin-left: auto;
                min-width: 22px;
                padding: 0 7px;
                border-radius: 11px;
                background: var(--primary-color, #03a9f4);
                color: var(--text-primary-color, #fff);
                font-size: 0.8rem;
                line-height: 22px;
                text-align: center;
            }
            .content {
                /* containing block for absolutely positioned helpers (visually-hidden), so they scroll with the content */
                position: relative;
                flex: 1;
                overflow-y: auto;
                overscroll-behavior: contain;
                padding: 0 24px calc(24px + var(--azd-inset-bottom));
            }
            .notices {
                display: flex;
                flex-direction: column;
                gap: 12px;
                margin-bottom: 16px;
            }
            .notices:empty {
                display: none;
            }
            .spin {
                animation: spin 1s linear infinite;
            }
            @keyframes spin {
                to {
                    transform: rotate(360deg);
                }
            }
            .loading {
                padding: 48px;
                text-align: center;
            }
            @media (max-width: 870px) {
                aside {
                    display: none;
                }
                .bottom-nav {
                    display: flex;
                }
                header {
                    padding-left: 8px;
                    padding-right: 8px;
                }
                /* One line: menu, back, title, period, refresh; the instance below. */
                header .refresh,
                header select.period-select {
                    order: 1;
                }
                header select.period-select {
                    display: block;
                }
                header .tools .periods {
                    display: none;
                }
                header .tools {
                    order: 2;
                    flex-basis: 100%;
                }
                header .tools:not(:has(select)) {
                    display: none;
                }
                header h1 {
                    font-size: 1.35rem;
                }
                .content {
                    padding-left: 12px;
                    padding-right: 12px;
                    padding-bottom: 24px;
                }
                a.task-chip {
                    display: none;
                }
            }
            @media (max-width: 600px) {
                .refresh {
                    padding: 6px;
                    min-width: 0;
                }
                .refresh-label {
                    display: none;
                }
            }
        `,
    ];

    override connectedCallback(): void {
        super.connectedCallback();
        window.addEventListener(PERIOD_EVENT, this.onPeriod);
        if (!this.platform) return;
        this.attach();
    }

    override disconnectedCallback(): void {
        super.disconnectedCallback();
        window.removeEventListener(PERIOD_EVENT, this.onPeriod);
        this.detach();
    }

    protected override willUpdate(changed: PropertyValues<this>): void {
        if (changed.has("platform") && this.platform && this.isConnected) {
            // A new platform (panel re-attached in HA) replaces the old client and store.
            if (this.store && this.attachedTo !== this.platform) this.detach();
            if (!this.store) this.attach();
        }
        if (this.platform && this.platform.language !== this.loadingLanguage)
            void this.loadLanguage(this.platform.language);
    }

    /** "Mehr" sheet on phones: the route chosen there, applied once its history entry is gone. */
    private moreTarget: Route | null = null;
    private moreOpen = false;
    /** A tap beside the sheet (on the backdrop) closes it, like the side panels. */
    private readonly moreBeside = backdropClose(() => this.closeMore());

    private moreDialog(): HTMLDialogElement | null {
        return this.renderRoot.querySelector<HTMLDialogElement>("dialog.more");
    }

    private openMore(): void {
        const dialog = this.moreDialog();
        if (!dialog || dialog.open) return;
        dialog.showModal();
        this.moreOpen = true;
        // Back closes the sheet (an own history entry, like the confirmation dialog).
        history.pushState({ ...(history.state ?? {}), azdDialog: true }, "");
        window.addEventListener("popstate", this.onMorePop);
    }

    /** Close the sheet; ``target`` is navigated to after its history entry is removed. */
    private closeMore(target: Route | null = null): void {
        if (!this.moreOpen) return;
        this.moreTarget = target;
        if ((history.state as { azdDialog?: boolean } | null)?.azdDialog) history.back();
        else this.onMorePop();
    }

    private readonly onMorePop = (): void => {
        window.removeEventListener("popstate", this.onMorePop);
        this.moreOpen = false;
        const dialog = this.moreDialog();
        if (dialog?.open) dialog.close();
        const target = this.moreTarget;
        this.moreTarget = null;
        if (target) this.navigate(target);
        else this.renderRoot.querySelector<HTMLElement>(".bottom-nav [data-more]")?.focus();
    };

    /** Start data, history and link handling (also after the panel was re-attached). */
    private attach(): void {
        if (this.store) return;
        const platform = this.platform;
        this.attachedTo = platform;
        this.period = storedPeriod(platform.storage ?? undefined);
        this.navigator = new Navigator(
            history,
            () => location.pathname,
            (replace) => platform.announceLocation(replace),
        );
        const store = new Store(
            platform.client,
            // The key keeps the former platform part "ha.", so cached snapshots stay valid.
            `${CACHE_PREFIX}ha.${platform.userKey ?? ""}`,
            platform.storage,
        );
        this.store = store;
        this.link = platform.client.link;
        const bump = () => {
            this.rev += 1;
        };
        this.unlisten = [
            ...store.sources.map((source) => source.onChange(bump)),
            platform.client.onLink((state) => {
                this.link = state;
            }),
        ];
        window.addEventListener("popstate", this.onLocation);
        window.addEventListener("location-changed", this.onLocation);
        this.unlisten.push(() => {
            window.removeEventListener("popstate", this.onLocation);
            window.removeEventListener("location-changed", this.onLocation);
        });
        this.readLocation();
        // Running tasks: count in the navigation and the chip in the header.
        this.unlisten.push(store.query<TaskList>("task/list").onChange(bump));
        store.start();
    }

    private detach(): void {
        for (const stop of this.unlisten.splice(0)) stop();
        this.store?.stop();
        this.store = null;
        this.attachedTo = null;
    }

    private async loadLanguage(code: string): Promise<void> {
        this.loadingLanguage = code;
        const { language, messages } = await loadMessages(code);
        if (this.loadingLanguage !== code) return;
        this.i18n = new Translator(language, messages);
    }

    private readLocation(): void {
        const { route, known } = parsePath(location.pathname, this.platform.basePath);
        if (!known) this.navigator?.replace(routePath(route, this.platform.basePath));
        const before = routePath(this.route, this.platform.basePath);
        const content = this.renderRoot?.querySelector(".content");
        if (content) this.scrollPositions.set(before, content.scrollTop);
        this.route = route;
        const after = routePath(route, this.platform.basePath);
        void this.restoreScroll(after);
    }

    /** The view below renders in its own update cycle; restoring earlier would clamp the position to 0. */
    private async restoreScroll(path: string): Promise<void> {
        await this.updateComplete;
        const target = this.renderRoot.querySelector(".content");
        if (!target) return;
        const view = target.querySelector("[data-view]") as (Element & { updateComplete?: Promise<unknown> }) | null;
        if (view?.updateComplete) await view.updateComplete;
        target.scrollTop = this.scrollPositions.get(path) ?? 0;
    }

    navigate(route: Route): void {
        this.navigator?.go(routePath(route, this.platform.basePath));
        this.readLocation();
    }

    private up(): void {
        const parent = parentRoute(this.route);
        if (parent) this.leave(parent);
    }

    /** Go to ``route`` without growing the history: back when it is the previous entry. */
    private leave(route: Route): void {
        this.navigator?.up(routePath(route, this.platform.basePath));
        this.readLocation();
    }

    private async refresh(): Promise<void> {
        if (this.refreshing || !this.store) return;
        this.refreshing = true;
        try {
            await this.store.refreshAll();
        } finally {
            this.refreshing = false;
        }
    }

    private context(): AppContext | null {
        const store = this.store;
        const i18n = this.i18n;
        if (!store || !i18n) return null;
        const root = this.renderRoot;
        return {
            platform: this.platform,
            store,
            i18n: this.textsOf(i18n),
            get dialog() {
                return root.querySelector("azd-confirm-dialog") as AzdConfirmDialog;
            },
            instanceId: this.instanceId,
            navigate: (route) => this.navigate(route),
            leave: (route) => this.leave(route),
        };
    }

    /** Texts of the shown page: the ones for ZHA when it shows nothing but ZHA. */
    private textsOf(i18n: Translator): Translator {
        const all = this.store?.status.state.data?.instances ?? [];
        const id = this.route.instanceId ?? this.instanceId;
        const shown = id ? all.filter((i) => i.id === id) : all;
        return shown.length && shown.every(isZha) ? i18n.forZha() : i18n;
    }

    /** Whether any instance offers what the page needs; ``true`` until the status is known. */
    private offered(view: ViewId): boolean {
        const needed = VIEW_FEATURES[view];
        const all = this.store?.status.state.data?.instances ?? [];
        return !needed || all.length === 0 || all.some((i) => needed.some((f) => hasFeature(i, f)));
    }

    private choosePeriod_(period: MetricPeriod): void {
        this.period = period;
        choosePeriod(this.platform.storage, period, this);
    }

    private link_(event: MouseEvent, route: Route): void {
        onPlainClick(event, () => this.navigate(route));
    }

    override render(): TemplateResult {
        const i18n = this.i18n && this.textsOf(this.i18n);
        if (!i18n || !this.store) {
            return html`<div class="loading" aria-busy="true"><azd-icon class="spin" .path=${mdiRefresh}></azd-icon></div>
                <azd-confirm-dialog></azd-confirm-dialog>`;
        }
        const ctx = this.context();
        const base = this.platform.basePath;
        const all: Array<{ route: Route; key: string; icon: string }> = [
            { route: { view: "overview" }, key: "nav.overview", icon: mdiViewDashboardOutline },
            { route: { view: "devices", tab: "list" }, key: "nav.devices", icon: mdiDevices },
            // Router page = stop "Router" of the diagnosis with an own entry.
            { route: { view: "diagnosis", stop: "routers" }, key: "nav.routers", icon: mdiRouterWireless },
            { route: { view: "diagnosis", stop: "devices" }, key: "nav.diagnosis", icon: mdiStethoscope },
            { route: { view: "performance" }, key: "nav.performance", icon: mdiTimerOutline },
            { route: { view: "map" }, key: "nav.map", icon: mdiMapMarkerPath },
            { route: { view: "radio" }, key: "nav.radio", icon: mdiSineWave },
            // Active tests: device, network, wake-up and end-to-end tests.
            { route: { view: "tests" }, key: "nav.tests", icon: mdiSpeedometer },
            { route: { view: "tasks", tasksTab: "running" }, key: "nav.tasks", icon: mdiFormatListChecks },
            { route: { view: "events" }, key: "nav.events", icon: mdiTimelineTextOutline },
        ];
        // Zigbee2MQTT log only with the write permission (MQTT payloads).
        if (this.platform.canWrite) all.push({ route: { view: "log" }, key: "nav.log", icon: mdiTextBoxOutline });
        const items = all.filter((item) => this.offered(item.route.view));
        const settings = { route: { view: "settings" } as Route, key: "nav.settings", icon: mdiCogOutline };
        const section = (r: Route) =>
            r.view === "device"
                ? "devices"
                : r.view === "profiles"
                  ? "diagnosis"
                  : r.view === "diagnosis" && r.stop === "routers"
                    ? "routers"
                    : r.view;
        const current = (route: Route) => (section(route) === section(this.route) ? "page" : "false");
        const active = this.store.query<TaskList>("task/list").state.data?.tasks.length ?? 0;
        const link = (item: { route: Route; key: string; icon: string }) =>
            html`<a
                href=${routePath(item.route, base)}
                aria-current=${current(item.route)}
                @click=${(e: MouseEvent) => this.link_(e, item.route)}
                ><azd-icon .path=${item.icon}></azd-icon>${i18n.t(item.key)}${
                    item.route.view === "tasks" && active > 0
                        ? html`<span class="count" aria-label=${i18n.t("nav.tasks_active", { count: active })}
                              >${active}</span
                          >`
                        : nothing
                }</a
            >`;
        const parent = parentRoute(this.route);
        const title = i18n.t(
            this.route.view === "diagnosis" && this.route.stop === "routers"
                ? "title.routers"
                : `title.${this.route.view}`,
        );
        const needed = VIEW_FEATURES[this.route.view];
        const instances = (this.store.status.state.data?.instances ?? []).filter(
            (i) => !needed || needed.some((f) => hasFeature(i, f)),
        );
        return html`<div class="shell">
            <aside aria-label=${i18n.t("nav.label")}>
                <div class="brand"><azd-icon .path=${mdiGraphOutline}></azd-icon>AZD</div>
                ${items.map(link)}
                <div class="spacer"></div>
                ${link(settings)}
            </aside>
            <div class="main">
                <header>
                    ${
                        this.platform.toggleHostMenu && this.narrow
                            ? html`<button class="icon-btn" aria-label=${i18n.t("action.menu")} @click=${() => this.platform.toggleHostMenu?.()}>
                                  <azd-icon .path=${mdiMenu}></azd-icon>
                              </button>`
                            : nothing
                    }
                    ${
                        parent
                            ? html`<button class="icon-btn" aria-label=${i18n.t("action.back")} @click=${() => this.up()}>
                                  <azd-icon .path=${mdiArrowLeft}></azd-icon>
                              </button>`
                            : nothing
                    }
                    <h1>${title}</h1>
                    ${this.renderTaskChip(i18n)}
                    ${this.renderPeriod(i18n, true)}
                    <div class="tools">
                        ${
                            instances.length > 1 &&
                            [
                                "overview",
                                "devices",
                                "diagnosis",
                                "profiles",
                                "performance",
                                "radio",
                                "map",
                                "events",
                                "tasks",
                                "tests",
                                "log",
                            ].includes(this.route.view)
                                ? html`<select
                                      class="plain"
                                      aria-label=${i18n.t("header.instance")}
                                      @change=${(e: Event) => {
                                          this.instanceId = (e.target as HTMLSelectElement).value || undefined;
                                      }}
                                  >
                                      <option value="" ?selected=${!this.instanceId}>${i18n.t("header.all_instances")}</option>
                                      ${instances.map((i) => html`<option value=${i.id} ?selected=${this.instanceId === i.id}>${i.name}</option>`)}
                                  </select>`
                                : nothing
                        }
                        ${this.renderPeriod(i18n, false)}
                    </div>
                    <button
                        class="btn secondary refresh"
                        aria-label=${i18n.t("action.refresh")}
                        title=${i18n.t("action.refresh")}
                        ?disabled=${this.refreshing}
                        aria-busy=${this.refreshing ? "true" : "false"}
                        @click=${(event: MouseEvent) => {
                            // The second click of a double click (detail 2) must not start another read.
                            if (event.detail <= 1) void this.refresh();
                        }}
                    >
                        <azd-icon class=${this.refreshing ? "spin" : ""} .path=${mdiRefresh}></azd-icon
                        ><span class="refresh-label">${i18n.t("action.refresh")}</span>
                    </button>
                </header>
                <div class="content">
                    <div class="notices">${this.renderNotices(i18n)}</div>
                    ${ctx ? this.renderView(ctx) : nothing}
                </div>
                ${this.renderBottomNav(i18n, [...items, settings], current, active)}
            </div>
        </div>
        <azd-confirm-dialog></azd-confirm-dialog>`;
    }

    /**
     * Phones: the four main views and "Mehr" at the bottom; "Mehr" opens a sheet with the
     * rest. A view from the sheet marks "Mehr" as the current place.
     */
    private renderBottomNav(
        i18n: Translator,
        all: Array<{ route: Route; key: string; icon: string }>,
        current: (route: Route) => "page" | "false",
        active: number,
    ): TemplateResult {
        const base = this.platform.basePath;
        const main = all.filter((item) => BAR_KEYS.includes(item.key));
        const rest = all.filter((item) => !BAR_KEYS.includes(item.key));
        const inRest = rest.some((item) => current(item.route) === "page");
        const count = (item: { route: Route }) =>
            item.route.view === "tasks" && active > 0
                ? html`<span class="count" aria-label=${i18n.t("nav.tasks_active", { count: active })}>${active}</span>`
                : nothing;
        return html`<nav class="bottom-nav" aria-label=${i18n.t("nav.label")}>
                ${main.map(
                    (item) => html`<a
                        href=${routePath(item.route, base)}
                        aria-current=${current(item.route)}
                        @click=${(e: MouseEvent) => this.link_(e, item.route)}
                        ><span class="pill"><azd-icon .path=${item.icon}></azd-icon></span
                        ><span class="label">${i18n.t(`${item.key}_short`)}</span></a
                    >`,
                )}
                <button
                    type="button"
                    data-more
                    aria-haspopup="dialog"
                    aria-current=${inRest ? "page" : "false"}
                    @click=${() => this.openMore()}
                >
                    <span class="pill"><azd-icon .path=${mdiDotsHorizontal}></azd-icon></span
                    ><span class="label">${i18n.t("nav.more")}</span>${
                        active > 0 && rest.some((item) => item.route.view === "tasks")
                            ? html`<span class="count" aria-hidden="true">${active}</span>`
                            : nothing
                    }
                </button>
            </nav>
            <dialog
                class="more"
                aria-label=${i18n.t("nav.more_label")}
                @cancel=${(e: Event) => {
                    e.preventDefault();
                    this.closeMore();
                }}
                @mousedown=${this.moreBeside.mousedown}
                @click=${this.moreBeside.click}
            >
                <span class="grip" aria-hidden="true"></span>
                ${rest.map(
                    (item) => html`<a
                        href=${routePath(item.route, base)}
                        aria-current=${current(item.route)}
                        @click=${(e: MouseEvent) => onPlainClick(e, () => this.closeMore(item.route))}
                        ><azd-icon .path=${item.icon}></azd-icon>${i18n.t(item.key)}${count(item)}</a
                    >`,
                )}
            </dialog>`;
    }

    /** Period control of the page: buttons, or one compact select for phones. */
    private renderPeriod(i18n: Translator, compact: boolean): TemplateResult | typeof nothing {
        if (this.route.view === "performance") {
            const choose = (p: MetricPeriod) => {
                this.performancePeriod = p;
            };
            return compact
                ? periodSelect(i18n, this.performancePeriod, choose)
                : periodPicker(i18n, this.performancePeriod, choose);
        }
        if (!PERIOD_VIEWS.includes(this.route.view)) return nothing;
        const choose = (p: MetricPeriod) => this.choosePeriod_(p);
        return compact ? periodSelect(i18n, this.period, choose) : periodPicker(i18n, this.period, choose);
    }

    /** Chip of the running task on every page; leads to "Aufgaben". */
    private renderTaskChip(i18n: Translator): TemplateResult | typeof nothing {
        const tasks = this.store?.query<TaskList>("task/list").state.data?.tasks ?? [];
        if (tasks.length === 0) return nothing;
        const first = tasks.find((t) => t.state === "running") ?? tasks[0];
        if (!first) return nothing;
        const progress = taskProgress(first);
        const more = tasks.length > 1 ? ` +${tasks.length - 1}` : "";
        const text = `${taskTypeLabel(i18n, first.type)}${progress ? ` ${progress}` : ""}${more}`;
        const route: Route = { view: "tasks", tasksTab: "running" };
        return html`<a
            class="task-chip"
            href=${routePath(route, this.platform.basePath)}
            aria-label=${i18n.t("header.tasks_chip", { text })}
            @click=${(e: MouseEvent) => this.link_(e, route)}
            ><azd-icon class=${first.state === "running" ? "spin" : ""} .path=${mdiRefresh}></azd-icon>${text}</a
        >`;
    }

    private renderNotices(i18n: Translator): TemplateResult[] {
        const notices: TemplateResult[] = [];
        if (this.link === "disconnected") {
            const at = this.store?.status.state.fetchedAt;
            notices.push(
                banner(
                    "error",
                    mdiCloudOffOutline,
                    html`<strong>${i18n.t("link.down.title")}</strong> – ${i18n.t("link.down.text")}
                    ${at ? html`<span class="muted"> ${i18n.t("state.as_of", { time: i18n.dateTime(at) })}</span>` : nothing}`,
                    { role: "alert" },
                ),
            );
        } else if (this.link === "connected") {
            const failed = (this.store?.sources ?? []).filter(
                (s) => s.state.error && s.state.error.code !== "disconnected",
            );
            if (failed.length) {
                notices.push(html`<div class="banner warn" role="status">
                    <div class="grow">
                        ${i18n.t("refresh.failed", {
                            sources: [
                                ...new Set(failed.map((s) => i18n.textOr(`source.${s.name}`, i18n.t("source.other")))),
                            ].join(", "),
                        })}
                    </div>
                </div>`);
            }
        }
        return notices;
    }

    private renderView(ctx: AppContext): TemplateResult {
        const route = this.route;
        const needed = VIEW_FEATURES[route.view];
        const shown = chosenInstances(ctx);
        if (needed && shown.length && !shown.some((i) => needed.some((f) => hasFeature(i, f)))) {
            // An old link, or the instance chosen in the header reads ZHA.
            return html`<azd-card data-view data-not-offered><p class="muted">${ctx.i18n.t("feature.not_offered")}</p></azd-card>`;
        }
        if (route.view === "settings") {
            return html`<azd-settings data-view .ctx=${ctx} .rev=${this.rev} .section=${route.section}></azd-settings>`;
        }
        if (route.view === "devices") {
            return html`<azd-devices data-view .ctx=${ctx} .rev=${this.rev} .tab=${route.tab ?? "list"}></azd-devices>`;
        }
        if (route.view === "device") {
            return html`<azd-device
                data-view
                .ctx=${ctx}
                .rev=${this.rev}
                .instanceId=${route.instanceId}
                .ieee=${route.ieee}
                .tab=${route.deviceTab ?? "diagnosis"}
            ></azd-device>`;
        }
        if (route.view === "diagnosis") {
            return html`<azd-diagnosis
                data-view
                .ctx=${ctx}
                .rev=${this.rev}
                .route=${route}
            ></azd-diagnosis>`;
        }
        if (route.view === "profiles") {
            return html`<azd-profile-editor data-view .ctx=${ctx} .rev=${this.rev}></azd-profile-editor>`;
        }
        if (route.view === "map") {
            return html`<azd-network-map data-view .ctx=${ctx} .rev=${this.rev} .route=${route}></azd-network-map>`;
        }
        if (route.view === "performance") {
            return html`<azd-performance
                data-view
                .ctx=${ctx}
                .rev=${this.rev}
                .period=${this.performancePeriod}
            ></azd-performance>`;
        }
        if (route.view === "radio") {
            return html`<azd-radio data-view .ctx=${ctx} .rev=${this.rev}></azd-radio>`;
        }
        if (route.view === "tests") {
            return html`<azd-tests data-view .ctx=${ctx} .rev=${this.rev} .taskId=${route.taskId ?? ""}></azd-tests>`;
        }
        if (route.view === "tasks") {
            return html`<azd-tasks data-view .ctx=${ctx} .rev=${this.rev} .tab=${route.tasksTab ?? "running"}></azd-tasks>`;
        }
        if (route.view === "events") {
            return html`<azd-events data-view .ctx=${ctx} .rev=${this.rev}></azd-events>`;
        }
        if (route.view === "log") {
            return html`<azd-log-view data-view .ctx=${ctx} .rev=${this.rev}></azd-log-view>`;
        }
        return html`<azd-overview data-view .ctx=${ctx} .rev=${this.rev}></azd-overview>`;
    }
}
