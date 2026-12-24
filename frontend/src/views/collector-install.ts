// Collector installation from the interface: install, update and remove the
// collector shipped with AZD through Zigbee2MQTT's extension/save and extension/remove.
// Two forms: `compact` is the button in the "collector not installed" band, the full
// form sits in the data collection card (system view) with versions, checksum, state
// and the outcome. Every action asks first in the shared Lit dialog, naming effect and
// version; nothing is sent without a click. Only the core decides what is sent (the
// shipped bytes under a fixed name); the dialog passes the version it named.

import { css, html, nothing, type TemplateResult } from "lit";
import { ApiCallError, type CollectorInstall, type CollectorOperation, type InstanceStatus } from "../api/types.ts";
import { SafeElement } from "../components/safe-element.ts";
import { facts } from "../components/ui.ts";
import { collectorDocUrl } from "../context.ts";
import { shared } from "../styles.ts";
import { actionButton, ask, askForm, callErrorText, writeState } from "./actions.ts";

/** Answer of Zigbee2MQTT (30 s) plus the wait for the collector's first report (60 s). */
const INSTALL_CALL_MS = 120_000;
/** States in which the full form offers to install the shipped collector. */
const INSTALLABLE = new Set(["not_installed", "unknown", "update_available", "modified", "unknown_version"]);
const ACTIVE = new Set(["sending", "verifying"]);
/** Another version than the shipped one runs: the overview offers the update. */
export const OUTDATED = new Set(["update_available", "newer_installed", "unknown_version"]);

/**
 * What the element shows; `startedAt` ties a local outcome to the operation of the server.
 * A local error without an operation (the call itself failed) remembers in `seen` which
 * operation the server showed then, so a later operation replaces it.
 */
type Shown = {
    phase: "running" | "confirmed" | "error";
    text: string;
    manual: boolean;
    startedAt?: number | null;
    seen?: number | null;
};

export class AzdCollectorInstall extends SafeElement {
    static override properties = {
        ...SafeElement.properties,
        instance: { attribute: false },
        compact: { type: Boolean },
        local: { attribute: false },
    };
    instance: InstanceStatus | null = null;
    compact = false;
    /** Outcome of the last call of this element (until the status shows it). */
    local: Shown | null = null;

    static override styles = [
        shared,
        css`
            :host([compact]) {
                display: inline-block;
            }
            .section {
                margin-top: 16px;
                padding-top: 12px;
                border-top: 1px solid var(--divider-color, #e0e0e0);
            }
            h3 {
                margin: 0 0 8px;
                font-size: 1rem;
                font-weight: 600;
            }
            code {
                overflow-wrap: anywhere;
            }
            .action-row {
                margin-top: 8px;
            }
        `,
    ];

    protected renderSafe(): TemplateResult {
        const info = this.instance?.collector_install;
        if (!this.instance || !info) return html``;
        // Impact labels come from system/info: render again once it has arrived.
        this.watch(this.ctx.store.query("system/info"));
        return this.compact ? this.renderCompact(info) : this.renderFull(info);
    }

    private canAct(info: CollectorInstall): boolean {
        return writeState(this.ctx) === "write" && info.blocked === null && !this.running(info);
    }

    private running(info: CollectorInstall): boolean {
        return !!this.busy || (info.operation !== null && ACTIVE.has(info.operation.phase));
    }

    private renderCompact(info: CollectorInstall): TemplateResult {
        const { i18n } = this.ctx;
        const fresh = info.state === "not_installed" || info.state === "unknown";
        const offer = this.canAct(info) && (fresh || OUTDATED.has(info.state));
        // The outcome of an installation started here stays visible in the band.
        const shown = this.local ? this.shown(info) : null;
        return html`${
            offer
                ? actionButton(
                      this.ctx,
                      "collector/install",
                      fresh
                          ? i18n.t("collector_install.install")
                          : i18n.t("collector_install.update", { version: info.bundle?.version ?? "" }),
                      () => this.install(info),
                      { cls: "btn" },
                  )
                : nothing
        }
        ${shown ? this.renderShown(shown) : nothing}`;
    }

