// Settings over the existing API: instances (shown; HA manages them on its integrations
// page), storage retention and size, export and system state.

import { css, html, nothing, type TemplateResult } from "lit";
import type { InstanceStatus, StorageSettingsResult } from "../api/types.ts";
import { followLink } from "../components/links.ts";
import { SafeElement } from "../components/safe-element.ts";
import { options } from "../components/ui.ts";
import { type Feature, hasFeature, instancesWith, isZha } from "../context.ts";
import {
    mdiCogOutline,
    mdiDatabaseExportOutline,
    mdiDatabaseOutline,
    mdiInformationOutline,
    mdiPuzzleOutline,
    mdiServerNetwork,
    mdiStethoscope,
    mdiZigbee,
} from "../icons.ts";
import type { SettingsSection } from "../router.ts";
import { zhaFact } from "../status-model.ts";
import { shared } from "../styles.ts";
import { ask, describeError, loadingLine, writeState } from "./actions.ts";

/** Unit text key per storage setting; a setting without one is shown as raw value. */
const STORAGE_UNITS: Record<string, string> = {
    raw_retention_hours: "unit.hours",
    rollup_5m_retention_days: "unit.days",
    rollup_1h_retention_days: "unit.days",
    event_retention_days: "unit.days",
    max_size_mb: "unit.mb",
    flush_interval_s: "unit.seconds",
    buffer_limit: "unit.values",
};

/** Key of `effective_retention` per retention setting (docs/DATENMODELL.md). */
const EFFECTIVE_KEYS: Record<string, string> = {
    raw_retention_hours: "raw_hours",
    rollup_5m_retention_days: "rollup_5m_days",
    rollup_1h_retention_days: "rollup_1h_days",
    event_retention_days: "event_days",
};

/** The part of diagnostics/engine the settings page reads. */
interface EngineSettingsResult {
    effective: Record<string, { value: number | string; source: string }>;
}

type Message = { kind: "ok" | "error"; text: string } | null;

export class AzdSettings extends SafeElement {
    static override properties = {
        ...SafeElement.properties,
        section: { type: String },
        storageDraft: { state: true },
        storageMessage: { state: true },
        collectorMessage: { state: true },
        outsideDraft: { state: true },
        outsideMessage: { state: true },
    };
    section: SettingsSection | undefined;
    storageDraft: Record<string, string> | null = null;
    storageMessage: Message = null;
    collectorMessage: Message = null;
    /** Chosen but not yet saved: hide the devices outside Zigbee2MQTT. */
    outsideDraft: boolean | null = null;
    outsideMessage: Message = null;

    static override styles = [
        shared,
        css`
            .layout {
                display: grid;
                grid-template-columns: 240px minmax(0, 1fr);
                gap: 16px;
                align-items: start;
            }
            @media (max-width: 870px) {
                .layout {
                    grid-template-columns: minmax(0, 1fr);
                }
            }
            nav.sections {
                display: flex;
                flex-direction: column;
                gap: 2px;
            }
            @media (max-width: 870px) {
                nav.sections {
                    flex-direction: row;
                    flex-wrap: wrap;
                    gap: 8px;
                }
            }
            nav.sections a {
                display: flex;
                align-items: center;
                gap: 12px;
                min-height: 44px;
                padding: 0 12px;
                border-radius: 10px;
                color: var(--primary-text-color, #212121);
                text-decoration: none;
            }
            nav.sections a[aria-current="page"] {
                background: var(--sidebar-selected-background-color, rgba(3, 169, 244, 0.12));
                color: var(--primary-color, #03a9f4);
                font-weight: 500;
            }
            .stack {
                display: flex;
                flex-direction: column;
                gap: 16px;
            }
            .inst {
                display: flex;
                gap: 12px;
                align-items: flex-start;
                justify-content: space-between;
                flex-wrap: wrap;
                padding: 12px 0;
                border-bottom: 1px solid var(--divider-color, #e0e0e0);
            }
            .inst:last-child {
                border-bottom: none;
            }
            .inst .meta {
                display: flex;
                flex-direction: column;
                gap: 4px;
                min-width: 0;
            }
            .actions {
                display: flex;
                gap: 8px;
                flex-wrap: wrap;
                align-items: center;
            }
            form {
                display: grid;
                grid-template-columns: repeat(2, minmax(0, 1fr));
                gap: 12px 16px;
            }
            form .full {
                grid-column: 1 / -1;
            }
            @media (max-width: 600px) {
                form {
                    grid-template-columns: minmax(0, 1fr);
                }
            }
        `,
    ];

