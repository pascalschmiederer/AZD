// Router page (stop "Router" of the diagnosis) and the card
// "Aktive Router" of the overview. Every router can be opened and lists the
// devices whose frames reached the coordinator through it, sorted by share; a click
// opens the device. Usage, dependency, bottleneck and critical dependency come from
// routing/routers of the core; the bottleneck basis ("Geräte mit Routendaten") is named.

import { css, html, nothing, type TemplateResult } from "lit";
import type { MetricPeriod } from "../api/metrics-types.ts";
import type { LinkSummary, ResponseSummary, RouterDevice, RoutersResult, RouterUsage } from "../api/routing-types.ts";
import type { InstanceStatus } from "../api/types.ts";
import { cssProps } from "../components/css-props.ts";
import { appLink, deviceLink } from "../components/links.ts";
import { SafeElement } from "../components/safe-element.ts";
import { banner, type Column, dataTable } from "../components/ui.ts";
import { type AppContext, chosenInstances } from "../context.ts";
import { mdiAlert, mdiInformationOutline } from "../icons.ts";
import type { Route } from "../router.ts";
import { shared } from "../styles.ts";
import { loadingLine } from "./actions.ts";
import { deviceName } from "./device-format.ts";
import { lqiMark, lqiStyles } from "./lqi.ts";
import { activeRouters, shareText, unknownReason, usageShare } from "./routing-format.ts";
import { rssiText, safeRssi, zerostackDevice } from "./zerostack.ts";

/** LQI the coordinator measured; RSSI beside it only for a router it hears directly. */
function linkText(ctx: AppContext, link: LinkSummary, instanceId: string, ieee: string): TemplateResult {
    const { i18n } = ctx;
    if (link.lqi_mean === null) return html`<span class="muted">${unknownReason(i18n, link.state)}</span>`;
    return html`${lqiMark(i18n, link.level)} ${i18n.t("route.lqi_value", { value: i18n.number(link.lqi_mean) })}
        <span class="muted">${link.level ? i18n.t(`route.lqi.${link.level}`) : ""}</span>${rssiText(
            ctx,
            safeRssi(ctx, instanceId, ieee),
        )}`;
}

function responseText(ctx: AppContext, rt: ResponseSummary): TemplateResult {
    const { i18n } = ctx;
    if (rt.p50 === null) return html`<span class="muted">${unknownReason(i18n, rt.state)}</span>`;
    return html`${i18n.t("routers.rtt_value", {
        p50: i18n.withUnit(Math.round(rt.p50), "unit.ms"),
        p95: rt.p95 === null ? i18n.t("value.missing") : i18n.withUnit(Math.round(rt.p95), "unit.ms"),
    })}`;
}

const pageStyles = css`
    /* Room between the dependency and its warning (real test 2026-12-23). */
    [data-critical] {
        margin-left: 12px;
    }
    .summary-line {
        margin: 0 0 12px;
    }
    .banner {
        margin-bottom: 12px;
    }
    details.router {
        border-top: 1px solid var(--divider-color, #e0e0e0);
    }
    details.router:first-of-type {
        border-top: none;
    }
    details.router > summary {
        display: grid;
        grid-template-columns: minmax(0, 1.4fr) repeat(3, minmax(0, 1fr));
        gap: 4px 16px;
        align-items: center;
        padding: 12px 8px;
        cursor: pointer;
        list-style: none;
        border-radius: 8px;
    }
    details.router > summary::-webkit-details-marker {
        display: none;
    }
    details.router > summary:hover {
        background: var(--secondary-background-color, #f5f5f5);
    }
    details.router > summary:focus-visible {
        outline: 2px solid var(--primary-color, #03a9f4);
        outline-offset: -2px;
    }
    @media (max-width: 700px) {
        details.router > summary {
            grid-template-columns: minmax(0, 1fr);
        }
    }
    .rname {
        font-weight: 500;
        overflow-wrap: anywhere;
        display: flex;
        flex-wrap: wrap;
        gap: 4px 8px;
        align-items: center;
    }
    .rname::before {
        content: "▸";
        color: var(--secondary-text-color, #616161);
    }
    details[open] > summary .rname::before {
        content: "▾";
    }
    .cell .label {
        display: block;
        font-size: 0.75rem;
        color: var(--secondary-text-color, #616161);
    }
    .bar {
        height: 8px;
        border-radius: 4px;
        background: var(--secondary-background-color, #eceff1);
        overflow: hidden;
        margin-top: 4px;
    }
    .bar span {
        display: block;
        height: 100%;
        background: var(--primary-color, #03a9f4);
    }
    .bar.bottleneck span {
        background: var(--warning-color, #ffa600);
    }
    .devices {
        padding: 0 8px 12px 28px;
    }
    @media (max-width: 600px) {
        .devices {
            padding-left: 8px;
        }
    }
    table.devs td {
        overflow-wrap: anywhere;
    }
    h3 {
        font-size: 1rem;
        font-weight: 500;
        margin: 16px 0 8px;
    }
    ul.plain {
        list-style: none;
        margin: 0;
        padding: 0;
    }
    ul.plain li {
        padding: 8px 0;
        border-top: 1px solid var(--divider-color, #e0e0e0);
        overflow-wrap: anywhere;
    }
`;

