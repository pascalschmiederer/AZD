// Start view: status band with facts only, key metrics with the response time chart,
// infrastructure per instance, collector, storage and capabilities.
// Cards of later phases (routers, radio channel) appear with their phase,
// never as placeholders.

import { css, html, nothing, svg, type TemplateResult } from "lit";
import type { InstanceStatus, StorageStatus, SystemStatus } from "../api/types.ts";
import { appLink, followLink } from "../components/links.ts";
import { SafeElement } from "../components/safe-element.ts";
import { banner, facts } from "../components/ui.ts";
import { chosenInstances, collectorDocUrl, contextFor, hasFeature, isZha } from "../context.ts";
import {
    mdiAccessPoint,
    mdiAlert,
    mdiAlertCircle,
    mdiCheckCircle,
    mdiChevronRight,
    mdiChip,
    mdiClose,
    mdiDatabaseOutline,
    mdiDevices,
    mdiEyeOutline,
    mdiGroup,
    mdiHelpCircleOutline,
    mdiInformationOutline,
    mdiLayersOutline,
    mdiLinkVariant,
    mdiMessageOutline,
    mdiRouterWireless,
    mdiServerNetwork,
    mdiZigbee,
} from "../icons.ts";
import type { Route } from "../router.ts";
import { routePath } from "../router.ts";
import {
    collectorFact,
    collectorMissing,
    type Fact,
    INGEST_PROBLEM_COUNTERS,
    mqttFact,
    storageFact,
    type Tone,
    worst,
    z2mFact,
    zhaFact,
} from "../status-model.ts";
import { shared } from "../styles.ts";
import { loadingLine } from "./actions.ts";
import { OUTDATED } from "./collector-install.ts";
import { evaluationOf } from "./diagnosis.ts";
import { addCounts } from "./diagnosis-format.ts";
import { PERIOD_EVENT, storedPeriod } from "./metric-cards.ts";

const DISMISS_KEY = "azd.dismissed.collector.v1";
/** Dismissed notes on the version of ZHA: "<instance>:<version>", so a new version speaks up again. */
const DISMISS_ZHA_KEY = "azd.dismissed.zha.v1";

