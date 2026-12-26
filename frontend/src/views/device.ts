// Device page. The head names the device with
// the chips that carry the diagnosis (availability, type, power source, battery low).
// A chip names the diagnosis when it is not unremarkable and leads to its reason.
// Tab "Diagnose": verdict and key metrics with the response time chart. Tab "Verlauf":
// what happened to the device in the period (device-history.ts). Tab "Verwaltung":
// further chips, the device actions (ask the device, device tests), bindings and reporting
// (display only; changing them is left to Zigbee2MQTT), details with origin
// (installed firmware included), addresses and groups. Firmware state and updates stay
// in Zigbee2MQTT; the battery only appears as a warning chip (decision of 2026-12-23).
// No sensor values, controls or settings (Zigbee2MQTT shows those). Actions only for
// writers, never in replay.

import { css, html, nothing, type TemplateResult } from "lit";
import type { Evaluation } from "../api/diagnosis-types.ts";
import type { MetricPeriod } from "../api/metrics-types.ts";
import type { BindingTarget, DeviceBindings, DeviceDetail, InstanceStatus } from "../api/types.ts";
import { appLink, onPlainClick, subtabs } from "../components/links.ts";
import { SafeElement } from "../components/safe-element.ts";
import { banner } from "../components/ui.ts";
import { hasFeature, isZha } from "../context.ts";
import type { SourceState } from "../data/source.ts";
import {
    mdiAlert,
    mdiAlertCircle,
    mdiBattery,
    mdiBatteryAlert,
    mdiCogOutline,
    mdiEyeOutline,
    mdiHistory,
    mdiInformationOutline,
    mdiPowerPlug,
    mdiStethoscope,
} from "../icons.ts";
import { type DeviceTab, type Route, routePath } from "../router.ts";
import { shared } from "../styles.ts";
import { loadingLine } from "./actions.ts";
import {
    availabilityText,
    availabilityTone,
    chip,
    deviceName,
    dot,
    interviewText,
    missing,
    powerText,
    sourceText,
    TRUNCATE_AT,
    typeText,
} from "./device-format.ts";
import type { AzdDiagnosisSummary } from "./diagnosis.ts";
import { type DeviceStatus, deviceStatus } from "./diagnosis-format.ts";
import { PERIOD_EVENT, storedPeriod } from "./metric-cards.ts";
import { zerostackNoteCodes } from "./zerostack.ts";

const STATUS_CHIP: Record<DeviceStatus, { tone: "bad" | "warn" | "info"; icon: string }> = {
    critical: { tone: "bad", icon: mdiAlertCircle },
    warning: { tone: "warn", icon: mdiAlert },
    watch: { tone: "warn", icon: mdiEyeOutline },
    hint: { tone: "info", icon: mdiInformationOutline },
};

/** Fields of the details card, in this order. */
const FIELDS = [
    "name",
    "ieee",
    "nwk",
    "manufacturer",
    "vendor",
    "model",
    "model_id",
    "description",
    "firmware",
    "type",
    "power_source",
    "interview_state",
    "supported",
    "disabled",
    "area",
];

export class AzdDevice extends SafeElement {
    static override properties = {
        ...SafeElement.properties,
        instanceId: { type: String },
        ieee: { type: String },
        tab: { type: String },
        period: { state: true },
    };
    instanceId = "";
    ieee = "";
    tab: DeviceTab = "diagnosis";
    /** The page's period: the status chip shows the same rating as the diagnosis card. */
    period: MetricPeriod = "24h";
    /** The status chip was used: the cause gets the focus once the diagnosis tab is shown. */
    private jumpPending = false;
    private readonly onPeriod = (event: Event) => {
        this.period = (event as CustomEvent<MetricPeriod>).detail;
    };

