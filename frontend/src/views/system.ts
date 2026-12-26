// Settings section "System": self-diagnosis of AZD and of every instance,
// storage medium with its hint and the diagnosis settings with
// "Jetzt prüfen", ZeroStack telemetry and the thresholds of the infrastructure rules.
// Everything comes from system/status and infrastructure/settings.

import { css, html, nothing, type TemplateResult } from "lit";
import type {
    CoordinatorInfo,
    CoreSelfDiagnosis,
    HealthCheckResult,
    InfraSettings,
    InstanceSelfDiagnosis,
    ZsTelemetry,
} from "../api/infrastructure-types.ts";
import type { MetricPeriod } from "../api/metrics-types.ts";
import type { InstanceStatus, SystemStatus } from "../api/types.ts";
import { appLink } from "../components/links.ts";
import { SafeElement } from "../components/safe-element.ts";
import { type Fact, facts, inputValue } from "../components/ui.ts";
import { hasFeature, isZha } from "../context.ts";
import { mdiRefresh } from "../icons.ts";
import { zhaFact } from "../status-model.ts";
import { shared } from "../styles.ts";
import { callErrorText, loadingLine } from "./actions.ts";
import { codeText, selfDiagnosis } from "./coordinator.ts";
import { zerostackRow } from "./zerostack.ts";
import { zerostackHistory } from "./zerostack-history.ts";

const UNIT_KEYS: Record<string, string> = {
    min: "unit.minutes",
    s: "unit.s",
    ms: "unit.ms",
    "%": "unit.percent",
    count: "unit.count",
};

type Message = { kind: "ok" | "error"; text: string } | null;

/** Choices of the background interval (s): the core allows 60-3600 s. */
/** Choices of the interval per device: hours (real test 2026-12-23). */
const BACKGROUND_INTERVALS_S = [3600, 21_600, 43_200, 86_400];

export class AzdSystemStatus extends SafeElement {
    static override properties = {
        ...SafeElement.properties,
        message: { state: true },
        draft: { state: true },
        checks: { state: true },
        zsErrors: { state: true },
        zsPeriod: { state: true },
    };
    message: Message = null;
    /** Thresholds being edited (text of the inputs); null: not editing. */
    draft: Record<string, string> | null = null;
    checks: Record<string, HealthCheckResult | string> = {};
    /** Error of the last ZeroStack check or switch per instance. */
    zsErrors: Record<string, string | null> = {};
    /** Period of the ZeroStack history (all instances). */
    zsPeriod: MetricPeriod = "24h";

    static override styles = [
        shared,
        css`
            :host {
                display: flex;
                flex-direction: column;
                gap: 16px;
            }
            dl.facts dt {
                color: var(--secondary-text-color, #727272);
            }
            .bg-controls {
                display: flex;
                flex-wrap: wrap;
                align-items: center;
                gap: 8px 16px;
            }
            .row {
                display: flex;
                gap: 8px;
                align-items: center;
                justify-content: space-between;
                flex-wrap: wrap;
                padding: 8px 0;
                border-bottom: 1px solid var(--divider-color, #e0e0e0);
            }
            .row:last-child {
                border-bottom: none;
            }
            .zs-history {
                display: flex;
                flex-direction: column;
                gap: 6px;
                padding: 8px 0;
                border-bottom: 1px solid var(--divider-color, #e0e0e0);
            }
            .zs-history-head {
                display: flex;
                flex-wrap: wrap;
                align-items: center;
                justify-content: space-between;
                gap: 8px;
            }
            .zs-bars {
                width: 100%;
                height: 40px;
                fill: var(--primary-color, #03a9f4);
            }
            .zs-worst {
                margin: 0;
                padding-left: 20px;
            }
            .fields {
                display: grid;
                grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
                gap: 12px 16px;
            }
            .fields label {
                display: flex;
                flex-direction: column;
                gap: 4px;
                font-size: 0.9rem;
            }
            .fields input {
                font: inherit;
                padding: 6px 8px;
                border-radius: 8px;
                border: 1px solid var(--divider-color, #e0e0e0);
                background: var(--card-background-color, #fff);
                color: var(--primary-text-color, #212121);
            }
            .actions {
                display: flex;
                gap: 8px;
                margin-top: 12px;
                flex-wrap: wrap;
            }
        `,
    ];

