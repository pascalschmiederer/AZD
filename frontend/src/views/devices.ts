// "Geräte" with the tabs list, groups and bindings (Vorgabe 4). Firmware stays in
// Zigbee2MQTT (decision of 2026-12-23). The list is sorted by the diagnosis; LQI and
// "zuletzt gesehen" are optional columns, hidden unless chosen.
// Everything comes from the bridge mirror of the core; nothing is sent to Zigbee2MQTT.

import { css, html, nothing, type PropertyValues, type TemplateResult } from "lit";
import { CATEGORIES, type Category, categoryChoices } from "../api/diagnosis-types.ts";
import type { BindingEntry, BindingTarget, DeviceEntry, GroupEntry, InstanceStatus } from "../api/types.ts";
import { appLink, deviceLink, subtabs } from "../components/links.ts";
import { SafeElement } from "../components/safe-element.ts";
import { type Column, dataTable, inputChecked, inputValue, options } from "../components/ui.ts";
import { chosenInstances, isZha } from "../context.ts";
import { mdiClose, mdiDevices, mdiGroup, mdiLinkVariant, mdiMagnify } from "../icons.ts";
import type { DevicesTab, Route } from "../router.ts";
import { shared } from "../styles.ts";
import { loadingLine } from "./actions.ts";
import { availabilityText, availabilityTone, deviceName, dot, lastSeen, missing, typeText } from "./device-format.ts";
import { categoryChip, diagStyles, evaluationOf } from "./diagnosis.ts";
import { storedPeriod } from "./metric-cards.ts";
import { rssiText, safeRssi } from "./zerostack.ts";

type SortKey = "name" | "area" | "availability" | "diagnosis" | "type" | "last_seen" | "linkquality";
/** Columns shown only when chosen: the diagnosis already rates both. */
type OptionalColumn = "linkquality" | "last_seen";
const OPTIONAL_COLUMNS: readonly OptionalColumn[] = ["linkquality", "last_seen"];
/** Browser storage of the chosen columns, like the chosen period of the metrics. */
const COLUMNS_KEY = "azd.devices.columns.v1";

function categoryRank(category: Category | undefined): number {
    return category ? CATEGORIES.indexOf(category) : CATEGORIES.length;
}

function storedColumns(storage: { getItem(key: string): string | null } | null | undefined): Set<OptionalColumn> {
    try {
        const value: unknown = JSON.parse(storage?.getItem(COLUMNS_KEY) ?? "[]");
        return new Set(OPTIONAL_COLUMNS.filter((c) => Array.isArray(value) && value.includes(c)));
    } catch {
        return new Set();
    }
}

interface ListState {
    search: string;
    availability: string;
    type: string;
    area: string;
    /** Origin: "" all, "z2m" in the Zigbee2MQTT inventory, "other" seen by the collector only. */
    origin: string;
    /** Category of the diagnosis (REQUIREMENTS Z. 232). */
    diagnosis: string;
    sort: SortKey;
    descending: boolean;
}

/** Kept for the session, so returning from a device shows the same list. */
const listState: ListState = {
    search: "",
    availability: "",
    type: "",
    area: "",
    origin: "",
    diagnosis: "",
    sort: "diagnosis",
    descending: false,
};

interface Row extends DeviceEntry {
    instance: InstanceStatus;
    /** Rating of the diagnosis engine; undefined while it is loading or missing. */
    category?: Category;
}

const SORTS: SortKey[] = ["name", "area", "availability", "diagnosis", "type", "last_seen", "linkquality"];

export class AzdDevices extends SafeElement {
    static override properties = {
        ...SafeElement.properties,
        tab: { type: String },
        columns: { attribute: false },
    };
    tab: DevicesTab = "list";
    /** Optional columns the user chose; read from the browser storage when shown. */
    columns = new Set<OptionalColumn>();

