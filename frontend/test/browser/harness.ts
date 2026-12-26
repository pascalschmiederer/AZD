// Browser test harness: runs the real views with a fake server.
// ?mode=ha (default: azd-panel with a fake `hass`) | ha-delayed (HA elements registered
// later) | card (Lovelace card) ; &lang=de|en ; &fail=<command>
// ; &write=0 (read-only user) ; &replay=1 (core in replay mode) ;
// &hatheme=system (default)|default|dark|custom ; &safe=<px> (safe-area insets) ;
// &container=padded (HA pads the panel).
// Controls for the tests live on window.azdTest.

import { type LinkState, Listeners } from "../../src/api/client.ts";
import type { HaConnection } from "../../src/api/ha-client.ts";
import { ApiCallError, type ApiEvent } from "../../src/api/types.ts";
import type { AzdApp } from "../../src/components/app-shell.ts";
import type { AzdNetworkMapCard } from "../../src/entry-card.ts";
import { AzdPanel } from "../../src/entry-ha.ts";
import { define, useHostElements } from "../../src/platform/elements.ts";
// Registers the Lovelace card for ?mode=card.
import "../../src/entry-card.ts";
import { COLLECTOR_COMMANDS, FakeCollector } from "./collector-fake.ts";
import { deviceHistory, HISTORY_COMMANDS } from "./device-history-fake.ts";
import { DIAGNOSIS_COMMANDS, FakeDiagnosis } from "./diagnosis-fake.ts";
import { EXPORT_COMMANDS, FakeExport } from "./export-fake.ts";
import { FakeFirmware, FIRMWARE_COMMANDS } from "./firmware-fake.ts";
import {
    bindingList,
    COORDINATOR,
    deviceBindings,
    deviceDetail,
    devices,
    events,
    groupList,
    HOME,
    instances,
    status,
    storageSettings,
    summaryFor,
} from "./fixtures.ts";
import { FakeInfrastructure, INFRA_COMMANDS, INFRA_IMPACTS } from "./infrastructure-fake.ts";
import { FakeLog, LOG_COMMANDS } from "./log-fake.ts";
import { FakeMetrics, METRICS_COMMANDS } from "./metrics-fake.ts";
import { FakeNetworkMap, MAP_COMMANDS, MAP_IMPACTS } from "./network-map-fake.ts";
import { ENERGY_COMMANDS, ENERGY_IMPACTS, FakeEnergy } from "./radio-fake.ts";
import { FakeRouting, ROUTING_COMMANDS } from "./routing-fake.ts";
import { FakeTasks, TASK_COMMANDS } from "./tasks-fake.ts";
import { FakeActiveTests, TEST_COMMANDS, TEST_IMPACTS } from "./tests-fake.ts";
import { FakeZha } from "./zha-fake.ts";

const query = new URLSearchParams(location.search);
const mode = query.get("mode") ?? "ha";
const failing = new Set((query.get("fail") ?? "").split(",").filter(Boolean));
/** Impact of the write commands as the core registers them (docs/API.md). */
const MANAGE_IMPACTS: Record<string, string> = {
    "device/read": "active",
    "device/read/cancel": "none",
    "bridge/log_level": "none",
    "bridge/restart": "disruptive",
    "task/cancel": "none",
};
/** Number of invented devices of the first instance (&devices=1500 for the load test). */
const deviceCount = Number(query.get("devices") ?? "24");