    protected renderSafe(): TemplateResult {
        const status = this.ctx.store.status.state.data;
        if (!status) return loadingLine(this.ctx, null);
        return html`
            ${this.renderCore(status)}
            ${status.instances.map((instance) => this.renderInstance(instance))}
            ${this.renderDiagnosisSettings(status)}
        `;
    }

    /** A missing value is "not available", never 0. */
    private n(value: number | null | undefined): string {
        return value === null || value === undefined ? "–" : this.ctx.i18n.number(value);
    }

    private core(status: SystemStatus): CoreSelfDiagnosis | undefined {
        return status.self_diagnosis;
    }

    private time(value: number | null | undefined): string {
        return value ? `${this.ctx.i18n.dateTime(value)} (${this.ctx.i18n.ago(value)})` : "–";
    }

    private renderCore(status: SystemStatus): TemplateResult {
        const { i18n } = this.ctx;
        const core = this.core(status);
        const storage = status.storage;
        const medium = core?.medium;
        const writes = core?.writes;
        return html`<azd-card .heading=${i18n.t("sys.core")}>
            ${facts([
                [i18n.t("sys.version"), `AZD ${status.version} · ${i18n.t(`sys.mode.${status.mode}`)}`],
                [
                    i18n.t("sys.database"),
                    html`${storage.ready === false ? i18n.t("infra.storage.failed") : i18n.t("infra.storage.ok")}
                    ${typeof storage.size_bytes === "number" ? html` · ${i18n.bytes(storage.size_bytes)}` : nothing}
                    ${storage.write_errors ? html` · ${i18n.t("infra.storage.write_errors", { count: storage.write_errors })}` : nothing}`,
                ],
                [
                    i18n.t("sys.medium"),
                    html`${medium ? i18n.t(`sys.medium.${medium.medium}`) : "–"}
                    ${medium && !medium.certain ? html` · ${i18n.t("sys.medium.uncertain")}` : nothing}`,
                ],
                [
                    i18n.t("sys.writes"),
                    writes?.bytes_per_day !== null && writes?.bytes_per_day !== undefined
                        ? i18n.t("sys.writes.value", { amount: i18n.bytes(writes.bytes_per_day) })
                        : codeText(this.ctx, "sys.writes.reason", writes?.reason ?? "not_readable"),
                ],
                [
                    i18n.t("sys.disk_life"),
                    // Without a Supervisor nothing reports it: say so instead of hiding the row.
                    core?.disk_life
                        ? i18n.withUnit(core.disk_life.disk_life_time, "unit.percent")
                        : core
                          ? i18n.t("sys.disk_life.none")
                          : "–",
                ],
                [i18n.t("sys.active_tasks"), this.n(core?.active_tasks)],
                [i18n.t("sys.errors"), i18n.t("sys.errors.core", { failures: this.n(core?.failures) })],
            ])}
            ${
                core?.hint
                    ? html`<p class="banner" role="note" data-medium-hint>
                          ${
                              core.hint.profile === "sd_card"
                                  ? i18n.t("sys.medium.profile_active")
                                  : html`${i18n.t("sys.medium.hint", {
                                        hours: i18n.number(core.hint.suggested?.raw_retention_hours ?? 24),
                                        minutes: i18n.number(
                                            Math.round((core.hint.suggested?.flush_interval_s ?? 300) / 60),
                                        ),
                                    })}
                                    ${appLink(this.ctx, { view: "settings", section: "storage" }, i18n.t("sys.medium.hint_link"))}`
                          }
                      </p>`
                    : nothing
            }
        </azd-card>`;
    }

    private renderInstance(instance: InstanceStatus): TemplateResult {
        const { i18n } = this.ctx;
        const d = selfDiagnosis(instance);
        if (!d)
            return html`<azd-card .heading=${instance.name}><p class="muted">${i18n.t("sys.no_data")}</p></azd-card>`;
        return html`<azd-card .heading=${instance.name}>
            ${facts([...this.connectionFacts(d, instance), ...this.healthFacts(d, instance)])}
        </azd-card>`;
    }