    static override styles = [
        shared,
        diagStyles,
        css`
            /* The opened column choice grows downwards without moving its neighbours. */
            .toolbar {
                align-items: flex-start;
            }
            details.columns {
                max-width: 100%;
            }
            details.columns > summary {
                display: inline-flex;
                align-items: center;
                min-height: 40px;
                padding: 0 16px;
                border-radius: 20px;
                border: 1px solid var(--divider-color, #e0e0e0);
                color: var(--primary-color, #03a9f4);
                font-weight: 500;
                font-size: 0.9rem;
                cursor: pointer;
                list-style: none;
            }
            details.columns > summary::-webkit-details-marker {
                display: none;
            }
            details.columns > summary::after {
                content: "▾" / "";
                margin-left: 6px;
            }
            details.columns[open] > summary::after {
                content: "▴" / "";
            }
            /* Opens in the flow below its button: never covers the list, never leaves the screen. */
            details.columns fieldset {
                display: flex;
                flex-wrap: wrap;
                gap: 0 16px;
                margin: 4px 0 0;
                padding: 0 12px;
                border: 1px solid var(--divider-color, #e0e0e0);
                border-radius: 8px;
            }
            details.columns label {
                display: inline-flex;
                align-items: center;
                gap: 8px;
                min-height: 40px;
            }
            .search-wrap {
                position: relative;
                display: flex;
                flex: 1 1 260px;
                min-width: 0;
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
                padding-right: 40px;
                width: 100%;
            }
            .search-wrap button.icon-btn {
                position: absolute;
                right: 0;
                top: 50%;
                transform: translateY(-50%);
            }
            .count {
                margin: 0 0 8px;
            }
            .name-cell a {
                font-weight: 500;
            }
            .outside {
                color: var(--warning-color, #ffa600);
            }
            .outside-note {
                margin: 0 0 8px;
            }
            td .sub,
            .name-cell .sub {
                display: block;
                font-size: 0.8rem;
                color: var(--secondary-text-color, #616161);
                overflow-wrap: anywhere;
            }
            td .badge {
                white-space: nowrap;
            }
            .groups {
                display: grid;
                gap: 16px;
                grid-template-columns: repeat(auto-fill, minmax(min(100%, 320px), 1fr));
            }
            ul.plain {
                list-style: none;
                margin: 0;
                padding: 0;
            }
            ul.plain li {
                padding: 4px 0;
            }
            h3 {
                margin: 8px 0 12px;
                font-size: 1.05rem;
                font-weight: 500;
            }
            .empty {
                padding: 24px 0;
                text-align: center;
            }
            @media (max-width: 900px) {
                table.data.responsive thead {
                    display: none;
                }
                table.data.responsive,
                table.data.responsive tbody,
                table.data.responsive tr,
                table.data.responsive td {
                    display: block;
                    width: 100%;
                }
                table.data.responsive tr {
                    padding: 10px 0;
                    border-bottom: 1px solid var(--divider-color, #e0e0e0);
                }
                table.data.responsive td {
                    border: none;
                    padding: 2px 0;
                    text-align: left;
                }
                table.data.responsive td[data-label]::before {
                    content: attr(data-label) ": ";
                    color: var(--secondary-text-color, #616161);
                    font-size: 0.85rem;
                }
                table.data.responsive td.num {
                    text-align: left;
                }
            }
        `,
    ];

    override connectedCallback(): void {
        super.connectedCallback();
        this.columns = storedColumns(this.ctx?.platform.storage);
    }

    /** Rows are keyed per device; a moved row can lose the focus, so it is given back. */
    protected override update(changed: PropertyValues): void {
        const root = this.renderRoot as ShadowRoot | undefined;
        const before = root?.activeElement?.closest("tbody tr") ? (root.activeElement as HTMLElement) : null;
        super.update(changed);
        if (before?.isConnected && !root?.activeElement) before.focus({ preventScroll: true });
    }