    protected renderSafe(): TemplateResult {
        const { i18n, platform } = this.ctx;
        const section = this.section ?? "instances";
        const all = this.ctx.store.status.state.data?.instances ?? [];
        const offered = (feature: Feature) => all.length === 0 || all.some((i) => hasFeature(i, feature));
        const sections: Array<{ id: SettingsSection; label: string; icon: string }> = [
            { id: "instances", label: i18n.t("settings.instances"), icon: mdiServerNetwork },
            { id: "storage", label: i18n.t("settings.storage"), icon: mdiDatabaseOutline },
            { id: "export", label: i18n.t("settings.export"), icon: mdiDatabaseExportOutline },
            { id: "system", label: i18n.t("settings.system"), icon: mdiStethoscope },
            { id: "profiles", label: i18n.t("settings.profiles"), icon: mdiCogOutline },
            { id: "z2m", label: i18n.t("settings.z2m"), icon: mdiZigbee },
            { id: "collector", label: i18n.t("settings.collector"), icon: mdiPuzzleOutline },
            { id: "info", label: i18n.t("settings.info"), icon: mdiInformationOutline },
        ];
        const needed: Partial<Record<SettingsSection, Feature>> = {
            export: "export",
            z2m: "backend_management",
            collector: "collector",
        };
        const missing = needed[section];
        return html`<div class="layout">
            <nav class="sections" aria-label=${i18n.t("nav.settings")}>
                ${sections
                    .filter((s) => !needed[s.id] || offered(needed[s.id] as Feature))
                    .map(
                        (s) => html`<a
                        href=${`${platform.basePath}/settings/${s.id}`}
                        aria-current=${section === s.id ? "page" : "false"}
                        @click=${(e: MouseEvent) => followLink(this.ctx, e, { view: "settings", section: s.id })}
                        ><azd-icon .path=${s.icon}></azd-icon>${s.label}</a
                    >`,
                    )}
            </nav>
            <div class="stack">${
                missing && !offered(missing)
                    ? html`<azd-card data-not-offered><p class="muted">${i18n.t("feature.not_offered")}</p></azd-card>`
                    : this.renderSection(section)
            }</div>
        </div>`;
    }

    private renderSection(section: SettingsSection): TemplateResult {
        if (section === "storage") return this.renderStorage();
        if (section === "export") return html`<azd-export .ctx=${this.ctx} .rev=${this.rev}></azd-export>`;
        if (section === "system")
            return html`<azd-system-status .ctx=${this.ctx} .rev=${this.rev}></azd-system-status>`;
        // The same editor as under Diagnose → Profile (real test 2026-12-23).
        if (section === "profiles")
            return html`<azd-profile-editor .ctx=${this.ctx} .rev=${this.rev}></azd-profile-editor>`;
        if (section === "collector") return this.renderCollector();
        if (section === "z2m") return this.renderZ2m();
        if (section === "info") return html`<azd-info .ctx=${this.ctx} .rev=${this.rev}></azd-info>`;
        return this.renderInstances();
    }

    /** Log level and restart of Zigbee2MQTT: settings, not on the overview (real test 2026-12-23). */
    private renderZ2m(): TemplateResult {
        const { i18n, store } = this.ctx;
        const status = store.status.state;
        if (!status.data) return loadingLine(this.ctx, status.error);
        return html`${instancesWith(this.ctx, "backend_management").map(
            (instance) => html`<azd-card .heading=${instance.name}>
                <p class="muted small">${i18n.t("settings.z2m.help")}</p>
                ${
                    instance.bridge?.received
                        ? html`<azd-bridge-actions .ctx=${this.ctx} .rev=${this.rev} .instance=${instance}></azd-bridge-actions>`
                        : html`<p class="muted">${i18n.t("bridge.no_data")}</p>`
                }
            </azd-card>`,
        )}`;
    }

    /** Install, update and remove the collector: actions live here, not in the overview. */
    private renderCollector(): TemplateResult {
        const { i18n, store } = this.ctx;
        const status = store.status.state;
        if (!status.data) return loadingLine(this.ctx, status.error);
        return html`${this.renderCollectorAuto()}
        ${instancesWith(this.ctx, "collector").map(
            (instance) => html`<azd-card .heading=${instance.name}>
                <p class="muted small">${i18n.t("settings.collector.help")}</p>
                <azd-collector-install .ctx=${this.ctx} .rev=${this.rev} .instance=${instance}></azd-collector-install>
            </azd-card>`,
        )}`;
    }