    /** Broker, Zigbee2MQTT, coordinator, interfaces and message rates of one instance. */
    private connectionFacts(d: InstanceSelfDiagnosis, instance: InstanceStatus): Fact[] {
        const { i18n } = this.ctx;
        const collector = d.interfaces.diagnostics;
        if (isZha(instance)) return this.zhaFacts(d, instance);
        const broker =
            instance.transport === "replay"
                ? i18n.t("infra.mqtt.replay")
                : d.broker.connected === null
                  ? i18n.t("infra.mqtt.none")
                  : d.broker.connected
                    ? i18n.t("infra.mqtt.connected")
                    : i18n.t("infra.mqtt.down");
        return [
            [
                i18n.t("infra.mqtt"),
                html`${broker}
                    ${d.broker.dropped ? html` · ${i18n.t("sys.dropped", { count: i18n.number(d.broker.dropped) })}` : nothing}`,
            ],
            [
                i18n.t("sys.queue"),
                d.broker.queued === null || d.broker.queued === undefined
                    ? i18n.t("sys.queue.none")
                    : i18n.t("sys.queue.value", {
                          queued: i18n.number(d.broker.queued),
                          limit: d.broker.queue_limit ? i18n.number(d.broker.queue_limit) : "–",
                      }),
                "queue",
            ],
            [
                i18n.t("infra.z2m"),
                d.z2m.state ? codeText(this.ctx, "infra.z2m", d.z2m.state) : i18n.t("infra.z2m.unknown"),
            ],
            [
                i18n.t("sys.coordinator"),
                `${i18n.t(`coord.state.${d.coordinator.state}`)}${d.coordinator.reason && d.coordinator.state !== "ok" ? ` · ${codeText(this.ctx, "coord.reason", d.coordinator.reason)}` : ""}`,
            ],
            [
                i18n.t("sys.interface.diagnostics"),
                `${i18n.t(`sys.collector.${collector.state}`)}${collector.cause ? ` · ${codeText(this.ctx, "sys.cause", collector.cause)}` : ""}`,
            ],
            [
                i18n.t("sys.interface.management"),
                d.interfaces.management ? codeText(this.ctx, "sys.management", d.interfaces.management.state) : "–",
            ],
            [
                i18n.t("sys.messages"),
                d.messages_per_min.mqtt === null || d.messages_per_min.collector_observations === null
                    ? i18n.t("sys.messages.too_little", {
                          covered: i18n.number(d.messages_per_min.covered_min ?? 0),
                          window: i18n.number(d.messages_per_min.window_min),
                      })
                    : i18n.t("sys.messages.value", {
                          mqtt: i18n.number(d.messages_per_min.mqtt),
                          collector: i18n.number(d.messages_per_min.collector_observations),
                      }),
                "messages",
            ],
        ];
    }

    /** ZHA has no broker, no collector and nothing AZD could manage. */
    private zhaFacts(d: InstanceSelfDiagnosis, instance: InstanceStatus): Fact[] {
        const { i18n, store } = this.ctx;
        return [
            [i18n.t("zha.title"), i18n.t(zhaFact(instance, store.client.link).key), "zha"],
            [i18n.t("zha.extended"), i18n.t(instance.zha?.extended ? "value.on" : "value.off")],
            [
                i18n.t("sys.coordinator"),
                `${i18n.t(`coord.state.${d.coordinator.state}`)}${d.coordinator.reason && d.coordinator.state !== "ok" ? ` · ${codeText(this.ctx, "coord.reason", d.coordinator.reason)}` : ""}`,
            ],
        ];
    }