    private renderFull(info: CollectorInstall): TemplateResult {
        const { i18n } = this.ctx;
        const installed = info.installed;
        const installedText = installed
            ? (installed.version ?? i18n.t("collector_install.version_unknown"))
            : info.extensions_known
              ? i18n.t("collector_install.not_installed")
              : i18n.t("collector_install.unknown");
        return html`<div class="section">
            <h3>${i18n.t("collector_install.title")}</h3>
            ${facts([
                [
                    i18n.t("collector_install.state"),
                    html`<span class="badge">${i18n.t(`collector_install.state.${info.state}`)}</span>`,
                ],
                [
                    i18n.t("collector_install.shipped"),
                    info.bundle ? info.bundle.version : i18n.t("collector_install.no_bundle"),
                ],
                [i18n.t("collector_install.installed"), installedText],
                [i18n.t("collector_install.running"), info.running_version ?? i18n.t("collector_install.no_report")],
                installed && [
                    i18n.t("collector_install.checksum"),
                    html`${i18n.t(installed.matches_bundle ? "collector_install.checksum_equal" : "collector_install.checksum_differs")}
                        <span class="hint"><code>${i18n.t("collector_install.sha", { sha: installed.sha256.slice(0, 16) })}</code></span>`,
                ],
            ])}
            ${
                info.other_copies.length
                    ? html`<p class="hint">
                          ${i18n.t("collector_install.other_copies", { names: info.other_copies.join(", ") })}
                      </p>`
                    : nothing
            }
            ${this.renderBlocked(info)} ${this.renderButtons(info)} ${this.renderOutcome(info)}
        </div>`;
    }

    private renderBlocked(info: CollectorInstall): TemplateResult | typeof nothing {
        const { i18n } = this.ctx;
        const reason = info.blocked;
        if (!reason || reason === "replay" || writeState(this.ctx) !== "write") return nothing;
        const key = `collector_install.blocked.${reason}`;
        return html`<p class="hint" role="note">
            ${i18n.t(i18n.has(key) ? key : "collector_install.blocked.other", {
                version: this.instance?.bridge?.version ?? "",
            })}
            <a href=${collectorDocUrl(i18n)} target="_blank" rel="noreferrer">${i18n.t("collector_install.manual")}</a>
        </p>`;
    }

    private renderButtons(info: CollectorInstall): TemplateResult | typeof nothing {
        const { i18n } = this.ctx;
        if (writeState(this.ctx) !== "write" || info.blocked !== null) return nothing;
        const disabled = this.running(info);
        const version = info.bundle?.version ?? "";
        let install: TemplateResult | typeof nothing = nothing;
        if (INSTALLABLE.has(info.state) || info.state === "current") {
            const label =
                info.state === "update_available" || (info.state === "unknown" && info.running_version !== null)
                    ? i18n.t("collector_install.update", { version })
                    : info.state === "not_installed" || info.state === "unknown"
                      ? i18n.t("collector_install.install")
                      : i18n.t("collector_install.reinstall", { version });
            install = actionButton(this.ctx, "collector/install", label, () => this.install(info), {
                cls: "btn",
                disabled,
            });
        } else if (info.state === "newer_installed") {
            const label = i18n.t("collector_install.downgrade", { version });
            install = actionButton(this.ctx, "collector/install", label, () => this.install(info), { disabled });
        }
        const removable = info.installed !== null || (!info.extensions_known && info.running_version !== null);
        const remove = removable
            ? actionButton(this.ctx, "collector/remove", i18n.t("collector_install.remove"), () => this.uninstall(), {
                  disabled,
              })
            : nothing;
        if (install === nothing && remove === nothing) return nothing;
        return html`<div class="action-row">${install} ${remove}</div>`;
    }

    /** The outcome: the running phase of the server first, then the last result. */
    private shown(info: CollectorInstall): Shown | null {
        const op = info.operation;
        if (op && ACTIVE.has(op.phase)) return { phase: "running", text: this.phaseText(op), manual: false };
        // A later operation (e.g. from another window) replaces the local outcome.
        const local = this.local;
        if (local) {
            if (!op) return local;
            if (local.startedAt == null ? local.seen === op.started_at : local.startedAt === op.started_at)
                return local;
        }
        if (!op) return null;
        return {
            phase: op.phase === "confirmed" ? "confirmed" : "error",
            text: this.phaseText(op),
            manual: op.phase !== "confirmed",
        };
    }

    private renderOutcome(info: CollectorInstall): TemplateResult | typeof nothing {
        const shown = this.shown(info);
        return shown ? this.renderShown(shown) : nothing;
    }

    private renderShown(shown: Shown): TemplateResult {
        return html`<p class="action-status ${shown.phase}" role="status" aria-live="polite">
            ${shown.text}
            ${
                shown.manual
                    ? html`<a href=${collectorDocUrl(this.ctx.i18n)} target="_blank" rel="noreferrer"
                          >${this.ctx.i18n.t("collector_install.manual")}</a
                      >`
                    : nothing
            }
        </p>`;
    }