    /** "Update automatically" for every instance (user decision 2026-12-24). */
    private renderCollectorAuto(): TemplateResult {
        const { i18n } = this.ctx;
        const state = this.watch(this.ctx.store.query<{ settings: Record<string, number> }>("operations/settings"));
        const settings = state.data?.settings;
        const disabled = writeState(this.ctx) !== "write" || this.busy || !settings;
        const message = this.collectorMessage;
        return html`<azd-card .heading=${i18n.t("settings.collector.auto_title")}>
            <label class="switch" data-collector-auto>
                <input
                    type="checkbox"
                    .checked=${Boolean(settings?.collector_auto_update)}
                    ?disabled=${disabled}
                    @change=${(e: Event) => this.setCollectorAuto((e.target as HTMLInputElement).checked)}
                />
                ${i18n.t("settings.collector.auto")}
            </label>
            <p class="muted small">${i18n.t("settings.collector.auto_help")}</p>
            ${
                message
                    ? html`<p class="action-status ${message.kind === "ok" ? "confirmed" : "error"}" role="status">
                          ${message.text}
                      </p>`
                    : nothing
            }
        </azd-card>`;
    }

    private async setCollectorAuto(on: boolean): Promise<void> {
        this.collectorMessage = null;
        await this.whileBusy(async () => {
            try {
                await this.ctx.platform.client.call("operations/settings/update", {
                    collector_auto_update: on ? 1 : 0,
                });
            } catch (err) {
                this.collectorMessage = { kind: "error", text: describeError(this.ctx.i18n, err) };
            }
        });
        void this.ctx.store.query("operations/settings").refresh();
    }

    // -- instances -----------------------------------------------------------------------

    private renderInstances(): TemplateResult {
        const { i18n, store } = this.ctx;
        const source = store.instances.state;
        const status = store.status.state.data;
        return html`
            <azd-card .heading=${i18n.t("settings.instances")} class=${source.stale ? "stale" : ""}>
                <p class="muted">${i18n.t("instances.ha_hint")} <a href="/config/integrations/integration/azd">${i18n.t("instances.ha_link")}</a></p>
                ${source.data === undefined ? loadingLine(this.ctx, source.error, { reason: "none" }) : nothing}
                ${source.data?.length === 0 ? html`<p class="muted">${i18n.t("instances.empty")}</p>` : nothing}
                ${(source.data ?? []).map((instance) => {
                    const live = status?.instances.find((i) => i.id === instance.id);
                    if (isZha(live)) return this.renderZhaInstance(live as InstanceStatus);
                    const connected = live?.connection?.connected;
                    return html`<div class="inst">
                        <div class="meta">
                            <strong>${instance.name}</strong>
                            <span class="muted small">${i18n.t("instances.base_topic")}: ${instance.base_topic}</span>
                            <span class="badge"
                                ><span class="dot ${connected === undefined ? "unknown" : connected ? "ok" : "bad"}"></span
                                >${connected === undefined ? i18n.t("infra.mqtt.none") : connected ? i18n.t("infra.mqtt.connected") : i18n.t("infra.mqtt.down")}</span
                            >
                        </div>
                    </div>`;
                })}
            </azd-card>
            ${!status || instancesWith(this.ctx, "collector").length ? this.renderOutside() : nothing}
        `;
    }

    /** ZHA has no broker and no base topic; the option of AZD decides what is read. */
    private renderZhaInstance(instance: InstanceStatus): TemplateResult {
        const { i18n, store } = this.ctx;
        const fact = zhaFact(instance, store.client.link);
        return html`<div class="inst" data-zha>
            <div class="meta">
                <strong>${instance.name}</strong>
                <span class="muted small"
                    >${i18n.t("instances.zha")} · ${i18n.t("zha.extended")}: ${i18n.t(instance.zha?.extended ? "value.on" : "value.off")}</span
                >
                <span class="badge"><span class="dot ${fact.tone}"></span>${i18n.t(fact.key)}</span>
            </div>
        </div>`;
    }