    static override styles = [
        shared,
        css`
            .head {
                display: flex;
                flex-direction: column;
                gap: 10px;
                margin-bottom: 16px;
            }
            .head h2 {
                margin: 0;
                font-size: 1.5rem;
                font-weight: 600;
                overflow-wrap: anywhere;
            }
            .head .sub {
                margin: 0;
            }
            a.status-chip {
                color: inherit;
                text-decoration: none;
                cursor: pointer;
                --azd-icon-size: 18px;
            }
            a.status-chip:hover {
                text-decoration: underline;
            }
            a.status-chip:focus-visible {
                outline: 2px solid var(--primary-color, #03a9f4);
                outline-offset: 2px;
            }
            .grid {
                display: grid;
                gap: 16px;
                grid-template-columns: repeat(12, minmax(0, 1fr));
                align-items: start;
            }
            .col-7 {
                grid-column: span 7;
                display: grid;
                grid-template-columns: minmax(0, 1fr);
                gap: 16px;
                min-width: 0;
            }
            .col-5 {
                grid-column: span 5;
                display: grid;
                grid-template-columns: minmax(0, 1fr);
                gap: 16px;
                min-width: 0;
            }
            @media (max-width: 1100px) {
                .col-7,
                .col-5 {
                    grid-column: span 12;
                }
            }
            .manage-chips,
            azd-device-actions {
                margin-bottom: 16px;
            }
            .stack {
                display: grid;
                grid-template-columns: minmax(0, 1fr);
                gap: 16px;
            }
            .src {
                display: block;
                font-size: 0.78rem;
                color: var(--secondary-text-color, #616161);
            }
            ul.plain {
                list-style: none;
                margin: 0;
                padding: 0;
            }
            ul.plain li {
                padding: 6px 0;
                border-bottom: 1px solid var(--divider-color, #e0e0e0);
            }
            ul.plain li:last-child {
                border-bottom: none;
            }
            h3 {
                margin: 12px 0 6px;
                font-size: 0.95rem;
                font-weight: 500;
            }
            .ep {
                margin-bottom: 12px;
            }
            code {
                font-size: 0.85rem;
            }
            .nowrap {
                white-space: nowrap;
            }
            /* Keeps visually hidden header text inside the scroll box (narrow screens). */
            .table-scroll {
                position: relative;
            }
            .clusters {
                font-size: 0.85rem;
                overflow-wrap: anywhere;
            }
        `,
    ];

    override connectedCallback(): void {
        super.connectedCallback();
        this.period = storedPeriod(this.ctx?.platform.storage ?? undefined);
        window.addEventListener(PERIOD_EVENT, this.onPeriod);
    }

    override disconnectedCallback(): void {
        super.disconnectedCallback();
        window.removeEventListener(PERIOD_EVENT, this.onPeriod);
    }

    protected override updated(changed: Map<PropertyKey, unknown>): void {
        super.updated(changed);
        if (!this.jumpPending || this.tab !== "diagnosis") return;
        const summary = this.renderRoot.querySelector<AzdDiagnosisSummary>("azd-diagnosis-summary");
        if (!summary) return;
        this.jumpPending = false;
        void summary.focusCause();
    }

    protected renderSafe(): TemplateResult {
        const { i18n, store } = this.ctx;
        const params = { instance_id: this.instanceId, ieee: this.ieee };
        const state = this.watch(store.query<DeviceDetail>("device/get", params));
        const instance = store.status.state.data?.instances.find((i) => i.id === this.instanceId);
        if (!state.data) {
            if (state.error?.code === "not_found") {
                return html`<azd-card
                    ><p>${i18n.t("device.not_found")}</p>
                    ${appLink(this.ctx, { view: "devices", tab: "list" }, i18n.t("device.back_to_list"))}</azd-card
                >`;
            }
            return this.loadingOr(state);
        }
        const d = state.data;
        const tab = (id: DeviceTab, key: string, icon: string) => ({
            route: { view: "device", instanceId: this.instanceId, ieee: this.ieee, deviceTab: id } as Route,
            label: i18n.t(key),
            icon,
            current: id === this.tab,
        });
        return html`
            ${this.renderHead(d, instance, state.stale)}
            ${subtabs(this.ctx, i18n.t("device.tabs"), [
                tab("diagnosis", "device.tab.diagnosis", mdiStethoscope),
                tab("history", "device.tab.history", mdiHistory),
                tab("manage", "device.tab.manage", mdiCogOutline),
            ])}
            ${this.tab === "manage" ? this.renderManage(d, instance) : this.tab === "history" ? this.renderHistory(d) : this.renderDiagnosis(d, instance)}
        `;
    }

