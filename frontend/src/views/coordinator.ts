// Stop "Coordinator bis HA" of the diagnosis: the path end to end with
// its segments, network-wide flags, open infrastructure problems, the coordinator and
// network facts and the two checks. Everything comes
// from the API (docs/API.md, "Infrastructure and coordinator"); nothing is computed here.

import { css, html, nothing, type TemplateResult } from "lit";
import type {
    BridgeHealth,
    CoordinatorCheckResult,
    CoordinatorInfo,
    HealthCheckResult,
    HostCard,
    HostCardValue,
    Incident,
    InfrastructurePath,
    InstanceSelfDiagnosis,
    PathSegment,
} from "../api/infrastructure-types.ts";
import type { InstanceStatus, TaskInfo, TaskList } from "../api/types.ts";
import { followLink } from "../components/links.ts";
import { SafeElement } from "../components/safe-element.ts";
import { facts } from "../components/ui.ts";
import { type AppContext, chosenInstances, contextFor, isZha } from "../context.ts";
import { mdiAlertCircle, mdiCheckCircle, mdiChip, mdiHelpCircleOutline, mdiRefresh } from "../icons.ts";
import { type Route, routePath } from "../router.ts";
import { shared } from "../styles.ts";
import { ask, callErrorText, loadingLine } from "./actions.ts";
import { deviceName } from "./device-format.ts";

/** ``self_diagnosis`` of an instance in the status, if the core sends it. */
export function selfDiagnosis(instance: InstanceStatus): InstanceSelfDiagnosis | undefined {
    return instance.self_diagnosis;
}

/** Text of an incident kind or flag; unknown codes are shown as they are. */
export function codeText(ctx: AppContext, prefix: string, code: string): string {
    const key = `${prefix}.${code}`;
    return ctx.i18n.textOr(key, code);
}

/** Link of the stop for the stop bar of the diagnosis. */
export function renderCoordinatorStop(ctx: AppContext, instances: InstanceStatus[], current: boolean): TemplateResult {
    const { i18n } = ctx;
    const route: Route = { view: "diagnosis", stop: "coordinator" };
    const known = instances.map(selfDiagnosis).filter((d): d is InstanceSelfDiagnosis => d !== undefined);
    const incidents = known.flatMap((d) => d.incidents);
    const flags = known.flatMap((d) => d.flags);
    const line =
        known.length === 0
            ? i18n.t("coord.stop.unknown")
            : incidents.length > 0
              ? codeText(ctx, "infra.kind", incidents[0]?.kind ?? "")
              : flags.length > 0
                ? i18n.t("coord.stop.flags", { count: i18n.number(flags.length) })
                : i18n.t("coord.stop.ok");
    return html`<a href=${routePath(route, ctx.platform.basePath)} aria-current=${current ? "page" : "false"} @click=${(e: MouseEvent) => followLink(ctx, e, route)}>
        <azd-icon .path=${mdiChip}></azd-icon>
        <span>
            <strong>${i18n.t("diag.stop.coordinator")}</strong>
            <span class="line">${line}</span>
        </span>
    </a>`;
}

const SEGMENT_ORDER = ["radio", "coordinator_queue", "z2m", "mqtt", "azd", "ha"];

export class AzdCoordinator extends SafeElement {
    static override properties = { ...SafeElement.properties, problem: { state: true } };
    problem = "";