export class AzdOverview extends SafeElement {
    static override styles = [
        shared,
        css`
            .grid {
                display: grid;
                /* Each card as high as its content (real test 2026-12-23: storage card). */
                align-items: start;
                gap: 16px;
                grid-template-columns: repeat(12, minmax(0, 1fr));
            }
            .span-12 {
                grid-column: span 12;
            }
            .span-6 {
                grid-column: span 6;
            }
            .span-4 {
                grid-column: span 4;
            }
            .span-8 {
                grid-column: span 8;
            }
            @media (max-width: 1100px) {
                .span-6,
                .span-4,
                .span-8 {
                    grid-column: span 12;
                }
            }
            .band {
                display: flex;
                align-items: center;
                gap: 20px;
                flex-wrap: wrap;
            }
            .band-main {
                display: flex;
                align-items: center;
                gap: 16px;
                flex: 1 1 320px;
                min-width: 0;
            }
            .band-icon {
                --azd-icon-size: 48px;
            }
            .band-icon.ok {
                color: var(--success-color, #43a047);
            }
            .band-icon.warn {
                color: var(--warning-color, #ffa600);
            }
            .band-icon.bad {
                color: var(--error-color, #db4437);
            }
            .band-icon.unknown {
                color: var(--disabled-text-color, #9e9e9e);
            }
            .band h2 {
                margin: 0;
                font-size: 1.35rem;
                font-weight: 600;
                line-height: 1.25;
            }
            .band p {
                margin: 4px 0 0;
            }
            .stats {
                display: flex;
                gap: 0;
                flex-wrap: wrap;
            }
            .stat {
                display: flex;
                align-items: center;
                gap: 10px;
                padding: 4px 20px;
                border-left: 1px solid var(--divider-color, #e0e0e0);
            }
            .stat .value {
                font-size: 1.5rem;
                font-weight: 600;
                line-height: 1.1;
            }
            .stat azd-icon {
                color: var(--secondary-text-color, #616161);
            }
            a.stat {
                color: inherit;
                text-decoration: none;
                border-radius: 8px;
            }
            a.stat:hover .value,
            a.stat:focus-visible .value {
                color: var(--primary-color, #03a9f4);
                text-decoration: underline;
            }
            a.stat.critical azd-icon {
                color: var(--error-color, #db4437);
            }
            a.stat.warning azd-icon,
            a.stat.watch azd-icon {
                color: var(--warning-color, #ffa600);
            }
            @media (max-width: 600px) {
                .stat {
                    border-left: none;
                    padding: 4px 12px 4px 0;
                }
            }
            .rows {
                display: flex;
                flex-direction: column;
            }
            .row {
                display: grid;
                grid-template-columns: 28px minmax(0, 1fr) minmax(0, 1.2fr);
                align-items: center;
                gap: 12px;
                padding: 10px 0;
                border-bottom: 1px solid var(--divider-color, #e0e0e0);
            }
            .row:last-child {
                border-bottom: none;
            }
            .row azd-icon {
                color: var(--secondary-text-color, #616161);
            }
            .row .state {
                display: flex;
                flex-direction: column;
                gap: 2px;
                min-width: 0;
            }
            .card-foot {
                margin-top: 8px;
                text-align: right;
            }
            .inst-title {
                display: flex;
                align-items: baseline;
                gap: 8px;
                flex-wrap: wrap;
                margin-bottom: 4px;
            }
            .inst-title strong {
                font-size: 1.05rem;
            }
            .meter {
                height: 8px;
                border-radius: 4px;
                background: var(--secondary-background-color, #eee);
                overflow: hidden;
                margin: 8px 0 12px;
            }
            .meter svg {
                display: block;
            }
            .meter .fill {
                fill: var(--primary-color, #03a9f4);
            }
            .placeholder {
                display: inline-block;
                min-width: 2ch;
                color: var(--secondary-text-color, #616161);
            }
            .navrows {
                display: flex;
                flex-direction: column;
                margin-top: 12px;
                border-top: 1px solid var(--divider-color, #e0e0e0);
            }
            a.navrow {
                display: flex;
                align-items: center;
                gap: 12px;
                min-height: 48px;
                padding: 6px 4px;
                color: inherit;
                text-decoration: none;
                border-bottom: 1px solid var(--divider-color, #e0e0e0);
            }
            a.navrow:last-child {
                border-bottom: none;
            }
            a.navrow:hover {
                background: color-mix(in srgb, var(--primary-color, #03a9f4) 6%, transparent);
            }
            a.navrow azd-icon {
                color: var(--secondary-text-color, #616161);
            }
            a.navrow .grow {
                flex: 1;
                min-width: 0;
                display: flex;
                flex-direction: column;
            }
            .banners {
                display: flex;
                flex-direction: column;
                gap: 12px;
            }
            .banner azd-icon {
                margin-top: 1px;
            }
            /* A band with an action: on narrow screens the action moves below the text
               instead of squeezing it into a column. */
            .banner.with-action {
                flex-wrap: wrap;
            }
            .banner.with-action .grow {
                flex: 1 1 16em;
            }
            .banner.with-action > azd-collector-install {
                margin-left: auto;
            }
        `,
    ];

    private dismissed = new Set<string>();
    private dismissedZha = new Set<string>();
    /** The period of the key metrics changed: the ratings of the band follow. */
    private readonly onPeriod = () => this.requestUpdate();

    override disconnectedCallback(): void {
        super.disconnectedCallback();
        window.removeEventListener(PERIOD_EVENT, this.onPeriod);
    }

    override connectedCallback(): void {
        super.connectedCallback();
        window.addEventListener(PERIOD_EVENT, this.onPeriod);
        this.dismissed = this.stored(DISMISS_KEY);
        this.dismissedZha = this.stored(DISMISS_ZHA_KEY);
    }

    private stored(key: string): Set<string> {
        try {
            const raw = this.ctx?.platform.storage?.getItem(key);
            return new Set(raw ? (JSON.parse(raw) as string[]) : []);
        } catch {
            return new Set();
        }
    }

