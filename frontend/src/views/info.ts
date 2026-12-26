// Settings tab "Info" (real test 2026-12-23): every version AZD can determine: AZD
// itself, the platform below it, Zigbee2MQTT, zigbee-herdsman, the coordinator and the
// collector. End devices and routers are not listed here (their firmware is on the
// device pages). Below the versions: the capabilities of the instance (moved from the
// overview, real test 2026-12-23).

import { css, html, nothing, type TemplateResult } from "lit";
import type { Capability, InstanceStatus, SystemStatus } from "../api/types.ts";
import { SafeElement } from "../components/safe-element.ts";
import { facts } from "../components/ui.ts";
import { shared } from "../styles.ts";
import { loadingLine } from "./actions.ts";
import { capabilityReason, otherAdapterOnly } from "./capability-text.ts";
import { selfDiagnosis } from "./coordinator.ts";

export class AzdInfo extends SafeElement {
    static override styles = [
        shared,
        css`
            :host {
                display: grid;
                gap: 16px;
            }
            h3 {
                font-size: 1rem;
                margin: 20px 0 8px;
            }
            .caps {
                display: flex;
                flex-direction: column;
                gap: 8px;
            }
            .cap-group {
                display: grid;
                gap: 10px;
            }
            .cap {
                display: grid;
                grid-template-columns: minmax(0, 1fr) auto;
                gap: 2px 12px;
            }
            .cap-group h4 {
                margin: 12px 0 2px;
                font-size: 0.85rem;
                font-weight: 500;
                color: var(--secondary-text-color, #6b7280);
            }
            .cap-group:first-child h4 {
                margin-top: 0;
            }
            .cap .reason {
                grid-column: 1 / -1;
            }
        `,
    ];

    protected renderSafe(): TemplateResult {
        const status = this.ctx.store.status.state.data;
        if (!status) return loadingLine(this.ctx, this.ctx.store.status.state.error);
        return html`${this.renderAzd(status)} ${status.instances.map((instance) => this.renderInstance(instance))}`;
    }

    private num(value: number | null | undefined): string | null {
        return value === null || value === undefined ? null : String(value);
    }

    private renderAzd(status: SystemStatus): TemplateResult {
        const { i18n, platform } = this.ctx;
        return html`<azd-card .heading=${i18n.t("info.azd")}>
            <p class="muted small">${i18n.t("info.hint")}</p>
            ${facts([
                [i18n.t("info.version"), `${status.version} · ${i18n.t(`sys.mode.${status.mode}`)}`, "azd"],
                [i18n.t("info.api"), this.num(status.api_version)],
                [i18n.t("info.schema"), this.num(status.schema_version)],
                [i18n.t("info.config_schema"), this.num(status.config_schema_version)],
                [i18n.t("info.contract"), this.num(status.collector_contract_version)],
                [i18n.t("info.ha"), platform.hostVersion ?? null, "ha"],
                [i18n.t("info.python"), status.platform?.python ?? null],
                [i18n.t("info.sqlite"), status.platform?.sqlite ?? null],
            ])}
        </azd-card>`;
    }

    private renderInstance(instance: InstanceStatus): TemplateResult {
        const { i18n } = this.ctx;
        const versions = selfDiagnosis(instance)?.versions;
        const bridge = instance.bridge;
        const c = versions?.coordinator ?? {};
        const install = instance.collector_install;
        const connection = c.connection ? i18n.t(`info.connection.${c.connection}`) : null;
        return html`<azd-card .heading=${instance.name}>
            ${facts([
                instance.zha ? [i18n.t("zha.title"), instance.zha.version, "zha"] : null,
                instance.zha ? null : [i18n.t("info.z2m"), versions?.z2m ?? bridge?.version ?? null, "z2m"],
                [i18n.t("info.herdsman"), versions?.herdsman ?? null],
                [i18n.t("info.coordinator_type"), c.type ?? bridge?.coordinator?.type ?? null, "coordinator"],
                [
                    i18n.t("info.coordinator_firmware"),
                    c.firmware_revision ?? versions?.coordinator_firmware ?? bridge?.coordinator?.revision ?? null,
                ],
                [i18n.t("info.coordinator_release"), c.firmware_release ?? null],
                [i18n.t("info.coordinator_product"), this.num(c.product)],
                [i18n.t("info.coordinator_transport"), this.num(c.transport_rev)],
                [i18n.t("info.coordinator_ezsp"), this.num(c.ezsp_version)],
                [i18n.t("info.coordinator_adapter"), c.adapter ?? null],
                [i18n.t("info.coordinator_connection"), connection],
                [
                    i18n.t("info.zerostack"),
                    c.zerostack ? i18n.textOr(`coord.zerostack.${c.zerostack}`, c.zerostack) : null,
                ],
                [i18n.t("info.coordinator_ieee"), c.ieee ?? bridge?.coordinator?.ieee ?? null],
                [
                    i18n.t("info.collector_running"),
                    versions?.collector ?? install?.running_version ?? null,
                    "collector",
                ],
                [i18n.t("info.collector_installed"), install?.installed?.version ?? null],
                instance.zha ? null : [i18n.t("info.collector_bundle"), install?.bundle?.version ?? null],
            ])}
            ${this.renderCapabilities(instance)}
        </azd-card>`;
    }

    /**
     * Grouped: available first, then limited or unknown, then missing; what only another
     * coordinator adapter (e.g. EmberZNet) delivers comes last and grey, so it does not
     * read as a fault (real test 2026-12-23).
     */
    private renderCapabilities(instance: InstanceStatus): TemplateResult {
        const { i18n } = this.ctx;
        const tone: Record<string, string> = {
            available: "ok",
            limited: "warn",
            unsupported: "bad",
            unknown: "unknown",
        };
        const groupOf = (cap: Capability): CapGroup => {
            if (cap.state === "available") return "available";
            if (cap.state === "unsupported") return otherAdapterOnly(cap.reason) ? "other_adapter" : "missing";
            return "partial";
        };
        const byName = (a: Capability, b: Capability) =>
            i18n.textOr(`capability.${a.name}`, a.name).localeCompare(i18n.textOr(`capability.${b.name}`, b.name));
        const row = (cap: Capability, group: CapGroup) => html`<div class="cap">
            <span>${i18n.textOr(`capability.${cap.name}`, cap.name)}</span>
            <span class="badge"
                ><span class="dot ${group === "other_adapter" ? "unknown" : (tone[cap.state] ?? "unknown")}"></span>${
                    group === "other_adapter" ? i18n.t("caps.state.other_adapter") : i18n.t(`caps.state.${cap.state}`)
                }</span
            >
            ${cap.reason ? html`<span class="reason muted small">${capabilityReason(i18n, cap.reason)}</span>` : nothing}
        </div>`;
        return html`<h3>${i18n.t("caps.title")}</h3>
            ${
                instance.capabilities.length === 0
                    ? html`<p class="muted">${i18n.t("caps.none")}</p>`
                    : html`<div class="caps" data-caps>
                          ${CAP_GROUPS.map((group) => {
                              const caps = instance.capabilities.filter((c) => groupOf(c) === group).sort(byName);
                              return caps.length === 0
                                  ? nothing
                                  : html`<section class="cap-group" data-cap-group=${group}>
                                        <h4>${i18n.t(`caps.group.${group}`)}</h4>
                                        ${caps.map((c) => row(c, group))}
                                    </section>`;
                          })}
                      </div>`
            }`;
    }
}

type CapGroup = "available" | "partial" | "missing" | "other_adapter";
const CAP_GROUPS: CapGroup[] = ["available", "partial", "missing", "other_adapter"];
