// Diagnosis: verdict of the network, the stops ("Geräte",
// "Router", "Coordinator bis HA"), the devices sorted by their
// rating and the diagnosis of one device as side panel or bottom sheet.
// Every rating comes from diagnostics/evaluate of the core; this view only shows it,
// short: verdict, cause in one sentence, only the values that carry it.

import { css, html, nothing, type PropertyValues, type TemplateResult } from "lit";
import {
    CATEGORIES,
    type Category,
    type Counts,
    type DeviceRating,
    type Evaluation,
    type ProfileInfo,
} from "../api/diagnosis-types.ts";
import type { MetricPeriod, OpenDisturbance, SummaryResult } from "../api/metrics-types.ts";
import type { RoutersResult } from "../api/routing-types.ts";
import type { InstanceStatus } from "../api/types.ts";
import { backdropClose } from "../components/backdrop.ts";
import { appLink, followLink, onPlainClick } from "../components/links.ts";
import { SafeElement } from "../components/safe-element.ts";
import { type AppContext, chosenInstances } from "../context.ts";
import type { Source, SourceState } from "../data/source.ts";
import {
    mdiAlert,
    mdiAlertCircle,
    mdiCheckCircle,
    mdiCheckCircleOutline,
    mdiClose,
    mdiDevices,
    mdiEyeOutline,
    mdiHelpCircleOutline,
    mdiMagnify,
    mdiRouterWireless,
} from "../icons.ts";
import { parentRoute, type Route, routePath } from "../router.ts";
import { shared } from "../styles.ts";
import { loadingLine } from "./actions.ts";
import { renderCoordinatorStop } from "./coordinator.ts";
import { deviceName } from "./device-format.ts";
import {
    addCounts,
    beforeRestartText,
    categoryTone,
    type Group,
    groupOf,
    hintTitles,
    keyValue,
    mainReason,
    otherReasons,
    profileName,
    reasonSentence,
    reasonTitle,
    unratedText,
    type Verdict,
    verdict,
} from "./diagnosis-format.ts";
import { PERIOD_EVENT, storedPeriod } from "./metric-cards.ts";
import { zerostackDevice, zerostackNotes, zerostackNotesOf } from "./zerostack.ts";

/** Rows shown per group before "Mehr anzeigen". */
export const GROUP_LIMIT = 5;
/** Filters of the devices held open by the running rating, with their level. */
const OPEN_LEVELS: Partial<Record<string, "warning" | "critical">> = {
    "open-warning": "warning",
    "open-critical": "critical",
};
const GROUPS: Group[] = ["attention", "watch", "insufficient", "limited", "ok"];

const CATEGORY_ICONS: Record<Category, string> = {
    critical: mdiAlertCircle,
    warning: mdiAlert,
    watch: mdiEyeOutline,
    insufficient: mdiHelpCircleOutline,
    limited: mdiCheckCircleOutline,
    ok: mdiCheckCircle,
};

/** Category chip: icon and text, never colour alone. A plain SVG
 *  instead of azd-icon, because the device list shows up to 1,500 of them. */
export function categoryChip(ctx: AppContext, category: Category): TemplateResult {
    return html`<span class="chip cat ${categoryTone(category)}" data-category=${category}
        ><svg viewBox="0 0 24 24" aria-hidden="true"><path d=${CATEGORY_ICONS[category]}></path></svg>${ctx.i18n.t(`diag.category.${category}`)}</span
    >`;
}

export const diagStyles = css`
    .chip.cat {
        white-space: nowrap;
        /* Beside a long name that wraps, the chip keeps its own height. */
        align-self: start;
    }
    .chip.cat svg {
        width: 16px;
        height: 16px;
        flex: none;
        fill: currentColor;
    }
    .chip.cat.bad svg {
        color: var(--error-color, #db4437);
    }
    .chip.cat.warn svg {
        color: var(--warning-color, #ffa600);
    }
    .chip.cat.watch {
        border-style: dashed;
    }
    .chip.cat.ok svg {
        color: var(--success-color, #43a047);
    }
    .chip.cat.unknown svg {
        color: var(--secondary-text-color, #616161);
    }
`;

/** One evaluation per instance and period; the list, the device list and the band share it. */
export function evaluationOf(
    ctx: AppContext,
    instanceId: string,
    period: MetricPeriod,
    devices = true,
): Source<Evaluation> {
    return ctx.store.query<Evaluation>("diagnostics/evaluate", {
        instance_id: instanceId,
        period,
        include_devices: devices,
    });
}

interface Row {
    instance: InstanceStatus;
    device: DeviceRating;
}

/** Kept for the session: search, opened groups, the list a panel was opened from. */
const ui = {
    search: "",
    shown: {} as Partial<Record<Group, number>>,
    okOpen: false,
    /** Row that opened the panel; gets the focus back when the panel closes. */
    focusKey: "",
    /** Panel opened by a click here or elsewhere, and the page it returns to. */
    opened: null as { key: string; from: Route } | null,
};

/**
 * Open the diagnosis panel of a device and remember where it came from: closing it
 * leads back there (device page, profile editor or the list with its filter).
 */
