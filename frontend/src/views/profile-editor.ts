// Diagnostic profiles: the global editor (global values,
// instance values, standard and own profiles) and the settings of one device. Every
// value comes from diagnostics/config and diagnostics/effective of the core with its
// source; an empty field inherits and shows "erbt X (Quelle)". Only own values are sent,
// nothing inherited is frozen. The core validates everything.

import { css, html, nothing, type PropertyValues, type TemplateResult } from "lit";
import type {
    DeviceProfile,
    DiagnosticsConfig,
    Effective,
    EffectiveResult,
    EffectiveValue,
    FieldInfo,
    ProfileInfo,
    Settings,
    Suggestion,
    SuggestionsResult,
} from "../api/diagnosis-types.ts";
import { onPlainClick } from "../components/links.ts";
import { SafeElement } from "../components/safe-element.ts";
import { inputChecked, inputValue, options } from "../components/ui.ts";
import type { AppContext } from "../context.ts";
import type { Source, SourceState } from "../data/source.ts";
import { mdiDelete, mdiPlus } from "../icons.ts";
import { type Route, routePath } from "../router.ts";
import { shared } from "../styles.ts";
import { type ActionStatus, ask, askForm, callErrorText, loadingLine, renderStatus, tellFailure } from "./actions.ts";
import { deviceName } from "./device-format.ts";
import { openDiagnosisPanel } from "./diagnosis.ts";
import { assignReason, profileName } from "./diagnosis-format.ts";

export type Level =
    { kind: "global" } | { kind: "instance" } | { kind: "profile"; id: string } | { kind: "device"; ieee: string };

/** Order of the field groups (REQUIREMENTS Z. 164); unknown groups follow. */
const GROUP_ORDER = [
    "response_time",
    "loss",
    "retries",
    "signal",
    "hops",
    "report_interval",
    "rejoins",
    "routing",
    "availability",
    "samples",
    "checks",
];
const EXCLUSIONS = "exclusions";
/** Occasional-delay limits that follow the response limit when set nowhere (core: WATCH_COUPLING). */
const WATCH_COUPLING: Record<string, string> = { watch_ms: "response_ms", watch_p95_ms: "response_p95_ms" };
const UNIT_KEYS: Record<string, string> = {
    ms: "unit.ms",
    "%": "unit.percent",
    dBm: "unit.dbm",
    lqi: "unit.lqi",
    hops: "unit.hops",
    min: "unit.minutes",
    count: "diag.unit.count",
    "count/h": "diag.unit.per_hour",
};

/** Value with unit as the core gives it; null = "nicht gesetzt". */
export function valueText(ctx: AppContext, field: FieldInfo | undefined, value: unknown): string {
    const { i18n } = ctx;
    if (value === null || value === undefined) return i18n.t("diag.value.unset");
    if (typeof value === "boolean") return i18n.t(value ? "diag.value.on" : "diag.value.off");
    if (Array.isArray(value))
        return value.length ? value.map((w) => warningLabel(ctx, String(w))).join(", ") : i18n.t("diag.value.none");
    if (typeof value === "number") {
        const unit = field?.unit ? UNIT_KEYS[field.unit] : undefined;
        return unit ? i18n.withUnit(value, unit) : i18n.number(value);
    }
    return String(value);
}

export function sourceLabel(ctx: AppContext, source: string | undefined): string {
    if (!source) return "";
    return ctx.i18n.textOr(`diag.source.${source}`, source);
}

function warningLabel(ctx: AppContext, key: string): string {
    return ctx.i18n.textOr(`diag.warning.${key}`, key);
}

function canWrite(ctx: AppContext): boolean {
    return ctx.platform.canWrite;
}

interface Draft {
    values: Record<string, string>;
    /** Own list of excluded warnings (null: none stored). */
    exclOwn: string[] | null;
    exclInherit: boolean;
    /** Device: "auto", "none" or a profile id. */
    profile: string;
    /** Profile: own name. */
    name: string;
}

/**
 * Settings of one level (global, instance, profile, device). Field groups are folding
 * sections; they stay open while editing and saving and start closed when the
 * surrounding area is opened again.
 */
export class AzdDiagSettings extends SafeElement {
    static override properties = {
        ...SafeElement.properties,
        instanceId: { type: String },
        level: { attribute: false },
        status: { state: true },
    };
    instanceId = "";
    level: Level = { kind: "global" };
    status: ActionStatus | null = null;
    /** Open field groups; a new element (area opened again) starts with all closed. */
    readonly open = new Set<string>();
    private draft: Draft | null = null;
    private draftOf = "";
    private dirty = false;