/** The fake server: answers commands from the fixtures, counts calls, can go offline. */
class FakeServer {
    calls: Record<string, number> = {};
    /** Delay of the answer per command (ms), set by a test: the answer is computed first. */
    latency: Record<string, number> = {};
    online = true;
    storage = storageSettings();
    list = instances();
    readonly events = new Listeners<ApiEvent>();
    readonly links = new Listeners<LinkState>();
    deviceList = devices(deviceCount);
    /** Write commands received, in order: tests check that nothing was sent. */
    sent: Array<{ command: string; params: Record<string, unknown> }> = [];
    /** Answer of the simulated Zigbee2MQTT to the next write command. */
    nextStatus: "confirmed" | "rejected" | "pending" = "confirmed";
    lastRead: unknown = null;
    /** Export and full recording. */
    readonly exports = new FakeExport();
    /** Collector installation; ?collector=<state> for the first instance. */
    readonly collector = new FakeCollector(query.get("collector"), (event) => this.events.emit(event));
    /** Key metrics; ?metrics=empty|slow. */
    readonly metrics = new FakeMetrics(query.get("metrics"));
    /** Diagnosis and profiles; ?diag=empty|slow. */
    readonly diagnosis = new FakeDiagnosis(
        query.get("diag"),
        (event) => this.events.emit(event),
        (command, params) => this.sent.push({ command, params }),
    );
    /** Routing; ?routing=unsupported|empty|failing. */
    readonly routing = new FakeRouting(query.get("routing"));
    /** Infrastructure and coordinator; ?infra=incident|sd. */
    readonly infra = new FakeInfrastructure(query.get("infra"), (event) => this.events.emit(event));
    /** Tasks; ?tasks=demo seeds every kind of task. */
    readonly tasks = new FakeTasks(query.get("tasks"), (event) => this.events.emit(event));
    /** Active tests; ?tests=demo seeds finished tests. */
    readonly activeTests = new FakeActiveTests(query.get("tests"), this.tasks, (task) =>
        this.events.emit({ api_version: 1, type: "task_changed", data: { task } } as unknown as ApiEvent),
    );
    /** Energy scan; ?radio=demo|unset|attention. */
    readonly energy = new FakeEnergy(query.get("radio"), HOME, this.tasks, (event) => this.events.emit(event));
    /** Network map; ?map=slow|empty|fastscan|z2m, ?mapnodes=<n>. */
    readonly map = new FakeNetworkMap(query.get("map"), query.get("mapnodes"), (event) => this.events.emit(event));
    /** ZHA; ?zha=extended|basic (only ZHA) | mixed (second instance), &zhaversion=new, &zhamissing=<parts>. */
    readonly zha = query.has("zha") ? new FakeZha(query) : null;
    /** Zigbee2MQTT log. */
    readonly log = new FakeLog();
    /** Coordinator firmware; ?firmware=none|event. */
    readonly firmware = new FakeFirmware(query.get("firmware"));

    /** Writing commands: recorded, answered like the core after Zigbee2MQTT replied. */
    manage(command: string, params: Record<string, unknown>): unknown {
        this.sent.push({ command, params });
        if (command === "device/read") {
            const taskId = this.tasks.startRead(params);
            this.lastRead = {
                task_id: taskId,
                instance_id: params.instance_id,
                ieee: params.ieee,
                state: "answered",
                battery: false,
                requested_at: Date.now(),
                expires_at: null,
                started_at: Date.now(),
                finished_at: Date.now(),
                response_ms: 84,
                attributes: {
                    total: 3,
                    sent: 3,
                    answered: 2,
                    failed: 1,
                    answered_names: ["state", "brightness"],
                    failed_names: ["power_on_behavior"],
                    unanswered_names: [],
                },
                reason: null,
            };
            return this.lastRead;
        }
        const status = this.nextStatus;
        this.nextStatus = "confirmed";
        return {
            status,
            error: status === "rejected" ? "refused by the test" : null,
            data: {},
            elapsed_ms: 12,
        };
    }

    /** Setting outside_devices: devices outside Zigbee2MQTT are left out. */
    hideOutside = false;
    private shownDevices() {
        return this.hideOutside ? this.deviceList.filter((d) => d.in_inventory) : this.deviceList;
    }
    private engineSettings() {
        const value = this.hideOutside ? "hide" : "show";
        return { effective: { outside_devices: { value, source: this.hideOutside ? "configured" : "default" } } };
    }