    protected renderSafe(): TemplateResult {
        const { store, i18n } = this.ctx;
        const status = store.status.state;
        const data = status.data;
        const instances = chosenInstances(this.ctx);
        const stale = status.stale ? "stale" : "";
        const card = (heading: string, body: unknown) =>
            html`<azd-card class="span-6 ${stale}" .heading=${heading}>${body}</azd-card>`;
        const each = (render: (instance: InstanceStatus) => unknown) => instances.map(render);
        return html`
            <div class="grid">
                ${this.renderBanners(instances)}
                <azd-card class="span-12 ${stale}">${this.renderBand(data, instances)}</azd-card>
                ${
                    data
                        ? [
                              // Key metrics and response time chart with the infrastructure
                              // card beside the chart, as in the reference.
                              // ZHA measures no answers: only the infrastructure is left of it.
                              each((instance) =>
                                  hasFeature(instance, "response_times")
                                      ? html`<azd-metric-overview
                                      class="span-12"
                                      .ctx=${contextFor(this.ctx, instance)}
                                      .rev=${this.rev}
                                      .instance=${instance}
                                      ?multiple=${instances.length > 1}
                                      ><azd-card slot="side" class=${stale} .heading=${i18n.t("infra.title")}
                                          >${this.renderInfrastructure(instance, data)}</azd-card
                                      ></azd-metric-overview
                                  >`
                                      : card(i18n.t("infra.title"), this.renderInfrastructure(instance, data)),
                              ),
                              each((instance) =>
                                  isZha(instance)
                                      ? card(i18n.t("zha.title"), this.renderZha(instance))
                                      : card(i18n.t("bridge.title"), this.renderBridge(instance)),
                              ),
                              // Active routers with usage bars, period and basis.
                              instances
                                  .filter((i) => i.zha?.extended !== false)
                                  .map(
                                      (instance) => html`<azd-router-card
                                      class="span-6"
                                      .ctx=${contextFor(this.ctx, instance)}
                                      .rev=${this.rev}
                                      .instance=${instance}
                                      .period=${storedPeriod(this.ctx.platform.storage ?? undefined)}
                                  ></azd-router-card>`,
                                  ),
                              // Radio channel card: hidden until a scan exists.
                              instances
                                  .filter((i) => hasFeature(i, "energy_scan"))
                                  .map(
                                      (instance) =>
                                          html`<azd-radio-card class="span-6" .ctx=${this.ctx} .rev=${this.rev} .instance=${instance}></azd-radio-card>`,
                                  ),
                              instances
                                  .filter((i) => hasFeature(i, "collector"))
                                  .map((instance) => card(i18n.t("collector.title"), this.renderCollector(instance))),
                              card(i18n.t("storage.title"), this.renderStorage(data.storage)),
                          ]
                        : html`<azd-card class="span-6" .heading=${i18n.t("infra.title")}>${this.renderSourceState()}</azd-card>`
                }
            </div>
        `;
    }

    private renderSourceState(): TemplateResult {
        return loadingLine(this.ctx, this.ctx.store.status.state.error, { failed: null });
    }

    private renderBanners(instances: InstanceStatus[]): TemplateResult {
        const { i18n, store, platform } = this.ctx;
        const items: TemplateResult[] = [];
        if (store.status.state.data?.mode === "replay")
            items.push(banner("info", mdiHelpCircleOutline, i18n.t("banner.replay")));
        const dismissButton = (key: string, set: Set<string>, id: string) =>
            platform.storage
                ? html`<button
                      class="icon-btn"
                      @click=${() => this.dismiss(key, set, id)}
                      aria-label=${i18n.t("action.dismiss")}
                      title=${i18n.t("action.dismiss")}
                  >
                      <azd-icon .path=${mdiClose}></azd-icon>
                  </button>`
                : nothing;
        for (const instance of instances) items.push(...this.zhaBanners(instance, instances.length > 1, dismissButton));
        for (const instance of instances) {
            if (!collectorMissing(instance) || this.dismissed.has(instance.id)) continue;
            const dismiss = dismissButton(DISMISS_KEY, this.dismissed, instance.id);
            items.push(
                banner(
                    "warn",
                    mdiAlert,
                    html`<strong>${instances.length > 1 ? `${instance.name}: ` : ""}${i18n.t("banner.collector.title")}</strong>
                        – ${i18n.t("banner.collector.text")}
                        <a href=${collectorDocUrl(i18n)} target="_blank" rel="noreferrer">${i18n.t("banner.collector.link")}</a>
                        · ${appLink(this.ctx, { view: "settings", section: "collector" }, i18n.t("banner.collector.settings"))}`,
                    { end: dismiss },
                ),
            );
        }
        // The collector does not match AZD: say so where the user looks first, with the
        // update at hand (real test 2026-12-23, user decision 2026-12-24).
        for (const instance of instances) {
            const install = instance.collector_install;
            if (!install || !OUTDATED.has(install.state)) continue;
            const title =
                install.state === "update_available"
                    ? "banner.collector_update.title"
                    : "banner.collector_mismatch.title";
            items.push(
                banner(
                    "info",
                    mdiInformationOutline,
                    html`<strong>${instances.length > 1 ? `${instance.name}: ` : ""}${i18n.t(title)}</strong>
                        – ${i18n.t("banner.collector_update.text", {
                            installed: install.installed?.version ?? install.running_version ?? "–",
                            bundle: install.bundle?.version ?? "–",
                        })}
                        · ${appLink(this.ctx, { view: "settings", section: "collector" }, i18n.t("banner.collector.settings"))}`,
                    {
                        cls: "with-action",
                        end: html`<azd-collector-install
                            compact
                            .ctx=${this.ctx}
                            .rev=${this.rev}
                            .instance=${instance}
                        ></azd-collector-install>`,
                    },
                ),
            );
        }
        return items.length ? html`<div class="span-12 banners">${items}</div>` : html``;
    }