    static override styles = [
        shared,
        css`
            details.group {
                border: 1px solid var(--divider-color, #e0e0e0);
                border-radius: 10px;
                margin: 8px 0;
                padding: 0 12px;
            }
            details.group > summary {
                cursor: pointer;
                min-height: 44px;
                display: flex;
                align-items: center;
                font-weight: 500;
            }
            details.group > summary::before {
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
            details.group[open] > summary::before {
                transform: rotate(45deg);
            }
            .field {
                display: grid;
                grid-template-columns: minmax(0, 1fr) minmax(0, 180px);
                gap: 4px 12px;
                align-items: center;
                padding: 6px 0 10px;
            }
            .field + .field {
                border-top: 1px solid var(--divider-color, #e0e0e0);
            }
            .field .hint {
                grid-column: 1 / -1;
                margin: 0;
            }
            .field input,
            .field select {
                width: 100%;
                min-height: 40px;
                box-sizing: border-box;
                padding: 0 8px;
                border-radius: 8px;
                border: 1px solid var(--divider-color, #e0e0e0);
                background: var(--card-background-color, #fff);
                color: inherit;
                font: inherit;
            }
            .checks {
                display: grid;
                grid-template-columns: repeat(auto-fill, minmax(min(100%, 200px), 1fr));
                gap: 4px 12px;
                padding-bottom: 10px;
            }
            label.check {
                min-height: 36px;
            }
            .head-fields {
                display: grid;
                gap: 8px;
                margin-bottom: 8px;
            }
            .actions {
                display: flex;
                flex-wrap: wrap;
                gap: 8px;
                margin-top: 12px;
            }
            .suggest p {
                margin: 6px 0;
            }
            @media (max-width: 480px) {
                .field {
                    grid-template-columns: minmax(0, 1fr);
                }
            }
        `,
    ];

    private config(): Source<DiagnosticsConfig> {
        return this.ctx.store.query<DiagnosticsConfig>("diagnostics/config", { instance_id: this.instanceId });
    }

    private device(): Source<EffectiveResult> | null {
        if (this.level.kind !== "device") return null;
        return this.ctx.store.query<EffectiveResult>("diagnostics/effective", {
            instance_id: this.instanceId,
            ieee: this.level.ieee,
        });
    }

    private levelKey(): string {
        const l = this.level;
        return `${this.instanceId}|${l.kind}|${l.kind === "profile" ? l.id : l.kind === "device" ? l.ieee : ""}`;
    }

    protected override willUpdate(changed: PropertyValues): void {
        if ((changed.has("level") || changed.has("instanceId")) && this.draftOf.split("#")[0] !== this.levelKey()) {
            // Another level: like closing the area, every group starts closed again.
            this.open.clear();
            this.draft = null;
            this.dirty = false;
            this.status = null;
        }
    }

    /** Saved own values of this level, its effective values and its profile entry. */
    private saved(
        config: DiagnosticsConfig,
        device: DeviceProfile | undefined,
    ): { settings: Settings; effective: Effective; profile?: ProfileInfo } | null {
        const l = this.level;
        if (l.kind === "global") return config.global;
        if (l.kind === "instance") return config.instance;
        if (l.kind === "profile") {
            const profile = config.profiles.find((p) => p.id === l.id);
            return profile ? { settings: profile.settings, effective: profile.effective, profile } : null;
        }
        return device ? { settings: device.settings, effective: device.effective } : null;
    }

    private savedProfile(config: DiagnosticsConfig, device: DeviceProfile | undefined): string {
        if (this.level.kind !== "device") return "";
        const stored = config.devices[this.level.ieee]?.profile;
        if (stored) return stored;
        return device?.profile.mode === "none"
            ? "none"
            : device?.profile.mode === "manual"
              ? (device.profile.id ?? "auto")
              : "auto";
    }

    private initDraft(config: DiagnosticsConfig, device: DeviceProfile | undefined): void {
        const saved = this.saved(config, device);
        if (!saved) return;
        const key = `${this.levelKey()}#${JSON.stringify(saved.settings)}#${this.savedProfile(config, device)}`;
        // Live updates never overwrite what the user is typing.
        if (this.draft && (this.dirty || key === this.draftOf)) return;
        const values: Record<string, string> = {};
        for (const [field, value] of Object.entries(saved.settings)) {
            if (field === "excluded_warnings" || field === "excluded_warnings_inherit") continue;
            if (value === null || value === undefined) continue;
            values[field] = typeof value === "boolean" ? (value ? "on" : "off") : String(value);
        }
        const own = saved.settings.excluded_warnings;
        this.draft = {
            values,
            exclOwn: Array.isArray(own) ? own.map(String) : null,
            exclInherit: !Array.isArray(own) || saved.settings.excluded_warnings_inherit === true,
            profile: this.savedProfile(config, device),
            name: saved.profile?.name ?? "",
        };
        this.draftOf = key;
        this.dirty = false;
    }

    /** Effective values of the parent level: what an empty field inherits. */
    private parentEffective(
        config: DiagnosticsConfig,
        device: DeviceProfile | undefined,
    ): (field: string) => EffectiveValue | undefined {
        const l = this.level;
        if (l.kind === "global") return () => undefined;
        if (l.kind === "instance") return (f) => config.global.effective[f];
        if (l.kind === "profile") {
            const profile = config.profiles.find((p) => p.id === l.id);
            const plain = (f: string): EffectiveValue | undefined =>
                profile && f in profile.standard_settings
                    ? { value: profile.standard_settings[f], source: "standard_profile" }
                    : config.instance.effective[f];
            // Same coupling as the core: a watch limit set nowhere follows the response limit.
            return (f) => {
                const response = WATCH_COUPLING[f];
                const own = plain(f);
                if (!response || (own && own.source !== "default" && !own.coupled_to)) return own;
                const limit = plain(response);
                return limit && limit.source !== "default" ? { ...limit, coupled_to: response } : own;
            };
        }
        const choice = this.draft?.profile ?? "auto";
        const id = choice === "auto" ? (device?.profile.automatic.profile ?? null) : choice === "none" ? null : choice;
        const profile = id ? config.profiles.find((p) => p.id === id) : undefined;
        return (f) => (profile ? profile.effective[f] : config.instance.effective[f]);
    }