    async answer(command: string, params: Record<string, unknown>): Promise<unknown> {
        this.calls[command] = (this.calls[command] ?? 0) + 1;
        await new Promise((resolve) => setTimeout(resolve, 20));
        if (!this.online) throw new ApiCallError("disconnected", "");
        if (failing.has(command)) throw new ApiCallError("unavailable", "test failure");
        const zha = this.zha?.answer(command, params);
        if (zha !== undefined) return zha;
        switch (command) {
            case "system/info":
                return {
                    version: "0.0.0-test",
                    api_version: 1,
                    commands: Object.entries({
                        ...MANAGE_IMPACTS,
                        "collector/install": "none",
                        "collector/remove": "none",
                        ...ENERGY_IMPACTS,
                        ...INFRA_IMPACTS,
                        ...MAP_IMPACTS,
                        ...TEST_IMPACTS,
                    }).map(([name, impact]) => ({
                        name,
                        kind: "action",
                        permission: "write",
                        impact,
                        description: name,
                    })),
                };
            case "device/read/result":
                return this.lastRead;
            case "system/status": {
                const result = status();
                if (query.get("replay") === "1") {
                    result.mode = "replay";
                    // Like the core: a replay transport always reports "connected".
                    for (const i of result.instances) i.transport = "replay";
                }
                const home = result.instances[0];
                if (home) home.bridge = summaryFor(this.deviceList);
                for (const i of result.instances)
                    i.collector = { state: i.ingest.last_batch_at ? "active" : "none", active_window_s: 300 };
                for (const i of result.instances)
                    i.collector_install = this.collector.statusFor(i.id, i.ingest.last_batch_at !== null);
                if (query.get("infra") === "copy" && home?.collector_install)
                    home.collector_install.other_copies = ["azd_collector_alt.js"];
                if (home && this.hideOutside) home.hidden_devices = this.deviceList.length - this.shownDevices().length;
                const decorated = this.infra.decorate(result);
                return this.zha ? this.zha.status(decorated) : decorated;
            }
            case "device/list":
                return params.instance_id === HOME ? this.shownDevices() : [];
            case "diagnostics/engine/update":
                this.sent.push({ command, params });
                this.hideOutside = (params.settings as Record<string, unknown>).outside_devices === "hide";
                return this.engineSettings();
            case "diagnostics/engine":
                return this.engineSettings();
            case "device/get": {
                const entry =
                    this.deviceList.find((d) => d.ieee === params.ieee) ??
                    (params.ieee === COORDINATOR && this.deviceList[0]
                        ? { ...this.deviceList[0], ieee: COORDINATOR, name: "Coordinator", type: "Coordinator" }
                        : undefined);
                if (!entry) throw new ApiCallError("not_found", "unknown device");
                const detail = deviceDetail(entry);
                return query.get("readable") === "none" ? { ...detail, readable: [] } : detail;
            }
            case "device/bindings":
                return deviceBindings(this.deviceList);
            case "binding/list":
                return params.instance_id === HOME ? bindingList(this.deviceList) : [];
            case "group/list":
                return params.instance_id === HOME ? groupList(this.deviceList) : [];
            case "event/list":
                return params.cursor
                    ? { events: [], next_cursor: null }
                    : this.firmware.events(this.infra.events(events(this.deviceList), params), params);
            case "instance/list":
                return this.zha?.mixed ? [...this.list, this.zha.config()] : this.list;
            case "storage/settings":
                return this.storage;
            case "storage/settings/update":
                this.storage = {
                    ...this.storage,
                    settings: { ...this.storage.settings, ...(params as Record<string, number>) },
                };
                return this.storage;
            default:
                if (TEST_COMMANDS.has(command)) return this.activeTests.answer(command, params);
                if (TASK_COMMANDS.has(command)) {
                    if (command === "task/cancel") {
                        this.sent.push({ command, params });
                        if (this.map.cancel(String(params.id))) return { id: params.id, cancelled: true };
                    }
                    return this.tasks.answer(command, params);
                }
                if (MAP_COMMANDS.has(command)) {
                    if (command in MAP_IMPACTS) this.sent.push({ command, params });
                    return this.map.answer(command, params, this.deviceList);
                }
                if (LOG_COMMANDS.has(command)) return this.log.answer(command, params);
                if (FIRMWARE_COMMANDS.has(command)) return this.firmware.answer(command, params);
                if (INFRA_COMMANDS.has(command)) {
                    if (command in INFRA_IMPACTS) this.sent.push({ command, params });
                    return this.infra.answer(command, params);
                }
                if (ENERGY_COMMANDS.has(command)) {
                    if (command in ENERGY_IMPACTS) this.sent.push({ command, params });
                    return this.energy.answer(
                        command,
                        params,
                        status().instances.map((i) => i.id),
                    );
                }
                if (command in MANAGE_IMPACTS) return this.manage(command, params);
                if (EXPORT_COMMANDS.has(command)) return this.exports.answer(command, params, this.deviceList);
                if (COLLECTOR_COMMANDS.has(command)) return this.collector.answer(command, params);
                if (HISTORY_COMMANDS.has(command))
                    return deviceHistory(params, this.deviceList, Date.UTC(2026, 11, 22, 18, 30));
                if (DIAGNOSIS_COMMANDS.has(command))
                    return this.diagnosis.answer(command, params, this.shownDevices(), Date.UTC(2026, 11, 22, 18, 30));
                if (ROUTING_COMMANDS.has(command))
                    return this.routing.answer(command, params, this.deviceList, Date.UTC(2026, 11, 22, 18, 30));
                if (METRICS_COMMANDS.has(command))
                    return this.metrics.answer(command, params, Date.UTC(2026, 11, 22, 18, 30));
                throw new ApiCallError("unknown_command", command);
        }
    }
}