/** Router list of the diagnosis stop "Router". */
export class AzdRouters extends SafeElement {
    static override properties = { ...SafeElement.properties, period: { type: String } };
    period: MetricPeriod = "24h";

    static override styles = [shared, lqiStyles, pageStyles];

    protected renderSafe(): TemplateResult {
        const { i18n } = this.ctx;
        const instances = chosenInstances(this.ctx);
        if (instances.length === 0)
            return html`<azd-card><p class="muted">${i18n.t("devices.no_instances")}</p></azd-card>`;
        return html`${instances.map((instance) => {
            const source = this.ctx.store.query<RoutersResult>("routing/routers", {
                instance_id: instance.id,
                period: this.period,
            });
            const state = this.watch(source);
            return html`<azd-card .heading=${instances.length > 1 ? instance.name : i18n.t("routers.title")}
                >${state.data ? this.renderResult(instance, state.data, state.stale) : loadingLine(this.ctx, state.error, { failed: "routers.load_failed" })}</azd-card
            >`;
        })}`;
    }

    private renderResult(instance: InstanceStatus, r: RoutersResult, stale: boolean): TemplateResult {
        const { i18n } = this.ctx;
        const findings = r.critical_dependencies.filter((c) => c.level !== "hint");
        const hints = r.critical_dependencies.length - findings.length;
        const name = (ieee: string, value: string | null) => deviceName(i18n, value, ieee);
        return html`<div class=${stale ? "stale" : ""}>
            <p class="muted small summary-line">
                ${
                    // Without usable last hops there is no basis: never "0 devices".
                    r.state === "ok"
                        ? i18n.t("routers.basis", {
                              period: i18n.t(`metrics.period.short.${r.period ?? this.period}`),
                              devices: i18n.number(r.devices_with_path_data),
                              frames: i18n.number(r.frames),
                              direct:
                                  r.direct_share === null ? i18n.t("value.missing") : shareText(i18n, r.direct_share),
                          })
                        : i18n.t("routers.basis_period", {
                              period: i18n.t(`metrics.period.short.${r.period ?? this.period}`),
                          })
                }
                · ${i18n.t("state.as_of", { time: i18n.dateTime(r.generated_at) })}
            </p>
            ${r.state !== "ok" ? banner("info", mdiInformationOutline, i18n.t(`routers.state.${r.state}`)) : nothing}
            ${r.bottlenecks.map((ieee) => {
                const router = r.routers.find((x) => x.ieee === ieee);
                return banner(
                    "warn",
                    mdiAlert,
                    i18n.t("routers.bottleneck_banner", {
                        name: name(ieee, router?.name ?? null),
                        uses: i18n.number(router?.uses ?? 0),
                        devices: i18n.number(r.devices_with_path_data),
                        pct: i18n.number(r.settings.bottleneck_pct),
                    }),
                );
            })}
            ${
                findings.length
                    ? banner(
                          "warn",
                          mdiAlert,
                          html`${i18n.t("routers.critical", { count: i18n.number(findings.length) })}
                              <ul class="plain">
                                  ${findings.map(
                                      (c) => html`<li>
                                          ${deviceLink(this.ctx, instance.id, c.ieee, name(c.ieee, c.name))}
                                          ${i18n.t("routers.critical_on", { router: name(c.router, c.router_name) })}
                                      </li>`,
                                  )}
                              </ul>`,
                      )
                    : nothing
            }
            ${r.routers
                .filter((x) => x.regularly_unpowered && (x.uses ?? 0) > 0)
                .map((x) =>
                    banner(
                        "warn",
                        mdiAlert,
                        i18n.t("routers.unpowered_banner", {
                            name: name(x.ieee, x.name),
                            uses: i18n.number(x.uses ?? 0),
                        }),
                    ),
                )}
            ${hints > 0 ? html`<p class="muted small">${i18n.t("routers.critical_hints", { count: i18n.number(hints) })}</p>` : nothing}
            <div>${r.routers.map((router) => this.renderRouter(instance, r, router))}</div>
            ${
                r.routers.length === 0 && r.state === "ok"
                    ? html`<p class="muted">${i18n.t("routers.none_with_traffic")}</p>`
                    : nothing
            }
            ${this.renderWithout(instance, r)} ${this.renderUnresolved(instance, r)}
            <p class="muted small">${i18n.t("routers.note", {
                share: i18n.number(r.settings.dependency_min_share_pct),
                messages: i18n.number(r.settings.dependency_min_messages),
                hours: i18n.number(r.settings.dependency_max_age_h),
            })}</p>
        </div>`;
    }