    protected renderSafe(): TemplateResult {
        const { i18n } = this.ctx;
        const configState = this.watch(this.config());
        const deviceSource = this.device();
        const deviceState = deviceSource ? this.watch(deviceSource) : null;
        const config = configState.data;
        const device = deviceState?.data?.devices[0];
        if (!config) return this.waiting(configState);
        if (deviceState && !deviceState.data) return this.waiting(deviceState);
        const saved = this.saved(config, device);
        if (!saved) return html`<p class="muted">${i18n.t("diag.settings.not_found")}</p>`;
        this.initDraft(config, device);
        const draft = this.draft as Draft;
        const parent = this.parentEffective(config, device);
        const groups = new Map<string, string[]>();
        for (const [key, field] of Object.entries(config.fields)) {
            const list = groups.get(field.group) ?? [];
            list.push(key);
            groups.set(field.group, list);
        }
        const order = [...groups.keys()].sort(
            (a, b) => (GROUP_ORDER.indexOf(a) + 1 || 99) - (GROUP_ORDER.indexOf(b) + 1 || 99),
        );
        const writable = canWrite(this.ctx);
        return html`
            ${this.renderHeadFields(config, device, draft, writable)}
            ${order.map((group) =>
                this.section(
                    group,
                    i18n.textOr(`diag.fgroup.${group}`, group),
                    () =>
                        html`${(groups.get(group) ?? []).map((key) => this.renderField(key, config.fields[key] as FieldInfo, saved, parent, draft, writable))}`,
                ),
            )}
            ${this.section(EXCLUSIONS, i18n.t("diag.fgroup.exclusions"), () => this.renderExclusions(config, saved, parent, draft, writable))}
            ${this.level.kind === "device" || this.level.kind === "profile" ? this.section("suggest", i18n.t("diag.suggest.title"), () => this.renderSuggestion(writable)) : nothing}
            ${renderStatus(this.status)}
            ${writable ? this.renderActions(saved) : html`<p class="muted small">${i18n.t("diag.settings.read_only")}</p>`}
        `;
    }

    private waiting(state: SourceState<unknown>): TemplateResult {
        return loadingLine(this.ctx, state.error, { failed: "diag.load_failed", reason: "call" });
    }

    /**
     * A folding group; its open state survives editing and saving. The body is
     * built only while open: the suggestions ask the core for 7+ days of history.
     */
    private section(key: string, title: string, body: () => TemplateResult): TemplateResult {
        const open = this.open.has(key);
        return html`<details
            class="group"
            data-group=${key}
            ?open=${open}
            @toggle=${(e: Event) => {
                // Late toggle events of an area that is already gone change nothing.
                if (!this.isConnected) return;
                const el = e.target as HTMLDetailsElement;
                if (el.open) this.open.add(key);
                else this.open.delete(key);
                if (el.open !== open) this.requestUpdate();
            }}
        >
            <summary>${title}</summary>
            ${open ? body() : nothing}
        </details>`;
    }

    private renderHeadFields(
        config: DiagnosticsConfig,
        device: DeviceProfile | undefined,
        draft: Draft,
        writable: boolean,
    ): TemplateResult | typeof nothing {
        const { i18n } = this.ctx;
        const l = this.level;
        if (l.kind === "profile") {
            const profile = config.profiles.find((p) => p.id === l.id);
            return html`<div class="head-fields">
                <label class="field"
                    >${i18n.t(profile?.builtin ? "diag.profile.name_builtin" : "diag.profile.name")}
                    <input
                        type="text"
                        maxlength="100"
                        .value=${draft.name}
                        ?disabled=${!writable}
                        placeholder=${profile?.builtin ? profileName(i18n, profile.id) : ""}
                        @input=${(e: Event) => this.edit(() => (draft.name = inputValue(e)))}
                /></label>
            </div>`;
        }
        if (l.kind !== "device" || !device) return nothing;
        const auto = device.profile.automatic;
        const autoName = profileName(i18n, auto.profile, config.profiles);
        return html`<div class="head-fields">
            <label class="field"
                >${i18n.t("diag.settings.profile")}
                <select
                    ?disabled=${!writable}
                    @change=${(e: Event) => this.edit(() => (draft.profile = inputValue(e)))}
                >
                    <option value="auto" ?selected=${draft.profile === "auto"}>
                        ${i18n.t("diag.settings.profile_auto", { profile: autoName })}
                    </option>
                    ${config.profiles.map(
                        (p) =>
                            html`<option value=${p.id} ?selected=${draft.profile === p.id}>${profileName(i18n, p.id, config.profiles)}</option>`,
                    )}
                    <option value="none" ?selected=${draft.profile === "none"}>${i18n.t("diag.settings.profile_none")}</option>
                </select>
            </label>
            <p class="muted small" data-assign>
                ${i18n.t("diag.settings.assign_reason", { profile: autoName, reason: assignReason(i18n, auto.reason) })}
            </p>
        </div>`;
    }

