// Paths of the views. Every view has its own path below the base (HA: /azd); unknown
// paths lead to the start view.

import { CATEGORIES, type Category } from "./api/diagnosis-types.ts";

export type ViewId =
    | "overview"
    | "devices"
    | "device"
    | "diagnosis"
    | "profiles"
    | "performance"
    | "radio"
    | "map"
    | "events"
    | "tasks"
    | "tests"
    | "log"
    | "settings";
export type SettingsSection = "instances" | "storage" | "export" | "system" | "profiles" | "z2m" | "collector" | "info";
/** Tabs below "Geräte" (Vorgabe 4): list, groups, bindings (firmware stays in Z2M). */
export type DevicesTab = "list" | "groups" | "bindings";
/** Tabs below "Aufgaben": running and waiting, history ("Verlauf"). */
export type TasksTab = "running" | "history";
/** Tabs of the device page: diagnosis first, then its history, management (bindings, details) last. */
export type DeviceTab = "diagnosis" | "history" | "manage";
const DEVICE_TABS: readonly DeviceTab[] = ["history", "manage"];
/** Stops of the diagnosis: "Geräte", "Router", "Coordinator bis HA". */
export type DiagnosisStop = "devices" | "routers" | "coordinator";

/**
 * Filter of the device list: a category of the chosen period, or the devices the running
 * rating holds open as warning or critical ("Gerade gestört" on the overview).
 */
export type DiagnosisFilter = Category | "open-warning" | "open-critical";
const DIAGNOSIS_FILTERS: readonly string[] = [...CATEGORIES, "open-warning", "open-critical"];

export interface Route {
    view: ViewId;
    section?: SettingsSection;
    tab?: DevicesTab;
    tasksTab?: TasksTab;
    /** Diagnosis: stop and the category the list is filtered to (link of the status band). */
    stop?: DiagnosisStop;
    filter?: DiagnosisFilter;
    /** Device view and the diagnosis panel of a device: instance and IEEE address. */
    instanceId?: string;
    ieee?: string;
    /** Device view: the tab, "diagnosis" when missing. */
    deviceTab?: DeviceTab;
    /** Tests: the task whose result is shown. */
    taskId?: string;
}

const SECTIONS: readonly SettingsSection[] = [
    "instances",
    "storage",
    "export",
    "system",
    "profiles",
    "z2m",
    "collector",
    "info",
];
const TABS: readonly DevicesTab[] = ["groups", "bindings"];
const ID = /^[A-Za-z0-9_-]{1,64}$/;
const IEEE = /^0x[0-9a-fA-F]{16}$/;

type PathParser = (parts: readonly string[]) => Route | null;

/** Views without sub-paths: only the bare segment is known. */
const single =
    (view: ViewId): PathParser =>
    (parts) =>
        parts.length === 1 ? { view } : null;

/** Network map: /map, /map/<instance>, /map/<instance>/<ieee> (selection). */
function parseMap(parts: readonly string[]): Route | null {
    if (parts.length > 3) return null;
    if (parts.length === 1) return { view: "map" };
    const [, instanceId, ieee] = parts;
    if (!instanceId || !ID.test(instanceId) || (ieee !== undefined && !IEEE.test(ieee))) return null;
    const route: Route = { view: "map", instanceId };
    if (ieee) route.ieee = ieee.toLowerCase();
    return route;
}

/** Tests: /tests and /tests/<task id> (result of one test). */
function parseTests(parts: readonly string[]): Route | null {
    if (parts.length === 1) return { view: "tests" };
    if (parts.length === 2 && ID.test(parts[1] ?? "")) return { view: "tests", taskId: parts[1] };
    return null;
}

function parseTasks(parts: readonly string[]): Route | null {
    if (parts.length === 1) return { view: "tasks", tasksTab: "running" };
    if (parts.length === 2 && parts[1] === "history") return { view: "tasks", tasksTab: "history" };
    return null;
}