    private renderRouter(instance: InstanceStatus, r: RoutersResult, router: RouterUsage): TemplateResult {
        const { i18n } = this.ctx;
        const share = usageShare(r, router.observed);
        const routerName = deviceName(i18n, router.name, router.ieee);
        const children = router.children;
        const usage =
            router.observed === null && children
                ? i18n.t(children.length === 1 ? "routers.children.one" : "routers.children.count", {
                      count: i18n.number(children.length),
                  })
                : router.observed === null
                  ? html`<span class="muted">${i18n.t(`routers.state.${r.state}`)}</span>`
                  : html`${i18n.t("routers.usage", {
                        observed: i18n.number(router.observed),
                        devices: i18n.number(r.devices_with_path_data),
                        uses: i18n.number(router.uses ?? 0),
                    })}
                      <div class="bar ${router.bottleneck ? "bottleneck" : ""}" aria-hidden="true">
                          <span style=${cssProps({ width: `${Math.round((share ?? 0) * 100)}%` })}></span>
                      </div>`;
        return html`<details class="router" data-ieee=${router.ieee}>
            <summary>
                <span class="rname"
                    >${routerName}
                    ${router.bottleneck ? html`<span class="chip warn">${i18n.t("routers.bottleneck")}</span>` : nothing}
                    ${router.regularly_unpowered ? html`<span class="chip">${i18n.t("unpowered.chip")}</span>` : nothing}
                    ${(router.critical_dependents ?? 0) > 0 ? html`<span class="chip warn">${i18n.t("routers.critical_chip", { count: i18n.number(router.critical_dependents ?? 0) })}</span>` : nothing}</span
                >
                <span class="cell"><span class="label">${i18n.t("routers.col.usage")}</span>${usage}</span>
                <span class="cell"><span class="label">${i18n.t("routers.col.link")}</span>${linkText(this.ctx, router.link, instance.id, router.ieee)}</span>
                <span class="cell"><span class="label">${i18n.t("routers.col.rtt")}</span>${responseText(this.ctx, router.response_time)}</span>
            </summary>
            <div class="devices">
                <p class="small">${deviceLink(this.ctx, instance.id, router.ieee, i18n.t("routers.open_router", { name: routerName }))}</p>
                ${zerostackDevice(this.ctx, instance.id, router.ieee, "router", this.deviceNames(instance.id))}
                ${children?.length ? this.renderChildren(instance, r, children) : nothing}
                ${
                    router.devices !== null
                        ? this.renderDevices(instance, r, router.devices)
                        : children
                          ? children.length === 0
                              ? html`<p class="muted">${i18n.t("routers.children.none")}</p>`
                              : nothing
                          : html`<p class="muted">${i18n.t(`routers.state.${r.state}`)}</p>`
                }
            </div>
        </details>`;
    }