    protected renderSafe(): TemplateResult {
        const { i18n } = this.ctx;
        const tab = (id: DevicesTab, key: string, icon: string) => ({
            route: { view: "devices", tab: id } as Route,
            label: i18n.t(key),
            icon,
            current: id === this.tab,
        });
        // AZD reads neither groups nor bindings from ZHA.
        const zhaOnly = this.zhaOnly();
        return html`${
            zhaOnly
                ? nothing
                : subtabs(this.ctx, i18n.t("devices.tabs"), [
                      tab("list", "devices.tab.list", mdiDevices),
                      tab("groups", "devices.tab.groups", mdiGroup),
                      tab("bindings", "devices.tab.bindings", mdiLinkVariant),
                  ])
        }
            ${this.renderTab()}`;
    }

    private zhaOnly(): boolean {
        const instances = chosenInstances(this.ctx);
        return instances.length > 0 && instances.every(isZha);
    }

    private renderTab(): TemplateResult {
        const instances = chosenInstances(this.ctx);
        const status = this.ctx.store.status.state;
        if (!status.data) return loadingLine(this.ctx, status.error);
        if (instances.length === 0) return html`<p class="muted empty">${this.ctx.i18n.t("devices.no_instances")}</p>`;
        if (this.tab !== "list") {
            if (this.zhaOnly()) return html`<p class="muted empty">${this.ctx.i18n.t("feature.not_offered")}</p>`;
            const readable = instances.filter((i) => !isZha(i));
            return this.tab === "groups" ? this.renderGroups(readable) : this.renderBindings(readable);
        }
        return this.renderList(instances);
    }

    // -- list ---------------------------------------------------------------------------