    /**
     * Two steps (user decision 2026-12-25): a version AZD was not checked with is a note
     * that can be put away; parts that cannot be read are a warning that stays and names
     * what is missing in AZD because of it.
     */
    private zhaBanners(
        instance: InstanceStatus,
        many: boolean,
        dismissButton: (key: string, set: Set<string>, id: string) => TemplateResult | typeof nothing,
    ): TemplateResult[] {
        const { i18n } = this.ctx;
        const zha = instance.zha;
        if (!zha) return [];
        const items: TemplateResult[] = [];
        const name = many ? `${instance.name}: ` : "";
        const version = zha.version ?? i18n.t("value.missing");
        if (zha.extended && zha.missing.length) {
            const parts = [...new Set(zha.missing.map((p) => i18n.textOr(`zha.part.${p}`, p)))].join(", ");
            items.push(
                banner(
                    "warn",
                    mdiAlert,
                    html`<strong data-zha-missing>${name}${i18n.t("banner.zha_missing.title", { version })}</strong>
                        – ${i18n.t("banner.zha_missing.text", { parts })}`,
                ),
            );
        }
        const id = `${instance.id}:${zha.version}`;
        if (zha.version_tested === false && !this.dismissedZha.has(id)) {
            items.push(
                banner(
                    "info",
                    mdiInformationOutline,
                    html`<strong data-zha-version>${name}${i18n.t("banner.zha_version.title", { version })}</strong>
                        – ${i18n.t("banner.zha_version.text")}`,
                    { end: dismissButton(DISMISS_ZHA_KEY, this.dismissedZha, id) },
                ),
            );
        }
        return items;
    }

    private dismiss(key: string, set: Set<string>, id: string): void {
        set.add(id);
        try {
            this.ctx.platform.storage?.setItem(key, JSON.stringify([...set].slice(-50)));
        } catch {
            // Only a convenience; the band stays visible in the system view anyway.
        }
        this.requestUpdate();
    }

