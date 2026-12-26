// Base class for views and cards: an error while rendering stays local.
// The component shows a short error notice; everything else remains usable.

import { html, LitElement, type PropertyValues, type TemplateResult } from "lit";
import type { DeviceEntry } from "../api/types.ts";
import type { AppContext } from "../context.ts";
import type { Source, SourceState } from "../data/source.ts";

/** The element whose ``renderSafe`` is running (renders are synchronous). */
let rendering: SafeElement | null = null;

/**
 * State of ``source`` for a helper called while a view renders (e.g. the RSSI beside an LQI):
 * that view renders again when the source changes, like with ``watch``.
 */
export function watchWhileRendering<T>(source: Source<T>): SourceState<T> {
    return rendering ? rendering.watchSource(source) : source.state;
}

export abstract class SafeElement extends LitElement {
    static override properties = { ctx: { attribute: false }, rev: { type: Number } };
    ctx!: AppContext;
    /** Changes whenever the shell's data changes, so views render again. */
    rev = 0;
    private failed = false;
    private readonly watching = new Map<Source<unknown>, () => void>();
    private used = new Set<Source<unknown>>();

    /** ``watch`` for helpers outside the class (see ``watchWhileRendering``). */
    watchSource<T>(source: Source<T>): SourceState<T> {
        return this.watch(source);
    }

    /** State of ``source``; the view renders again whenever it changes. */
    protected watch<T>(source: Source<T>): SourceState<T> {
        const key = source as Source<unknown>;
        this.used.add(key);
        if (!this.watching.has(key))
            this.watching.set(
                key,
                source.onChange(() => this.requestUpdate()),
            );
        return source.state;
    }

    /** A call started here is running (true, or which one); its buttons are disabled meanwhile. */
    protected busy: boolean | string = false;

    /** Run ``work`` unless a call is already running; ``busy`` is ``mark`` meanwhile. */
    protected async whileBusy<T>(work: () => Promise<T>, mark: boolean | string = true): Promise<T | undefined> {
        if (this.busy) return undefined;
        this.busy = mark;
        this.requestUpdate();
        try {
            return await work();
        } finally {
            this.busy = false;
            this.requestUpdate();
        }
    }

    /** Names of the named devices of an instance, by IEEE address (device/list). */
    protected deviceNames(instanceId: string): Map<string, string> {
        const list = this.watch(this.ctx.store.query<DeviceEntry[]>("device/list", { instance_id: instanceId })).data;
        return new Map((list ?? []).filter((d) => d.name).map((d) => [d.ieee, d.name as string]));
    }

    override disconnectedCallback(): void {
        super.disconnectedCallback();
        for (const stop of this.watching.values()) stop();
        this.watching.clear();
    }

    /** Stop listening to sources the last render did not use. */
    private dropUnused(): void {
        for (const [source, stop] of this.watching) {
            if (!this.used.has(source)) {
                stop();
                this.watching.delete(source);
            }
        }
    }

    protected abstract renderSafe(): TemplateResult | unknown;

    override render(): unknown {
        if (!this.ctx) return html``;
        if (this.failed) {
            this.failed = false;
            return this.renderError();
        }
        this.used = new Set();
        const outer = rendering;
        rendering = this;
        try {
            const result = this.renderSafe();
            this.dropUnused();
            return result;
        } catch (err) {
            console.error("azd: view failed to render", this.localName, err);
            return this.renderError();
        } finally {
            rendering = outer;
        }
    }

    protected override update(changed: PropertyValues): void {
        try {
            super.update(changed);
        } catch (err) {
            // Errors inside nested templates (directives, bindings) end up here.
            console.error("azd: view failed to update", this.localName, err);
            this.failed = true;
            this.requestUpdate();
        }
    }

    private renderError(): TemplateResult {
        return html`<div role="alert" class="component-error">
            ${this.ctx.i18n.t("error.component")}
        </div>`;
    }
}