    private renderList(instances: InstanceStatus[]): TemplateResult {
        const { i18n, store } = this.ctx;
        const states = instances.map((instance) => ({
            instance,
            state: this.watch(store.query<DeviceEntry[]>("device/list", { instance_id: instance.id })),
        }));
        // RSSI beside the LQI (ZeroStack): the table cells render later, so watch here.
        if (this.columns.has("linkquality"))
            for (const instance of instances)
                this.watch(store.query("zerostack/devices", { instance_id: instance.id }));
        // Diagnosis column: the same evaluation as the diagnosis view (shared source).
        const period = storedPeriod(this.ctx.platform.storage ?? undefined);
        const ratings = new Map<string, Category>();
        let rated = false;
        let rating = false;
        for (const instance of instances) {
            const evaluation = this.watch(evaluationOf(this.ctx, instance.id, period));
            if (evaluation.data?.devices) rated = true;
            if (!evaluation.data && !evaluation.error) rating = true;
            for (const d of evaluation.data?.devices ?? []) ratings.set(`${instance.id} ${d.ieee}`, d.category);
        }
        const rows: Row[] = states.flatMap(({ instance, state }) =>
            (state.data ?? [])
                .filter((d) => d.type !== "Coordinator")
                .map((d) => ({ ...d, instance, category: ratings.get(`${instance.id} ${d.ieee}`) })),
        );
        const pending = states.filter((s) => s.state.data === undefined);
        const areas = [...new Set(rows.map((r) => r.area).filter((a): a is string => !!a))].sort((a, b) =>
            a.localeCompare(b, i18n.language),
        );
        const hasArea = areas.length > 0;
        const outside = rows.filter((r) => !r.in_inventory).length;
        const hidden = instances.reduce((sum, i) => sum + (i.hidden_devices ?? 0), 0);
        const shown = this.filterAndSort(rows, rated, (k) => this.sortable(k, hasArea));
        const many = instances.length > 1;
        const s = listState;
        return html`
            <div class="toolbar">
                <div class="search-wrap">
                    <azd-icon .path=${mdiMagnify}></azd-icon>
                    <input
                        class="search"
                        type="search"
                        .value=${s.search}
                        placeholder=${i18n.t("devices.search")}
                        aria-label=${i18n.t("devices.search")}
                        @input=${(e: Event) => {
                            s.search = inputValue(e);
                            this.requestUpdate();
                        }}
                    />
                    ${
                        s.search
                            ? html`<button
                                  class="icon-btn"
                                  aria-label=${i18n.t("devices.search_clear")}
                                  @click=${() => this.clearSearch()}
                              >
                                  <azd-icon .path=${mdiClose}></azd-icon>
                              </button>`
                            : nothing
                    }
                </div>
                ${this.select("availability", s.availability, [
                    ["", i18n.t("devices.filter.availability_all")],
                    ["online", i18n.t("device.availability.online")],
                    ["offline", i18n.t("device.availability.offline")],
                    ["unknown", i18n.t("device.availability.unknown")],
                ])}
                ${this.select("type", s.type, [
                    ["", i18n.t("devices.filter.type_all")],
                    ["Router", i18n.t("device.type.Router")],
                    ["EndDevice", i18n.t("device.type.EndDevice")],
                ])}
                ${this.select("diagnosis", s.diagnosis, [
                    ["", i18n.t("devices.filter.diagnosis_all")],
                    ...categoryChoices(instances).map((c) => [c, i18n.t(`diag.category.${c}`)] as [string, string]),
                ])}
                ${
                    hasArea
                        ? this.select("area", s.area, [
                              ["", i18n.t("devices.filter.area_all")],
                              ["\u0000", i18n.t("devices.filter.area_none")],
                              ...areas.map((a) => [a, a] as [string, string]),
                          ])
                        : nothing
                }
                ${
                    outside
                        ? this.select("origin", s.origin, [
                              ["", i18n.t("devices.filter.origin_all")],
                              ["z2m", i18n.t("devices.filter.origin_z2m")],
                              ["other", i18n.t("devices.filter.origin_other")],
                          ])
                        : nothing
                }
                ${this.select(
                    "sort",
                    this.sortable(s.sort, hasArea) ? s.sort : "diagnosis",
                    SORTS.filter((k) => this.sortable(k, hasArea)).map((k) => [
                        k,
                        i18n.t("devices.sort_by", { field: i18n.t(`devices.col.${k}`) }),
                    ]),
                )}
                <button
                    class="btn secondary"
                    title=${i18n.t(s.descending ? "devices.sort_desc" : "devices.sort_asc")}
                    @click=${() => {
                        s.descending = !s.descending;
                        this.requestUpdate();
                    }}
                >
                    ${i18n.t(s.descending ? "devices.sort_desc_short" : "devices.sort_asc_short")}
                </button>
                ${this.renderColumnChoice()}
            </div>
            ${pending.map(({ instance, state }) => loadingLine(this.ctx, state.error, { prefix: `${instance.name}: `, reason: "none" }))}
            <p class="count muted small" aria-live="polite">
                ${i18n.t("devices.count", { shown: i18n.number(shown.length), total: i18n.number(rows.length) })}
            </p>
            ${
                // Devices only the collector saw look broken without a word why (user question 2026-12-24).
                outside
                    ? html`<p class="outside-note muted small" data-outside-note>
                          ${outside === 1 ? i18n.t("devices.outside_note_one") : i18n.t("devices.outside_note", { count: i18n.number(outside) })}
                      </p>`
                    : nothing
            }
            ${
                hidden
                    ? html`<p class="outside-note muted small" data-hidden-note>
                          ${hidden === 1 ? i18n.t("devices.hidden_note_one") : i18n.t("devices.hidden_note", { count: i18n.number(hidden) })}
                          ${appLink(this.ctx, { view: "settings", section: "instances" }, i18n.t("devices.hidden_change"))}
                      </p>`
                    : nothing
            }
            <azd-card>
                ${
                    shown.length === 0 && rows.length > 0
                        ? html`<div class="empty muted">
                              ${i18n.t("devices.no_match")}
                              <button class="link" @click=${() => this.clearFilters()}>${i18n.t("devices.reset_filters")}</button>
                          </div>`
                        : shown.length === 0
                          ? html`<p class="empty muted">${pending.length ? i18n.t("state.loading") : i18n.t("devices.none")}</p>`
                          : dataTable("responsive", this.listColumns(many, hasArea, rating), shown, {
                                key: (row) => `${row.instance.id}/${row.ieee}`,
                            })
                }
            </azd-card>
        `;
    }