    static override styles = [
        shared,
        css`
            :host {
                display: flex;
                flex-direction: column;
                gap: 16px;
            }
            .grid {
                display: grid;
                grid-template-columns: repeat(auto-fit, minmax(min(100%, 340px), 1fr));
                gap: 16px;
                align-items: start;
            }
            ol.path {
                list-style: none;
                margin: 0;
                padding: 0;
                display: flex;
                flex-direction: column;
                gap: 2px;
            }
            ol.path li {
                display: grid;
                grid-template-columns: 24px minmax(0, 1fr);
                gap: 0 12px;
                align-items: center;
                padding: 8px 0;
                border-bottom: 1px solid var(--divider-color, #e0e0e0);
            }
            ol.path li > span strong {
                display: block;
            }
            ol.path li:last-child {
                border-bottom: none;
            }
            .ok {
                color: var(--success-color, #43a047);
            }
            .bad {
                color: var(--error-color, #db4437);
            }
            .none {
                color: var(--disabled-text-color, #9e9e9e);
            }
            .num {
                text-align: right;
                font-variant-numeric: tabular-nums;
                white-space: nowrap;
            }
            dl.facts dt {
                color: var(--secondary-text-color, #727272);
            }
            .head {
                display: flex;
                justify-content: space-between;
                align-items: center;
                gap: 8px;
                flex-wrap: wrap;
            }
            ul.plain {
                margin: 8px 0 0;
                padding-left: 20px;
            }
            .incident {
                border-left: 4px solid var(--warning-color, #ffa600);
                padding: 4px 12px;
                margin-bottom: 8px;
            }
        `,
    ];

    protected renderSafe(): TemplateResult {
        const { i18n } = this.ctx;
        const instances = chosenInstances(this.ctx);
        if (instances.length === 0) return html`<p class="muted empty">${i18n.t("devices.no_instances")}</p>`;
        const many = instances.length > 1;
        if (many && instances.some(isZha)) {
            // Each network with the words of its own source.
            return html`${instances.map(
                (i) => html`<h2>${i.name}</h2>
                    <azd-coordinator
                        .ctx=${Object.create(contextFor(this.ctx, i), { instanceId: { value: i.id } }) as AppContext}
                        .rev=${this.rev}
                    ></azd-coordinator>`,
            )}`;
        }
        return html`${instances.map((instance) => this.renderInstance(instance, many))}
            ${this.problem ? html`<p class="error-box" role="alert">${this.problem}</p>` : nothing}`;
    }

    private renderInstance(instance: InstanceStatus, many: boolean): TemplateResult {
        const { i18n, store } = this.ctx;
        const params = { instance_id: instance.id };
        const path = this.watch(store.query<InfrastructurePath>("infrastructure/path", params));
        const info = this.watch(store.query<CoordinatorInfo>("coordinator/info", params));
        return html`
            ${many ? html`<h2>${instance.name}</h2>` : nothing}
            ${path.data?.incidents.length ? this.renderIncidents(path.data.incidents, instance) : nothing}
            <div class="grid">
                <azd-card .heading=${i18n.t("coord.path.title")} class=${path.stale ? "stale" : ""}>
                    ${
                        isZha(instance)
                            ? html`<p class="muted" data-no-path>${i18n.t("coord.path.zha")}</p>`
                            : path.data
                              ? this.renderPath(path.data)
                              : this.waiting(path.error?.code)
                    }
                </azd-card>
                <azd-card .heading=${i18n.t("coord.title")} class=${info.stale ? "stale" : ""}>
                    ${info.data ? this.renderInfo(info.data, instance) : this.waiting(info.error?.code)}
                </azd-card>
                ${info.data?.host_card ? this.renderHostCard(info.data.host_card) : nothing}
                ${this.ctx.platform.canWrite && !isZha(instance) ? this.renderHealth(instance) : nothing}
                ${
                    isZha(instance)
                        ? nothing
                        : html`<azd-card .heading=${i18n.t("coord.check.title")}>
                              ${this.renderCheck(instance, info.data?.coordinator_check ?? null)}
                          </azd-card>`
                }
            </div>
            ${
                isZha(instance)
                    ? nothing
                    : html`<azd-firmware-compare .ctx=${this.ctx} .rev=${this.rev} .instance=${instance}></azd-firmware-compare>`
            }
        `;
    }

    private waiting(code: string | undefined): TemplateResult {
        return loadingLine(this.ctx, code ? { code } : null, { unknown: null });
    }

    private ms(value: number | null): string {
        return value === null ? "–" : this.ctx.i18n.withUnit(Math.round(value), "unit.ms");
    }