    /** Telemetry, processing, gaps, capabilities, errors, warnings and versions of one instance. */
    private healthFacts(d: InstanceSelfDiagnosis, instance: InstanceStatus): Fact[] {
        const { i18n } = this.ctx;
        const caps = instance.capabilities ?? [];
        const count = (state: string) => caps.filter((c) => c.state === state).length;
        const collector = hasFeature(instance, "collector");
        const rows: Fact[] = [
            [i18n.t("sys.last_telemetry"), this.time(d.last_telemetry_at)],
            [
                i18n.t("sys.processing"),
                d.processing_ms.p95 === null
                    ? "–"
                    : i18n.t("sys.processing.value", {
                          p50: this.n(d.processing_ms.p50),
                          p95: i18n.number(d.processing_ms.p95),
                      }),
            ],
            [
                i18n.t("sys.gaps"),
                html`${i18n.t("sys.gaps.value", {
                    batches: this.n(d.gaps.batches_lost),
                    events: this.n(d.gaps.collector_dropped_events),
                    transport: this.n(d.gaps.transport_dropped),
                })}
                    ${d.gaps.last_gap_at ? html` · ${i18n.t("sys.gaps.last", { time: i18n.dateTime(d.gaps.last_gap_at) })}` : nothing}`,
            ],
            [
                i18n.t("sys.capabilities"),
                i18n.t("sys.capabilities.value", {
                    available: i18n.number(count("available")),
                    limited: i18n.number(count("limited")),
                    unsupported: i18n.number(count("unsupported")),
                }),
            ],
            [
                i18n.t("sys.errors"),
                i18n.t("sys.errors.value", {
                    ingest: this.n(d.errors.ingest_internal),
                    infra: i18n.number(d.errors.infrastructure_failures),
                    diagnosis: this.n(d.errors.diagnosis_failures),
                }),
            ],
            [
                i18n.t("sys.warnings"),
                d.warnings.length
                    ? d.warnings
                          .map((w) =>
                              w === "collector_copy"
                                  ? i18n.t("sys.warning.collector_copy", {
                                        names: (instance.collector_install?.other_copies ?? []).join(", ") || "–",
                                    })
                                  : codeText(this.ctx, i18n.has(`infra.kind.${w}`) ? "infra.kind" : "infra.flag", w),
                          )
                          .join(", ")
                    : i18n.t("sys.warnings.none"),
            ],
            [
                i18n.t("sys.versions"),
                collector
                    ? i18n.t("sys.versions.value", {
                          collector: d.versions.collector ?? "–",
                          z2m: d.versions.z2m ?? "–",
                          herdsman: d.versions.herdsman ?? "–",
                          firmware: d.versions.coordinator_firmware ?? "–",
                      })
                    : i18n.t("sys.versions.zha", {
                          zha: instance.zha?.version ?? "–",
                          firmware: d.versions.coordinator_firmware ?? "–",
                      }),
            ],
        ];
        // The first three are about the stream of the collector.
        return collector ? rows : rows.slice(3);
    }

    /** "1 Stunde", "6 Stunden"; an older stored value in minutes stays readable. */
    private intervalText(sec: number): string {
        const { i18n } = this.ctx;
        if (sec % 3600 !== 0) return i18n.withUnit(sec / 60, "unit.minutes");
        const hours = sec / 3600;
        return hours === 1
            ? i18n.t("sys.background.hour")
            : i18n.t("sys.background.hours", { count: i18n.number(hours) });
    }

    // -- diagnosis settings ---------------------------------------------------------

    private renderDiagnosisSettings(status: SystemStatus): TemplateResult {
        const { i18n, platform } = this.ctx;
        // Background checks, ZeroStack and the check of the backend all send something.
        const checked = status.instances.filter((i) => hasFeature(i, "active_tests"));
        return html`${
            checked.length || status.instances.length === 0
                ? html`<azd-card .heading=${i18n.t("sys.diag_settings")}>
            ${this.renderBackground(platform.canWrite)}
            ${checked.map((instance) => this.renderInstanceChecks(instance, status.instances.length > 1))}
        </azd-card>`
                : nothing
        }
        ${this.renderThresholds(platform.canWrite)}`;
    }