const server = new FakeServer();
server.map.tasks = server.tasks;

/** hass.connection of the HA frontend, backed by the fake server. */
class FakeConnection implements HaConnection {
    connected = true;
    private readonly handlers = new Map<string, Set<() => void>>();
    subscriptions = 0;
    async sendMessagePromise<T>(message: Record<string, unknown>): Promise<T> {
        try {
            const result = await server.answer(
                String(message.command),
                (message.params ?? {}) as Record<string, unknown>,
            );
            // Like a real link: the answer is computed at once and arrives later.
            const delay = server.latency[String(message.command)];
            if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
            return { api_version: 1, id: "1", ok: true, result } as T;
        } catch (err) {
            const error = err as ApiCallError;
            if (error.code === "disconnected") throw { code: 3, message: "Connection lost" };
            return { api_version: 1, id: "1", ok: false, error: { code: error.code, message: error.message } } as T;
        }
    }
    async subscribeMessage<T>(callback: (message: T) => void): Promise<() => Promise<void>> {
        this.subscriptions += 1;
        const remove = server.events.add((event) => callback(event as T));
        return async () => {
            this.subscriptions -= 1;
            remove();
        };
    }
    addEventListener(event: string, listener: () => void): void {
        if (!this.handlers.has(event)) this.handlers.set(event, new Set());
        this.handlers.get(event)?.add(listener);
    }
    removeEventListener(event: string, listener: () => void): void {
        this.handlers.get(event)?.delete(listener);
    }
    fire(event: string): void {
        for (const listener of [...(this.handlers.get(event) ?? [])]) listener();
    }
}

/** Stand-ins for HA's own elements (registered at once, later or never). */
function defineHaElements(): void {
    class FakeHaCard extends HTMLElement {
        connectedCallback(): void {
            if (this.shadowRoot) return;
            const root = this.attachShadow({ mode: "open" });
            const sheet = new CSSStyleSheet();
            sheet.replaceSync(
                ":host{display:block;background:var(--card-background-color);border-radius:12px;border:1px solid var(--divider-color)}",
            );
            root.adoptedStyleSheets = [sheet];
            root.append(document.createElement("slot"));
        }
    }
    // Draws again when the path changes, like HA's ha-svg-icon.
    class FakeHaSvgIcon extends HTMLElement {
        private value = "";
        get path(): string {
            return this.value;
        }
        set path(next: string) {
            this.value = next;
            if (this.isConnected) this.draw();
        }
        connectedCallback(): void {
            this.draw();
        }
        private draw(): void {
            this.innerHTML = "";
            const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
            svg.setAttribute("viewBox", "0 0 24 24");
            svg.setAttribute("width", "24");
            svg.setAttribute("height", "24");
            const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
            path.setAttribute("d", this.value);
            path.setAttribute("fill", "currentColor");
            svg.append(path);
            this.append(svg);
        }
    }
    define("ha-card", FakeHaCard);
    define("ha-svg-icon", FakeHaSvgIcon);
}