    private edit(change: () => void): void {
        change();
        this.dirty = true;
        this.status = null;
        this.requestUpdate();
    }

    private renderField(
        key: string,
        field: FieldInfo,
        saved: { settings: Settings; effective: Effective },
        parent: (field: string) => EffectiveValue | undefined,
        draft: Draft,
        writable: boolean,
    ): TemplateResult {
        const { i18n } = this.ctx;
        const id = `f-${key}`;
        const own = draft.values[key] ?? "";
        const unchanged =
            own ===
                (saved.settings[key] === undefined || saved.settings[key] === null
                    ? ""
                    : this.asText(saved.settings[key])) && !this.profileChanged();
        // Empty: the core's effective value while nothing changed (exact, coupling included),
        // otherwise what the parent level gives.
        const inherited: EffectiveValue | undefined =
            own === "" && unchanged
                ? saved.effective[key]
                : (parent(key) ??
                  (this.level.kind === "global" ? { value: field.default, source: "default" } : undefined));
        const label = i18n.textOr(`diag.field.${key}`, key);
        const unit = field.unit ? (UNIT_KEYS[field.unit] ? i18n.t(UNIT_KEYS[field.unit] as string) : field.unit) : "";
        const hint = this.fieldHint(key, field, own, inherited, parent);
        const control = this.fieldControl(key, field, own, inherited, writable);
        return html`<div class="field" data-field=${key}>
            <label for=${id}>${label}${unit ? html` <span class="muted small">(${unit})</span>` : nothing}</label>
            ${control}
            <p class="hint muted small" id="${id}-hint" data-hint>${hint}${i18n.has(`diag.field_help.${key}`) ? html` ${i18n.t(`diag.field_help.${key}`)}` : nothing}</p>
        </div>`;
    }

    /** Where an empty field takes its value from, or what an own value overrides. */
    private fieldHint(
        key: string,
        field: FieldInfo,
        own: string,
        inherited: EffectiveValue | undefined,
        parent: (field: string) => EffectiveValue | undefined,
    ): string {
        const { i18n } = this.ctx;
        if (own !== "") {
            const p = parent(key);
            return i18n.t("diag.own_value", {
                parent: p
                    ? `${valueText(this.ctx, field, p.value)} (${sourceLabel(this.ctx, p.source)})`
                    : i18n.t("diag.value.unset"),
            });
        }
        let hint = inherited
            ? i18n.t("diag.inherits", {
                  value: valueText(this.ctx, field, inherited.value),
                  source: sourceLabel(this.ctx, inherited.source),
              })
            : i18n.t("diag.inherits_unknown");
        if (inherited?.coupled_to)
            hint += ` ${i18n.t("diag.coupled", { field: i18n.textOr(`diag.field.${inherited.coupled_to}`, inherited.coupled_to) })}`;
        return hint;
    }

    private fieldControl(
        key: string,
        field: FieldInfo,
        own: string,
        inherited: EffectiveValue | undefined,
        writable: boolean,
    ): TemplateResult {
        const { i18n } = this.ctx;
        const id = `f-${key}`;
        if (field.kind === "boolean")
            return html`<select id=${id} ?disabled=${!writable} @change=${(e: Event) => this.setValue(key, inputValue(e))}>
                ${options(
                    [
                        ["", i18n.t("diag.inherit_option")],
                        ["on", i18n.t("diag.value.on")],
                        ["off", i18n.t("diag.value.off")],
                    ],
                    own,
                )}
            </select>`;
        return html`<input
                id=${id}
                type="number"
                inputmode="decimal"
                .value=${own}
                min=${field.min ?? ""}
                max=${field.max ?? ""}
                step=${field.kind === "integer" ? "1" : "any"}
                ?disabled=${!writable}
                placeholder=${inherited && inherited.value !== null ? String(inherited.value) : ""}
                aria-describedby="${id}-hint"
                @input=${(e: Event) => {
                    const input = e.target as HTMLInputElement;
                    // A half-typed number ("-") reads as ""; keep the draft until it parses.
                    if (input.validity.badInput) return;
                    this.setValue(key, input.value);
                }}
            />`;
    }

    private asText(value: unknown): string {
        return typeof value === "boolean" ? (value ? "on" : "off") : String(value);
    }

    private profileChanged(): boolean {
        if (this.level.kind !== "device" || !this.draft) return false;
        return !this.draftOf.endsWith(`#${this.draft.profile}`);
    }

    private setValue(key: string, value: string): void {
        this.edit(() => {
            const draft = this.draft as Draft;
            if (value.trim() === "") delete draft.values[key];
            else draft.values[key] = value.trim();
        });
    }

