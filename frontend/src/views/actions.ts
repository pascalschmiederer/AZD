// Shared parts of the writing device management: may this user send, the
// impact of an action (from system/info, so it always matches the core), running an
// action with its phases and showing the outcome. Nothing is sent without a click, and
// every confirmation goes through the shared Lit dialog (never confirm()).

import { html, nothing, type TemplateResult } from "lit";
import { type ActionResult, ApiCallError, type SystemInfo } from "../api/types.ts";
import type { ConfirmOptions } from "../components/confirm-dialog.ts";
import { watchWhileRendering } from "../components/safe-element.ts";
import type { AppContext } from "../context.ts";
import type { Translator } from "../i18n.ts";

export type ActionPhase = "running" | "confirmed" | "rejected" | "pending" | "error";

export interface ActionStatus {
    phase: ActionPhase;
    text: string;
}

/** Commands waiting long for Zigbee2MQTT: answer (interview up to 90 s) plus waiting for an earlier action on the device (up to 30 s). */
const LONG_CALL_MS = 150_000;

/** Whether actions are possible: write permission and live data (no replay). */
export function writeState(ctx: AppContext): "write" | "read_only" | "replay" {
    if (!ctx.platform.canWrite) return "read_only";
    if (ctx.store.status.state.data?.mode === "replay") return "replay";
    return "write";
}

/** Impact of a command as registered in the core; null until system/info arrived. */
export function impactOf(ctx: AppContext, command: string): string | null {
    // The calling view renders again once the command list arrives (real test 2026-12-23).
    const info = watchWhileRendering(ctx.store.query<SystemInfo>("system/info")).data;
    return info?.commands.find((c) => c.name === command)?.impact ?? null;
}

/** Small label with the impact of an action (REQUIREMENTS: visible to the user). */
export function impactBadge(ctx: AppContext, command: string): TemplateResult | typeof nothing {
    const impact = impactOf(ctx, command);
    if (!impact) return nothing;
    const { i18n } = ctx;
    return html`<span class="impact impact-${impact}" title=${i18n.t(`impact.${impact}.help`)}
        >${i18n.t(`impact.${impact}`)}</span
    >`;
}

/** Text of an error code of the core; an unknown code gets the text of ``fallback`` (null: none). */
export function errorCodeText(i18n: Translator, code: string, fallback: string | null = "unavailable"): string {
    return i18n.textOr(`error.code.${code}`, fallback === null ? "" : i18n.t(`error.code.${fallback}`));
}

/**
 * Line of a source that has no data yet: loading, or "<prefix><failed> <reason>" as an
 * alert. ``reason``: text of the error code ("code"), of the failed call with the core's
 * message ("call") or none; ``failed`` null leaves the lead text out.
 */
export function loadingLine(
    ctx: AppContext,
    error: { code: string } | null | undefined,
    {
        failed = "error.load_failed" as string | null,
        prefix = "",
        unknown = "unavailable" as string | null,
        reason = "code" as "code" | "call" | "none",
    } = {},
): TemplateResult {
    const { i18n } = ctx;
    if (!error) return html`<p class="muted" aria-busy="true">${prefix}${i18n.t("state.loading")}</p>`;
    const why =
        reason === "none"
            ? ""
            : reason === "call"
              ? callErrorText(ctx, error)
              : errorCodeText(i18n, error.code, unknown);
    const text = [failed ? i18n.t(failed) : "", why].filter(Boolean).join(" ");
    return html`<p class="error-box" role="alert">${prefix}${text}</p>`;
}

/** Ask through the shared dialog (never confirm()); "Abbrechen" unless another text is given. */
export function ask(ctx: AppContext, options: Omit<ConfirmOptions, "cancel"> & { cancel?: string }): Promise<boolean> {
    return ctx.dialog.ask({ cancel: ctx.i18n.t("action.cancel"), ...options });
}

/** Form in the shared dialog; resolves the values, or null when cancelled. */
export function askForm(ctx: AppContext, options: Omit<ConfirmOptions, "cancel"> & { cancel?: string }) {
    return ctx.dialog.form({ cancel: ctx.i18n.t("action.cancel"), ...options });
}

/** Tell about a failed call in the shared dialog. */
export async function tellFailure(ctx: AppContext, title: string, err: unknown): Promise<void> {
    await ask(ctx, { title, text: callErrorText(ctx, err), confirm: ctx.i18n.t("action.close") });
}

/** Text of a refused settings or export call; input errors carry the core's message. */
export function describeError(i18n: Translator, err: unknown): string {
    if (!(err instanceof ApiCallError)) return i18n.t("error.code.internal");
    const base = errorCodeText(i18n, err.code, "internal");
    // Validation messages of the core are English and contain no secrets.
    return err.code === "invalid_request" && err.message ? `${base}: ${err.message}` : base;
}

/** Readable text of a failed call. */
export function callErrorText(ctx: AppContext, err: unknown): string {
    const { i18n } = ctx;
    const code = err instanceof ApiCallError ? err.code : "internal";
    const text = errorCodeText(i18n, code);
    // Input problems carry a useful message of the core (e.g. "endpoint 3 has no cluster").
    if (err instanceof ApiCallError && code === "invalid_request" && err.message) return `${text} (${err.message})`;
    return text;
}

/** Status text of a finished action. */
export function outcomeText(ctx: AppContext, result: ActionResult): ActionStatus {
    const { i18n } = ctx;
    if (result.status === "confirmed") return { phase: "confirmed", text: i18n.t("action.state.confirmed") };
    if (result.status === "pending") return { phase: "pending", text: i18n.t("action.state.pending") };
    return {
        phase: "rejected",
        text: i18n.t("action.state.rejected", { text: result.error || i18n.t("action.state.no_text") }),
    };
}

/**
 * Send one action and report its phases: first "running", then the outcome. Returns the
 * result of the core, or null when the call failed (the status then says why).
 */
export async function runAction(
    ctx: AppContext,
    command: string,
    params: Record<string, unknown>,
    report: (status: ActionStatus) => void,
): Promise<ActionResult | null> {
    report({ phase: "running", text: ctx.i18n.t("action.state.running") });
    try {
        const result = await ctx.platform.client.call<ActionResult>(command, params, { timeoutMs: LONG_CALL_MS });
        report(outcomeText(ctx, result));
        return result;
    } catch (err) {
        report({ phase: "error", text: callErrorText(ctx, err) });
        return null;
    }
}

/** Status line of an action; announced to screen readers. */
export function renderStatus(status: ActionStatus | null): TemplateResult | typeof nothing {
    if (!status) return nothing;
    return html`<p class="action-status ${status.phase}" role="status" aria-live="polite">${status.text}</p>`;
}

/** Button of an action with its impact label; ``cls`` "btn" fills it. */
export function actionButton(
    ctx: AppContext,
    command: string,
    label: string,
    click: () => unknown,
    { icon = "", cls = "btn secondary", disabled = false } = {},
): TemplateResult {
    return html`<button class=${cls} ?disabled=${disabled} @click=${click}>
        ${icon ? html`<azd-icon .path=${icon}></azd-icon>` : nothing}${label} ${impactBadge(ctx, command)}
    </button>`;
}
