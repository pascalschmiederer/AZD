// Actions at the top of the device page: "Vom Gerät abrufen" (only on click,
// never when the page opens) and the device tests. Writing device management
// (rename, reconfigure, re-interview, remove) is left to Zigbee2MQTT.
// Hidden for readers, locked in replay. Template: input/altapp/15_knopf_refresh.png.

import { css, html, nothing, type TemplateResult } from "lit";
import type { ReadResult, ReadState } from "../api/types.ts";
import { SafeElement } from "../components/safe-element.ts";
import { mdiRefresh } from "../icons.ts";
import { shared } from "../styles.ts";
import { type ActionStatus, actionButton, callErrorText, renderStatus, writeState } from "./actions.ts";

/** Style of the status box per state of a read; every other state is an error. */
const READ_PHASE = new Map<ReadState, string>([
    ["answered", "confirmed"],
    ["waiting", "pending"],
    ["running", "pending"],
    ["cancelled", "running"],
]);

export interface DeviceSummary {
    name: string | null;
    type: string | null;
    battery: boolean;
    /** Property names that can be read; empty: only a ping. Undefined: not known (older core). */
    readable?: readonly string[];
}

export class AzdDeviceActions extends SafeElement {
    static override properties = {
        ...SafeElement.properties,
        instanceId: { type: String },
        ieee: { type: String },
        device: { attribute: false },
        status: { attribute: false },
    };
    instanceId = "";
    ieee = "";
    device: DeviceSummary = { name: null, type: null, battery: false };
    status: ActionStatus | null = null;

    static override styles = [
        shared,
        css`
            /* Same width as the test buttons below (tests.ts). */
            .action-row > .btn {
                min-width: min(100%, 15em);
                justify-content: center;
            }
            .read {
                margin-top: 8px;
                font-size: 0.875rem;
            }
            .read ul {
                margin: 4px 0 0;
                padding-left: 20px;
            }
            .names {
                overflow-wrap: anywhere;
            }
        `,
    ];

    protected renderSafe(): TemplateResult {
        const { i18n } = this.ctx;
        const mode = writeState(this.ctx);
        if (mode === "read_only" || this.device.type === "Coordinator") return html``;
        if (mode === "replay") return html`<p class="muted small">${i18n.t("manage.replay_locked")}</p>`;
        const read = this.watch(
            this.ctx.store.query<ReadResult | null>("device/read/result", {
                instance_id: this.instanceId,
                ieee: this.ieee,
            }),
        ).data;
        const reading = read?.state === "running" || read?.state === "waiting";
        // Nothing readable (e.g. many Aqara sensors): the click only checks that it answers.
        const nothingReadable = this.device.readable !== undefined && this.device.readable.length === 0;
        return html`<div class="action-row" role="group" aria-label=${i18n.t("manage.actions")}>
                ${actionButton(i18n.t("read.button"), () => this.read(), {
                    icon: mdiRefresh,
                    cls: "btn",
                    disabled: !!this.busy || reading,
                })}
            </div>
            ${nothingReadable ? html`<p class="muted small" data-nothing-readable>${i18n.t("read.nothing_readable")}</p>` : nothing}
            ${this.renderRead(read ?? null)} ${renderStatus(this.status)}
            <azd-device-test
                .ctx=${this.ctx}
                .rev=${this.rev}
                .instanceId=${this.instanceId}
                .ieee=${this.ieee}
                .battery=${this.device.battery}
            ></azd-device-test>`;
    }

    private params(extra: Record<string, unknown> = {}): Record<string, unknown> {
        return { instance_id: this.instanceId, ieee: this.ieee, ...extra };
    }

    // -- "Vom Gerät abrufen" ----------------------------------------------------------------

    private async read(): Promise<void> {
        this.status = null;
        await this.whileBusy(async () => {
            try {
                const result = await this.ctx.platform.client.call<ReadResult>("device/read", this.params());
                this.ctx.store
                    .query<ReadResult | null>("device/read/result", { instance_id: this.instanceId, ieee: this.ieee })
                    .patch(() => result);
            } catch (err) {
                this.status = { phase: "error", text: callErrorText(this.ctx, err) };
            }
        });
    }

    private async cancelRead(): Promise<void> {
        try {
            await this.ctx.platform.client.call("device/read/cancel", this.params());
        } catch (err) {
            this.status = { phase: "error", text: callErrorText(this.ctx, err) };
        }
    }

    private renderRead(read: ReadResult | null): TemplateResult | typeof nothing {
        if (!read) return nothing;
        const { i18n } = this.ctx;
        const phase = READ_PHASE.get(read.state) ?? "error";
        const lines = this.readLines(read);
        return html`<div class="read action-status ${phase}" role="status" aria-live="polite">
            <strong>${i18n.t(`read.state.${read.state}`)}</strong>
            ${lines.length ? html`<ul>${lines.map((l) => html`<li>${l}</li>`)}</ul>` : nothing}
            ${
                read.state === "waiting" || read.state === "running"
                    ? html`<button class="btn secondary" @click=${() => this.cancelRead()}>${i18n.t("read.cancel")}</button>`
                    : nothing
            }
        </div>`;
    }

    /** Progress, counts, names of the attributes without answer and the reason of one read. */
    private readLines(read: ReadResult): Array<TemplateResult | string> {
        const { i18n } = this.ctx;
        const a = read.attributes;
        const lines: Array<TemplateResult | string> = [];
        if (read.state === "waiting" && read.expires_at)
            lines.push(i18n.t("read.waiting_until", { time: i18n.dateTime(read.expires_at) }));
        if (read.state === "running" && a.sent) lines.push(i18n.t("read.progress", { sent: a.sent, total: a.total }));
        if (read.state === "answered" || read.state === "failed" || read.state === "no_answer") {
            lines.push(
                read.response_ms !== null
                    ? i18n.t("read.answered_after", { value: i18n.withUnit(read.response_ms, "unit.ms") })
                    : i18n.t("read.not_answered"),
            );
            if (a.total) lines.push(i18n.t("read.counts", { answered: a.answered, failed: a.failed, total: a.total }));
            if (a.failed_names.length)
                lines.push(
                    html`<span class="names">${i18n.t("read.failed_names", { names: a.failed_names.join(", ") })}</span>`,
                );
            if (a.unanswered_names.length)
                lines.push(
                    html`<span class="names">${i18n.t("read.unanswered_names", { names: a.unanswered_names.join(", ") })}</span>`,
                );
            if (a.total) lines.push(i18n.t("read.values_hint"));
        }
        const reason = read.reason
            ? `${i18n.textOr(`read.reason.${read.reason.code}`, read.reason.code)}${read.reason.status ? ` (${read.reason.status})` : ""}`
            : null;
        if (reason) lines.push(i18n.t("read.reason", { reason }));
        return lines;
    }
}