    private renderBand(data: SystemStatus | undefined, instances: InstanceStatus[]): TemplateResult {
        const { i18n } = this.ctx;
        if (!data) {
            return html`<div class="band">
                <div class="band-main">
                    <azd-icon class="band-icon unknown" .path=${mdiHelpCircleOutline}></azd-icon>
                    <div>${this.renderSourceState()}</div>
                </div>
            </div>`;
        }
        const link = this.ctx.store.client.link;
        const others = instances.filter((i) => !isZha(i));
        const mqtt = others.map(mqttFact);
        const z2m = others.map((i) => z2mFact(i, link));
        const collector = others.map((i) => collectorFact(i));
        const zha = instances.filter(isZha).map((i) => zhaFact(i, link));
        const storage = storageFact(data.storage);
        // No collector data yet limits the collection; it does not make the whole state unknown.
        const collectorTones = collector.map((f) => (f.tone === "unknown" ? "warn" : f.tone));
        const tone =
            instances.length === 0
                ? "unknown"
                : worst([
                      ...mqtt.map((f) => f.tone),
                      ...z2m.map((f) => f.tone),
                      ...zha.map((f) => f.tone),
                      ...collectorTones,
                      storage.tone,
                  ]);
        const headline = instances.length === 0 ? i18n.t("band.no_instances") : i18n.t(`band.headline.${tone}`);
        const sentence =
            instances.length === 0 ? i18n.t("band.add_instance") : this.bandSentence(mqtt, z2m, collector, zha);
        const bridges = instances.map((i) => i.bridge).filter((b) => b && b.devices !== null);
        const sum = (key: "devices" | "routers" | "offline") =>
            bridges.some((b) => b?.[key] !== null && b?.[key] !== undefined)
                ? bridges.reduce((total, b) => total + (b?.[key] ?? 0), 0)
                : null;
        const devices = bridges.length ? sum("devices") : instances.reduce((total, i) => total + i.devices, 0);
        const routers = sum("routers");
        const offline = sum("offline");
        const connected = instances.filter((i) => (isZha(i) ? i.zha?.online : i.connection?.connected)).length;
        const stat = (icon: string, value: string, label: string) => html`<div class="stat">
            <azd-icon .path=${icon}></azd-icon>
            <div>
                <div class="value">${value}</div>
                <div class="muted small">${label}</div>
            </div>
        </div>`;
        return html`<div class="band">
            <div class="band-main">
                <azd-icon class="band-icon ${tone}" .path=${tone === "ok" ? mdiCheckCircle : tone === "unknown" ? mdiHelpCircleOutline : mdiAlert}></azd-icon>
                <div>
                    <h2>${headline}</h2>
                    <p class="muted">${sentence}</p>
                </div>
            </div>
            <div class="stats">
                ${devices !== null ? stat(mdiDevices, i18n.number(devices), i18n.t("band.devices")) : nothing}
                ${routers !== null ? stat(mdiRouterWireless, i18n.number(routers), i18n.t("band.routers")) : nothing}
                ${offline !== null ? stat(mdiAlert, i18n.number(offline), i18n.t("band.offline")) : nothing}
                ${stat(mdiServerNetwork, `${i18n.number(connected)}/${i18n.number(instances.length)}`, i18n.t("band.instances_connected"))}
                ${this.renderRatings(instances)}
            </div>
        </div>`;
    }

    /**
     * "Kritisch" and "Beobachten" from the diagnosis engine with a link to the filtered
     * list; "Warnung" only when there is one. No number before the first answer.
     */
    private renderRatings(instances: InstanceStatus[]): TemplateResult | typeof nothing {
        const { i18n } = this.ctx;
        if (instances.length === 0) return nothing;
        const period = storedPeriod(this.ctx.platform.storage ?? undefined);
        const counts = addCounts(
            instances.map((i) => this.watch(evaluationOf(this.ctx, i.id, period, false)).data?.counts),
        );
        if (!counts) return nothing;
        const base = this.ctx.platform.basePath;
        const link = (category: "critical" | "warning" | "watch", icon: string) => {
            const route: Route = { view: "diagnosis", stop: "devices", filter: category };
            return html`<a
                class="stat ${category}"
                data-rating=${category}
                href=${routePath(route, base)}
                @click=${(e: MouseEvent) => followLink(this.ctx, e, route)}
            >
                <azd-icon .path=${icon}></azd-icon>
                <div>
                    <div class="value">${i18n.number(counts[category])}</div>
                    <div class="muted small">${i18n.t(`band.rating.${category}`)}</div>
                </div>
            </a>`;
        };
        return html`${link("critical", mdiAlertCircle)}${counts.warning > 0 ? link("warning", mdiAlert) : nothing}${link("watch", mdiEyeOutline)}`;
    }

    private bandSentence(mqtt: Fact[], z2m: Fact[], collector: Fact[], zha: Fact[]): string {
        const { i18n } = this.ctx;
        const zhaText = zha.length ? i18n.t(`band.zha.${worst(zha.map((f) => f.tone))}`) : "";
        if (mqtt.length === 0) return zhaText;
        const mqttTone = worst(mqtt.map((f) => f.tone));
        const z2mTone = worst(z2m.map((f) => f.tone));
        const collectorTone = worst(collector.map((f) => f.tone));
        const sentence = i18n.t("band.sentence", {
            mqtt: i18n.t(`band.mqtt.${mqttTone}`),
            z2m: i18n.t(`band.z2m.${z2mTone}`),
            collector: i18n.t(`band.collector.${collectorTone}`),
        });
        return zhaText ? `${sentence} · ${zhaText}` : sentence;
    }