    private renderIncidents(incidents: Incident[], instance: InstanceStatus): TemplateResult {
        const { i18n } = this.ctx;
        return html`<azd-card .heading=${i18n.t("coord.incidents")}>
            ${incidents.map(
                (incident) => html`<div class="incident" role="status">
                    <strong>${codeText(this.ctx, "infra.kind", incident.kind)}</strong>
                    <div class="muted small">
                        ${i18n.t("coord.incident.since", { time: i18n.dateTime(incident.since) })} ·
                        ${i18n.t(`event.certainty.${incident.certainty === "suspected" ? "suspected" : "observed"}`)}
                        ${incident.devices.length ? html` · ${i18n.t("coord.incident.devices", { count: i18n.number(incident.devices.length) })}` : nothing}
                    </div>
                    <div class="small">${codeText(this.ctx, "infra.kind.help", incident.kind)}</div>
                    ${incident.devices.length && incident.devices.length <= 12 ? this.renderDevices(instance, incident.devices) : nothing}
                </div>`,
            )}
            <p class="muted small">${i18n.t("coord.incidents.help")}</p>
        </azd-card>`;
    }

    private renderDevices(instance: InstanceStatus, devices: string[]): TemplateResult {
        const names = this.deviceNames(instance.id);
        return html`<div class="small">${devices.map((ieee, index) => html`${index ? ", " : ""}${deviceName(this.ctx.i18n, names.get(ieee) ?? null, ieee)}`)}</div>`;
    }

    private renderPath(path: InfrastructurePath): TemplateResult {
        const { i18n } = this.ctx;
        const segments = [...path.segments].sort(
            (a, b) => SEGMENT_ORDER.indexOf(a.segment) - SEGMENT_ORDER.indexOf(b.segment),
        );
        return html`
            <p class="muted small">${i18n.t("coord.path.help", { minutes: i18n.number(Math.round(path.window_ms / 60_000)) })}</p>
            <ol class="path">
                ${segments.map((s) => this.renderSegment(s))}
            </ol>
            ${
                path.flags.length
                    ? html`<h3>${i18n.t("coord.flags")}</h3>
                          <ul class="plain">
                              ${path.flags.map((f) => html`<li><strong>${codeText(this.ctx, "infra.flag", f)}</strong> – ${codeText(this.ctx, "infra.flag.help", f)}</li>`)}
                          </ul>`
                    : html`<p class="small"><azd-icon class="ok" .path=${mdiCheckCircle}></azd-icon> ${i18n.t("coord.flags.none")}</p>`
            }
            <p class="muted small">
                ${i18n.t("coord.flags.values", {
                    z2m: this.ms(path.flag_values.z2m_processing.p95),
                    lag: this.ms(path.flag_values.loop_lag.p99),
                    mqtt: this.ms(path.flag_values.mqtt_transit.p95),
                })}
            </p>
        `;
    }

    private renderSegment(s: PathSegment): TemplateResult {
        const { i18n } = this.ctx;
        const icon =
            s.state === "ok"
                ? html`<azd-icon class="ok" .path=${mdiCheckCircle}></azd-icon>`
                : s.state === "disturbed"
                  ? html`<azd-icon class="bad" .path=${mdiAlertCircle}></azd-icon>`
                  : html`<azd-icon class="none" .path=${mdiHelpCircleOutline}></azd-icon>`;
        const values =
            s.state === "ok"
                ? i18n.t("coord.segment.values", { p50: this.ms(s.p50), p95: this.ms(s.p95) })
                : s.state === "disturbed"
                  ? codeText(this.ctx, "coord.segment.reason", s.reason ?? "")
                  : i18n.t(`coord.segment.state.${s.state}`);
        return html`<li data-segment=${s.segment}>
            ${icon}
            <span>
                <strong>${i18n.t(`coord.segment.${s.segment}`)}</strong>
                <span class="small">${values}</span>
                <span class="muted small"> · ${i18n.t(`coord.provenance.${s.provenance}`)}</span>
            </span>
        </li>`;
    }

