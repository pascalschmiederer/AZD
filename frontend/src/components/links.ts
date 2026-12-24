// In-app links (lists, buttons, tabs below a page): real <a href> elements, so keyboard,
// "open in new tab" and the browser history work as everywhere else; a plain click stays
// in the app. The look of the tabs is nav.subtabs of the shared styles.

import { html, type TemplateResult } from "lit";
import type { AppContext } from "../context.ts";
import { type Route, routePath } from "../router.ts";

/** Run ``action`` instead of the browser's navigation, unless the user asked for a new tab or window. */
export function onPlainClick(event: MouseEvent, action: () => void): void {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
    event.preventDefault();
    action();
}

/** Follow an in-app link, unless the user asked the browser for a new tab or window. */
export function followLink(ctx: AppContext, event: MouseEvent, route: Route): void {
    onPlainClick(event, () => ctx.navigate(route));
}

/** Link to ``route`` inside the app. */
export function appLink(ctx: AppContext, route: Route, content: unknown, cls = "link"): TemplateResult {
    return html`<a class=${cls} href=${routePath(route, ctx.platform.basePath)} @click=${(e: MouseEvent) => followLink(ctx, e, route)}
        >${content}</a
    >`;
}

/** Link to the device page of ``ieee``. */
export function deviceLink(ctx: AppContext, instanceId: string, ieee: string, text: string): TemplateResult {
    return appLink(ctx, { view: "device", instanceId, ieee }, text);
}

export interface Subtab {
    route: Route;
    label: string;
    icon: string;
    current: boolean;
}

export function subtabs(ctx: AppContext, label: string, tabs: Subtab[]): TemplateResult {
    return html`<nav class="subtabs" aria-label=${label}>
        ${tabs.map(
            (t) => html`<a
                href=${routePath(t.route, ctx.platform.basePath)}
                aria-current=${t.current ? "page" : "false"}
                @click=${(e: MouseEvent) => followLink(ctx, e, t.route)}
                ><azd-icon .path=${t.icon}></azd-icon>${t.label}</a
            >`,
        )}
    </nav>`;
}