/** HA themes as HA sets them on <html> (theme support of every view):
 *  ?hatheme=dark (HA's default dark) | custom (a user theme with its own colours) | system (default) | default (none). */
const HA_THEMES: Record<string, Record<string, string>> = {
    // A user theme in the look of HA's default theme with WCAG AA contrast;
    // &hatheme=system picks the light or dark one like the browser.
    "system-light": {
        "primary-color": "#0a6aa1",
        "text-primary-color": "#ffffff",
        "primary-text-color": "#212121",
        "secondary-text-color": "#5f6368",
        "disabled-text-color": "#9e9e9e",
        "primary-background-color": "#f5f7fa",
        "secondary-background-color": "#eef1f5",
        "card-background-color": "#ffffff",
        "divider-color": "#e0e3e8",
        "success-color": "#2e7d32",
        "warning-color": "#e08600",
        "error-color": "#d32f2f",
        "info-color": "#0288d1",
        "sidebar-background-color": "#ffffff",
        "sidebar-selected-background-color": "#e1f5fe",
        "ha-card-border-radius": "12px",
        "ha-card-border-color": "#e0e3e8",
    },
    "system-dark": {
        "primary-color": "#29b6f6",
        "text-primary-color": "#0b1218",
        "primary-text-color": "#e3e6ea",
        "secondary-text-color": "#a2a9b1",
        "disabled-text-color": "#6f757b",
        "primary-background-color": "#111417",
        "secondary-background-color": "#1a1e22",
        "card-background-color": "#1c2024",
        "divider-color": "#2f353b",
        "success-color": "#66bb6a",
        "warning-color": "#ffb74d",
        "error-color": "#ef5350",
        "info-color": "#4fc3f7",
        "sidebar-background-color": "#161a1d",
        "sidebar-selected-background-color": "#10324a",
        "ha-card-border-radius": "12px",
        "ha-card-border-color": "#2f353b",
    },
    dark: {
        "primary-color": "#03a9f4",
        "text-primary-color": "#000000",
        "primary-text-color": "#e1e1e1",
        "secondary-text-color": "#9b9b9b",
        "disabled-text-color": "#6f6f6f",
        "primary-background-color": "#111111",
        "secondary-background-color": "#282828",
        "card-background-color": "#1c1c1c",
        "divider-color": "rgba(225, 225, 225, 0.12)",
        "error-color": "#ef5350",
        "warning-color": "#ffb74d",
        "success-color": "#66bb6a",
        "sidebar-background-color": "#1c1c1c",
    },
    custom: {
        "primary-color": "#6a1b9a",
        "text-primary-color": "#ffffff",
        "primary-text-color": "#2b1d0e",
        "secondary-text-color": "#5b4636",
        "disabled-text-color": "#8a7a6a",
        "primary-background-color": "#fff4dc",
        "secondary-background-color": "#ffe9b8",
        "card-background-color": "#fffaf0",
        "divider-color": "#d9c3a0",
        "error-color": "#b71c1c",
        "warning-color": "#8a4b00",
        "success-color": "#1b5e20",
        "sidebar-background-color": "#fffaf0",
    },
};

