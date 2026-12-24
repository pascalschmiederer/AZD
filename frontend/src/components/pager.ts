// "Mehr laden" of a paged list (events, task history): the first page comes from the store,
// older pages are added on request and dropped as soon as the query changes.

import { html, nothing, type TemplateResult } from "lit";
import { ApiCallError } from "../api/types.ts";
import type { AppContext } from "../context.ts";

export class Pager<P extends { next_cursor: string | null }, T> {
    /** Entries of the pages loaded after the first one. */
    older: T[] = [];
    private cursor: string | null | undefined = undefined;
    private loading = false;
    private error = "";
    private key = "";
    private params: Record<string, unknown> = {};
    private readonly host: { ctx: AppContext; requestUpdate(): void };
    private readonly command: string;
    private readonly items: (page: P) => T[];

    constructor(host: { ctx: AppContext; requestUpdate(): void }, command: string, items: (page: P) => T[]) {
        this.host = host;
        this.command = command;
        this.items = items;
    }

    /** Query of the first page; a different one starts over. */
    use(params: Record<string, unknown>): void {
        const key = JSON.stringify(params);
        this.params = params;
        if (key === this.key) return;
        this.key = key;
        this.older = [];
        this.cursor = undefined;
        this.error = "";
    }

    /** Button for the next page (and the error of the last try), nothing at the end. */
    renderMore(first: P | undefined, label: string): TemplateResult | typeof nothing {
        const next = this.cursor === undefined ? first?.next_cursor : this.cursor;
        if (!next) return nothing;
        return html`<div class="more">
            <button class="btn secondary" ?disabled=${this.loading} @click=${() => this.more(next)}>${label}</button>
            ${this.error ? html`<p class="error-box" role="alert">${this.error}</p>` : nothing}
        </div>`;
    }

    private async more(cursor: string): Promise<void> {
        if (this.loading) return;
        this.loading = true;
        this.host.requestUpdate();
        const key = this.key;
        try {
            const page = await this.host.ctx.store.client.call<P>(this.command, { ...this.params, cursor });
            if (key !== this.key) return;
            this.older = [...this.older, ...this.items(page)];
            this.cursor = page.next_cursor;
            this.error = "";
        } catch (err) {
            const code = err instanceof ApiCallError ? err.code : "internal";
            this.error = this.host.ctx.i18n.t(`error.code.${code}`);
        } finally {
            this.loading = false;
            this.host.requestUpdate();
        }
    }
}