    private isCoordinator(d: DeviceDetail): boolean {
        return this.value(d, "type") === "Coordinator";
    }

    private coordinatorHint(heading: string): TemplateResult {
        const { i18n } = this.ctx;
        return html`<azd-card .heading=${heading}
            ><p>${i18n.t("device.coordinator_hint")}</p>
            ${appLink(this.ctx, { view: "diagnosis", stop: "coordinator" }, i18n.t("device.coordinator_link"))}</azd-card
        >`;
    }

    private renderHistory(d: DeviceDetail): TemplateResult {
        // The coordinator has its own stop; device/history knows only devices.
        if (this.isCoordinator(d)) return this.coordinatorHint(this.ctx.i18n.t("device.tab.history"));
        return html`<azd-device-history
            .ctx=${this.ctx}
            .rev=${this.rev}
            instanceId=${this.instanceId}
            ieee=${this.ieee}
        ></azd-device-history>`;
    }

    /** Chip of the diagnosis in the head: only when it is not unremarkable. */
    private statusChip(d: DeviceDetail): TemplateResult | typeof nothing {
        if (this.isCoordinator(d)) return nothing;
        const { i18n } = this.ctx;
        const evaluation = this.watch(
            this.ctx.store.query<Evaluation>("diagnostics/evaluate", {
                instance_id: this.instanceId,
                ieee: this.ieee,
                period: this.period,
            }),
        );
        const rating = evaluation.data?.devices?.[0];
        if (!rating) return nothing;
        const status = deviceStatus(rating, zerostackNoteCodes(this.ctx, this.instanceId, this.ieee));
        if (!status) return nothing;
        const { tone, icon } = STATUS_CHIP[status];
        const route: Route = { view: "device", instanceId: this.instanceId, ieee: this.ieee };
        return html`<a
            class="chip ${tone} status-chip"
            data-status=${status}
            href=${routePath(route, this.ctx.platform.basePath)}
            title=${i18n.t("device.status.jump")}
            @click=${(e: MouseEvent) => onPlainClick(e, () => this.jumpToReason(route))}
            ><azd-icon .path=${icon}></azd-icon>${i18n.t(`device.status.${status}`)}</a
        >`;
    }

    /** To the diagnosis tab, then the focus on the cause sentence. */
    private jumpToReason(route: Route): void {
        this.jumpPending = true;
        if (this.tab !== "diagnosis") this.ctx.navigate(route);
        else this.requestUpdate();
    }

    /** Only what the diagnosis needs: verdict and the course of the key metrics. */
    private renderDiagnosis(d: DeviceDetail, instance: InstanceStatus | undefined): TemplateResult {
        // The core rates the coordinator in its own stop, not as a device.
        if (this.isCoordinator(d)) return this.coordinatorHint(this.ctx.i18n.t("device.tab.diagnosis"));
        if (instance?.zha?.extended === false) {
            // Neither signal values nor routes without the option: say so once.
            return html`<div class="stack">
                <azd-diagnosis-summary .ctx=${this.ctx} .rev=${this.rev} instanceId=${this.instanceId} ieee=${this.ieee}></azd-diagnosis-summary>
                <azd-card data-zha-basic .heading=${this.ctx.i18n.t("zha.extended")}
                    ><p>${this.ctx.i18n.t("zha.basic_hint")}</p></azd-card
                >
            </div>`;
        }
        return html`<div class="stack">
            <azd-diagnosis-summary .ctx=${this.ctx} .rev=${this.rev} instanceId=${this.instanceId} ieee=${this.ieee}></azd-diagnosis-summary>
            <azd-metric-device
                .ctx=${this.ctx}
                .rev=${this.rev}
                instanceId=${this.instanceId}
                ieee=${this.ieee}
                ?signals=${!hasFeature(instance, "response_times")}
            ></azd-metric-device>
            <azd-device-route .ctx=${this.ctx} .rev=${this.rev} instanceId=${this.instanceId} ieee=${this.ieee}></azd-device-route>
        </div>`;
    }