    private dot(tone: Tone): TemplateResult {
        return html`<span class="dot ${tone}"></span>`;
    }

    /** State with a dot and the text of a fact. */
    private badge(fact: Fact): TemplateResult {
        return html`<span class="badge">${this.dot(fact.tone)}${this.ctx.i18n.t(fact.key)}</span>`;
    }

    private renderInfrastructure(instance: InstanceStatus, data: SystemStatus): TemplateResult {
        const { i18n } = this.ctx;
        const now = data.generated_at ?? Date.now();
        const connection = instance.connection;
        const z2m = z2mFact(instance, this.ctx.store.client.link);
        const bridge = instance.bridge;
        const last = bridge?.last_device_message ?? null;
        const lastBatch = instance.ingest.last_batch_at;
        const zha = isZha(instance) ? instance.zha : null;
        const note = (text: unknown) => (text ? html`<span class="muted small">${text}</span>` : nothing);
        const row = (icon: string, label: string, state: unknown) => html`<div class="row">
            <azd-icon .path=${icon}></azd-icon>
            <span>${label}</span>
            <span class="state">${state}</span>
        </div>`;
        return html`
            <div class="inst-title">
                <strong>${instance.name}</strong>${isZha(instance) ? nothing : html`<span class="muted small">${instance.base_topic}</span>`}
            </div>
            <div class="rows">
                ${
                    zha
                        ? row(
                              mdiLayersOutline,
                              i18n.t("zha.title"),
                              html`${this.badge(zhaFact(instance, this.ctx.store.client.link))}
                              ${note(zha.version && i18n.t("infra.z2m.version", { version: zha.version }))}
                              ${note(zha.snapshot_at && i18n.t("infra.zha.read", { time: i18n.ago(zha.snapshot_at, now) }))}`,
                          )
                        : html`${row(
                              mdiMessageOutline,
                              i18n.t("infra.mqtt"),
                              html`${this.badge(mqttFact(instance))}
                              ${note(connection?.connected && connection.since && instance.transport !== "replay" ? i18n.t("infra.since", { time: i18n.dateTime(connection.since) }) : connection?.message)}`,
                          )}
                          ${row(
                              mdiLayersOutline,
                              i18n.t("infra.z2m"),
                              html`${this.badge(z2m)} ${note(bridge?.version && i18n.t("infra.z2m.version", { version: bridge.version }))}
                              ${note(bridge?.state_at && z2m.tone !== "unknown" && i18n.t("infra.z2m.reported", { time: i18n.ago(bridge.state_at, now) }))}`,
                          )}`
                }
                ${
                    zha && !zha.extended
                        ? nothing
                        : row(
                              mdiZigbee,
                              i18n.t("infra.last_message"),
                              last
                                  ? html`<span>${i18n.ago(last.at, now)}</span>${note(last.name ?? last.ieee)}`
                                  : html`<span class="badge">${this.dot("unknown")}${i18n.t("infra.last_message.none")}</span>`,
                          )
                }
                ${
                    zha
                        ? row(mdiChip, i18n.t("zha.extended"), i18n.t(zha.extended ? "value.on" : "value.off"))
                        : row(
                              mdiChip,
                              i18n.t("infra.collector"),
                              html`${this.badge(collectorFact(instance))}
                              ${note(lastBatch && i18n.t("infra.collector.last", { time: i18n.ago(lastBatch, now) }))}`,
                          )
                }
                ${row(mdiDatabaseOutline, i18n.t("infra.storage"), this.badge(storageFact(data.storage)))}
            </div>
            <div class="card-foot muted small">
                ${data.generated_at ? i18n.t("state.as_of", { time: i18n.dateTime(data.generated_at) }) : nothing}
                ${this.ctx.store.status.state.stale ? html` · <strong>${i18n.t("state.stale")}</strong>` : nothing}
            </div>
        `;
    }