    private phaseText(op: CollectorOperation): string {
        const { i18n } = this.ctx;
        const values = { version: op.version ?? "", text: op.error || i18n.t("action.state.no_text") };
        if (op.phase === "sending") return i18n.t("collector_install.phase.sending");
        if (op.phase === "verifying")
            return i18n.t(
                op.action === "remove"
                    ? "collector_install.phase.verifying_remove"
                    : "collector_install.phase.verifying",
                values,
            );
        if (op.phase === "confirmed")
            return i18n.t(
                op.action === "remove" ? "collector_install.phase.removed" : "collector_install.phase.confirmed",
                values,
            );
        const key = `collector_install.${op.phase}.${op.reason ?? "other"}`;
        return i18n.textOr(key, i18n.t(`collector_install.${op.phase}.other`, values), values);
    }

    private async install(info: CollectorInstall): Promise<void> {
        const instance = this.instance;
        const bundle = info.bundle;
        if (!instance || !bundle) return;
        const { i18n } = this.ctx;
        // A version AZD cannot order may be newer as well: both need the explicit consent.
        const downgrade = info.state === "newer_installed" || info.state === "unknown_version";
        const unordered = info.state === "unknown_version";
        const from = info.installed?.version ?? info.running_version;
        const notes = [
            i18n.t("collector_install.dialog.effect"),
            i18n.t("collector_install.dialog.code", { sha: bundle.sha256.slice(0, 16) }),
        ];
        if (info.state === "modified") notes.push(i18n.t("collector_install.dialog.modified_lost"));
        if (info.other_copies.length)
            notes.push(i18n.t("collector_install.dialog.other_copies", { names: info.other_copies.join(", ") }));
        notes.push(i18n.t("collector_install.dialog.undo"));
        const update = info.state !== "not_installed" && info.state !== "unknown" && from !== null;
        const text = update
            ? i18n.t("collector_install.dialog.update_text", {
                  name: instance.name,
                  version: bundle.version,
                  from: from ?? "",
              })
            : i18n.t("collector_install.dialog.install_text", { name: instance.name, version: bundle.version });
        const values = await askForm(this.ctx, {
            title: i18n.t(update ? "collector_install.dialog.update_title" : "collector_install.dialog.install_title"),
            text,
            notes,
            fields: downgrade
                ? [
                      {
                          key: "downgrade",
                          kind: "checkbox",
                          label: i18n.t(
                              unordered
                                  ? "collector_install.dialog.replace_unknown"
                                  : "collector_install.dialog.downgrade",
                              {
                                  version: bundle.version,
                                  from: from ?? "",
                              },
                          ),
                      },
                  ]
                : undefined,
            validate: (v) =>
                downgrade && v.downgrade !== true
                    ? i18n.t(
                          unordered
                              ? "collector_install.dialog.replace_needed"
                              : "collector_install.dialog.downgrade_needed",
                      )
                    : null,
            confirm: update ? i18n.t("collector_install.update_short") : i18n.t("collector_install.install"),
            danger: downgrade,
        });
        if (!values) return;
        await this.act("collector/install", {
            instance_id: instance.id,
            version: bundle.version,
            ...(downgrade ? { allow_downgrade: true } : {}),
        });
    }

    private async uninstall(): Promise<void> {
        const instance = this.instance;
        if (!instance) return;
        const { i18n } = this.ctx;
        const ok = await ask(this.ctx, {
            title: i18n.t("collector_install.dialog.remove_title"),
            text: i18n.t("collector_install.dialog.remove_text", { name: instance.name }),
            notes: [i18n.t("collector_install.dialog.effect")],
            confirm: i18n.t("collector_install.remove"),
            danger: true,
        });
        if (!ok) return;
        await this.act("collector/remove", { instance_id: instance.id });
    }

    private async act(command: string, params: Record<string, unknown>): Promise<void> {
        if (this.busy) return;
        const seen = this.instance?.collector_install?.operation?.started_at ?? null;
        await this.whileBusy(async () => {
            this.local = { phase: "running", text: this.ctx.i18n.t("collector_install.phase.sending"), manual: false };
            try {
                const op = await this.ctx.platform.client.call<CollectorOperation>(command, params, {
                    timeoutMs: INSTALL_CALL_MS,
                });
                const confirmed = op.phase === "confirmed";
                const text = this.phaseText(op);
                this.local = {
                    phase: confirmed ? "confirmed" : "error",
                    text,
                    manual: !confirmed,
                    startedAt: op.started_at,
                };
            } catch (err) {
                const manual = err instanceof ApiCallError && err.code === "unavailable";
                this.local = { phase: "error", text: callErrorText(this.ctx, err), manual, seen };
            }
        });
        void this.ctx.store.status.refresh();
    }
}