    /**
     * Warning exclusions with inheritance: changing the list while
     * it inherits switches inheritance off; switching it on again brings the inherited
     * list back and keeps the own one for later; an empty own list is not inheritance.
     */
    private renderExclusions(
        config: DiagnosticsConfig,
        saved: { settings: Settings; effective: Effective },
        parent: (field: string) => EffectiveValue | undefined,
        draft: Draft,
        writable: boolean,
    ): TemplateResult {
        const { i18n } = this.ctx;
        const exact = saved.effective.excluded_warnings;
        const fromParent =
            exact?.inherited && !this.profileChanged()
                ? exact
                : (parent("excluded_warnings") ?? { value: [], source: "default" });
        const inheritedList = Array.isArray(fromParent.value) ? fromParent.value.map(String) : [];
        const shown = draft.exclInherit ? inheritedList : (draft.exclOwn ?? []);
        const toggle = (warning: string, on: boolean) =>
            this.edit(() => {
                const base = draft.exclInherit ? [...inheritedList] : [...(draft.exclOwn ?? [])];
                const next = on ? [...new Set([...base, warning])] : base.filter((w) => w !== warning);
                draft.exclOwn = next;
                draft.exclInherit = false;
            });
        const canInherit = this.level.kind !== "global";
        return html`<div data-exclusions>
            ${
                canInherit
                    ? html`<label class="check">
                          <input
                              type="checkbox"
                              data-inherit
                              .checked=${draft.exclInherit}
                              ?disabled=${!writable}
                              @change=${(e: Event) =>
                                  this.edit(() => {
                                      draft.exclInherit = inputChecked(e);
                                      if (!draft.exclInherit && draft.exclOwn === null)
                                          draft.exclOwn = [...inheritedList];
                                  })}
                          />
                          ${i18n.t("diag.exclusions.inherit")}
                      </label>`
                    : nothing
            }
            <p class="muted small" data-exclusion-source>
                ${
                    draft.exclInherit && canInherit
                        ? i18n.t("diag.exclusions.inherited", {
                              list: valueText(this.ctx, undefined, inheritedList),
                              source: sourceLabel(this.ctx, fromParent.source),
                          })
                        : i18n.t("diag.exclusions.own")
                }
            </p>
            <div class="checks">
                ${config.warnings.map(
                    (w) => html`<label class="check">
                        <input
                            type="checkbox"
                            data-warning=${w}
                            .checked=${shown.includes(w)}
                            ?disabled=${!writable}
                            @change=${(e: Event) => toggle(w, inputChecked(e))}
                        />
                        ${warningLabel(this.ctx, w)}
                    </label>`,
                )}
            </div>
            <p class="muted small">${i18n.t("diag.exclusions.note")}</p>
        </div>`;
    }

    private suggestions(): Source<SuggestionsResult> {
        const params: Record<string, unknown> = { instance_id: this.instanceId };
        if (this.level.kind === "device") params.ieee = this.level.ieee;
        return this.ctx.store.query<SuggestionsResult>("diagnostics/suggestions", params);
    }

    /** Proposal from the history; changes nothing until it is taken over. */
    private renderSuggestion(writable: boolean): TemplateResult {
        const { i18n } = this.ctx;
        const state = this.watch(this.suggestions());
        if (!state.data) return this.waiting(state);
        const l = this.level;
        const item: Suggestion | undefined =
            l.kind === "device"
                ? state.data.devices.find((d) => d.ieee === l.ieee)
                : l.kind === "profile"
                  ? state.data.profiles?.find((p) => p.profile_id === l.id)
                  : undefined;
        if (!item) return html`<p class="muted small">${i18n.t("diag.suggest.state.none")}</p>`;
        const b = item.basis;
        const ms = (v: unknown) => (typeof v === "number" ? i18n.withUnit(v, "unit.ms") : i18n.t("diag.not_measured"));
        const basis =
            typeof b.n === "number"
                ? i18n.t("diag.suggest.basis", {
                      n: i18n.number(b.n),
                      from: i18n.dateTime(state.data.start),
                      to: i18n.dateTime(state.data.end),
                      p50: ms(b.p50 ?? b.max_p50),
                      p95: ms(b.p95 ?? b.max_p95),
                  })
                : "";
        const stateText = i18n.textOr(`diag.suggest.state.${item.state}`, item.state);
        return html`<div class="suggest" data-suggestion=${item.state}>
            <p>${stateText}</p>
            ${
                item.suggested
                    ? html`<p>
                          ${i18n.t("diag.suggest.values", {
                              p50: ms(item.suggested.response_ms),
                              p95: ms(item.suggested.response_p95_ms),
                          })}
                      </p>`
                    : nothing
            }
            ${basis ? html`<p class="muted small">${basis}</p>` : nothing}
            ${
                item.suggested && writable
                    ? html`<button class="btn secondary" ?disabled=${this.busy} @click=${() => this.applySuggestion()}>
                          ${i18n.t("diag.suggest.apply")}
                      </button>`
                    : nothing
            }
        </div>`;
    }