function parseDevices(parts: readonly string[]): Route | null {
    if (parts.length === 1) return { view: "devices", tab: "list" };
    const tab = parts[1] as DevicesTab;
    if (parts.length === 2 && TABS.includes(tab)) return { view: "devices", tab };
    const [, instanceId = "", ieee = "", deviceTab] = parts;
    const subTab = parts.length === 4 ? DEVICE_TABS.find((t) => t === deviceTab) : undefined;
    if ((parts.length !== 3 && !subTab) || !ID.test(instanceId) || !IEEE.test(ieee)) return null;
    const route: Route = { view: "device", instanceId, ieee: ieee.toLowerCase() };
    if (subTab) route.deviceTab = subTab;
    return route;
}

/** Second segment of /diagnosis/<x>. The profiles live in the settings now (real test
 *  2026-12-23); old links still work. */
const DIAGNOSIS_STOPS = new Map<string, () => Route>([
    ["devices", () => ({ view: "diagnosis", stop: "devices" })],
    ["profiles", () => ({ view: "settings", section: "profiles" })],
    ["routers", () => ({ view: "diagnosis", stop: "routers" })],
    ["coordinator", () => ({ view: "diagnosis", stop: "coordinator" })],
]);

function parseDiagnosis(parts: readonly string[]): Route | null {
    if (parts.length === 1) return { view: "diagnosis", stop: "devices" };
    if (parts.length === 2) return DIAGNOSIS_STOPS.get(parts[1] ?? "")?.() ?? null;
    // Categories in any spelling (/diagnosis/devices/Critical): a typed or shared link still works.
    const filter = parts[2]?.toLowerCase() as DiagnosisFilter;
    if (parts.length === 3 && parts[1] === "devices" && DIAGNOSIS_FILTERS.includes(filter))
        return { view: "diagnosis", stop: "devices", filter };
    return parseDiagnosisPanel(parts);
}

/** Panel of a device, optionally behind a filtered list: the list stays filtered. */
function parseDiagnosisPanel(parts: readonly string[]): Route | null {
    const [, stop, ...panel] = parts;
    const panelFilter = panel.length === 3 ? (panel.shift()?.toLowerCase() as DiagnosisFilter) : undefined;
    const [instanceId = "", ieee = ""] = panel;
    const filterOk = panelFilter === undefined || DIAGNOSIS_FILTERS.includes(panelFilter);
    if (panel.length !== 2 || stop !== "devices" || !filterOk || !ID.test(instanceId) || !IEEE.test(ieee)) return null;
    const route: Route = { view: "diagnosis", stop: "devices", instanceId, ieee: ieee.toLowerCase() };
    if (panelFilter) route.filter = panelFilter;
    return route;
}

function parseSettings(parts: readonly string[]): Route | null {
    if (parts.length === 1) return { view: "settings" };
    const section = parts[1] as SettingsSection;
    if (parts.length === 2 && SECTIONS.includes(section)) return { view: "settings", section };
    return null;
}

/** Parser per first path segment (a Map, so that "constructor" and the like stay unknown). */
const PATH_PARSERS = new Map<string, PathParser>([
    ["events", single("events")],
    ["log", single("log")],
    ["performance", single("performance")],
    ["radio", single("radio")],
    ["map", parseMap],
    ["tests", parseTests],
    ["tasks", parseTasks],
    ["devices", parseDevices],
    ["diagnosis", parseDiagnosis],
    ["settings", parseSettings],
]);

/** Route for the part of the path below the base; ``known`` is false for unknown paths. */
export function parsePath(path: string, base: string): { route: Route; known: boolean } {
    let rest = path.startsWith(base) ? path.slice(base.length) : "";
    rest = rest.replace(/^\/+|\/+$/g, "");
    const parts = rest === "" ? [] : rest.split("/");
    if (parts.length === 0) return { route: { view: "overview" }, known: true };
    const route = PATH_PARSERS.get(parts[0] ?? "")?.(parts) ?? null;
    return route ? { route, known: true } : { route: { view: "overview" }, known: false };
}