    /** Leave devices Zigbee2MQTT does not list out of every list and count. */
    private renderOutside(): TemplateResult {
        const { i18n, store } = this.ctx;
        const state = this.watch(store.query<EngineSettingsResult>("diagnostics/engine"));
        const heading = i18n.t("settings.outside");
        if (!state.data) return html`<azd-card .heading=${heading}>${loadingLine(this.ctx, state.error)}</azd-card>`;
        const saved = state.data.effective.outside_devices?.value === "hide";
        const chosen = this.outsideDraft ?? saved;
        const mode = writeState(this.ctx);
        const message = this.outsideMessage;
        return html`<azd-card .heading=${heading} data-outside-setting>
            <form @submit=${(e: Event) => this.saveOutside(e, chosen)}>
                <label class="switch full">
                    <input
                        type="checkbox"
                        name="outside_devices"
                        .checked=${chosen}
                        ?disabled=${mode !== "write" || this.busy}
                        @change=${(e: Event) => {
                            this.outsideDraft = (e.target as HTMLInputElement).checked;
                            this.outsideMessage = null;
                        }}
                    />
                    ${i18n.t("settings.outside.hide")}
                </label>
                <p class="full muted small">${i18n.t("settings.outside.help")}</p>
                ${
                    mode === "read_only"
                        ? html`<p class="full muted">${i18n.t("state.read_only")}</p>`
                        : html`<div class="full actions">
                              <button class="btn" type="submit" ?disabled=${mode !== "write" || this.busy || chosen === saved}>
                                  ${i18n.t("action.save")}
                              </button>
                          </div>`
                }
                ${message ? html`<p class="full ${message.kind === "error" ? "error-box" : ""}" role="status">${message.text}</p>` : nothing}
            </form>
        </azd-card>`;
    }

    private async saveOutside(event: Event, hide: boolean): Promise<void> {
        event.preventDefault();
        await this.whileBusy(async () => {
            const { i18n, platform, store } = this.ctx;
            try {
                await platform.client.call("diagnostics/engine/update", {
                    settings: { outside_devices: hide ? "hide" : null },
                });
                // Lists and counts of every page change with it.
                await store.refreshAll();
                this.outsideDraft = null;
                this.outsideMessage = { kind: "ok", text: i18n.t("settings.outside.saved") };
            } catch (err) {
                this.outsideMessage = { kind: "error", text: describeError(i18n, err) };
            }
        });
    }

    // -- storage -------------------------------------------------------------------------

    private renderStorage(): TemplateResult {
        const { i18n, platform, store } = this.ctx;
        const source = store.storage.state;
        const data = source.data;
        if (!data) {
            return html`<azd-card .heading=${i18n.t("settings.storage")}>${loadingLine(this.ctx, source.error, { reason: "none" })}</azd-card>`;
        }
        const draft =
            this.storageDraft ?? Object.fromEntries(Object.entries(data.settings).map(([k, v]) => [k, String(v)]));
        const keys = Object.keys(data.limits);
        const unit = (key: string) => (STORAGE_UNITS[key] ? i18n.t(STORAGE_UNITS[key]) : i18n.t("unit.raw"));
        return html`<azd-card .heading=${i18n.t("settings.storage")} class=${source.stale ? "stale" : ""}>
            <p class="muted">${i18n.t("storage.intro")}</p>
            ${platform.canWrite ? nothing : html`<p class="muted">${i18n.t("state.read_only")}</p>`}
            <form @submit=${(e: Event) => this.saveStorage(e)}>
                ${this.renderStorageProfile(data, draft)}
                ${keys.map((key) => {
                    const limit = data.limits[key];
                    const label = i18n.textOr(`storage.setting.${key}`, key);
                    const effective = data.effective_retention?.[EFFECTIVE_KEYS[key] ?? ""];
                    return html`<label class="field"
                        >${label} (${unit(key)})<input
                            type="number"
                            name=${key}
                            min=${limit?.min ?? ""}
                            max=${limit?.max ?? ""}
                            step="1"
                            ?disabled=${!platform.canWrite}
                            .value=${draft[key] ?? ""}
                            @input=${(e: Event) => {
                                this.storageDraft = { ...draft, [key]: (e.target as HTMLInputElement).value };
                            }}
                        /><span class="hint"
                            >${i18n.t("storage.range", { min: i18n.number(limit?.min ?? 0), max: i18n.number(limit?.max ?? 0), unit: unit(key) })}</span
                        >${
                            typeof effective === "number"
                                ? html`<span class="hint" role="note"
                                      >${i18n.t("storage.effective", { value: i18n.number(effective), unit: unit(key) })}</span
                                  >`
                                : nothing
                        }</label
                    >`;
                })}
                ${
                    platform.canWrite
                        ? html`<div class="full actions">
                              <button class="btn" type="submit" ?disabled=${this.busy || !this.storageDraft}>${i18n.t("action.save")}</button>
                              ${
                                  this.storageDraft
                                      ? html`<button class="btn secondary" type="button" @click=${() => {
                                            this.storageDraft = null;
                                            this.storageMessage = null;
                                        }}>${i18n.t("action.reset")}</button>`
                                      : nothing
                              }
                          </div>`
                        : nothing
                }
                ${this.storageMessage ? html`<p class="full ${this.storageMessage.kind === "error" ? "error-box" : ""}" role="status">${this.storageMessage.text}</p>` : nothing}
            </form>
        </azd-card>`;
    }