    /** End Devices on this router by the tables ZHA read: no traffic, a known place. */
    private renderChildren(
        instance: InstanceStatus,
        r: RoutersResult,
        children: NonNullable<RouterUsage["children"]>,
    ): TemplateResult {
        const { i18n } = this.ctx;
        return html`<h3>${i18n.t("routers.children.title")}</h3>
            <ul class="plain" data-children>
                ${children.map(
                    (c) => html`<li>
                        ${deviceLink(this.ctx, instance.id, c.ieee, deviceName(i18n, c.name, c.ieee))}
                        <span class="muted small"> · ${i18n.t("routers.children.read", { ago: i18n.ago(c.at, r.generated_at) })}</span>
                    </li>`,
                )}
            </ul>
            <p class="muted small">${i18n.t("routers.children.note")}</p>`;
    }

    private renderDevices(instance: InstanceStatus, r: RoutersResult, devices: RouterDevice[]): TemplateResult {
        const { i18n } = this.ctx;
        if (devices.length === 0) return html`<p class="muted">${i18n.t("routers.no_devices")}</p>`;
        const col = (key: string, cell: (d: RouterDevice) => unknown, cls?: string): Column<RouterDevice> => ({
            label: i18n.t(`routers.dev.${key}`),
            cell,
            cls,
            named: true,
        });
        // Sorted by share by the core; occasional and dependent are kept apart.
        return html`<div class="table-scroll">
            ${dataTable(
                "devs stack",
                [
                    col("name", (d) => deviceLink(this.ctx, instance.id, d.ieee, deviceName(i18n, d.name, d.ieee))),
                    col("share", (d) => shareText(i18n, d.share), "num"),
                    col(
                        "count",
                        (d) =>
                            i18n.t("routers.dev.count_value", {
                                count: i18n.number(d.count),
                                total: i18n.number(d.total),
                            }),
                        "num",
                    ),
                    col("last", (d) => (d.last_used ? i18n.ago(d.last_used, r.generated_at) : i18n.t("value.missing"))),
                    col(
                        "dependency",
                        (d) =>
                            html`${i18n.t(`routers.dependency.${d.dependency}`)}${
                                d.critical === "finding"
                                    ? html` <span class="chip warn" data-critical>${i18n.t("routers.dev.critical")}</span>`
                                    : nothing
                            }`,
                    ),
                ],
                devices,
            )}
        </div>`;
    }

    private renderWithout(instance: InstanceStatus, r: RoutersResult): TemplateResult | typeof nothing {
        const { i18n } = this.ctx;
        if (r.without_observed_traffic.length === 0) return nothing;
        return html`<h3>${i18n.t("routers.without")}</h3>
            <ul class="plain without">
                ${r.without_observed_traffic.map(
                    (w) => html`<li>
                        ${deviceLink(this.ctx, instance.id, w.ieee, deviceName(i18n, w.name, w.ieee))} ·
                        <span class="muted">${i18n.t(`routers.note.${w.note}`)}</span>
                        <span class="small"> · ${i18n.t("routers.col.link")}: ${linkText(this.ctx, w.link, instance.id, w.ieee)}</span>
                        <span class="small"> · ${i18n.t("routers.col.rtt")}: ${responseText(this.ctx, w.response_time)}</span>
                    </li>`,
                )}
            </ul>`;
    }