    private renderActions(saved: { settings: Settings; profile?: ProfileInfo }): TemplateResult {
        const { i18n } = this.ctx;
        const l = this.level;
        const own = l.kind === "profile" && saved.profile?.kind === "own";
        return html`<div class="actions">
            <button class="btn" ?disabled=${this.busy} aria-busy=${this.busy ? "true" : "false"} @click=${(e: MouseEvent) => e.detail <= 1 && void this.save()}>
                ${i18n.t("diag.settings.save")}
            </button>
            <button class="btn secondary" ?disabled=${this.busy} @click=${() => void this.reset()}>${i18n.t("diag.settings.reset")}</button>
            ${
                own
                    ? html`<button class="btn danger" ?disabled=${this.busy} @click=${() => void this.removeProfile()}>
                          <azd-icon .path=${mdiDelete}></azd-icon>${i18n.t("diag.profile.delete")}
                      </button>`
                    : nothing
            }
        </div>`;
    }

    /** Only own values; empty fields inherit and are not sent. */
    private ownSettings(): Settings {
        const draft = this.draft as Draft;
        const out: Settings = {};
        for (const [key, value] of Object.entries(draft.values)) {
            if (value === "on" || value === "off") out[key] = value === "on";
            else {
                const n = Number(value.replace(",", "."));
                out[key] = Number.isFinite(n) ? n : value;
            }
        }
        if (this.level.kind === "global") {
            if (draft.exclOwn !== null) out.excluded_warnings = draft.exclOwn;
        } else if (draft.exclInherit) {
            // Keep the own selection for switching inheritance off again.
            if (draft.exclOwn !== null) {
                out.excluded_warnings = draft.exclOwn;
                out.excluded_warnings_inherit = true;
            }
        } else {
            out.excluded_warnings = draft.exclOwn ?? [];
        }
        return out;
    }

    private async run(command: string, params: Record<string, unknown>, done: string): Promise<unknown> {
        const outcome = await this.whileBusy(async () => {
            this.status = { phase: "running", text: this.ctx.i18n.t("action.state.running") };
            try {
                const result = await this.ctx.platform.client.call(command, params);
                this.dirty = false;
                this.status = { phase: "confirmed", text: this.ctx.i18n.t(done) };
                // The push diagnostics_changed refreshes everything; read the own sources now
                // so the new state is there at once.
                void this.config().refresh();
                void this.device()?.refresh();
                return result ?? true;
            } catch (err) {
                this.status = { phase: "error", text: callErrorText(this.ctx, err) };
                return null;
            }
        });
        return outcome ?? null;
    }

    private async save(): Promise<void> {
        const l = this.level;
        const draft = this.draft;
        if (!draft) return;
        const settings = this.ownSettings();
        const base = { instance_id: this.instanceId };
        if (l.kind === "global") await this.run("diagnostics/global/update", { settings }, "diag.settings.saved");
        else if (l.kind === "instance")
            await this.run("diagnostics/instance/update", { ...base, settings }, "diag.settings.saved");
        else if (l.kind === "profile") {
            const own = this.config().state.data?.profiles.find((p) => p.id === l.id)?.kind === "own";
            if (own && !draft.name.trim()) {
                // Own profiles need a name; built-in ones fall back to theirs ("" removes it).
                this.status = { phase: "error", text: this.ctx.i18n.t("diag.profile.name_required") };
                return;
            }
            await this.run(
                "diagnostics/profile/save",
                { ...base, profile_id: l.id, name: draft.name.trim(), settings },
                "diag.settings.saved",
            );
        } else
            await this.run(
                "diagnostics/device/save",
                { ...base, ieee: l.ieee, profile: draft.profile, settings },
                "diag.settings.saved",
            );
    }

    private async reset(): Promise<void> {
        const { i18n } = this.ctx;
        const text = i18n.t("diag.settings.reset_text");
        if (
            !(await ask(this.ctx, {
                title: i18n.t("diag.settings.reset_title"),
                text,
                confirm: i18n.t("diag.settings.reset"),
            }))
        )
            return;
        const l = this.level;
        const base = { instance_id: this.instanceId };
        if (l.kind === "global")
            await this.run("diagnostics/global/update", { settings: {} }, "diag.settings.reset_done");
        else if (l.kind === "instance")
            await this.run("diagnostics/instance/update", { ...base, settings: {} }, "diag.settings.reset_done");
        else if (l.kind === "profile")
            await this.run("diagnostics/profile/reset", { ...base, profile_id: l.id }, "diag.settings.reset_done");
        else await this.run("diagnostics/device/reset", { ...base, ieee: l.ieee }, "diag.settings.reset_done");
    }

    private async removeProfile(): Promise<void> {
        const { i18n } = this.ctx;
        const l = this.level;
        if (l.kind !== "profile") return;
        const profile = this.config().state.data?.profiles.find((p) => p.id === l.id);
        const ok = await ask(this.ctx, {
            title: i18n.t("diag.profile.delete_title"),
            text: i18n.t("diag.profile.delete_text", {
                name: profileName(i18n, l.id, this.config().state.data?.profiles),
                count: i18n.number(profile?.devices.length ?? 0),
            }),
            confirm: i18n.t("diag.profile.delete"),
            danger: true,
        });
        if (!ok) return;
        const result = (await this.run(
            "diagnostics/profile/delete",
            { instance_id: this.instanceId, profile_id: l.id },
            "diag.profile.deleted",
        )) as { devices?: string[] } | null;
        if (result)
            this.dispatchEvent(
                new CustomEvent("profile-deleted", {
                    detail: result.devices?.length ?? 0,
                    bubbles: true,
                    composed: true,
                }),
            );
    }