    private renderManage(d: DeviceDetail, instance: InstanceStatus | undefined): TemplateResult {
        const { i18n } = this.ctx;
        // ZHA: nothing is sent to a device, and groups and bindings are not read.
        const zha = isZha(instance);
        const chips: TemplateResult[] = [];
        const area = this.value(d, "area") as string | null;
        if (area) chips.push(chip("info", i18n.t("device.chip.area", { value: area })));
        if (this.value(d, "supported") === false) chips.push(chip("warn", i18n.t("device.chip.unsupported")));
        if (this.value(d, "disabled") === true) chips.push(chip("warn", i18n.t("device.chip.disabled")));
        if (!d.in_inventory) chips.push(chip("warn", i18n.t("device.chip.not_in_inventory")));
        const type = this.value(d, "type") as string | null;
        return html`${chips.length ? html`<div class="chips manage-chips">${chips}</div>` : nothing}
            ${
                hasFeature(instance, "device_read")
                    ? html`<azd-device-actions
                          .ctx=${this.ctx}
                          .rev=${this.rev}
                          .instanceId=${this.instanceId}
                          .ieee=${this.ieee}
                          .device=${{
                              name: this.value(d, "name") as string | null,
                              type,
                              battery: this.value(d, "power_source") === "Battery",
                              readable: d.readable && [...d.readable, ...(d.direct_readable ?? [])],
                          }}
                      ></azd-device-actions>`
                    : nothing
            }
            <div class="grid">
                ${
                    zha
                        ? nothing
                        : html`<div class="col-7">
                              <azd-card .heading=${i18n.t("device.bindings.title")}>${this.renderBindings()}</azd-card>
                          </div>`
                }
                <div class="col-5">
                    <azd-card .heading=${i18n.t("device.details.title")}>${this.renderFields(d)}</azd-card>
                    <azd-card .heading=${i18n.t("device.addresses.title")}>${this.renderAddresses(d)}</azd-card>
                    ${zha ? nothing : html`<azd-card .heading=${i18n.t("device.groups.title")}>${this.renderGroups(d)}</azd-card>`}
                </div>
            </div>`;
    }

    private loadingOr<T>(state: SourceState<T>): TemplateResult {
        return loadingLine(this.ctx, state.error);
    }

    private value(d: DeviceDetail, key: string): unknown {
        return d.fields[key]?.value ?? null;
    }