function startHa(): void {
    const connection = new FakeConnection();
    if (mode === "ha") defineHaElements();
    if (mode === "ha-delayed") setTimeout(defineHaElements, 400);
    useHostElements(true);
    // Without &hatheme the contrast-checked theme following the system setting applies;
    // &hatheme=default leaves HA's default colours (the views' fallbacks).
    let themeName = query.get("hatheme") ?? "system";
    if (themeName === "system")
        themeName = matchMedia("(prefers-color-scheme: dark)").matches ? "system-dark" : "system-light";
    const theme = HA_THEMES[themeName];
    for (const [name, value] of Object.entries(theme ?? {}))
        document.documentElement.style.setProperty(`--${name}`, value);
    if (theme) document.documentElement.style.colorScheme = themeName.endsWith("dark") ? "dark" : "light";
    const panel = document.createElement("azd-panel") as AzdPanel;
    panel.hass = {
        connection,
        language: query.get("lang") ?? "de",
        user: { is_admin: query.get("write") !== "0" },
    };
    panel.panel = { url_path: "azd" };
    panel.narrow = window.innerWidth < 870;
    // &container=padded: like ha-panel-custom of HA 2026.11 without handle_safe_area.
    // &container=late: the same padding, set only after the panel is attached.
    // &container=sheet: the padding comes from a style sheet, not from an inline style.
    const kind = query.get("container");
    if (kind === "padded" || kind === "late" || kind === "sheet") {
        const container = document.createElement("div");
        container.id = "ha-container";
        container.style.display = "block";
        container.style.boxSizing = "border-box";
        const pad = () => {
            container.style.paddingTop = "var(--safe-area-inset-top)";
            container.style.paddingBottom = "var(--safe-area-inset-bottom)";
        };
        if (kind === "padded") pad();
        if (kind === "late") setTimeout(pad, 300);
        if (kind === "sheet") {
            // A constructed sheet: the harness page's CSP forbids <style> elements.
            const sheet = new CSSStyleSheet();
            sheet.replaceSync(
                ".ha-padded { padding-top: var(--safe-area-inset-top); padding-bottom: var(--safe-area-inset-bottom); }",
            );
            document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
            setTimeout(() => container.classList.add("ha-padded"), 300);
        }
        container.append(panel);
        document.body.append(container);
    } else document.body.append(panel);
    (window as unknown as { azdConnection: FakeConnection }).azdConnection = connection;
}

/** Lovelace card: ?mode=card, the card alone with a fake `hass`. */
function startCard(): void {
    const connection = new FakeConnection();
    defineHaElements();
    const card = document.createElement("azd-network-map-card") as AzdNetworkMapCard;
    card.setConfig({ type: "custom:azd-network-map-card", height: 420 });
    card.hass = {
        connection,
        language: query.get("lang") ?? "de",
        devices: { "dev-4": { id: "dev-4", identifiers: [["mqtt", "zigbee2mqtt_0x00158d0000000004"]] } },
    };
    document.body.append(card);
    (window as unknown as { azdConnection: FakeConnection }).azdConnection = connection;
}

// &safe=<px>: a device with a notch; HA and the tests name the insets in --safe-area-inset-*.
if (query.get("safe")) {
    document.documentElement.style.setProperty("--safe-area-inset-top", `${Number(query.get("safe"))}px`);
    document.documentElement.style.setProperty("--safe-area-inset-bottom", `${Number(query.get("safe")) / 2}px`);
}
void AzdPanel;
if (mode === "card") startCard();
else startHa();

const connection = () => (window as unknown as { azdConnection?: FakeConnection }).azdConnection;

Object.assign(window, {
    azdTest: {
        server,
        drop() {
            server.online = false;
            server.links.emit("disconnected");
            connection()?.fire("disconnected");
        },
        restore() {
            server.online = true;
            server.links.emit("connected");
            connection()?.fire("ready");
        },
        subscriptions(): number {
            return connection()?.subscriptions ?? -1;
        },
        app(): AzdApp | null {
            return (document.querySelector("azd-panel")?.shadowRoot?.querySelector("azd-app") as AzdApp | null) ?? null;
        },
        push(event: ApiEvent) {
            server.events.emit(event);
        },
    },
});