    /** Columns of the list; optional ones only when chosen or when there are values. */
    private listColumns(many: boolean, hasArea: boolean, rating: boolean): Array<Column<Row> | false> {
        const { i18n } = this.ctx;
        const col = (key: string, cell: (row: Row) => unknown, cls?: string): Column<Row> => ({
            label: i18n.t(`devices.col.${key}`),
            cell,
            cls,
            named: true,
        });
        return [
            {
                label: i18n.t("devices.col.name"),
                cls: "name-cell",
                cell: (row) => {
                    const sub = [row.vendor ?? row.manufacturer, row.model ?? row.model_id].filter(Boolean).join(" · ");
                    return html`${deviceLink(this.ctx, row.instance.id, row.ieee, deviceName(i18n, row.name, row.ieee))}
                        <span class="sub">${sub || row.ieee}</span>`;
                },
            },
            many && col("instance", (row) => row.instance.name),
            hasArea && col("area", (row) => row.area ?? missing(i18n)),
            col("type", (row) =>
                row.in_inventory
                    ? typeText(i18n, row.type)
                    : html`<span class="outside" title=${i18n.t("devices.outside_title")}>${i18n.t("devices.outside")}</span>
                          ${
                              row.address_since !== null && row.address_since !== undefined
                                  ? html`<span class="sub">${i18n.t("devices.outside_since", { time: i18n.ago(row.address_since) })}</span>`
                                  : nothing
                          }`,
            ),
            col(
                "availability",
                (row) =>
                    html`<span class="badge">${dot(availabilityTone(row.availability))}${availabilityText(i18n, row.availability)}</span>`,
            ),
            col("diagnosis", (row) =>
                row.category
                    ? categoryChip(this.ctx, row.category)
                    : rating
                      ? html`<span class="muted small" aria-busy="true">${i18n.t("state.loading")}</span>`
                      : missing(i18n),
            ),
            this.columns.has("linkquality") &&
                col(
                    "linkquality",
                    (row) =>
                        row.linkquality === null
                            ? missing(i18n)
                            : html`${i18n.withUnit(row.linkquality, "unit.lqi")}${rssiText(
                                  this.ctx,
                                  safeRssi(this.ctx, row.instance.id, row.ieee),
                              )}`,
                    "num",
                ),
            this.columns.has("last_seen") &&
                col("last_seen", (row) => lastSeen(i18n, row.last_seen, row.last_seen_source)),
        ];
    }

    /** Sorting only by what the list shows: a hidden column is no sort key. */
    private sortable(key: SortKey, hasArea: boolean): boolean {
        if (key === "area") return hasArea;
        if (key === "linkquality" || key === "last_seen") return this.columns.has(key);
        return true;
    }

    private renderColumnChoice(): TemplateResult {
        const { i18n } = this.ctx;
        return html`<details class="columns">
            <summary>${i18n.t("devices.columns")}</summary>
            <fieldset>
                <legend class="visually-hidden">${i18n.t("devices.columns_legend")}</legend>
                ${OPTIONAL_COLUMNS.map(
                    (c) => html`<label
                        ><input type="checkbox" .checked=${this.columns.has(c)} @change=${(e: Event) => this.chooseColumn(c, inputChecked(e))} />${i18n.t(`devices.col.${c}`)}</label
                    >`,
                )}
            </fieldset>
        </details>`;
    }

    private chooseColumn(column: OptionalColumn, on: boolean): void {
        const next = new Set(this.columns);
        if (on) next.add(column);
        else next.delete(column);
        this.columns = next;
        // The sorted column went away: back to the default order, not a stale choice.
        if (!on && listState.sort === column) Object.assign(listState, { sort: "diagnosis", descending: false });
        try {
            this.ctx.platform.storage?.setItem(COLUMNS_KEY, JSON.stringify([...next]));
        } catch {
            // Only a convenience.
        }
    }