export function openDiagnosisPanel(ctx: AppContext, instanceId: string, ieee: string, from: Route): void {
    const key = `${instanceId}/${ieee}`;
    ui.opened = { key, from };
    ui.focusKey = from.view === "diagnosis" ? key : "";
    // Opened from the list: its filter stays in the path, so the list behind stays filtered.
    const filter = from.view === "diagnosis" ? from.filter : undefined;
    ctx.navigate({ view: "diagnosis", stop: "devices", instanceId, ieee, ...(filter ? { filter } : {}) });
}

export class AzdDiagnosis extends SafeElement {
    static override properties = {
        ...SafeElement.properties,
        route: { attribute: false },
        period: { state: true },
    };
    route: Route = { view: "diagnosis", stop: "devices" };
    period: MetricPeriod = "24h";
    /** Coordinator hints per "instance/ieee", read while rendering. */
    private zsNotes = new Map<string, string[]>();
    private readonly onPeriod = (event: Event) => {
        const period = (event as CustomEvent<MetricPeriod>).detail;
        if (period !== this.period) this.period = period;
    };

    static override styles = [
        shared,
        diagStyles,
        css`
            .head {
                display: flex;
                flex-wrap: wrap;
                align-items: center;
                gap: 12px 20px;
            }
            .verdict {
                display: flex;
                align-items: center;
                gap: 14px;
                flex: 1 1 320px;
                min-width: 0;
                --azd-icon-size: 40px;
            }
            .verdict h2 {
                margin: 0;
                font-size: 1.3rem;
                font-weight: 600;
            }
            .verdict p {
                margin: 2px 0 0;
            }
            .verdict azd-icon.attention {
                color: var(--error-color, #db4437);
            }
            .verdict azd-icon.watch {
                color: var(--warning-color, #ffa600);
            }
            .verdict azd-icon.ok {
                color: var(--success-color, #43a047);
            }
            .verdict azd-icon.none {
                color: var(--secondary-text-color, #616161);
            }
            .tools {
                display: flex;
                flex-wrap: wrap;
                gap: 8px;
                align-items: center;
            }
            /* Wraps instead of scrolling, so no stop is cut off on narrow screens. */
            nav.stops {
                display: flex;
                flex-wrap: wrap;
                gap: 12px;
                margin: 16px 0;
            }
            nav.stops a {
                flex: 1 1 200px;
                min-width: 0;
                display: flex;
                align-items: center;
                gap: 10px;
                min-height: 48px;
                padding: 6px 14px;
                border-radius: 12px;
                border: 1px solid var(--divider-color, #e0e0e0);
                color: var(--primary-text-color, #212121);
                text-decoration: none;
                background: var(--card-background-color, #fff);
            }
            nav.stops a[aria-current="page"] {
                border-color: var(--primary-color, #03a9f4);
                box-shadow: inset 0 0 0 1px var(--primary-color, #03a9f4);
            }
            nav.stops .line {
                display: block;
                font-size: 0.8rem;
                color: var(--secondary-text-color, #616161);
            }
            .filter-note {
                display: flex;
                align-items: center;
                gap: 8px;
                flex-wrap: wrap;
                margin: 0 0 12px;
            }
            .search-wrap {
                position: relative;
                display: flex;
                flex: 1 1 260px;
                min-width: 0;
                margin-bottom: 12px;
            }
            .search-wrap azd-icon {
                position: absolute;
                left: 10px;
                top: 50%;
                transform: translateY(-50%);
                color: var(--secondary-text-color, #616161);
                --azd-icon-size: 20px;
            }
            .search-wrap input.search {
                padding-left: 38px;
                width: 100%;
            }
            section.group {
                margin-bottom: 16px;
            }
            section.group h3 {
                margin: 0 0 8px;
                font-size: 1rem;
                font-weight: 500;
            }
            ul.rows {
                list-style: none;
                margin: 0;
                padding: 0;
            }
            ul.rows li + li {
                border-top: 1px solid var(--divider-color, #e0e0e0);
            }
            a.row {
                display: grid;
                grid-template-columns: minmax(0, 1fr) auto;
                gap: 2px 12px;
                padding: 10px 8px;
                color: inherit;
                text-decoration: none;
                border-radius: 8px;
            }
            a.row:hover {
                background: var(--secondary-background-color, #f5f5f5);
            }
            a.row:focus-visible {
                outline: 2px solid var(--primary-color, #03a9f4);
                outline-offset: -2px;
            }
            a.row .name {
                font-weight: 500;
                overflow-wrap: anywhere;
            }
            a.row .why {
                grid-column: 1 / -1;
                font-size: 0.875rem;
                color: var(--secondary-text-color, #616161);
                overflow-wrap: anywhere;
            }
            .more {
                margin-top: 6px;
            }
            .busy {
                opacity: 0.6;
            }
            .empty {
                padding: 16px 0;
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
        // Left the diagnosis (e.g. "Gerät öffnen"): no focus is owed on the next visit.
        ui.focusKey = "";
    }

    protected override updated(changed: PropertyValues): void {
        super.updated(changed);
        // The panel closed (Esc, close button, back): the focus returns to its row,
        // or to the search when that row is folded away. Tried once, then forgotten.
        if (!this.route.ieee && ui.focusKey) {
            const row = this.renderRoot.querySelector<HTMLElement>(`a.row[data-key="${CSS.escape(ui.focusKey)}"]`);
            (row ?? this.renderRoot.querySelector<HTMLElement>("input.search"))?.focus();
            ui.focusKey = "";
        }
    }

    private periodText(): string {
        return this.ctx.i18n.t("diag.period", { period: this.ctx.i18n.t(`metrics.period.short.${this.period}`) });
    }

    protected renderSafe(): TemplateResult {
        const { i18n, store } = this.ctx;
        const status = store.status.state;
        if (!status.data) return this.waiting(status);
        const instances = chosenInstances(this.ctx);
        if (instances.length === 0) return html`<p class="muted empty">${i18n.t("devices.no_instances")}</p>`;
        const states = instances.map((instance) => ({
            instance,
            state: this.watch(evaluationOf(this.ctx, instance.id, this.period)),
        }));
        const counts = addCounts(states.map((s) => s.state.data?.counts));
        // The coordinator's own hints (ZeroStack) belong to the row as well as to the panel.
        this.zsNotes = new Map(
            instances.flatMap((instance) =>
                [...zerostackNotesOf(this.ctx, instance.id)].map(([ieee, notes]) => [`${instance.id}/${ieee}`, notes]),
            ),
        );
        // Worst first across all instances; within a category the order of the core stays.
        const rows: Row[] = states
            .flatMap(({ instance, state }) => (state.data?.devices ?? []).map((device) => ({ instance, device })))
            .sort((a, b) => CATEGORIES.indexOf(a.device.category) - CATEGORIES.indexOf(b.device.category));
        const loading = states.some((s) => s.state.loading);
        const pending = states.filter((s) => s.state.data === undefined);
        const panel = this.route.ieee
            ? rows.find((r) => r.instance.id === this.route.instanceId && r.device.ieee === this.route.ieee)
            : undefined;
        return html`
            <azd-card>${this.renderHead(
                states.map((s) => s.state),
                counts,
                loading,
            )}</azd-card>
            ${this.renderStops(
                counts,
                states.some((s) => s.state.data === undefined && s.state.error && !s.state.loading),
                instances,
            )}
            ${
                this.route.stop === "routers"
                    ? html`<azd-routers .ctx=${this.ctx} .rev=${this.rev} .period=${this.period}></azd-routers>`
                    : this.route.stop === "coordinator"
                      ? html`<azd-coordinator .ctx=${this.ctx} .rev=${this.rev}></azd-coordinator>`
                      : html`${pending.map(({ instance, state }) => html`<azd-card>${this.waiting(state, instances.length > 1 ? instance.name : "")}</azd-card>`)}
                      ${pending.length === states.length ? nothing : html`<azd-card class=${loading ? "busy" : ""} aria-busy=${loading ? "true" : "false"}>${this.renderList(rows, instances.length > 1)}</azd-card>`}`
            }
            ${
                this.route.ieee
                    ? html`<azd-diagnosis-sheet
                          .ctx=${this.ctx}
                          .rev=${this.rev}
                          .row=${panel ?? null}
                          .loading=${pending.length > 0}
                          .periodText=${this.periodText()}
                          .instanceId=${this.route.instanceId ?? ""}
                          .ieee=${this.route.ieee}
                          @sheet-close=${() => this.closePanel()}
                      ></azd-diagnosis-sheet>`
                    : nothing
            }
        `;
    }

    private waiting<T>(state: SourceState<T>, prefix = ""): TemplateResult {
        return loadingLine(this.ctx, state.error, { failed: "diag.load_failed", prefix: prefix ? `${prefix}: ` : "" });
    }

    private renderHead(
        states: Array<SourceState<Evaluation>>,
        counts: Counts | null,
        loading: boolean,
    ): TemplateResult {
        const { i18n } = this.ctx;
        const ready = states.every((s) => s.data !== undefined);
        // A failed evaluation without older data: say so instead of loading forever.
        const failed = !ready && states.some((s) => s.data === undefined && s.error && !s.loading);
        const v: Verdict = verdict(counts);
        const icon = {
            attention: mdiAlertCircle,
            watch: mdiEyeOutline,
            limited: mdiCheckCircleOutline,
            ok: mdiCheckCircle,
            none: mdiHelpCircleOutline,
        }[v];
        const asOf = Math.max(0, ...states.map((s) => s.data?.generated_at ?? 0));
        const restart = states.map((s) => s.data?.restart).find(Boolean);
        const findings = states.reduce((total, s) => total + (s.data?.findings.length ?? 0), 0);
        const before = states.reduce((total, s) => total + (s.data?.before_restart ?? 0), 0);
        const waitText = failed ? i18n.t("diag.load_failed") : i18n.t("state.loading");
        const line = !ready
            ? waitText
            : v === "none"
              ? i18n.t("diag.verdict.none_line")
              : i18n.t("diag.verdict.line", {
                    critical: i18n.number(counts?.critical ?? 0),
                    warning: i18n.number(counts?.warning ?? 0),
                    watch: i18n.number(counts?.watch ?? 0),
                    ok: i18n.number(counts?.ok ?? 0),
                    insufficient: i18n.number(counts?.insufficient ?? 0),
                }) +
                (counts?.limited
                    ? ` · ${i18n.t("diag.verdict.line_limited", { limited: i18n.number(counts.limited) })}`
                    : "");
        return html`<div class="head">
            <div class="verdict" aria-busy=${loading ? "true" : "false"}>
                <azd-icon class=${ready ? v : "none"} .path=${icon}></azd-icon>
                <div>
                    <h2>${ready ? i18n.t(`diag.verdict.${v}`) : waitText}</h2>
                    <p class="muted small">${line}</p>
                    <p class="muted small">
                        ${this.periodText()}${asOf ? ` · ${i18n.t("state.as_of", { time: i18n.dateTime(asOf) })}` : ""}
                        ${restart ? html` · ${i18n.t("diag.restart", { time: i18n.dateTime(restart.at), cause: i18n.t(`diag.restart.${restart.cause}`) })}` : nothing}
                        ${before > 0 ? html` · <span data-before-restart>${i18n.t("diag.before_restart.count", { count: i18n.number(before) })}</span>` : nothing}
                        ${findings > 0 ? html` · ${i18n.t("diag.findings", { count: i18n.number(findings) })}` : nothing}
                    </p>
                </div>
            </div>
        </div>`;
    }

    /** The stops with status and a short line; each has its own path. */
    private renderStops(counts: Counts | null, failed: boolean, instances: InstanceStatus[]): TemplateResult {
        const { i18n } = this.ctx;
        const route: Route = { view: "diagnosis", stop: "devices" };
        const routersRoute: Route = { view: "diagnosis", stop: "routers" };
        // Line of the stop "Router": routers with traffic and bottlenecks.
        const states = instances.map((i) =>
            this.watch(
                this.ctx.store.query<RoutersResult>("routing/routers", { instance_id: i.id, period: this.period }),
            ),
        );
        const routing = states.map((s) => s.data);
        const usable = routing.filter((r) => r?.state === "ok");
        const routerLine = states.some((s) => s.error && !s.data)
            ? i18n.t("routers.load_failed")
            : !routing.every((r) => r !== undefined)
              ? i18n.t("state.loading")
              : usable.length === 0
                ? i18n.t(`routers.state.${routing[0]?.state ?? "no_data"}`)
                : i18n.t("diag.stop.routers.line", {
                      routers: i18n.number(
                          usable.reduce((n, r) => n + (r?.routers.filter((x) => (x.observed ?? 0) > 0).length ?? 0), 0),
                      ),
                      bottlenecks: i18n.number(usable.reduce((n, r) => n + (r?.bottlenecks.length ?? 0), 0)),
                  });
        const line = counts
            ? i18n.t("diag.stop.devices.line", {
                  attention: i18n.number(counts.critical + counts.warning),
                  watch: i18n.number(counts.watch),
              })
            : i18n.t(failed ? "diag.load_failed" : "state.loading");
        return html`<nav class="stops" aria-label=${i18n.t("diag.stops")}>
            <a
                href=${routePath(route, this.ctx.platform.basePath)}
                aria-current=${this.route.stop === "devices" ? "page" : "false"}
                @click=${(e: MouseEvent) => followLink(this.ctx, e, route)}
            >
                <azd-icon .path=${mdiDevices}></azd-icon>
                <span>
                    <strong>${i18n.t("diag.stop.devices")}</strong>
                    <span class="line">${line}</span>
                </span>
            </a>
            <a
                href=${routePath(routersRoute, this.ctx.platform.basePath)}
                aria-current=${this.route.stop === "routers" ? "page" : "false"}
                @click=${(e: MouseEvent) => followLink(this.ctx, e, routersRoute)}
            >
                <azd-icon .path=${mdiRouterWireless}></azd-icon>
                <span>
                    <strong>${i18n.t("diag.stop.routers")}</strong>
                    <span class="line">${routerLine}</span>
                </span>
            </a>
            ${renderCoordinatorStop(this.ctx, instances, this.route.stop === "coordinator")}
        </nav>`;
    }

    /**
     * Devices the running rating holds open at the level of the filter, the same source
     * as "Gerade gestört" on the overview; ``null`` with a category or without filter.
     */
    private openDevices(rows: Row[]): { keys: Set<string>; period: MetricPeriod | null } | null {
        const level = OPEN_LEVELS[this.route.filter ?? ""];
        if (!level) return null;
        const keys = new Set<string>();
        let period: MetricPeriod | null = null;
        for (const id of new Set(rows.map((r) => r.instance.id))) {
            const stable = this.watch(
                this.ctx.store.query<SummaryResult>("stats/summary", {
                    instance_id: id,
                    period: this.period,
                    include_devices: false,
                }),
            ).data?.network?.stable_since;
            period ??= (stable?.rating_period as MetricPeriod | null | undefined) ?? null;
            for (const item of (stable?.open as OpenDisturbance[] | undefined) ?? [])
                if (item.type === "device_rating") for (const ieee of item.devices[level]) keys.add(`${id}/${ieee}`);
        }
        return { keys, period };
    }

    private renderFilterNote(open: { period: MetricPeriod | null } | null): TemplateResult | typeof nothing {
        const { i18n } = this.ctx;
        const filter = this.route.filter;
        if (!filter) return nothing;
        const level = OPEN_LEVELS[filter];
        const text = level
            ? i18n.t("diag.filtered_open", {
                  category: i18n.t(`diag.category.${level}`),
                  period: i18n.t(`metrics.period.short.${open?.period ?? "24h"}`),
              })
            : i18n.t("diag.filtered", { category: i18n.t(`diag.category.${filter}`) });
        return html`<p class="filter-note">
            ${text} ${appLink(this.ctx, { view: "diagnosis", stop: "devices" }, i18n.t("diag.filter_clear"))}
        </p>`;
    }

    private renderList(rows: Row[], many: boolean): TemplateResult {
        const { i18n } = this.ctx;
        const filter = this.route.filter;
        const open = this.openDevices(rows);
        const needle = ui.search.trim().toLowerCase();
        const visible = rows.filter((r) => {
            if (open) {
                if (!open.keys.has(`${r.instance.id}/${r.device.ieee}`)) return false;
            } else if (filter && r.device.category !== filter) return false;
            if (!needle) return true;
            const hay = [r.device.name, r.device.ieee, many ? r.instance.name : ""].join(" ").toLowerCase();
            return hay.includes(needle);
        });
        const groups = GROUPS.map((group) => ({
            group,
            rows: visible.filter((r) => groupOf(r.device.category) === group),
        })).filter((g) => g.rows.length > 0);
        return html`
            ${this.renderFilterNote(open)}
            <div class="search-wrap">
                <azd-icon .path=${mdiMagnify}></azd-icon>
                <input
                    class="search"
                    type="search"
                    .value=${ui.search}
                    placeholder=${i18n.t("diag.search")}
                    aria-label=${i18n.t("diag.search")}
                    @input=${(e: Event) => {
                        ui.search = (e.target as HTMLInputElement).value;
                        this.requestUpdate();
                    }}
                    @keydown=${(e: KeyboardEvent) => {
                        if (e.key === "Escape" && ui.search) {
                            e.preventDefault();
                            ui.search = "";
                            (e.target as HTMLInputElement).value = "";
                            this.requestUpdate();
                        }
                    }}
                />
            </div>
            <p class="muted small" aria-live="polite">
                ${i18n.t("diag.count", { shown: i18n.number(visible.length), total: i18n.number(rows.length) })}
            </p>
            ${
                rows.length === 0
                    ? html`<p class="muted empty">${i18n.t("diag.no_devices")}</p>`
                    : visible.length === 0
                      ? html`<p class="muted empty">
                            ${i18n.t("diag.no_match")}
                            <button class="link" @click=${() => this.clearSearch()}>${i18n.t("devices.reset_filters")}</button>
                        </p>`
                      : groups.map((g) => this.renderGroup(g.group, g.rows, many, !!needle || !!filter))
            }
        `;
    }

    private clearSearch(): void {
        ui.search = "";
        this.requestUpdate();
        void this.updateComplete.then(() => this.renderRoot.querySelector<HTMLInputElement>("input.search")?.focus());
    }

    private renderGroup(group: Group, rows: Row[], many: boolean, all: boolean): TemplateResult {
        const { i18n } = this.ctx;
        const heading = html`<h3 id="g-${group}">${i18n.t(`diag.group.${group}`)} <span class="muted">(${i18n.number(rows.length)})</span></h3>`;
        // Inconspicuous devices are folded; the search still finds them.
        if (group === "ok" && !all && !ui.okOpen) {
            return html`<section class="group" aria-labelledby="g-${group}">
                ${heading}
                <button class="link" aria-expanded="false" @click=${() => this.openOk()}>
                    ${i18n.t("diag.ok_show", { count: i18n.number(rows.length) })}
                </button>
            </section>`;
        }
        const limit = all || group === "ok" ? rows.length : (ui.shown[group] ?? GROUP_LIMIT);
        const shown = rows.slice(0, limit);
        const rest = rows.length - shown.length;
        return html`<section class="group" aria-labelledby="g-${group}">
            ${heading}
            <ul class="rows">
                ${shown.map((r) => html`<li>${this.renderRow(r, many)}</li>`)}
            </ul>
            ${
                rest > 0
                    ? html`<button class="link more" @click=${() => this.showMore(group, limit)}>
                          ${i18n.t("diag.more", { count: i18n.number(rest) })}
                      </button>`
                    : nothing
            }
        </section>`;
    }

    /** "Mehr anzeigen" keeps the focus: it moves to the first row that appeared. */
    private showMore(group: Group, before: number): void {
        ui.shown[group] = Number.MAX_SAFE_INTEGER;
        this.requestUpdate();
        void this.updateComplete.then(() => {
            const rows = this.renderRoot.querySelectorAll<HTMLElement>(`section[aria-labelledby="g-${group}"] a.row`);
            rows[before]?.focus();
        });
    }

    private openOk(): void {
        ui.okOpen = true;
        this.requestUpdate();
        void this.updateComplete.then(() => {
            this.renderRoot.querySelector<HTMLElement>('section[aria-labelledby="g-ok"] a.row')?.focus();
        });
    }

    private renderRow(r: Row, many: boolean): TemplateResult {
        const { i18n } = this.ctx;
        const d = r.device;
        const reason = mainReason(d);
        const filter = this.route.filter;
        const route: Route = {
            view: "diagnosis",
            stop: "devices",
            instanceId: r.instance.id,
            ieee: d.ieee,
            ...(filter ? { filter } : {}),
        };
        const key = `${r.instance.id}/${d.ieee}`;
        const title =
            d.category === "ok"
                ? i18n.t("diag.ok_row")
                : reason
                  ? reasonTitle(i18n, reason.code)
                  : i18n.t(`diag.category.${d.category}`);
        const value = d.category === "ok" ? "" : keyValue(i18n, reason);
        const hints = hintTitles(i18n, d, this.zsNotes.get(key) ?? []);
        return html`<a
            class="row"
            data-key=${key}
            href=${routePath(route, this.ctx.platform.basePath)}
            @click=${(e: MouseEvent) =>
                onPlainClick(e, () =>
                    openDiagnosisPanel(this.ctx, r.instance.id, d.ieee, {
                        view: "diagnosis",
                        stop: this.route.stop ?? "devices",
                        ...(filter ? { filter } : {}),
                    }),
                )}
        >
            <span class="name">${deviceName(i18n, d.name, d.ieee)}${many ? html` <span class="muted small">· ${r.instance.name}</span>` : nothing}</span>
            ${categoryChip(this.ctx, d.category)}
            <span class="why"
                >${title}${value ? ` · ${value}` : ""}${
                    d.before_restart
                        ? html` · <span class="muted" data-before-restart>${i18n.t("diag.before_restart")}</span>`
                        : nothing
                }${hints.length ? html` · <span data-hints>${i18n.t("diag.hints_row", { list: hints.join(", ") })}</span>` : nothing}</span
            >
        </a>`;
    }

    /** Back to where the panel was opened; a deep link returns to the list. */
    private closePanel(): void {
        const key = `${this.route.instanceId ?? ""}/${this.route.ieee ?? ""}`;
        const from: Route = ui.opened?.key === key ? ui.opened.from : (parentRoute(this.route) ?? this.route);
        ui.opened = null;
        ui.focusKey = from.view === "diagnosis" ? key : "";
        this.ctx.leave(from);
    }
}

/**
 * Diagnosis of one device: wide a side panel, narrow a bottom sheet. A modal
 * <dialog>: keeps the focus, Esc or a click beside it closes; "back" closes it because it
 * is a path of its own.
 */
export class AzdDiagnosisSheet extends SafeElement {
    static override properties = {
        ...SafeElement.properties,
        row: { attribute: false },
        loading: { type: Boolean },
        periodText: { type: String },
        instanceId: { type: String },
        ieee: { type: String },
    };
    row: Row | null = null;
    loading = false;
    /** The settings exist only while their area is open: reopened, its groups start closed. */
    private settingsOpen = false;
    periodText = "";
    instanceId = "";
    ieee = "";

    static override styles = [
        shared,
        diagStyles,
        css`
            dialog {
                position: fixed;
                inset: 0 0 0 auto;
                margin: 0;
                width: min(460px, 100vw);
                max-width: 100vw;
                height: 100%;
                max-height: 100%;
                border: none;
                border-left: 1px solid var(--divider-color, #e0e0e0);
                padding: 0;
                background: var(--card-background-color, #fff);
                color: var(--primary-text-color, #212121);
                box-shadow: -4px 0 24px rgba(0, 0, 0, 0.18);
            }
            dialog::backdrop {
                background: rgba(0, 0, 0, 0.32);
            }
            .inner {
                display: flex;
                flex-direction: column;
                gap: 12px;
                padding: 16px 20px calc(20px + env(safe-area-inset-bottom, 0px));
            }
            .top {
                display: flex;
                align-items: flex-start;
                gap: 8px;
            }
            .top h2 {
                flex: 1;
                margin: 6px 0 0;
                font-size: 1.25rem;
                font-weight: 600;
                overflow-wrap: anywhere;
            }
            p {
                margin: 0;
            }
            p.cause {
                font-size: 1.02rem;
                line-height: 1.45;
            }
            ul.more {
                margin: 0;
                padding-left: 18px;
            }
            ul.more li {
                margin: 4px 0;
            }
            details.settings > summary {
                cursor: pointer;
                font-weight: 500;
                min-height: 40px;
                display: flex;
                align-items: center;
            }
            details.settings > summary::before {
                content: "";
                width: 7px;
                height: 7px;
                margin: 0 12px 0 2px;
                border-right: 2px solid currentColor;
                border-bottom: 2px solid currentColor;
                transform: rotate(-45deg);
                transition: transform 0.15s;
                flex: none;
            }
            details.settings[open] > summary::before {
                transform: rotate(45deg);
            }
            .links {
                display: flex;
                flex-wrap: wrap;
                gap: 8px;
            }
            @media (max-width: 870px) {
                dialog {
                    inset: auto 0 0 0;
                    width: 100vw;
                    height: auto;
                    max-height: 88vh;
                    border-left: none;
                    border-top: 1px solid var(--divider-color, #e0e0e0);
                    border-radius: 16px 16px 0 0;
                    box-shadow: 0 -4px 24px rgba(0, 0, 0, 0.18);
                }
            }
        `,
    ];

    protected override firstUpdated(): void {
        const dialog = this.renderRoot.querySelector("dialog");
        if (dialog && !dialog.open) dialog.showModal();
    }

    private level: { kind: "device"; ieee: string } | null = null;

    /** Same object while the device stays, so the settings keep their draft. */
    private deviceLevel(ieee: string): { kind: "device"; ieee: string } {
        if (this.level?.ieee !== ieee) this.level = { kind: "device", ieee };
        return this.level;
    }

    private close(): void {
        this.dispatchEvent(new CustomEvent("sheet-close"));
    }

    /** A click beside the panel closes it and chooses nothing behind it. */
    private readonly beside = backdropClose(() => this.close());

    protected renderSafe(): TemplateResult {
        const { i18n } = this.ctx;
        const d = this.row?.device;
        const name = d ? deviceName(i18n, d.name, d.ieee) : this.ieee;
        return html`<dialog
            aria-labelledby="sheet-title"
            @mousedown=${this.beside.mousedown}
            @click=${this.beside.click}
            @cancel=${(e: Event) => {
                e.preventDefault();
                this.close();
            }}
        >
            <div class="inner">
                <div class="top">
                    <h2 id="sheet-title">${name}</h2>
                    <button class="icon-btn" aria-label=${i18n.t("action.close")} @click=${() => this.close()}>
                        <azd-icon .path=${mdiClose}></azd-icon>
                    </button>
                </div>
                ${
                    d
                        ? this.renderBody(d)
                        : this.loading
                          ? html`<p class="muted" aria-busy="true">${i18n.t("state.loading")}</p>`
                          : html`<p class="muted">${i18n.t("diag.not_rated")}</p>`
                }
            </div>
        </dialog>`;
    }

    private renderBody(d: DeviceRating): TemplateResult {
        const { i18n } = this.ctx;
        const now = Date.now();
        const main = mainReason(d);
        // A fine device may still carry hints: show them all below the sentence.
        const others = otherReasons(d);
        const instanceId = this.row?.instance.id ?? this.instanceId;
        const profiles = this.ctx.store.query<{ profiles: ProfileInfo[] }>("diagnostics/config", {
            instance_id: instanceId,
        });
        const profileList = this.watch(profiles).data?.profiles;
        const cause =
            d.category === "ok"
                ? i18n.t("diag.ok_sentence", { n: i18n.number(d.evidence.n) })
                : main
                  ? reasonSentence(i18n, main, this.periodText, now, true)
                  : i18n.t(`diag.category.${d.category}`);
        const unrated = unratedText(i18n, d);
        const before = beforeRestartText(i18n, d);
        const deviceRoute: Route = { view: "device", instanceId, ieee: d.ieee };
        const mode = d.profile.mode;
        return html`
            <div class="chips">${categoryChip(this.ctx, d.category)}</div>
            ${before ? html`<p class="banner info" data-before-restart>${before}</p>` : nothing}
            <p class="cause" data-cause>${cause}</p>
            ${
                others.length
                    ? html`<ul class="more">
                          ${others.map((r) => html`<li>${reasonSentence(i18n, r, "", now, true)}</li>`)}
                      </ul>`
                    : nothing
            }
            ${d.recommendations.map((rec) => html`<p class="banner info">${i18n.t(`diag.recommendation.${rec.code}`)}</p>`)}
            ${
                d.excluded.length
                    ? html`<p class="muted small">
                          ${i18n.t("diag.excluded", { codes: d.excluded.map((r) => reasonTitle(i18n, r.code)).join(", ") })}
                      </p>`
                    : nothing
            }
            ${unrated ? html`<p class="muted small">${unrated}</p>` : nothing}
            <p class="muted small">
                ${i18n.t(`diag.rated_by.${mode}`, { profile: profileName(i18n, d.profile.id, profileList) })}
            </p>
            ${zerostackDevice(this.ctx, instanceId, d.ieee, "diagnosis", this.deviceNames(instanceId))}
            <div class="links">
                ${appLink(this.ctx, deviceRoute, i18n.t("diag.open_device"), "btn secondary")}
                ${appLink(this.ctx, { view: "map", instanceId, ieee: d.ieee }, i18n.t("map.show_on_map"), "btn secondary")}
            </div>
            <details
                class="settings"
                ?open=${this.settingsOpen}
                @toggle=${(e: Event) => {
                    if (!this.isConnected) return;
                    this.settingsOpen = (e.target as HTMLDetailsElement).open;
                    this.requestUpdate();
                }}
            >
                <summary>${i18n.t("diag.settings.title")}</summary>
                ${
                    this.settingsOpen
                        ? html`<azd-diag-settings
                              .ctx=${this.ctx}
                              .rev=${this.rev}
                              .instanceId=${instanceId}
                              .level=${this.deviceLevel(d.ieee)}
                          ></azd-diag-settings>`
                        : nothing
                }
            </details>
        `;
    }
}

/** Compact diagnosis of one device for the device page: verdict, cause, link to the panel. */
export class AzdDiagnosisSummary extends SafeElement {
    static override properties = {
        ...SafeElement.properties,
        instanceId: { type: String },
        ieee: { type: String },
        period: { state: true },
        sheetOpen: { state: true },
    };
    instanceId = "";
    ieee = "";
    period: MetricPeriod = "24h";
    /** The panel opens over the device page; the page behind stays (real test 2026-12-23). */
    sheetOpen = false;
    private readonly onPeriod = (event: Event) => {
        this.period = (event as CustomEvent<MetricPeriod>).detail;
    };
    static override styles = [
        shared,
        diagStyles,
        css`
            p {
                margin: 8px 0 0;
            }
            ul.more {
                margin: 8px 0 0;
                padding-left: 18px;
            }
            ul.more li {
                margin: 4px 0;
            }
            [data-zs-notes] {
                margin-top: 4px;
            }
        `,
    ];

    /** Move the focus to the cause sentence (the status chip in the head leads here). */
    async focusCause(): Promise<void> {
        await this.updateComplete;
        const cause = this.renderRoot.querySelector<HTMLElement>("[data-cause]") ?? this;
        cause.scrollIntoView({ block: "center" });
        cause.focus({ preventScroll: true });
    }

    override connectedCallback(): void {
        super.connectedCallback();
        this.period = storedPeriod(this.ctx?.platform.storage ?? undefined);
        window.addEventListener(PERIOD_EVENT, this.onPeriod);
    }

    override disconnectedCallback(): void {
        super.disconnectedCallback();
        window.removeEventListener(PERIOD_EVENT, this.onPeriod);
    }

    protected renderSafe(): TemplateResult {
        const { i18n } = this.ctx;
        const state = this.watch(
            this.ctx.store.query<Evaluation>("diagnostics/evaluate", {
                instance_id: this.instanceId,
                ieee: this.ieee,
                period: this.period,
            }),
        );
        const route: Route = { view: "diagnosis", stop: "devices", instanceId: this.instanceId, ieee: this.ieee };
        const d = state.data?.devices?.[0];
        let body: TemplateResult;
        if (!state.data) {
            body = state.error
                ? html`<p class="error-box" role="alert">${i18n.t("diag.load_failed")}</p>`
                : html`<p class="muted" aria-busy="true">${i18n.t("state.loading")}</p>`;
        } else if (!d) {
            body = html`<p class="muted">${i18n.t("diag.not_rated")}</p>`;
        } else {
            const main = mainReason(d);
            const period = i18n.t("diag.period", { period: i18n.t(`metrics.period.short.${this.period}`) });
            const before = beforeRestartText(i18n, d);
            const now = Date.now();
            // The same as the side panel: every further reason and hint, the coordinator's too.
            const others = otherReasons(d);
            body = html`<div class="chips">${categoryChip(this.ctx, d.category)}</div>
                ${before ? html`<p class="muted small" data-before-restart>${before}</p>` : nothing}
                <p data-cause tabindex="-1">
                    ${
                        d.category === "ok"
                            ? i18n.t("diag.ok_sentence", { n: i18n.number(d.evidence.n) })
                            : main
                              ? reasonSentence(i18n, main, period, now)
                              : nothing
                    }
                </p>
                ${
                    others.length
                        ? html`<ul class="more" data-hints>
                              ${others.map((r) => html`<li>${reasonSentence(i18n, r, "", now)}</li>`)}
                          </ul>`
                        : nothing
                }
                ${d.recommendations.map((rec) => html`<p class="banner info">${i18n.t(`diag.recommendation.${rec.code}`)}</p>`)}
                ${zerostackNotes(this.ctx, this.instanceId, this.ieee)}`;
        }
        return html`<azd-card .heading=${i18n.t("diag.device_title")}>
            ${body}
            <p>
                <a
                    class="link"
                    data-sheet-link
                    href=${routePath(route, this.ctx.platform.basePath)}
                    @click=${(e: MouseEvent) => onPlainClick(e, () => (this.sheetOpen = true))}
                    >${i18n.t("diag.device_more")}</a
                >
            </p>
        </azd-card>
        ${this.sheetOpen ? this.renderSheet(d ?? null, !state.data) : nothing}`;
    }

    private renderSheet(device: DeviceRating | null, loading: boolean): TemplateResult {
        const instance = this.ctx.store.status.state.data?.instances.find((i) => i.id === this.instanceId);
        const row: Row | null = device && instance ? { instance, device } : null;
        const period = this.ctx.i18n.t("diag.period", {
            period: this.ctx.i18n.t(`metrics.period.short.${this.period}`),
        });
        return html`<azd-diagnosis-sheet
            .ctx=${this.ctx}
            .rev=${this.rev}
            .row=${row}
            .loading=${loading}
            .periodText=${period}
            .instanceId=${this.instanceId}
            .ieee=${this.ieee}
            @sheet-close=${() => this.closeSheet()}
        ></azd-diagnosis-sheet>`;
    }

    /** Closed (Esc, close button, click beside it): the focus returns to the link that opened it. */
    private closeSheet(): void {
        this.sheetOpen = false;
        void this.updateComplete.then(() => this.renderRoot.querySelector<HTMLElement>("a[data-sheet-link]")?.focus());
    }
}
