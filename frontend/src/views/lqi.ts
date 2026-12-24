// LQI mark of the routing views: bars plus the named level, shared by the path
// of a device and the router usage.

import { css, html, type TemplateResult } from "lit";
import { lqiBars, lqiTone } from "./routing-format.ts";

export const lqiStyles = css`
    .lqi {
        display: inline-flex;
        align-items: flex-end;
        gap: 2px;
        height: 12px;
        vertical-align: baseline;
    }
    .lqi i {
        display: block;
        width: 3px;
        background: var(--divider-color, #d0d0d0);
        border-radius: 1px;
    }
    .lqi i:nth-child(1) {
        height: 4px;
    }
    .lqi i:nth-child(2) {
        height: 7px;
    }
    .lqi i:nth-child(3) {
        height: 10px;
    }
    .lqi i:nth-child(4) {
        height: 12px;
    }
    .lqi i.on {
        background: var(--primary-text-color, #212121);
    }
    .lqi.warn i.on {
        background: var(--warning-color, #ffa600);
    }
`;

/** Bars and text of a fixed LQI level; the level is named, never colour alone. */
export function lqiMark(i18n: { t(key: string): string }, level: string | null | undefined): TemplateResult {
    const bars = lqiBars(level as never);
    return html`<span class="lqi ${lqiTone(level as never)}" aria-hidden="true"
            >${[1, 2, 3, 4].map((n) => html`<i class=${n <= bars ? "on" : ""}></i>`)}</span
        ><span class="visually-hidden">${level ? i18n.t(`route.lqi.${level}`) : ""}</span>`;
}