    private renderUnresolved(instance: InstanceStatus, r: RoutersResult): TemplateResult | typeof nothing {
        const { i18n } = this.ctx;
        if (r.unresolved.length === 0) return nothing;
        return html`<h3>${i18n.t("routers.unresolved")}</h3>
            <ul class="plain">
                ${r.unresolved.map(
                    (u) => html`<li>
                        ${i18n.t("route.node.unresolved", { address: u.label.replace(/^nwk:/, "") })} ·
                        ${i18n.t("routers.unresolved_line", { count: i18n.number(u.count) })}:
                        ${u.devices.map(
                            (d, i) =>
                                html`${i > 0 ? ", " : ""}${deviceLink(this.ctx, instance.id, d.ieee, deviceName(i18n, d.name, d.ieee))}`,
                        )}
                    </li>`,
                )}
            </ul>`;
    }
}

/** Card "Aktive Router" of the overview: usage bars with period and basis. */
export class AzdRouterCard extends SafeElement {
    static override properties = {
        ...SafeElement.properties,
        instance: { attribute: false },
        period: { type: String },
    };
    instance!: InstanceStatus;
    period: MetricPeriod = "24h";

    static override styles = [
        shared,
        lqiStyles,
        pageStyles,
        css`
            ul.top {
                list-style: none;
                margin: 0 0 12px;
                padding: 0;
            }
            ul.top li {
                padding: 6px 0;
            }
            .line {
                display: flex;
                justify-content: space-between;
                gap: 8px;
                flex-wrap: wrap;
            }
            .line a {
                overflow-wrap: anywhere;
                min-width: 0;
            }
        `,
    ];

    protected renderSafe(): TemplateResult {
        const { i18n } = this.ctx;
        const state = this.watch(
            this.ctx.store.query<RoutersResult>("routing/routers", {
                instance_id: this.instance.id,
                period: this.period,
            }),
        );
        const r = state.data;
        const page: Route = { view: "diagnosis", stop: "routers" };
        const body = !r
            ? loadingLine(this.ctx, state.error, { failed: "routers.load_failed", reason: "none" })
            : r.state !== "ok"
              ? html`<p class="muted">${i18n.t(`routers.state.${r.state}`)}</p>`
              : this.renderTop(r);
        return html`<azd-card class=${state.stale ? "stale" : ""} .heading=${i18n.t("routers.card.title")}>
            ${
                r?.state === "ok"
                    ? html`<p class="muted small">
                          ${i18n.t("routers.card.basis", {
                              period: i18n.t(`metrics.period.short.${r.period ?? this.period}`),
                              devices: i18n.number(r.devices_with_path_data),
                          })}
                      </p>`
                    : nothing
            }
            ${body}
            ${appLink(this.ctx, page, i18n.t("routers.card.open"), "btn secondary")}
        </azd-card>`;
    }

    private renderTop(r: RoutersResult): TemplateResult {
        const { i18n } = this.ctx;
        const top = activeRouters(r);
        if (top.length === 0) return html`<p class="muted">${i18n.t("routers.none_with_traffic")}</p>`;
        return html`<ul class="top">
            ${top.map((router) => {
                const share = usageShare(r, router.observed) ?? 0;
                return html`<li>
                    <div class="line">
                        ${deviceLink(this.ctx, this.instance.id, router.ieee, deviceName(i18n, router.name, router.ieee))}
                        <span class="small"
                            >${i18n.t("routers.usage", {
                                observed: i18n.number(router.observed ?? 0),
                                devices: i18n.number(r.devices_with_path_data),
                                uses: i18n.number(router.uses ?? 0),
                            })}${router.bottleneck ? ` · ${i18n.t("routers.bottleneck")}` : ""}</span
                        >
                    </div>
                    <div
                        class="bar ${router.bottleneck ? "bottleneck" : ""}"
                        role="img"
                        aria-label=${i18n.t("routers.card.bar", { share: shareText(i18n, share) })}
                    >
                        <span style=${cssProps({ width: `${Math.round(share * 100)}%` })}></span>
                    </div>
                </li>`;
            })}
        </ul>`;
    }
}