    private select(name: keyof ListState, value: string, items: Array<[string, string]>): TemplateResult {
        const { i18n } = this.ctx;
        return html`<select
            class="plain"
            aria-label=${i18n.t(`devices.filter.${name}`)}
            @change=${(e: Event) => {
                (listState as unknown as Record<string, string>)[name] = inputValue(e);
                this.requestUpdate();
            }}
        >
            ${options(items, value)}
        </select>`;
    }

    private clearSearch(): void {
        listState.search = "";
        this.requestUpdate();
        void this.updateComplete.then(() => {
            const input = this.renderRoot.querySelector("input.search") as HTMLInputElement | null;
            if (input) {
                input.value = "";
                input.focus();
            }
        });
    }

    private clearFilters(): void {
        Object.assign(listState, { availability: "", type: "", area: "", origin: "", diagnosis: "" });
        this.clearSearch();
    }

    private filterAndSort(rows: Row[], rated: boolean, sortable: (key: SortKey) => boolean): Row[] {
        const s = listState;
        const needle = s.search.trim().toLowerCase();
        const filtered = rows.filter((r) => {
            if (needle) {
                const hay = [r.name, r.model, r.model_id, r.vendor, r.manufacturer, r.ieee, r.description]
                    .filter(Boolean)
                    .join(" ")
                    .toLowerCase();
                if (!hay.includes(needle)) return false;
            }
            if (s.availability) {
                const a = r.availability ?? "unknown";
                if (a !== s.availability) return false;
            }
            if (s.type && r.type !== s.type) return false;
            if (s.origin === "z2m" && !r.in_inventory) return false;
            if (s.origin === "other" && r.in_inventory) return false;
            // Without ratings (still loading or failed) the diagnosis filter hides nothing.
            if (rated && s.diagnosis && r.category !== s.diagnosis) return false;
            if (s.area === "\u0000" && r.area) return false;
            if (s.area && s.area !== "\u0000" && r.area !== s.area) return false;
            return true;
        });
        const lang = this.ctx.i18n.language;
        const text = (v: string | null) => v ?? "";
        const num = (v: number | null) => (v === null ? Number.NEGATIVE_INFINITY : v);
        const availabilityRank = (v: string | null) => (v === "offline" ? 0 : v === null ? 1 : 2);
        const by: Record<SortKey, (a: Row, b: Row) => number> = {
            name: (a, b) => text(a.name).localeCompare(text(b.name), lang),
            area: (a, b) => text(a.area).localeCompare(text(b.area), lang),
            availability: (a, b) => availabilityRank(a.availability) - availabilityRank(b.availability),
            // Most urgent first (order of CATEGORIES); unrated rows last.
            diagnosis: (a, b) => categoryRank(a.category) - categoryRank(b.category),
            type: (a, b) => text(a.type).localeCompare(text(b.type)),
            last_seen: (a, b) => num(a.last_seen) - num(b.last_seen),
            linkquality: (a, b) => num(a.linkquality) - num(b.linkquality),
        };
        const compare = sortable(s.sort) ? by[s.sort] : by.diagnosis;
        const sign = s.descending ? -1 : 1;
        return filtered.sort((a, b) => sign * compare(a, b) || text(a.name).localeCompare(text(b.name), lang));
    }

    // -- groups -------------------------------------------------------------------------