    /** Bridge status card with navigation rows to the device tabs. */
    private renderBridge(instance: InstanceStatus): TemplateResult {
        const { i18n, store } = this.ctx;
        const bridge = instance.bridge;
        const base = this.ctx.platform.basePath;
        const missingText = i18n.t("value.missing");
        const known = <T>(value: T | null | undefined, text: (value: T) => string) =>
            value === null || value === undefined ? missingText : text(value);
        const nav = (route: Route, icon: string, label: string, detail: string) => html`<a
            class="navrow"
            href=${routePath(route, base)}
            @click=${(e: MouseEvent) => followLink(this.ctx, e, route)}
        >
            <azd-icon .path=${icon}></azd-icon>
            <span class="grow">${label}<span class="muted small detail">${detail}</span></span>
            <azd-icon .path=${mdiChevronRight}></azd-icon>
        </a>`;
        const devices = bridge?.devices ?? null;
        const groups = bridge?.groups ?? null;
        return html`
            <div class="inst-title">
                <strong>${instance.name}</strong>
                ${this.badge(z2mFact(instance, store.client.link))}
            </div>
            ${bridge?.restart_required ? banner("warn", mdiAlert, i18n.t("bridge.restart_required")) : nothing}
            ${
                bridge?.received
                    ? facts([
                          [i18n.t("bridge.version"), bridge.version ?? missingText],
                          [
                              i18n.t("bridge.coordinator"),
                              bridge.coordinator?.type
                                  ? i18n.t("bridge.coordinator_value", {
                                        type: bridge.coordinator.type,
                                        revision: bridge.coordinator.revision ?? missingText,
                                    })
                                  : missingText,
                          ],
                          [i18n.t("bridge.channel"), bridge.network?.channel ?? missingText],
                          [
                              i18n.t("bridge.availability"),
                              known(bridge.availability_enabled, (on) => i18n.t(on ? "value.on" : "value.off")),
                          ],
                      ])
                    : html`<p class="muted">${i18n.t("bridge.no_data")}</p>`
            }
            <nav class="navrows" aria-label=${i18n.t("bridge.nav")}>
                ${nav(
                    { view: "devices", tab: "list" },
                    mdiAccessPoint,
                    i18n.t("devices.tab.list"),
                    devices === null
                        ? ""
                        : bridge?.offline !== null && bridge?.offline !== undefined
                          ? i18n.t("bridge.nav.devices_offline", {
                                count: i18n.number(devices),
                                offline: i18n.number(bridge.offline),
                            })
                          : i18n.t("bridge.nav.devices", { count: i18n.number(devices) }),
                )}
                ${nav(
                    { view: "devices", tab: "groups" },
                    mdiGroup,
                    i18n.t("devices.tab.groups"),
                    groups === null ? "" : i18n.t("bridge.nav.groups", { count: i18n.number(groups) }),
                )}
                ${nav({ view: "devices", tab: "bindings" }, mdiLinkVariant, i18n.t("devices.tab.bindings"), "")}
            </nav>
        `;
    }

    /** ZHA: what it is, what AZD reads from it, and what the option would add. */
    private renderZha(instance: InstanceStatus): TemplateResult {
        const { i18n, store } = this.ctx;
        const zha = instance.zha;
        const bridge = instance.bridge;
        const missingText = i18n.t("value.missing");
        const route: Route = { view: "devices", tab: "list" };
        const devices = bridge?.devices ?? null;
        const offline = bridge?.offline ?? null;
        return html`
            <div class="inst-title">
                <strong>${instance.name}</strong>
                ${this.badge(zhaFact(instance, store.client.link))}
            </div>
            ${facts([
                [i18n.t("bridge.version"), zha?.version ?? missingText],
                [
                    i18n.t("bridge.coordinator"),
                    bridge?.coordinator?.type
                        ? [bridge.coordinator.type, bridge.coordinator.revision].filter(Boolean).join(" · ")
                        : (zha?.radio ?? missingText),
                ],
                zha?.extended ? [i18n.t("bridge.channel"), bridge?.network?.channel ?? missingText] : null,
                [i18n.t("zha.extended"), i18n.t(zha?.extended ? "value.on" : "value.off")],
            ])}
            ${zha && !zha.extended ? html`<p class="small" data-zha-basic>${i18n.t("zha.basic_hint")}</p>` : nothing}
            <p class="muted small">${i18n.t("zha.experimental")}</p>
            <nav class="navrows" aria-label=${i18n.t("bridge.nav")}>
                <a
                    class="navrow"
                    href=${routePath(route, this.ctx.platform.basePath)}
                    @click=${(e: MouseEvent) => followLink(this.ctx, e, route)}
                >
                    <azd-icon .path=${mdiAccessPoint}></azd-icon>
                    <span class="grow"
                        >${i18n.t("devices.tab.list")}<span class="muted small detail"
                            >${
                                devices === null
                                    ? nothing
                                    : offline === null
                                      ? i18n.t("bridge.nav.devices", { count: i18n.number(devices) })
                                      : i18n.t("bridge.nav.devices_offline", {
                                            count: i18n.number(devices),
                                            offline: i18n.number(offline),
                                        })
                            }</span
                        ></span
                    >
                    <azd-icon .path=${mdiChevronRight}></azd-icon>
                </a>
            </nav>
        `;
    }