    /** Profile choice: picking "standard" or "sd_card" fills its fields; saving stays a
     *  separate step, so nothing changes by itself. */
    private renderStorageProfile(
        data: StorageSettingsResult,
        draft: Record<string, string>,
    ): TemplateResult | typeof nothing {
        const { i18n, platform } = this.ctx;
        const profiles = data.profiles;
        if (!profiles) return nothing;
        const matches = (values: Record<string, number>) =>
            Object.entries(values).every(([key, value]) => Number(draft[key]) === value);
        const current = Object.keys(profiles).find((name) => matches(profiles[name] ?? {})) ?? "custom";
        const sd = profiles.sd_card;
        return html`<label class="field full"
            >${i18n.t("storage.profile")}<select
                name="profile"
                ?disabled=${!platform.canWrite}
                @change=${(e: Event) => {
                    const values = profiles[(e.target as HTMLSelectElement).value];
                    if (!values) return;
                    this.storageDraft = {
                        ...draft,
                        ...Object.fromEntries(Object.entries(values).map(([k, v]) => [k, String(v)])),
                    };
                }}
            >
                ${options(
                    [...Object.keys(profiles), "custom"].map(
                        (name) => [name, i18n.textOr(`storage.profile.${name}`, name)] as [string, string],
                    ),
                    current,
                )}
            </select>
            ${
                current === "sd_card" && sd
                    ? html`<span class="hint" role="note"
                          >${i18n.t("storage.profile.sd_card_price", { minutes: i18n.number(Math.round((sd.flush_interval_s ?? 300) / 60)) })}</span
                      >`
                    : nothing
            }</label
        >`;
    }

    private async saveStorage(event: Event): Promise<void> {
        event.preventDefault();
        const draft = this.storageDraft;
        const current = this.ctx.store.storage.state.data;
        if (!draft || !current || this.busy) return;
        const changes: Record<string, number> = {};
        for (const [key, value] of Object.entries(draft)) {
            const number = Number(value);
            if (value.trim() === "" || !Number.isInteger(number)) {
                this.storageMessage = { kind: "error", text: this.ctx.i18n.t("storage.invalid") };
                return;
            }
            if (current.settings[key] !== number) changes[key] = number;
        }
        if (Object.keys(changes).length === 0) {
            this.storageDraft = null;
            return;
        }
        const shorter = Object.entries(changes).some(
            ([key, value]) => key.includes("retention") && value < (current.settings[key] ?? value),
        );
        if (shorter) {
            const { i18n } = this.ctx;
            const title = i18n.t("storage.shorter_title");
            if (
                !(await ask(this.ctx, {
                    title,
                    text: i18n.t("storage.shorter_text"),
                    confirm: i18n.t("action.save"),
                    danger: true,
                }))
            )
                return;
        }
        await this.whileBusy(async () => {
            try {
                await this.ctx.platform.client.call("storage/settings/update", changes);
                this.storageMessage = { kind: "ok", text: this.ctx.i18n.t("storage.saved") };
                // Read first, so the fields never fall back to the values before saving.
                await this.ctx.store.storage.refresh();
                // Typed on while saving: that input stays as the new draft.
                if (this.storageDraft === draft) this.storageDraft = null;
            } catch (err) {
                this.storageMessage = { kind: "error", text: describeError(this.ctx.i18n, err) };
            }
        });
    }
}