    private async applySuggestion(): Promise<void> {
        const l = this.level;
        const params: Record<string, unknown> = { instance_id: this.instanceId };
        if (l.kind === "device") params.ieee = l.ieee;
        else if (l.kind === "profile") params.profile_id = l.id;
        else return;
        await this.run("diagnostics/suggestion/apply", params, "diag.suggest.applied");
        void this.suggestions().refresh();
    }
}

/** Selected level of the editor; kept for the session. */
const editor = { selected: "global", deleted: -1 };

/** Global editor: global values, instance values, profiles. */
export class AzdProfileEditor extends SafeElement {
    static override properties = { ...SafeElement.properties, chosenInstance: { state: true } };
    chosenInstance = "";
    private assignChoice = "";

    static override styles = [
        shared,
        css`
            .bar {
                display: flex;
                flex-wrap: wrap;
                gap: 8px 12px;
                align-items: flex-end;
                margin-bottom: 16px;
            }
            .bar label.field {
                flex: 1 1 260px;
                min-width: 0;
            }
            .meta p {
                margin: 4px 0;
            }
            ul.devs {
                margin: 4px 0 8px;
                padding-left: 18px;
            }
            .assign {
                display: flex;
                flex-wrap: wrap;
                gap: 8px;
                align-items: center;
                margin: 8px 0;
            }
            .assign select {
                flex: 1 1 220px;
                min-width: 0;
            }
        `,
    ];

    private instanceId(): string {
        const all = this.ctx.store.status.state.data?.instances ?? [];
        const id = this.ctx.instanceId ?? this.chosenInstance;
        return all.some((i) => i.id === id) ? id : (all[0]?.id ?? "");
    }

    private level(config: DiagnosticsConfig): Level {
        const s = editor.selected;
        if (s === "instance") return { kind: "instance" };
        if (s.startsWith("p:") && config.profiles.some((p) => `p:${p.id}` === s))
            return { kind: "profile", id: s.slice(2) };
        // Not reset here: a profile created a moment ago may not be in this config yet.
        return { kind: "global" };
    }

    protected renderSafe(): TemplateResult {
        const { i18n, store } = this.ctx;
        const status = store.status.state;
        const instances = status.data?.instances ?? [];
        const instanceId = this.instanceId();
        if (!status.data) return loadingLine(this.ctx, null);
        if (!instanceId) return html`<p class="muted">${i18n.t("devices.no_instances")}</p>`;
        const state = this.watch(store.query<DiagnosticsConfig>("diagnostics/config", { instance_id: instanceId }));
        const config = state.data;
        if (!config) return loadingLine(this.ctx, state.error, { failed: "diag.load_failed", reason: "call" });
        const level = this.level(config);
        const shown = level.kind === "profile" ? `p:${level.id}` : level.kind;
        const kindText = (p: ProfileInfo) => i18n.t(`diag.profile.kind.${p.kind}`);
        return html`
            <div class="bar">
                ${
                    instances.length > 1 && !this.ctx.instanceId
                        ? html`<label class="field"
                              >${i18n.t("header.instance")}
                              <select @change=${(e: Event) => (this.chosenInstance = inputValue(e))}>
                                  ${options(
                                      instances.map((i) => [i.id, i.name]),
                                      instanceId,
                                  )}
                              </select></label
                          >`
                        : nothing
                }
                <label class="field"
                    >${i18n.t("diag.editor.level")}
                    <select
                        data-level
                        @change=${(e: Event) => {
                            Object.assign(editor, { selected: inputValue(e), deleted: -1 });
                            this.requestUpdate();
                        }}
                    >
                        <option value="global" ?selected=${shown === "global"}>${i18n.t("diag.editor.global")}</option>
                        <option value="instance" ?selected=${shown === "instance"}>${i18n.t("diag.editor.instance")}</option>
                        ${config.profiles.map(
                            (p) => html`<option value="p:${p.id}" ?selected=${shown === `p:${p.id}`}>
                                ${profileName(i18n, p.id, config.profiles)} – ${kindText(p)} (${i18n.t("diag.editor.devices", { count: i18n.number(p.devices.length) })})
                            </option>`,
                        )}
                    </select></label
                >
                ${
                    this.ctx.platform.canWrite
                        ? html`<button class="btn secondary" @click=${() => void this.create(instanceId)}>
                              <azd-icon .path=${mdiPlus}></azd-icon>${i18n.t("diag.profile.create")}
                          </button>`
                        : nothing
                }
            </div>
            ${editor.deleted >= 0 ? html`<p class="banner info" role="status">${i18n.t("diag.profile.deleted_note", { count: i18n.number(editor.deleted) })}</p>` : nothing}
            <azd-card .heading=${this.levelTitle(level, config)}>
                <div class="meta">${this.renderMeta(level, config, instanceId)}</div>
                <azd-diag-settings
                    .ctx=${this.ctx}
                    .rev=${this.rev}
                    .instanceId=${instanceId}
                    .level=${level}
                    @profile-deleted=${(e: CustomEvent<number>) => {
                        editor.selected = "global";
                        editor.deleted = e.detail;
                        this.requestUpdate();
                    }}
                ></azd-diag-settings>
            </azd-card>
        `;
    }