    private renderHead(d: DeviceDetail, instance: InstanceStatus | undefined, stale: boolean): TemplateResult {
        const { i18n } = this.ctx;
        const name = deviceName(i18n, this.value(d, "name") as string | null, d.ieee);
        const availability = d.availability.value;
        const type = this.value(d, "type") as string | null;
        const power = this.value(d, "power_source") as string | null;
        const sub = [this.value(d, "vendor") ?? this.value(d, "manufacturer"), this.value(d, "model")]
            .filter(Boolean)
            .join(" · ");
        const chips: Array<TemplateResult | typeof nothing> = [
            this.statusChip(d),
            chip(availabilityTone(availability), availabilityText(i18n, availability)),
            chip("info", typeText(i18n, type)),
        ];
        if (power) {
            const icon = power === "Battery" ? mdiBattery : mdiPowerPlug;
            chips.push(chip("info", i18n.t("device.chip.power", { value: powerText(i18n, power) }), icon));
        }
        // Only the flag of the core; the level itself is not shown (decision of 2026-12-23).
        if (d.battery_low === true) chips.push(chip("warn", i18n.t("device.chip.battery_low"), mdiBatteryAlert));
        // Not in the inventory is diagnosis relevant: also in the head of the diagnosis tab
        // (coordinator decision); the management tab shows it with its own chips.
        if (!d.in_inventory && this.tab !== "manage") chips.push(chip("warn", i18n.t("device.chip.not_in_inventory")));
        return html`<div class="head ${stale ? "stale" : ""}">
            <div>
                <h2>${name}</h2>
                <p class="sub muted small">${sub ? `${sub} · ` : ""}${d.ieee}${instance ? ` · ${instance.name}` : ""}</p>
                ${d.in_inventory ? nothing : html`<p class="sub muted small" data-outside>${i18n.t("devices.outside_title")}</p>`}
                ${
                    // The map shows the devices of the inventory only (the way back too).
                    d.in_inventory
                        ? html`<p class="sub small">
                              ${appLink(this.ctx, { view: "map", instanceId: this.instanceId, ieee: d.ieee }, i18n.t("map.show_on_map"))}
                          </p>`
                        : nothing
                }
            </div>
            <div class="chips">${chips}</div>
            ${
                availability === "offline"
                    ? banner(
                          "warn",
                          mdiAlert,
                          html`${i18n.t("device.offline_notice")}
                              ${d.availability.at ? html`<span class="muted">${i18n.t("device.since", { time: i18n.dateTime(d.availability.at) })}</span>` : nothing}`,
                      )
                    : nothing
            }
        </div>`;
    }

    private renderFields(d: DeviceDetail): TemplateResult {
        const { i18n } = this.ctx;
        const shown = (key: string, value: unknown): TemplateResult | string => {
            if (value === null || value === undefined || value === "") return missing(i18n);
            if (key === "type") return typeText(i18n, value as string);
            if (key === "power_source") return powerText(i18n, String(value));
            if (key === "interview_state") return interviewText(i18n, String(value));
            if (key === "nwk" && typeof value === "number")
                return i18n.t("device.nwk_value", {
                    hex: `0x${value.toString(16).padStart(4, "0").toUpperCase()}`,
                    dec: value,
                });
            if (typeof value === "boolean") return i18n.t(value ? "value.yes" : "value.no");
            return html`<azd-trunc
                .text=${String(value)}
                .limit=${TRUNCATE_AT}
                .moreLabel=${i18n.t("action.more")}
                .lessLabel=${i18n.t("action.less")}
            ></azd-trunc>`;
        };
        return html`<dl class="facts">
            ${FIELDS.map((key) => {
                const field =
                    key === "ieee"
                        ? { value: d.ieee, source: "inventory" }
                        : key === "firmware"
                          ? this.firmwareField(d)
                          : d.fields[key];
                const value = field?.value ?? null;
                return html`<dt>${i18n.t(`device.field.${key}`)}</dt>
                    <dd>${shown(key, value)}<span class="src">${sourceText(i18n, value === null ? null : field?.source)}</span></dd>`;
            })}
        </dl>`;
    }

    /** Installed firmware version with the build date in brackets, if Zigbee2MQTT knows it. */
    private firmwareField(d: DeviceDetail): { value: string | null; source: string | null } {
        const version = d.fields.software_build_id;
        const date = this.value(d, "date_code") as string | null;
        if (!version?.value) return { value: null, source: null };
        return { value: date ? `${String(version.value)} (${date})` : String(version.value), source: version.source };
    }

