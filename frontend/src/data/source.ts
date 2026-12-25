// One data source = one API query. Keeps the last good value, its age and the last
// error apart, so a failed refresh never hides data and never turns it into zeros.

import type { ApiCallError } from "../api/types.ts";

export interface SourceState<T> {
    /** Last value received (or restored from the cache); undefined before the first. */
    data: T | undefined;
    /** Error of the last attempt; cleared by the next success. */
    error: ApiCallError | undefined;
    loading: boolean;
    /** When ``data`` was received from the server (ms since epoch). */
    fetchedAt: number | undefined;
    /** Data is older than the last attempt (failed refresh, lost link or cache). */
    stale: boolean;
}

export class Source<T> {
    private value: SourceState<T> = {
        data: undefined,
        error: undefined,
        loading: false,
        fetchedAt: undefined,
        stale: false,
    };
    private inflight: Promise<void> | null = null;
    /** One more request after ``inflight`` (a change arrived while it was on its way). */
    private followUp: Promise<void> | null = null;
    private readonly listeners = new Set<() => void>();
    private generation = 0;
    /** The data changed while no view showed it (see ``expire``). */
    private outdated = false;

    readonly name: string;
    private readonly load: () => Promise<T>;
    private readonly now: () => number;

    constructor(name: string, load: () => Promise<T>, now: () => number = Date.now) {
        this.name = name;
        this.load = load;
        this.now = now;
    }

    get state(): SourceState<T> {
        return this.value;
    }

    onChange(listener: () => void): () => void {
        // Shown again after a change nobody was watching: read it now, not at the next push.
        if (this.outdated && this.listeners.size === 0) void this.refresh(true);
        this.listeners.add(listener);
        return () => {
            this.listeners.delete(listener);
        };
    }

    /**
     * Fetch again; concurrent calls share one request (a double click sends once).
     *
     * ``changed``: the data changed after any request already on its way (a pushed
     * change). Such a request may have been answered before the change, so one more
     * request follows it; otherwise the change would be lost until the next push or a
     * reload (e.g. a map scan that ended while the map was being read stays "running").
     */
    refresh(changed = false): Promise<void> {
        this.outdated = false;
        if (this.inflight) {
            if (!changed) return this.inflight;
            if (!this.followUp) {
                const generation = this.generation;
                this.followUp = this.inflight.then(() => {
                    this.followUp = null;
                    if (generation === this.generation) return this.refresh();
                });
            }
            return this.followUp;
        }
        const generation = this.generation;
        this.update({ loading: true });
        this.inflight = this.load()
            .then((data) => {
                if (generation !== this.generation) return;
                this.update({ data, error: undefined, loading: false, fetchedAt: this.now(), stale: false });
            })
            .catch((error: ApiCallError) => {
                if (generation !== this.generation) return;
                this.update({ error, loading: false, stale: this.value.data !== undefined });
            })
            .finally(() => {
                this.inflight = null;
            });
        return this.inflight;
    }

    /** Whether a view currently shows this source. */
    get watched(): boolean {
        return this.listeners.size > 0;
    }

    /** Replace the value with a pushed update (same freshness as a fetch). */
    patch(change: (data: T) => T): void {
        if (this.value.data === undefined) return;
        this.update({ data: change(this.value.data), fetchedAt: this.now() });
    }

    /** Show a value from the cache until the server answers. */
    restore(data: T, fetchedAt: number): void {
        if (this.value.data !== undefined) return;
        this.update({ data, fetchedAt, stale: true });
    }

    /** The link to the server is gone: keep the data, mark it outdated. */
    markStale(): void {
        if (this.value.data !== undefined && !this.value.stale) this.update({ stale: true });
    }

    /** The data changed while no view shows it: read it again once one does. */
    expire(): void {
        this.outdated = true;
    }

    /** Forget pending answers (panel detached). */
    reset(): void {
        this.outdated = false;
        this.generation += 1;
        this.inflight = null;
        this.followUp = null;
        this.listeners.clear();
    }

    private update(patch: Partial<SourceState<T>>): void {
        this.value = { ...this.value, ...patch };
        for (const listener of [...this.listeners]) listener();
    }
}