    private unknown(value: string | number | null | undefined): string {
        return value === null || value === undefined || value === "" ? this.ctx.i18n.t("coord.unknown") : String(value);
    }

    private renderInfo(info: CoordinatorInfo, instance: InstanceStatus): TemplateResult {
        const { i18n } = this.ctx;
        const c = info.coordinator;
        const n = info.network;
        const hex = (v: number | null) => (v === null ? null : `0x${v.toString(16).padStart(4, "0").toUpperCase()}`);
        const firmware = [c.firmware_release, c.firmware_revision].filter(Boolean).join(" · ");
        const mode = isZha(instance)
            ? info.mode.adapter
            : info.mode.connection
              ? `${info.mode.adapter ?? i18n.t("coord.unknown")} · ${i18n.t(`coord.connection.${info.mode.connection}`)}`
              : null;
        const state = info.state.state;
        const tone = state === "ok" ? "ok" : state === "unresponsive" ? "bad" : "unknown";
        return html`
            <p>
                <span class="badge"><span class="dot ${tone}"></span>${i18n.t(`coord.state.${state}`)}</span>
                ${info.state.reason && state !== "ok" ? html`<span class="muted small"> · ${codeText(this.ctx, "coord.reason", info.state.reason)}</span>` : nothing}
            </p>
            ${facts([
                ...(
                    [
                        ["type", c.type],
                        ["firmware", firmware],
                        ["mode", mode],
                        ["channel", n.channel],
                        ["pan_id", hex(n.pan_id)],
                        ["extended_pan_id", n.extended_pan_id],
                        ["ieee", c.ieee],
                    ] as const
                ).map(([key, value]) => [i18n.t(`coord.${key}`), this.unknown(value)] as const),
                [
                    i18n.t("coord.versions"),
                    isZha(instance)
                        ? `ZHA ${this.unknown(instance.zha?.version)}`
                        : i18n.t("coord.versions.value", {
                              z2m: this.unknown(info.z2m_version),
                              herdsman: this.unknown(info.herdsman_version),
                          }),
                ],
                isZha(instance)
                    ? null
                    : [
                          i18n.t("coord.zerostack"),
                          info.zerostack ? i18n.t(`coord.zerostack.${info.zerostack}`) : i18n.t("coord.zerostack.none"),
                      ],
            ])}
            <p class="muted small">
                ${info.received_at ? i18n.t("coord.received", { time: i18n.dateTime(info.received_at) }) : i18n.t("coord.no_info")}
            </p>
            ${this.ctx.platform.canWrite && !isZha(instance) ? this.renderHealthCheck(instance, info.health_check) : nothing}
        `;
    }

    /** Coordinator board from HA entities; not shown where the platform has none. */
    private renderHostCard(card: HostCard): TemplateResult | typeof nothing {
        const { i18n, platform } = this.ctx;
        if (card.state === "unsupported") return nothing;
        // Assigning entities needs the integration options (admins); others see nothing.
        if (card.state === "not_configured" && !platform.canWrite) return nothing;
        return html`<azd-card .heading=${i18n.t("coord.host.title")} data-card="host">
            ${
                card.state === "not_configured"
                    ? html`<p class="muted">${i18n.t("coord.host.not_configured")}</p>`
                    : card.state === "unavailable"
                      ? html`<p class="error-box" role="status">${i18n.t("coord.host.unavailable")}</p>`
                      : html`<dl class="facts">
                            ${card.values.map(
                                (v) => html`<dt>${i18n.t(`coord.host.role.${v.role}`)}</dt>
                                    <dd data-role=${v.role}>
                                        ${this.hostValue(v)}
                                        <span class="muted small">
                                            · ${i18n.t("coord.host.origin", { name: v.name ?? "–" })}${v.observed_at ? html` · ${i18n.dateTime(v.observed_at)}` : nothing}
                                        </span>
                                    </dd>`,
                            )}
                        </dl>`
            }
            <p class="muted small">${i18n.t("coord.host.help")}</p>
        </azd-card>`;
    }