    private levelTitle(level: Level, config: DiagnosticsConfig): string {
        const { i18n } = this.ctx;
        if (level.kind === "global") return i18n.t("diag.editor.global");
        if (level.kind === "instance") return i18n.t("diag.editor.instance");
        if (level.kind === "profile") return profileName(i18n, level.id, config.profiles);
        return "";
    }

    private renderMeta(level: Level, config: DiagnosticsConfig, instanceId: string): TemplateResult {
        const { i18n } = this.ctx;
        if (level.kind !== "profile")
            return html`<p class="muted small">${i18n.t(`diag.editor.${level.kind}_help`)}</p>`;
        const profile = config.profiles.find((p) => p.id === level.id);
        if (!profile) return html``;
        const all = this.watch(
            this.ctx.store.query<EffectiveResult>("diagnostics/effective", { instance_id: instanceId }),
        ).data;
        const names = new Map((all?.devices ?? []).map((d) => [d.ieee, d.name]));
        const shown = profile.devices.slice(0, 10);
        const panel = (ieee: string): Route => ({ view: "diagnosis", stop: "devices", instanceId, ieee });
        const about = i18n.textOr(`diag.profile_help.${profile.id}`, "");
        return html`${about ? html`<p>${about}</p>` : nothing}
            <p class="muted small">${i18n.t(`diag.profile.kind_help.${profile.kind}`)}</p>
            <p>${i18n.t("diag.editor.devices", { count: i18n.number(profile.devices.length) })}</p>
            ${
                shown.length
                    ? html`<ul class="devs">
                          ${shown.map(
                              (ieee) => html`<li>
                                  <a
                                      class="link"
                                      href=${routePath(panel(ieee), this.ctx.platform.basePath)}
                                      @click=${(e: MouseEvent) =>
                                          onPlainClick(e, () =>
                                              openDiagnosisPanel(this.ctx, instanceId, ieee, {
                                                  view: "settings",
                                                  section: "profiles",
                                              }),
                                          )}
                                      >${deviceName(i18n, names.get(ieee) ?? null, ieee)}</a
                                  >
                              </li>`,
                          )}
                      </ul>`
                    : nothing
            }
            ${profile.devices.length > shown.length ? html`<p class="muted small">${i18n.t("diag.editor.more_devices", { count: i18n.number(profile.devices.length - shown.length) })}</p>` : nothing}
            ${this.ctx.platform.canWrite && all ? this.renderAssign(profile, all, instanceId) : nothing}`;
    }

    /** Assign one more device to this profile; its own values stay. */
    private renderAssign(profile: ProfileInfo, all: EffectiveResult, instanceId: string): TemplateResult {
        const { i18n } = this.ctx;
        const candidates = all.devices.filter((d) => !profile.devices.includes(d.ieee));
        if (candidates.length === 0) return html``;
        return html`<div class="assign">
            <label class="visually-hidden" for="assign-device">${i18n.t("diag.editor.assign_device")}</label>
            <select
                id="assign-device"
                @change=${(e: Event) => (this.assignChoice = inputValue(e))}
            >
                ${options(
                    [
                        ["", i18n.t("diag.editor.assign_device")],
                        ...candidates.map((d) => [d.ieee, deviceName(i18n, d.name, d.ieee)] as const),
                    ],
                    this.assignChoice,
                )}
            </select>
            <button
                class="btn secondary"
                @click=${async () => {
                    const chosen = this.assignChoice;
                    if (!chosen) return;
                    try {
                        await this.ctx.platform.client.call("diagnostics/device/save", {
                            instance_id: instanceId,
                            ieee: chosen,
                            profile: profile.id,
                        });
                        this.assignChoice = "";
                        void this.ctx.store.query("diagnostics/config", { instance_id: instanceId }).refresh();
                    } catch (err) {
                        await tellFailure(this.ctx, i18n.t("diag.editor.assign_failed"), err);
                    }
                }}
            >
                ${i18n.t("diag.editor.assign")}
            </button>
        </div>`;
    }

    private async create(instanceId: string): Promise<void> {
        const { i18n } = this.ctx;
        const values = await askForm(this.ctx, {
            title: i18n.t("diag.profile.create"),
            text: i18n.t("diag.profile.create_text"),
            confirm: i18n.t("diag.profile.create_confirm"),
            fields: [{ key: "name", label: i18n.t("diag.profile.name"), kind: "text", required: true }],
            validate: (v) => (String(v.name ?? "").trim() ? null : i18n.t("diag.profile.name_required")),
        });
        if (!values) return;
        try {
            const profile = await this.ctx.platform.client.call<ProfileInfo>("diagnostics/profile/save", {
                instance_id: instanceId,
                name: String(values.name).trim(),
            });
            editor.selected = `p:${profile.id}`;
            editor.deleted = -1;
            await this.ctx.store.query("diagnostics/config", { instance_id: instanceId }).refresh();
            this.requestUpdate();
        } catch (err) {
            await tellFailure(this.ctx, i18n.t("diag.profile.create_failed"), err);
        }
    }
}