    private renderInstanceChecks(instance: InstanceStatus, many: boolean): TemplateResult {
        const { i18n, platform } = this.ctx;
        const info = this.watch(
            this.ctx.store.query<CoordinatorInfo>("coordinator/info", { instance_id: instance.id }),
        ).data;
        const check = this.checks[instance.id];
        const name = many ? ` (${instance.name})` : "";
        return html`${zerostackRow(this.ctx, info?.zerostack_telemetry, name, {
            canWrite: platform.canWrite,
            busy: Boolean(this.busy),
            error: this.zsErrors[instance.id] ?? null,
            check: () => void this.zerostack(instance, "zerostack/check", {}),
            toggle: (on) => void this.zerostack(instance, "zerostack/settings/update", { telemetry: on }),
        })}
            ${
                info?.zerostack_telemetry?.state === "on"
                    ? zerostackHistory(
                          this.ctx,
                          instance.id,
                          this.zsPeriod,
                          (p) => (this.zsPeriod = p),
                          this.deviceNames(instance.id),
                      )
                    : nothing
            }
            <div class="row">
                <span>
                    <strong>${i18n.t("coord.health_check")}${name}</strong>
                    <div class="muted small">${i18n.t("coord.health_check.help")}</div>
                    ${
                        typeof check === "string"
                            ? html`<div class="error-box" role="alert">${check}</div>`
                            : check
                              ? html`<div class="small" role="status">
                                    ${check.reachable ? i18n.t("coord.health_check.reachable", { ms: i18n.withUnit(check.elapsed_ms ?? 0, "unit.ms") }) : i18n.t("coord.health_check.unreachable", { seconds: i18n.number(check.timeout_s) })}
                                </div>`
                              : nothing
                    }
                </span>
                ${
                    platform.canWrite
                        ? html`<button class="btn secondary" ?disabled=${this.busy} @click=${() => this.healthCheck(instance)}>
                              <azd-icon .path=${mdiRefresh}></azd-icon>${i18n.t("coord.check_now")}
                          </button>`
                        : html`<span class="muted small">${i18n.t("state.read_only")}</span>`
                }
            </div>`;
    }

    /** Background checks of all mains devices: switch and interval (real test 2026-12-23). */
    private renderBackground(canWrite: boolean): TemplateResult {
        const { i18n } = this.ctx;
        const state = this.watch(this.ctx.store.query<{ settings: Record<string, number> }>("operations/settings"));
        const settings = state.data?.settings;
        const on = Boolean(settings?.background_checks);
        const interval = settings?.background_interval_s ?? 3600;
        const choices = [...new Set([...BACKGROUND_INTERVALS_S, interval])].sort((a, b) => a - b);
        const disabled = !canWrite || this.busy || !settings;
        return html`<div class="row" data-background>
            <span>
                <strong>${i18n.t("sys.background")}</strong>
                <div class="muted small">${i18n.t("sys.background.help")}</div>
            </span>
            <span class="bg-controls">
                <label class="switch">
                    <input
                        type="checkbox"
                        .checked=${on}
                        ?disabled=${disabled}
                        @change=${(e: Event) =>
                            this.setOperations({ background_checks: (e.target as HTMLInputElement).checked ? 1 : 0 })}
                    />
                    ${i18n.t("sys.background.switch")}
                </label>
                <label class="field-inline">
                    <span>${i18n.t("sys.background.interval")}</span>
                    <select
                        class="plain"
                        ?disabled=${disabled}
                        @change=${(e: Event) =>
                            this.setOperations({
                                background_interval_s: Number((e.target as HTMLSelectElement).value),
                            })}
                    >
                        ${choices.map(
                            (sec) =>
                                html`<option value=${sec} ?selected=${sec === interval}>${this.intervalText(sec)}</option>`,
                        )}
                    </select>
                </label>
            </span>
        </div>`;
    }

    private async setOperations(changes: Record<string, number>): Promise<void> {
        this.message = null;
        await this.whileBusy(async () => {
            try {
                await this.ctx.platform.client.call("operations/settings/update", changes);
            } catch (err) {
                this.message = { kind: "error", text: callErrorText(this.ctx, err) };
            }
        });
        void this.ctx.store.query("operations/settings").refresh();
    }

    /** ZeroStack check or switch; a failure shows its error and the stored state again. */
    private async zerostack(instance: InstanceStatus, command: string, params: Record<string, unknown>): Promise<void> {
        await this.whileBusy(async () => {
            let error: string | null = null;
            try {
                const result = await this.ctx.platform.client.call<ZsTelemetry>(command, {
                    instance_id: instance.id,
                    ...params,
                });
                if (result.answered === false) error = this.ctx.i18n.t("sys.zerostack.no_answer");
            } catch (err) {
                error = callErrorText(this.ctx, err);
            }
            this.zsErrors = { ...this.zsErrors, [instance.id]: error };
        });
        void this.ctx.store.query("coordinator/info", { instance_id: instance.id }).refresh();
    }

    private async healthCheck(instance: InstanceStatus): Promise<void> {
        await this.whileBusy(async () => {
            let result: HealthCheckResult | string;
            try {
                result = await this.ctx.platform.client.call<HealthCheckResult>("bridge/health_check", {
                    instance_id: instance.id,
                });
            } catch (err) {
                result = callErrorText(this.ctx, err);
            }
            this.checks = { ...this.checks, [instance.id]: result };
        });
    }