    private hostValue(v: HostCardValue): string {
        const { i18n } = this.ctx;
        if (v.value === null) return i18n.t("coord.host.no_value");
        if (typeof v.value === "boolean") {
            // Binary sensor: a translated state ("connected"), never on/off.
            const state = v.value ? "on" : "off";
            const specific = `coord.host.binary.${v.device_class ?? ""}.${state}`;
            return i18n.has(specific) ? i18n.t(specific) : i18n.t(`coord.host.binary.${state}`);
        }
        if (typeof v.value === "object") {
            const installed = v.value.installed ?? i18n.t("coord.unknown");
            return v.value.available
                ? i18n.t("coord.host.update_available", {
                      installed,
                      latest: v.value.latest ?? i18n.t("coord.unknown"),
                  })
                : i18n.t("coord.host.up_to_date", { installed });
        }
        if (v.kind === "duration" && typeof v.value === "number") {
            const s = v.value;
            if (s >= 86_400) return i18n.withUnit(Math.floor(s / 86_400), "unit.days");
            if (s >= 3_600) return i18n.withUnit(Math.floor(s / 3_600), "unit.hours");
            return i18n.withUnit(Math.floor(s / 60), "unit.minutes");
        }
        if (typeof v.value === "number") return `${i18n.number(v.value)} ${v.unit ?? ""}`.trim();
        return v.value;
    }

    private renderHealthCheck(instance: InstanceStatus, result: HealthCheckResult | null): TemplateResult {
        const { i18n } = this.ctx;
        const key = `health:${instance.id}`;
        return html`<div class="head">
                <strong>${i18n.t("coord.health_check")}</strong>
                <button class="btn secondary" ?disabled=${!!this.busy} @click=${() => this.healthCheck(instance)}>
                    <azd-icon .path=${mdiRefresh}></azd-icon>${this.busy === key ? i18n.t("coord.checking") : i18n.t("coord.check_now")}
                </button>
            </div>
            <p class="muted small">${i18n.t("coord.health_check.help")}</p>
            ${
                result
                    ? html`<p class="small" role="status">
                          ${result.reachable ? i18n.t("coord.health_check.reachable", { ms: this.ms(result.elapsed_ms ?? null) }) : i18n.t("coord.health_check.unreachable", { seconds: i18n.number(result.timeout_s) })}
                          · ${i18n.dateTime(result.checked_at)}
                      </p>`
                    : nothing
            }`;
    }

    private renderHealth(instance: InstanceStatus): TemplateResult {
        const { i18n } = this.ctx;
        const state = this.watch(this.ctx.store.query<BridgeHealth>("bridge/health", { instance_id: instance.id }));
        const data = state.data;
        const h = data?.health;
        return html`<azd-card .heading=${i18n.t("coord.health.title")}>
            ${
                !data
                    ? this.waiting(state.error?.code)
                    : !h
                      ? html`<p class="muted">${i18n.t("coord.health.none")}</p>`
                      : html`${facts([
                            [
                                i18n.t("coord.health.received"),
                                html`${data.received_at ? i18n.dateTime(data.received_at) : "–"}
                                ${data.stale ? html`<span class="badge"><span class="dot warn"></span>${i18n.t("coord.health.stale")}</span>` : nothing}`,
                            ],
                            [
                                i18n.t("coord.health.uptime"),
                                h.process.uptime_s === null
                                    ? "–"
                                    : i18n.withUnit(Math.round(h.process.uptime_s / 3600), "unit.hours"),
                            ],
                            [
                                i18n.t("coord.health.memory"),
                                h.process.memory_percent === null
                                    ? "–"
                                    : i18n.withUnit(Math.round(h.process.memory_percent * 10) / 10, "unit.percent"),
                            ],
                            [
                                i18n.t("coord.health.load"),
                                h.os.load_average ? h.os.load_average.map((v) => i18n.number(v)).join(" · ") : "–",
                            ],
                            [
                                i18n.t("coord.health.mqtt"),
                                html`${h.mqtt.connected === null ? "–" : h.mqtt.connected ? i18n.t("infra.mqtt.connected") : i18n.t("infra.mqtt.down")}
                                ${h.mqtt.queued !== null ? html` · ${i18n.t("coord.health.queued", { count: i18n.number(h.mqtt.queued) })}` : nothing}`,
                            ],
                        ])}
                            <p class="muted small">${i18n.t("coord.health.help")}</p>`
            }
        </azd-card>`;
    }