    private renderAddresses(d: DeviceDetail): TemplateResult {
        const { i18n } = this.ctx;
        if (d.addresses.length === 0) return html`<p class="muted">${i18n.t("device.addresses.none")}</p>`;
        const hex = (n: number) => `0x${n.toString(16).padStart(4, "0").toUpperCase()}`;
        return html`<ul class="plain">
                ${[...d.addresses].reverse().map(
                    (a) => html`<li>
                        <code>${hex(a.nwk)}</code>
                        <span class="muted small">
                            ${i18n.t(a.to ? "device.addresses.range" : "device.addresses.open", {
                                from: i18n.dateTime(a.from),
                                to: a.to ? i18n.dateTime(a.to) : "",
                            })}
                        </span>
                    </li>`,
                )}
            </ul>
            <p class="muted small">${sourceText(i18n, "collector")}</p>`;
    }

    private renderGroups(d: DeviceDetail): TemplateResult {
        const { i18n } = this.ctx;
        if (d.groups.length === 0) return html`<p class="muted">${i18n.t("device.groups.none")}</p>`;
        return html`<ul class="plain">
            ${d.groups.map(
                (g) => html`<li>
                    ${g.name ?? i18n.t("groups.unnamed", { id: g.id })}
                    ${g.endpoint !== null ? html`<span class="muted small">${i18n.t("bindings.endpoint", { endpoint: g.endpoint })}</span>` : nothing}
                </li>`,
            )}
        </ul>`;
    }

    private target(target: BindingTarget): TemplateResult {
        const { i18n } = this.ctx;
        if (target.type === "group")
            return html`${i18n.t("bindings.group", { name: target.name ?? String(target.id) })}${target.name === null ? html` <span class="badge">${dot("warn")}${i18n.t("bindings.orphaned")}</span>` : nothing}`;
        const label = target.name ?? target.ieee ?? i18n.t("value.missing");
        // A bound device opens on its own management tab: its bindings are the next thing to see.
        const route: Route = {
            view: "device",
            instanceId: this.instanceId,
            ieee: target.ieee ?? "",
            deviceTab: "manage",
        };
        const link = target.name && target.ieee ? appLink(this.ctx, route, label) : html`${label}`;
        return html`${link}${target.endpoint !== null ? html` <span class="muted small">${i18n.t("bindings.endpoint", { endpoint: target.endpoint })}</span>` : nothing}${target.name === null ? html` <span class="badge">${dot("warn")}${i18n.t("bindings.orphaned")}</span>` : nothing}`;
    }