    private renderThresholds(canWrite: boolean): TemplateResult {
        const { i18n } = this.ctx;
        const state = this.watch(this.ctx.store.query<InfraSettings>("infrastructure/settings"));
        const data = state.data;
        if (!data)
            return html`<azd-card .heading=${i18n.t("sys.thresholds")}>${loadingLine(this.ctx, state.error, { reason: "none" })}</azd-card>`;
        const draft = this.draft;
        return html`<azd-card .heading=${i18n.t("sys.thresholds")}>
            <p class="muted small">${i18n.t("sys.thresholds.help")}</p>
            <form class="fields" novalidate @submit=${(e: Event) => this.save(e, data)}>
                ${Object.entries(data.fields).map(([key, field]) => {
                    const effective = data.effective[key];
                    const unit = UNIT_KEYS[field.unit] ? i18n.t(UNIT_KEYS[field.unit] as string) : field.unit;
                    const label = codeText(this.ctx, "sys.threshold", key);
                    return html`<label>
                        <span>${label} (${unit})</span>
                        <input
                            type="number"
                            name=${key}
                            min=${field.min}
                            max=${field.max}
                            step="1"
                            ?disabled=${!canWrite || this.busy}
                            .value=${draft?.[key] ?? String(effective?.value ?? field.default)}
                            @input=${(e: Event) => {
                                this.draft = { ...(this.draft ?? {}), [key]: inputValue(e) };
                            }}
                        />
                        <span class="muted small">
                            ${i18n.t("sys.threshold.default", { value: i18n.number(field.default) })} ·
                            ${i18n.t(`sys.origin.${field.origin}`)}${effective?.source === "configured" ? ` · ${i18n.t("sys.threshold.changed")}` : ""}
                        </span>
                    </label>`;
                })}
                ${
                    canWrite
                        ? html`<div class="actions">
                              <button class="btn" type="submit" ?disabled=${this.busy || !draft}>${i18n.t("action.save")}</button>
                              <button class="btn secondary" type="button" ?disabled=${this.busy} @click=${() => this.reset(data)}>${i18n.t("sys.thresholds.reset")}</button>
                          </div>`
                        : html`<p class="muted small">${i18n.t("state.read_only")}</p>`
                }
            </form>
            ${this.message ? html`<p class=${this.message.kind === "error" ? "error-box" : ""} role="status">${this.message.text}</p>` : nothing}
        </azd-card>`;
    }

    private async save(event: Event, data: InfraSettings): Promise<void> {
        event.preventDefault();
        if (!this.draft) return;
        const changes: Record<string, number> = {};
        for (const [key, text] of Object.entries(this.draft)) {
            const value = Number(text);
            if (text.trim() === "" || !Number.isInteger(value)) {
                this.message = {
                    kind: "error",
                    text: this.ctx.i18n.t("sys.thresholds.invalid", { name: codeText(this.ctx, "sys.threshold", key) }),
                };
                return;
            }
            if (value !== data.effective[key]?.value) changes[key] = value;
        }
        if (Object.keys(changes).length === 0) {
            this.draft = null;
            return;
        }
        await this.update_(changes);
    }

    private async reset(data: InfraSettings): Promise<void> {
        const changes: Record<string, null> = {};
        for (const key of Object.keys(data.settings)) changes[key] = null;
        if (Object.keys(changes).length === 0) {
            this.draft = null;
            return;
        }
        await this.update_(changes);
    }

    private async update_(changes: Record<string, number | null>): Promise<void> {
        this.message = null;
        await this.whileBusy(async () => {
            try {
                await this.ctx.platform.client.call<InfraSettings>("infrastructure/settings/update", {
                    settings: changes,
                });
                this.message = { kind: "ok", text: this.ctx.i18n.t("sys.thresholds.saved") };
            } catch (err) {
                // the error and the values as they were stay visible.
                this.message = {
                    kind: "error",
                    text: `${callErrorText(this.ctx, err)} ${this.ctx.i18n.t("sys.thresholds.kept")}`,
                };
            }
            this.draft = null;
        });
        void this.ctx.store.query("infrastructure/settings").refresh();
    }
}
