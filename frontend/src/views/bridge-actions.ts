// Zigbee2MQTT options in the bridge card: log level and restart; join window
// open/close.
// A level is chosen in the select and sent only with "Übernehmen" (arrow keys in a closed
// select would otherwise send at every step). Afterwards the select shows again the level
// Zigbee2MQTT reports in bridge/info, so a new level appears only after Zigbee2MQTT
// confirmed it. A restart
// needs a confirmation; the card then shows offline and online without reloading.

import { css, html, nothing, type TemplateResult } from "lit";
import { live } from "lit/directives/live.js";
import type { InstanceStatus } from "../api/types.ts";
import { SafeElement } from "../components/safe-element.ts";
import { inputValue } from "../components/ui.ts";
import { shared } from "../styles.ts";
import { type ActionStatus, actionButton, ask, impactBadge, renderStatus, runAction, writeState } from "./actions.ts";

const LEVELS = ["error", "warning", "info", "debug"];

export class AzdBridgeActions extends SafeElement {
    static override properties = {
        ...SafeElement.properties,
        instance: { attribute: false },
        status: { attribute: false },
        chosen: { attribute: false },
    };
    instance: InstanceStatus | null = null;
    status: ActionStatus | null = null;
    /** Level picked in the select but not sent yet. */
    chosen: string | null = null;

    static override styles = [
        shared,
        css`
            :host {
                display: block;
            }
            label.field {
                max-width: 260px;
            }
        `,
    ];

    protected renderSafe(): TemplateResult {
        const instance = this.instance;
        const { i18n } = this.ctx;
        if (!instance || writeState(this.ctx) !== "write" || !instance.bridge?.received) return html``;
        const level = instance.bridge.log_level ?? "";
        return html`<div class="action-row">
                <label class="field"
                    >${i18n.t("bridge.log_level")} ${impactBadge(this.ctx, "bridge/log_level")}
                    <select
                        ?disabled=${this.busy}
                        .value=${live(this.chosen ?? level)}
                        @change=${(e: Event) => (this.chosen = inputValue(e))}
                    >
                        ${level ? nothing : html`<option value="">${i18n.t("value.missing")}</option>`}
                        ${LEVELS.map((l) => html`<option value=${l}>${i18n.t(`bridge.log_level.${l}`)}</option>`)}
                    </select>
                    <span class="hint">${i18n.t("bridge.log_level_help")}</span></label
                >
                <button
                    class="btn secondary"
                    ?disabled=${this.busy || !this.chosen || this.chosen === level}
                    @click=${() => this.setLevel()}
                >
                    ${i18n.t("bridge.log_level_apply")}
                </button>
                ${actionButton(this.ctx, "bridge/restart", i18n.t("bridge.restart"), () => this.restart(), { disabled: !!this.busy })}
            </div>
            ${renderStatus(this.status)}`;
    }

    private async setLevel(): Promise<void> {
        const level = this.chosen;
        // Back to the confirmed level until bridge/info reports the new one.
        this.chosen = null;
        if (!this.instance || !level || !LEVELS.includes(level)) return;
        await this.act("bridge/log_level", { instance_id: this.instance.id, level });
    }

    private async restart(): Promise<void> {
        const instance = this.instance;
        if (!instance) return;
        const { i18n } = this.ctx;
        const ok = await ask(this.ctx, {
            title: i18n.t("bridge.restart_title"),
            text: i18n.t("bridge.restart_text", { name: instance.name }),
            confirm: i18n.t("bridge.restart"),
            danger: true,
        });
        if (!ok) return;
        await this.act("bridge/restart", { instance_id: instance.id });
    }

    private async act(command: string, params: Record<string, unknown>): Promise<void> {
        await this.whileBusy(() => runAction(this.ctx, command, params, (s) => (this.status = s)));
    }
}
