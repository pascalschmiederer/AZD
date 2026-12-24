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

/** Link to the collector installation guide (Vorgabe 5). */
// biome-ignore format: the address is rewritten on export and must keep its layout
export const COLLECTOR_DOC_URL =
    "https://github.com/pascalschmiederer/AZD/blob/main/docs/SAMMLER_INSTALLATION.md";
