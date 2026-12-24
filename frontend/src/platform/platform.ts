// What the host (Home Assistant) provides to the shared views.
// Views never touch `hass` or HA elements; only the HA adapter (entry-ha.ts) does.

import type { ApiClient } from "../api/client.ts";
import type { KeyValueStore } from "../data/store.ts";

/** Prefix of every cached snapshot in the browser storage. */
export const CACHE_PREFIX = "azd.cache.";

/** The browser storage, or null where it is blocked (private mode, sandboxed frame). */
export function safeStorage(): Storage | null {
    try {
        return window.localStorage;
    } catch {
        return null;
    }
}

export interface Platform {
    /** Identifies the signed-in user; the cached state is kept per user (review N4). */
    readonly userKey?: string;
    readonly client: ApiClient;
    /** Path of the start view without trailing slash, e.g. "/azd". */
    readonly basePath: string;
    /** Language code of the user ("de", "en", ...). */
    readonly language: string;
    /** Whether the user may change things (the server checks again on every command). */
    readonly canWrite: boolean;
    readonly storage: KeyValueStore | null;
    /** Narrow layout requested by the host (HA: narrow sidebar mode). */
    readonly narrow: boolean;
    /** Tell the host that the location changed (HA updates its own state). */
    announceLocation(replace: boolean): void;
    /** Link to the HA device page of a Zigbee device (``null``: HA does not know it). */
    deviceLink?(ieee: string): string | null;
    /** Version of the host (Home Assistant), if it tells. */
    readonly hostVersion?: string;
    /** Open the HA sidebar on narrow screens (undefined: no host menu, e.g. in tests). */
    toggleHostMenu?(): void;
}