    private renderBindings(): TemplateResult {
        const { i18n, store } = this.ctx;
        const state = this.watch(
            store.query<DeviceBindings>("device/bindings", { instance_id: this.instanceId, ieee: this.ieee }),
        );
        if (!state.data) return this.loadingOr(state);
        const { endpoints, bound_by } = state.data;
        const controls = endpoints.flatMap((ep) =>
            ep.bindings
                .filter((b) => !(b.target.type === "endpoint" && b.target.is_coordinator))
                .map((b) => ({ ep, b })),
        );
        const reports = endpoints.flatMap((ep) =>
            ep.bindings.filter((b) => b.target.type === "endpoint" && b.target.is_coordinator).map((b) => ({ ep, b })),
        );
        const reportings = endpoints.flatMap((ep) => ep.reportings.map((r) => ({ ep, r })));
        const scenes = endpoints.flatMap((ep) => ep.scenes.map((s) => ({ ep, s })));
        const epText = (n: number | null) => (n === null ? "" : i18n.t("bindings.endpoint", { endpoint: n }));
        const interval = (v: number | null) => (v === null ? missing(i18n) : i18n.withUnit(v, "unit.seconds"));
        return html`
            <h3>${i18n.t("device.bindings.controls")}</h3>
            ${
                controls.length
                    ? html`<ul class="plain">
                          ${controls.map(
                              ({ ep, b }) => html`<li>
                                  <code>${b.cluster}</code> <span class="muted small">${epText(ep.endpoint)}</span> → ${this.target(b.target)}
                              </li>`,
                          )}
                      </ul>`
                    : html`<p class="muted small">${i18n.t("device.bindings.none")}</p>`
            }
            <h3>${i18n.t("device.bindings.controlled_by")}</h3>
            ${
                bound_by.length
                    ? html`<ul class="plain">
                          ${bound_by.map(
                              (b) => html`<li>
                                  ${this.target({ type: "endpoint", ieee: b.ieee, endpoint: b.endpoint, name: b.name, is_coordinator: false })}
                                  → <code>${b.cluster}</code> <span class="muted small">${epText(b.target_endpoint)}</span>
                              </li>`,
                          )}
                      </ul>`
                    : html`<p class="muted small">${i18n.t("device.bindings.none")}</p>`
            }
            <h3>${i18n.t("device.bindings.reports_to_z2m")}</h3>
            ${
                reports.length
                    ? html`<p class="small">
                          ${reports.map(
                              ({ ep, b }) =>
                                  html`<span class="nowrap"
                                      ><code>${b.cluster}</code> <span class="muted small">${epText(ep.endpoint)}</span></span
                                  > `,
                          )}
                      </p>`
                    : html`<p class="muted small">${i18n.t("device.bindings.none")}</p>`
            }
            ${
                reportings.length
                    ? html`<h3>${i18n.t("device.reportings.title")}</h3>
                          <div class="table-scroll" tabindex="0" role="region" aria-label=${i18n.t("device.reportings.title")}><table class="data">
                              <thead>
                                  <tr>
                                      <th scope="col">${i18n.t("device.reportings.attribute")}</th>
                                      <th scope="col" class="num">${i18n.t("device.reportings.min")}</th>
                                      <th scope="col" class="num">${i18n.t("device.reportings.max")}</th>
                                      <th scope="col" class="num">${i18n.t("device.reportings.change")}</th>
                                  </tr>
                              </thead>
                              <tbody>
                                  ${reportings.map(
                                      ({ ep, r }) => html`<tr>
                                          <td><code>${r.cluster}.${r.attribute}</code> <span class="muted small">${epText(ep.endpoint)}</span></td>
                                          <td class="num">${interval(r.min_interval_s)}</td>
                                          <td class="num">${interval(r.max_interval_s)}</td>
                                          <td class="num">
                                              ${
                                                  r.reportable_change === null || r.reportable_change === undefined
                                                      ? missing(i18n)
                                                      : i18n.t("device.reportings.raw", {
                                                            value: JSON.stringify(r.reportable_change),
                                                        })
                                              }
                                          </td>
                                      </tr>`,
                                  )}
                              </tbody>
                          </table></div>`
                    : nothing
            }
            ${
                scenes.length
                    ? html`<h3>${i18n.t("scenes.title")}</h3>
                          <p class="small">
                              ${scenes.map(
                                  ({ ep, s }) =>
                                      html`<span class="chip">${s.name || i18n.t("scenes.unnamed", { id: s.id })} · ${epText(ep.endpoint)}</span> `,
                              )}
                          </p>`
                    : nothing
            }
            ${
                endpoints.length
                    ? html`<h3>${i18n.t("device.endpoints.title")}</h3>
                          ${endpoints.map(
                              (ep) => html`<div class="ep">
                                  <strong>${epText(ep.endpoint)}</strong>
                                  <div class="clusters muted">
                                      ${i18n.t("device.endpoints.input")}: ${ep.clusters.input.join(", ") || "–"}
                                  </div>
                                  <div class="clusters muted">
                                      ${i18n.t("device.endpoints.output")}: ${ep.clusters.output.join(", ") || "–"}
                                  </div>
                              </div>`,
                          )}`
                    : nothing
            }
            <p class="muted small">${i18n.t("device.bindings.explain")}</p>
        `;
    }
}