const ROUTE_PATHS: Record<ViewId, (route: Route, base: string) => string> = {
    overview: (_route, base) => `${base}/`,
    events: (_route, base) => `${base}/events`,
    log: (_route, base) => `${base}/log`,
    performance: (_route, base) => `${base}/performance`,
    radio: (_route, base) => `${base}/radio`,
    map: (route, base) => {
        if (!route.instanceId) return `${base}/map`;
        return `${base}/map/${route.instanceId}${route.ieee ? `/${route.ieee}` : ""}`;
    },
    tests: (route, base) => (route.taskId ? `${base}/tests/${route.taskId}` : `${base}/tests`),
    tasks: (route, base) => (route.tasksTab === "history" ? `${base}/tasks/history` : `${base}/tasks`),
    devices: (route, base) => (route.tab && route.tab !== "list" ? `${base}/devices/${route.tab}` : `${base}/devices`),
    device: (route, base) => {
        const tab = route.deviceTab && DEVICE_TABS.includes(route.deviceTab) ? `/${route.deviceTab}` : "";
        return `${base}/devices/${route.instanceId ?? ""}/${route.ieee ?? ""}${tab}`;
    },
    profiles: (_route, base) => `${base}/diagnosis/profiles`,
    diagnosis: (route, base) => {
        const list = `${base}/diagnosis/${route.stop ?? "devices"}${route.filter ? `/${route.filter}` : ""}`;
        return route.instanceId && route.ieee ? `${list}/${route.instanceId}/${route.ieee}` : list;
    },
    settings: (route, base) => (route.section ? `${base}/settings/${route.section}` : `${base}/settings`),
};

export function routePath(route: Route, base: string): string {
    // An unknown view (untyped input) falls back to the settings, as before.
    return (ROUTE_PATHS[route.view] ?? ROUTE_PATHS.settings)(route, base);
}

/** The view the header arrow leads to (``null``: top level, no arrow). */
export function parentRoute(route: Route): Route | null {
    if (route.view === "settings" && route.section) return { view: "settings" };
    if (route.view === "device") return { view: "devices", tab: "list" };
    // The panel of a device leads back to its list, filter kept.
    if (route.view === "diagnosis" && route.ieee)
        return { view: "diagnosis", stop: route.stop ?? "devices", ...(route.filter ? { filter: route.filter } : {}) };
    if (route.view === "profiles") return { view: "diagnosis", stop: "devices" };
    // Every stop leads back to the device stop.
    if (route.view === "diagnosis" && (route.stop === "routers" || route.stop === "coordinator"))
        return { view: "diagnosis", stop: "devices" };
    return null;
}

export interface HistoryLike {
    readonly state: unknown;
    pushState(data: unknown, unused: string, url?: string): void;
    replaceState(data: unknown, unused: string, url?: string): void;
    back(): void;
}

interface AzdState {
    azd: true;
    /** How many AZD entries lie behind this one in this tab. */
    depth: number;
    /** Path of the previous AZD entry, if any. */
    previous: string | null;
}

function azdState(value: unknown): AzdState | null {
    return value && typeof value === "object" && (value as AzdState).azd === true ? (value as AzdState) : null;
}

/** History handling that keeps header arrow and browser back in step. */
export class Navigator {
    private readonly history: HistoryLike;
    private readonly currentPath: () => string;
    private readonly announce: (replace: boolean) => void;

    constructor(history: HistoryLike, currentPath: () => string, announce: (replace: boolean) => void) {
        this.history = history;
        this.currentPath = currentPath;
        this.announce = announce;
    }

    go(path: string): void {
        if (path === this.currentPath()) return;
        const state = azdState(this.history.state);
        const next: AzdState = { azd: true, depth: (state?.depth ?? 0) + 1, previous: this.currentPath() };
        this.history.pushState(next, "", path);
        this.announce(false);
    }

    replace(path: string): void {
        const state = azdState(this.history.state) ?? { azd: true, depth: 0, previous: null };
        this.history.replaceState(state, "", path);
        this.announce(true);
    }

    /** Header arrow: same target as browser back when that is the parent, never grows the history. */
    up(parentPath: string): void {
        const state = azdState(this.history.state);
        if (state && state.depth > 0 && state.previous === parentPath) {
            this.history.back();
            return;
        }
        this.replace(parentPath);
    }
}
