// What every view gets from the app shell.

import type { InstanceStatus } from "./api/types.ts";
import type { AzdConfirmDialog } from "./components/confirm-dialog.ts";
import type { Store } from "./data/store.ts";
import type { Translator } from "./i18n.ts";
import type { Platform } from "./platform/platform.ts";
import type { Route } from "./router.ts";

export interface AppContext {
    platform: Platform;
    store: Store;
    i18n: Translator;
    navigate(route: Route): void;
    /** Leave a sub view (panel) for ``route``: like the header arrow, browser back when it leads there. */
    leave(route: Route): void;
    /** Shared confirmation dialog. */
    dialog: AzdConfirmDialog;
    /** Instance chosen in the header (undefined: all). */
    instanceId: string | undefined;
}

/** Instances shown: the one chosen in the header, or all. */
export function chosenInstances(ctx: AppContext): InstanceStatus[] {
    const all = ctx.store.status.state.data?.instances ?? [];
    return ctx.instanceId ? all.filter((i) => i.id === ctx.instanceId) : all;
}

/** Parts of AZD that depend on where the data comes from (``Feature`` of the core). */
export type Feature =
    | "active_tests"
    | "backend_log"
    | "backend_management"
    | "collector"
    | "device_read"
    | "energy_scan"
    | "export"
    | "map_scan"
    | "response_times"
    | "zerostack";

/** Whether AZD offers ``feature`` for the instance; an older core says nothing and has all. */
export function hasFeature(instance: InstanceStatus | undefined, feature: Feature): boolean {
    return instance?.features?.includes(feature) ?? true;
}

export function isZha(instance: InstanceStatus | undefined): boolean {
    return instance?.backend === "zha";
}

/** All configured instances AZD offers ``feature`` for. */
export function instancesWith(ctx: AppContext, feature: Feature): InstanceStatus[] {
    return (ctx.store.status.state.data?.instances ?? []).filter((i) => hasFeature(i, feature));
}

/** The context with the texts that fit the source of ``instance``. */
export function contextFor(ctx: AppContext, instance: InstanceStatus | undefined): AppContext {
    if (!isZha(instance)) return ctx;
    return Object.create(ctx, { i18n: { value: ctx.i18n.forZha(), enumerable: true } }) as AppContext;
}

// biome-ignore format: the address is rewritten on export and must keep its layout
const DOCS_URL =
    "https://github.com/pascalschmiederer/AZD/blob/main/docs/";

/** Link to the collector installation guide in the language of the panel (Vorgabe 5). */
export function collectorDocUrl(i18n: Translator): string {
    return DOCS_URL + i18n.t("collector_install.doc_file");
}