    private renderCollector(instance: InstanceStatus): TemplateResult {
        const { i18n } = this.ctx;
        const ingest = instance.ingest;
        const problems = INGEST_PROBLEM_COUNTERS.filter((key) => (ingest[key] ?? 0) > 0);
        return html`
            <div class="inst-title">
                <strong>${instance.name}</strong>
            </div>
            ${facts([
                [i18n.t("collector.batches_accepted"), i18n.withUnit(ingest.batches_accepted, "unit.batches")],
                [i18n.t("collector.events_accepted"), i18n.withUnit(ingest.events_accepted, "unit.events")],
                [i18n.t("collector.observations_created"), i18n.withUnit(ingest.observations_created, "unit.values")],
                ...problems.map(
                    (key) =>
                        [
                            i18n.t(`collector.${key}`),
                            html`<span class="badge">${this.dot("warn")}${i18n.number(ingest[key] as number)}</span>`,
                        ] as const,
                ),
                [i18n.t("collector.last_rejection"), ingest.last_rejection || null],
            ])}
            ${problems.length === 0 && ingest.batches_accepted > 0 ? html`<p class="muted small">${i18n.t("collector.no_problems")}</p>` : nothing}
            ${appLink(this.ctx, { view: "settings", section: "collector" }, i18n.t("banner.collector.settings"))}
        `;
    }

    private renderStorage(storage: StorageStatus): TemplateResult {
        const { i18n } = this.ctx;
        const used = storage.used_bytes ?? storage.size_bytes;
        const max = storage.max_size_bytes;
        const percent = used !== undefined && max ? Math.min(100, (used / max) * 100) : undefined;
        const at = (value: number | null | undefined, text: (value: number) => string) => (value ? text(value) : null);
        return html`
            ${this.badge(storageFact(storage))}
            ${
                percent !== undefined && used !== undefined && max
                    ? html`<div
                              class="meter"
                              role="meter"
                              aria-valuemin="0"
                              aria-valuemax="100"
                              aria-valuenow=${Math.round(percent)}
                              aria-label=${i18n.t("storage.used")}
                          >
                              <svg width="100%" height="8" aria-hidden="true">${svg`<rect class="fill" x="0" y="0" height="8" width=${`${percent}%`}></rect>`}</svg>
                          </div>
                          <p class="small">${i18n.t("storage.used_of", { used: i18n.bytes(used), max: i18n.bytes(max) })}</p>`
                    : nothing
            }
            ${facts([
                [i18n.t("storage.failure"), storage.failure || null],
                [
                    i18n.t("storage.set_aside"),
                    storage.set_aside
                        ? `${storage.set_aside}${storage.set_aside_reason ? ` (${storage.set_aside_reason})` : ""}`
                        : null,
                ],
                [i18n.t("storage.oldest_raw"), at(storage.oldest?.raw, (t) => i18n.dateTime(t))],
                [i18n.t("storage.oldest_events"), at(storage.oldest?.events, (t) => i18n.dateTime(t))],
                [i18n.t("storage.last_flush"), at(storage.last_flush_at, (t) => i18n.ago(t))],
                typeof storage.buffered_observations === "number" && [
                    i18n.t("storage.buffered"),
                    i18n.withUnit(storage.buffered_observations, "unit.values"),
                ],
                (storage.dropped_observations ?? 0) > 0 && [
                    i18n.t("storage.dropped"),
                    i18n.withUnit(storage.dropped_observations ?? 0, "unit.values"),
                ],
            ])}
        `;
    }
}