    private renderGroups(instances: InstanceStatus[]): TemplateResult {
        const { i18n, store } = this.ctx;
        return html`${instances.map((instance) => {
            const state = this.watch(store.query<GroupEntry[]>("group/list", { instance_id: instance.id }));
            if (!state.data) return loadingLine(this.ctx, state.error);
            return html`${instances.length > 1 ? html`<h3>${instance.name}</h3>` : nothing}
                ${
                    state.data.length === 0
                        ? html`<p class="muted empty">${i18n.t("groups.none")}</p>`
                        : html`<div class="groups">
                              ${state.data.map(
                                  (
                                      group,
                                  ) => html`<azd-card .heading=${group.name ?? i18n.t("groups.unnamed", { id: group.id })}>
                                      <p class="muted small">
                                          ${i18n.t("groups.meta", { id: group.id, members: i18n.number(group.members.length) })}
                                      </p>
                                      <ul class="plain">
                                          ${group.members.map(
                                              (m) => html`<li>
                                                  ${
                                                      m.name
                                                          ? deviceLink(this.ctx, instance.id, m.ieee, m.name)
                                                          : html`<span>${m.ieee}</span>
                                                                <span class="badge">${dot("warn")}${i18n.t("bindings.orphaned")}</span>`
                                                  }
                                                  ${this.endpoint(m.endpoint)}
                                              </li>`,
                                          )}
                                      </ul>
                                      ${
                                          group.scenes.length
                                              ? html`<p class="small">
                                                    <span class="muted">${i18n.t("scenes.title")}:</span>
                                                    ${group.scenes.map((sc) => sc.name || i18n.t("scenes.unnamed", { id: sc.id })).join(", ")}
                                                </p>`
                                              : nothing
                                      }
                                  </azd-card>`,
                              )}
                          </div>`
                }`;
        })}`;
    }

    // -- bindings -----------------------------------------------------------------------

    private endpoint(endpoint: number | null): unknown {
        return endpoint === null
            ? nothing
            : html`<span class="muted small">${this.ctx.i18n.t("bindings.endpoint", { endpoint })}</span>`;
    }

    private targetText(instanceId: string, target: BindingTarget): TemplateResult {
        const { i18n } = this.ctx;
        if (target.type === "group") {
            return html`${i18n.t("bindings.group", { name: target.name ?? String(target.id) })}
                ${target.name === null ? html`<span class="badge">${dot("warn")}${i18n.t("bindings.orphaned")}</span>` : nothing}`;
        }
        if (target.is_coordinator) return html`${i18n.t("bindings.to_z2m")}`;
        const label = target.name ?? target.ieee ?? i18n.t("value.missing");
        return html`${target.name && target.ieee ? deviceLink(this.ctx, instanceId, target.ieee, label) : label}
            ${this.endpoint(target.endpoint)}
            ${target.name === null ? html`<span class="badge">${dot("warn")}${i18n.t("bindings.orphaned")}</span>` : nothing}`;
    }

    private renderBindings(instances: InstanceStatus[]): TemplateResult {
        const { i18n, store } = this.ctx;
        return html`${instances.map((instance) => {
            const state = this.watch(store.query<BindingEntry[]>("binding/list", { instance_id: instance.id }));
            if (!state.data) return loadingLine(this.ctx, state.error);
            const list = state.data;
            return html`${instances.length > 1 ? html`<h3>${instance.name}</h3>` : nothing}
                <p class="muted small">${i18n.t("bindings.explain")}</p>
                <azd-card>
                    ${
                        list.length === 0
                            ? html`<p class="muted empty">${i18n.t("bindings.none")}</p>`
                            : dataTable<BindingEntry>(
                                  "responsive",
                                  [
                                      {
                                          label: i18n.t("bindings.col.source"),
                                          cell: (
                                              b,
                                          ) => html`${deviceLink(this.ctx, instance.id, b.source.ieee, deviceName(i18n, b.source.name, b.source.ieee))}
                                      ${this.endpoint(b.source.endpoint)}`,
                                      },
                                      {
                                          label: i18n.t("bindings.col.cluster"),
                                          named: true,
                                          cell: (b) => html`<code>${b.cluster}</code>`,
                                      },
                                      {
                                          label: i18n.t("bindings.col.target"),
                                          named: true,
                                          cell: (b) => this.targetText(instance.id, b.target),
                                      },
                                  ],
                                  list,
                              )
                    }
                </azd-card>`;
        })}`;
    }
}