    private renderCheck(instance: InstanceStatus, result: CoordinatorCheckResult | null): TemplateResult {
        const { i18n, platform } = this.ctx;
        const tasks = this.watch(this.ctx.store.query<TaskList>("task/list")).data?.tasks ?? [];
        const running: TaskInfo | undefined = tasks.find(
            (t) =>
                t.type === "coordinator_check" &&
                t.instance_id === instance.id &&
                (t.state === "running" || t.state === "waiting"),
        );
        const names = this.deviceNames(instance.id);
        return html`
            ${
                platform.canWrite
                    ? html`<div class="head">
                          <button class="btn secondary" ?disabled=${!!this.busy || running !== undefined} @click=${() => this.coordinatorCheck(instance)}>
                              <azd-icon .path=${mdiRefresh}></azd-icon>${i18n.t("coord.check.start")}
                          </button>
                      </div>`
                    : nothing
            }
            ${
                running
                    ? html`<p role="status" aria-live="polite">
                          ${
                              running.progress
                                  ? i18n.t("coord.check.progress", {
                                        done: i18n.number(running.progress.done),
                                        total: i18n.number(running.progress.total),
                                    })
                                  : i18n.t("coord.check.waiting")
                          }
                      </p>`
                    : nothing
            }
            ${
                !result
                    ? html`<p class="muted">${i18n.t("coord.check.never")}</p>`
                    : result.state === "healthy"
                      ? html`<p class="banner" role="status"><azd-icon class="ok" .path=${mdiCheckCircle}></azd-icon> ${i18n.t("coord.check.healthy")}</p>`
                      : result.state === "missing_routers"
                        ? html`<p role="status"><azd-icon class="bad" .path=${mdiAlertCircle}></azd-icon> ${i18n.t("coord.check.missing", { count: i18n.number(result.missing_routers?.length ?? 0) })}</p>
                              <ul class="plain">
                                  ${(result.missing_routers ?? []).map((r) => html`<li>${deviceName(i18n, names.get(r.ieee) ?? r.name, r.ieee)}</li>`)}
                              </ul>`
                        : html`<p class="error-box" role="status">${i18n.t(`coord.check.${result.state}`)}</p>`
            }
            ${result ? html`<p class="muted small">${i18n.t("coord.check.at", { time: i18n.dateTime(result.checked_at) })}</p>` : nothing}
            <p class="muted small">${i18n.t("coord.check.help")}</p>
        `;
    }

    private async healthCheck(instance: InstanceStatus): Promise<void> {
        await this.check(`health:${instance.id}`, "bridge/health_check", instance);
        void this.ctx.store.query("coordinator/info", { instance_id: instance.id }).refresh();
    }

    private async coordinatorCheck(instance: InstanceStatus): Promise<void> {
        const { i18n } = this.ctx;
        const title = i18n.t("coord.check.confirm.title");
        if (
            !(await ask(this.ctx, {
                title,
                text: i18n.t("coord.check.confirm.text"),
                confirm: i18n.t("coord.check.start"),
            }))
        )
            return;
        await this.check(`check:${instance.id}`, "coordinator/check", instance);
        void this.ctx.store.query("task/list").refresh();
    }

    /** Start a check; ``mark`` names it while it runs, a failure stays below the page. */
    private async check(mark: string, command: string, instance: InstanceStatus): Promise<void> {
        this.problem = "";
        await this.whileBusy(async () => {
            try {
                await this.ctx.platform.client.call(command, { instance_id: instance.id });
            } catch (err) {
                this.problem = callErrorText(this.ctx, err);
            }
        }, mark);
    }
}
