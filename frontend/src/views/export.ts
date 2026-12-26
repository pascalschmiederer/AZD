// Settings section "Export und Aufzeichnung": the pseudonymized export
// with selection, preview of the generated document and download of exactly that
// document, and the full recording with state, runtime, limits and space.
// Export and recording actions need write permission; the server checks it again.

import { css, html, nothing, type TemplateResult } from "lit";
import {
    EXPORT_DATA_KINDS,
    EXPORT_PERIODS,
    type ExportDataKind,
    type ExportDocument,
    type ExportPeriod,
    type RecordingStatus,
} from "../api/export-types.ts";
import type { DeviceEntry, InstanceConfig } from "../api/types.ts";
import { SafeElement } from "../components/safe-element.ts";
import { banner, type Fact, facts, inputChecked, inputValue, options } from "../components/ui.ts";
import { isZha } from "../context.ts";
import type { Source } from "../data/source.ts";
import { mdiDownload, mdiEyeOutline, mdiRecordRec, mdiShieldAlertOutline, mdiStop } from "../icons.ts";
import { shared } from "../styles.ts";
import { ask, describeError, loadingLine } from "./actions.ts";

/** At most this many characters of the generated JSON are shown; the download is complete. */
export const PREVIEW_CHARS = 100_000;
/** Generating a large export can take a while. */
const EXPORT_TIMEOUT_MS = 180_000;
/** Runtime and space of a running recording are read again this often. */
export const RECORDING_POLL_MS = 30_000;
const FILE_BASE = "azd-export.json";

type Origin = "live" | "recording";
type Scope = "all" | "selected";
type Message = { kind: "ok" | "error"; text: string } | null;

interface ExportForm {
    instanceId: string;
    origin: Origin;
    period: ExportPeriod;
    scope: Scope;
    devices: Set<string>;
    data: Set<ExportDataKind>;
    /** Movement and presence data: off by default (user decision). */
    presence: boolean;
    /** Switching times of lamps, sockets, switches and blinds: off by default (user decision). */
    switching: boolean;
    time: "relative" | "absolute";
    resolution: "auto" | "5m" | "1h";
}

interface Preview {
    doc: ExportDocument;
    /** Compact JSON: exactly what the download contains (before gzip). */
    json: string;
    bytes: number;
    origin: Origin;
    instanceId: string;
    /** Pretty JSON for the preview, at most PREVIEW_CHARS (formatted once, not on every render). */
    shown: string;
    cut: boolean;
}

interface RecordingForm {
    duration: string;
    scope: Scope;
    instanceId: string;
    /** Chosen devices per instance. */
    devices: Map<string, Set<string>>;
}

/** Compress the text with gzip when the browser can; otherwise plain JSON. */
export async function packDownload(json: string): Promise<{ blob: Blob; name: string }> {
    if (typeof CompressionStream === "undefined") {
        return { blob: new Blob([json], { type: "application/json" }), name: FILE_BASE };
    }
    const stream = new Blob([json]).stream().pipeThrough(new CompressionStream("gzip"));
    const blob = await new Response(stream).blob();
    return { blob: new Blob([blob], { type: "application/gzip" }), name: `${FILE_BASE}.gz` };
}

/** Instances whose devices are part of the (stopped) recording. */
export function recordedInstances(status: RecordingStatus, all: readonly string[]): string[] {
    if (status.devices === null) return [...all];
    return all.filter((id) => status.devices?.some(([instance]) => instance === id));
}

export class AzdExport extends SafeElement {
    static override properties = {
        ...SafeElement.properties,
        form: { state: true },
        recForm: { state: true },
        preview: { state: true },
        message: { state: true },
        recMessage: { state: true },
        downloaded: { state: true },
        now: { state: true },
    };
    form: ExportForm | null = null;
    recForm: RecordingForm | null = null;
    preview: Preview | null = null;
    message: Message = null;
    recMessage: Message = null;
    downloaded = false;
    now = Date.now();
    private timer: ReturnType<typeof setInterval> | null = null;
    private stopEvents: (() => void) | null = null;
    /** Changes with every change of the selection; an answer for an older one is dropped. */
    private selectionRun = 0;

    static override styles = [
        shared,
        css`
            :host {
                display: flex;
                flex-direction: column;
                gap: 16px;
            }
            form,
            .grid {
                display: grid;
                grid-template-columns: repeat(2, minmax(0, 1fr));
                gap: 12px 16px;
            }
            .full {
                grid-column: 1 / -1;
            }
            @media (max-width: 600px) {
                form,
                .grid {
                    grid-template-columns: minmax(0, 1fr);
                }
            }
            fieldset {
                border: 1px solid var(--divider-color, #e0e0e0);
                border-radius: 8px;
                margin: 0;
                padding: 8px 12px 12px;
                min-width: 0;
            }
            legend {
                padding: 0 4px;
                font-size: 0.875rem;
                color: var(--secondary-text-color, #616161);
            }
            .kinds {
                display: grid;
                grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
                gap: 0 16px;
            }
            label.check {
                align-items: flex-start;
                padding: 8px 0;
                line-height: 1.35;
            }
            label.check input {
                width: 20px;
                height: 20px;
                margin: 0;
                flex: none;
            }
            label.check span {
                display: flex;
                flex-direction: column;
                gap: 2px;
                min-width: 0;
            }
            .actions {
                display: flex;
                gap: 8px;
                flex-wrap: wrap;
                align-items: center;
            }
            progress {
                display: block;
                width: 100%;
                max-width: 320px;
                height: 8px;
                margin-top: 4px;
                accent-color: var(--primary-color, #03a9f4);
            }
            progress.full {
                accent-color: var(--warning-color, #ffa600);
            }
            pre {
                margin: 0;
                max-height: 420px;
                overflow: auto;
                padding: 12px;
                border-radius: 8px;
                border: 1px solid var(--divider-color, #e0e0e0);
                background: var(--secondary-background-color, #f5f5f5);
                font-size: 0.8rem;
                line-height: 1.4;
                white-space: pre-wrap;
                overflow-wrap: anywhere;
            }
            .stack {
                display: flex;
                flex-direction: column;
                gap: 12px;
            }
            h3 {
                margin: 8px 0 0;
                font-size: 1rem;
                font-weight: 500;
            }
            p {
                margin: 0;
                line-height: 1.45;
            }
            @media (max-width: 600px) {
                dl.facts {
                    grid-template-columns: minmax(0, 1fr);
                    gap: 2px;
                }
                dl.facts dd {
                    margin-bottom: 8px;
                }
            }
        `,
    ];

    override connectedCallback(): void {
        super.connectedCallback();
        this.timer = setInterval(() => {
            if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
            this.now = Date.now();
            const source = this.recordingSource();
            // Also when idle or stopped: another session may start one, the protection may end.
            void source?.refresh();
        }, RECORDING_POLL_MS);
    }

    override disconnectedCallback(): void {
        super.disconnectedCallback();
        if (this.timer) clearInterval(this.timer);
        this.timer = null;
        this.stopEvents?.();
        this.stopEvents = null;
    }

    private recordingSource(): Source<RecordingStatus> | null {
        return this.ctx ? this.ctx.store.query<RecordingStatus>("recording/status") : null;
    }

    /** The recording ends on its own at a limit; the core reports that as an event. */
    private listen(): void {
        if (this.stopEvents || !this.ctx) return;
        this.stopEvents = this.ctx.store.onEvent((event) => {
            if (event.type === "diagnostic_event" && event.data.type === "recording_stopped")
                void this.recordingSource()?.refresh();
        });
    }

    protected renderSafe(): TemplateResult {
        this.listen();
        const { i18n } = this.ctx;
        const instances = this.watch(this.ctx.store.instances).data ?? [];
        const recording = this.watch(this.ctx.store.query<RecordingStatus>("recording/status"));
        return html`${this.renderRecording(recording.data, recording.error !== null && !recording.data, instances)}
            ${this.renderExport(instances, recording.data)}
            <p class="muted small">${i18n.t("export.split_hint")}</p>`;
    }

    // -- helpers ---------------------------------------------------------------------------

    private duration(ms: number): string {
        const { i18n } = this.ctx;
        const minutes = Math.max(0, Math.floor(ms / 60_000));
        const days = Math.floor(minutes / 1440);
        const hours = Math.floor((minutes % 1440) / 60);
        if (minutes >= 48 * 60) {
            if (hours === 0) return i18n.t("duration.days", { days: i18n.number(days) });
            return i18n.t("duration.days_hours", { days: i18n.number(days), hours: i18n.number(hours) });
        }
        const total = Math.floor(minutes / 60);
        if (total === 0) return i18n.t("duration.minutes", { minutes: i18n.number(minutes) });
        if (minutes % 60 === 0) return i18n.t("duration.hours", { hours: i18n.number(total) });
        return i18n.t("duration.hours_minutes", { hours: i18n.number(total), minutes: i18n.number(minutes % 60) });
    }

    private instanceName(instances: InstanceConfig[], id: string): string {
        return instances.find((i) => i.id === id)?.name ?? id;
    }

    private devicesOf(instanceId: string): DeviceEntry[] | undefined {
        if (!instanceId) return [];
        return this.watch(this.ctx.store.query<DeviceEntry[]>("device/list", { instance_id: instanceId })).data;
    }

    // -- full recording ------------------------------------------------------------------

    private renderRecording(
        status: RecordingStatus | undefined,
        failed: boolean,
        instances: InstanceConfig[],
    ): TemplateResult {
        const { i18n, platform } = this.ctx;
        const heading = i18n.t("recording.title");
        if (!status)
            return html`<azd-card .heading=${heading}>${loadingLine(this.ctx, failed ? { code: "" } : null, { reason: "none" })}</azd-card>`;
        const limits = status.limits;
        return html`<azd-card .heading=${heading}>
            <div class="stack">
                <p class="muted">
                    ${i18n.t("recording.intro", {
                        default: i18n.number(limits.default_duration_h),
                        max: i18n.number(limits.max_duration_h / 24),
                        keep: i18n.number(limits.keep_days),
                    })}
                </p>
                ${status.persistent ? nothing : html`<div class="banner warn" role="status">${i18n.t("recording.not_persistent")}</div>`}
                ${status.load_error ? html`<div class="banner error" role="alert">${i18n.t("recording.load_error")}</div>` : nothing}
                ${this.renderRecordingFacts(status, instances)}
                ${
                    !platform.canWrite
                        ? html`<p class="muted">${i18n.t("recording.read_only")}</p>`
                        : this.ctx.store.status.state.data?.mode === "replay"
                          ? html`<p class="muted">${i18n.t("recording.replay")}</p>`
                          : this.renderRecordingActions(status, instances)
                }
                ${this.recMessage ? html`<p class=${this.recMessage.kind === "error" ? "error-box" : ""} role=${this.recMessage.kind === "error" ? "alert" : "status"}>${this.recMessage.text}</p>` : nothing}
            </div>
        </azd-card>`;
    }

    private renderRecordingFacts(status: RecordingStatus, instances: InstanceConfig[]): TemplateResult {
        const { i18n } = this.ctx;
        const missing = html`<span class="muted">${i18n.t("value.missing")}</span>`;
        const at = (ms: number | null) => (ms === null ? missing : i18n.dateTime(ms));
        const scope =
            status.devices === null
                ? i18n.t("recording.scope_all")
                : i18n.t("recording.scope_selected", { count: i18n.number(status.devices.length) });
        const space = this.renderSpace(status);
        const state = html`<span class="badge"
            ><span class="dot ${status.state === "recording" ? "ok" : status.state === "stopped" ? "warn" : "unknown"}"></span
            >${i18n.t(`recording.state.${status.state}`)}</span
        >`;
        const fact = (key: string, value: unknown) => [i18n.t(`recording.fact.${key}`), value] as const;
        const maxDuration = fact("max_duration", i18n.withUnit(status.limits.max_duration_h, "unit.hours"));
        if (status.state === "idle") {
            const last = status.last;
            return facts([
                fact("state", state),
                maxDuration,
                fact("limit", status.max_bytes === null ? missing : i18n.bytes(status.max_bytes)),
                last &&
                    fact(
                        "last",
                        `${i18n.t(`recording.outcome.${last.outcome}`)}${last.released_at !== null ? ` (${i18n.dateTime(last.released_at)})` : ""}`,
                    ),
            ]);
        }
        // `now` only makes the view render again every RECORDING_POLL_MS; the time is read here.
        const now = Math.max(this.now, Date.now());
        const end = status.state === "recording" ? now : (status.stopped_at ?? now);
        const runtime = status.started_at === null ? missing : this.duration(end - status.started_at);
        const stopped = status.state === "stopped";
        return facts([
            fact(
                "state",
                html`${state}${status.stop_reason ? html` – ${i18n.t(`recording.reason.${status.stop_reason}`)}` : nothing}`,
            ),
            fact("started", at(status.started_at)),
            fact("runtime", runtime),
            status.state === "recording" ? fact("ends", at(status.ends_at)) : fact("stopped", at(status.stopped_at)),
            maxDuration,
            fact("scope", scope),
            fact("space", space),
            fact(
                "observations",
                status.observations === null ? missing : i18n.withUnit(status.observations, "unit.values"),
            ),
            stopped && fact("keep_until", at(status.keep_until)),
            stopped &&
                fact(
                    "exported",
                    status.exported.length
                        ? status.exported.map((id) => this.instanceName(instances, id)).join(", ")
                        : i18n.t("recording.exported_none"),
                ),
        ]);
    }

    private renderSpace(status: RecordingStatus): TemplateResult {
        const { i18n } = this.ctx;
        if (status.used_bytes === null || status.max_bytes === null || status.max_bytes <= 0)
            return html`<span class="muted">${i18n.t("value.missing")}</span>`;
        const percent = Math.min(100, Math.round((status.used_bytes / status.max_bytes) * 100));
        const text = i18n.t("recording.space", {
            used: i18n.bytes(status.used_bytes),
            max: i18n.bytes(status.max_bytes),
            percent: i18n.number(percent),
        });
        return html`${text}
            <progress
                class=${percent >= 90 ? "full" : ""}
                max="100"
                .value=${percent}
                aria-label=${i18n.t("recording.fact.space")}
            ></progress>`;
    }

    private recDefaults(status: RecordingStatus, instances: InstanceConfig[]): RecordingForm {
        return {
            duration: String(status.limits.default_duration_h),
            scope: "all",
            instanceId: this.ctx.instanceId ?? instances[0]?.id ?? "",
            devices: new Map(),
        };
    }

    private renderRecordingActions(status: RecordingStatus, instances: InstanceConfig[]): TemplateResult {
        const { i18n } = this.ctx;
        if (status.state === "recording") {
            return html`<div class="actions">
                <button class="btn" ?disabled=${!!this.busy} @click=${() => this.stopRecording(status)}>
                    <azd-icon .path=${mdiStop}></azd-icon>${i18n.t("recording.stop")}
                </button>
                <span class="muted small">${i18n.t("recording.keeps_running")}</span>
            </div>`;
        }
        if (status.state === "stopped") {
            const recorded = recordedInstances(
                status,
                instances.map((i) => i.id),
            );
            return html`<div class="actions">
                ${recorded.map(
                    (id) => html`<button class="btn" ?disabled=${!!this.busy} @click=${() => this.exportRecording(id)}>
                        <azd-icon .path=${mdiEyeOutline}></azd-icon>${
                            recorded.length > 1
                                ? i18n.t("recording.export_instance", { name: this.instanceName(instances, id) })
                                : i18n.t("recording.export")
                        }
                    </button>`,
                )}
                <button class="btn secondary" ?disabled=${!!this.busy} @click=${() => this.releaseRecording(status)}>
                    <azd-icon .path=${mdiShieldAlertOutline}></azd-icon>${i18n.t("recording.release")}
                </button>
            </div>`;
        }
        const form = this.recForm ?? this.recDefaults(status, instances);
        const max = status.limits.max_duration_h;
        const chosen = [...form.devices.values()].reduce((sum, set) => sum + set.size, 0);
        return html`<form @submit=${(e: Event) => this.startRecording(e, status, form)}>
            <label class="field"
                >${i18n.t("recording.duration")} (${i18n.t("unit.hours")})<input
                    type="number"
                    name="duration_h"
                    min="1"
                    max=${max}
                    step="1"
                    required
                    .value=${form.duration}
                    @input=${(e: Event) => {
                        this.recForm = { ...form, duration: inputValue(e) };
                    }}
                /><span class="hint"
                    >${i18n.t("recording.duration_hint", { max: i18n.number(max), default: i18n.number(status.limits.default_duration_h) })}</span
                ></label
            >
            <label class="field"
                >${i18n.t("recording.scope")}
                <select @change=${(e: Event) => (this.recForm = { ...form, scope: inputValue(e) as Scope })}>
                    ${options(
                        [
                            ["all", i18n.t("recording.scope_all")],
                            ["selected", i18n.t("recording.scope_choose")],
                        ],
                        form.scope,
                    )}
                </select></label
            >
            ${form.scope === "selected" ? this.renderRecordingPicker(form, instances, chosen) : nothing}
            <p class="full muted small">
                ${i18n.t("recording.limit_hint", {
                    limit: status.max_bytes === null ? i18n.t("value.missing") : i18n.bytes(status.max_bytes),
                })}
            </p>
            <div class="full actions">
                <button class="btn" type="submit" ?disabled=${!!this.busy || (form.scope === "selected" && chosen === 0)}>
                    <azd-icon .path=${mdiRecordRec}></azd-icon>${i18n.t("recording.start")}
                </button>
            </div>
        </form>`;
    }

    private renderRecordingPicker(form: RecordingForm, instances: InstanceConfig[], chosen: number): TemplateResult {
        const { i18n } = this.ctx;
        return html`<div class="full stack">
            ${
                instances.length > 1
                    ? html`<label class="field"
                          >${i18n.t("export.instance")}
                          <select @change=${(e: Event) => (this.recForm = { ...form, instanceId: inputValue(e) })}>
                              ${options(
                                  instances.map((i) => [i.id, i.name]),
                                  form.instanceId,
                              )}
                          </select></label
                      >`
                    : nothing
            }
            <azd-device-picker
                .i18n=${i18n}
                .devices=${this.devicesOf(form.instanceId)}
                .selected=${form.devices.get(form.instanceId) ?? new Set<string>()}
                @selection-changed=${(e: CustomEvent<Set<string>>) => {
                    const devices = new Map(form.devices);
                    devices.set(form.instanceId, e.detail);
                    this.recForm = { ...form, devices };
                }}
            ></azd-device-picker>
            <p class="muted small">${i18n.t("recording.chosen", { count: i18n.number(chosen) })}</p>
        </div>`;
    }

    private async recordingAction(
        kind: "start" | "stop" | "discard",
        command: string,
        params: Record<string, unknown>,
        done: string,
    ): Promise<void> {
        if (this.busy) return;
        this.recMessage = null;
        await this.whileBusy(async () => {
            try {
                await this.ctx.platform.client.call<RecordingStatus>(command, params);
                this.recMessage = { kind: "ok", text: done };
                this.recForm = null;
            } catch (err) {
                this.recMessage = { kind: "error", text: describeError(this.ctx.i18n, err) };
            }
        }, kind);
        await this.recordingSource()?.refresh();
    }

    private async startRecording(event: Event, status: RecordingStatus, form: RecordingForm): Promise<void> {
        event.preventDefault();
        const { i18n } = this.ctx;
        const hours = Number(form.duration);
        if (!Number.isInteger(hours) || hours < 1 || hours > status.limits.max_duration_h) {
            this.recMessage = {
                kind: "error",
                text: i18n.t("recording.duration_hint", {
                    max: i18n.number(status.limits.max_duration_h),
                    default: i18n.number(status.limits.default_duration_h),
                }),
            };
            return;
        }
        const params: Record<string, unknown> = { duration_h: hours };
        if (form.scope === "selected") {
            params.devices = [...form.devices].flatMap(([instance_id, set]) =>
                [...set].map((ieee) => ({ instance_id, ieee })),
            );
        }
        await this.recordingAction("start", "recording/start", params, i18n.t("recording.started"));
    }

    private async stopRecording(status: RecordingStatus): Promise<void> {
        const { i18n } = this.ctx;
        const ok = await ask(this.ctx, {
            title: i18n.t("recording.stop_title"),
            text: i18n.t("recording.stop_text", { days: i18n.number(status.limits.keep_days) }),
            confirm: i18n.t("recording.stop"),
        });
        if (!ok) return;
        await this.recordingAction("stop", "recording/stop", {}, i18n.t("recording.stopped"));
    }

    private async releaseRecording(status: RecordingStatus): Promise<void> {
        const { i18n } = this.ctx;
        const ok = await ask(this.ctx, {
            title: i18n.t("recording.release_title"),
            text: i18n.t("recording.release_text"),
            notes:
                status.keep_until !== null
                    ? [i18n.t("recording.release_note", { time: i18n.dateTime(status.keep_until) })]
                    : undefined,
            confirm: i18n.t("recording.release"),
            danger: true,
        });
        if (!ok) return;
        await this.recordingAction("discard", "recording/discard", {}, i18n.t("recording.released"));
        if (this.form?.origin === "recording") this.patch({ origin: "live" });
    }

    private exportRecording(instanceId: string): void {
        this.patch({ instanceId, origin: "recording", scope: "all", devices: new Set() });
        void this.updateComplete.then(() => {
            this.renderRoot.querySelector("#export")?.scrollIntoView({ block: "start" });
        });
    }

    // -- export ----------------------------------------------------------------------------

    private formDefaults(instances: InstanceConfig[]): ExportForm {
        return {
            instanceId: this.ctx.instanceId ?? instances[0]?.id ?? "",
            origin: "live",
            period: "24h",
            scope: "all",
            devices: new Set(),
            data: new Set(EXPORT_DATA_KINDS),
            presence: false,
            switching: false,
            time: "relative",
            resolution: "auto",
        };
    }

    private currentForm(): ExportForm {
        return this.form ?? this.formDefaults(this.ctx.store.instances.state.data ?? []);
    }

    /** Any change of the selection drops the preview: the download is always the previewed export. */
    private patch(values: Partial<ExportForm>): void {
        this.form = { ...this.currentForm(), ...values };
        this.selectionRun += 1;
        this.preview = null;
        this.downloaded = false;
        this.message = null;
    }

    private renderExport(instances: InstanceConfig[], recording: RecordingStatus | undefined): TemplateResult {
        const { i18n, platform } = this.ctx;
        const heading = i18n.t("export.title");
        const notice = banner("warn", mdiShieldAlertOutline, i18n.t("export.notice"), { role: "note" });
        if (!platform.canWrite) {
            return html`<azd-card id="export" .heading=${heading}>
                <div class="stack"><p class="muted">${i18n.t("export.intro")}</p><p class="muted">${i18n.t("export.read_only")}</p></div>
            </azd-card>`;
        }
        const form = this.currentForm();
        const recorded =
            recording?.state === "stopped"
                ? recordedInstances(
                      recording,
                      instances.map((i) => i.id),
                  )
                : [];
        const fromRecording = form.origin === "recording" && recorded.includes(form.instanceId);
        const allowed = fromRecording && recording?.devices ? this.recordedDevices(recording, form.instanceId) : null;
        const devices = this.devicesOf(form.instanceId)?.filter((d) => !allowed || allowed.has(d.ieee));
        const missingSelection = form.scope === "selected" && form.devices.size === 0;
        return html`<azd-card id="export" .heading=${heading}>
            <div class="stack">
                <p class="muted">${i18n.t("export.intro")}</p>
                ${notice}
                <form @submit=${(e: Event) => this.createPreview(e, fromRecording)}>
                    ${this.renderInstanceField(instances, form)}
                    <label class="field"
                        >${i18n.t("export.origin")}
                        <select @change=${(e: Event) => this.patch({ origin: inputValue(e) as Origin, devices: new Set() })}>
                            <option value="live" ?selected=${!fromRecording}>${i18n.t("export.origin.live")}</option>
                            ${
                                recorded.includes(form.instanceId)
                                    ? html`<option value="recording" ?selected=${fromRecording}>${i18n.t("export.origin.recording")}</option>`
                                    : nothing
                            }
                        </select></label
                    >
                    ${fromRecording ? this.renderRecordingRange(recording) : this.renderPeriodField(form)}
                    <label class="field"
                        >${i18n.t("export.devices")}
                        <select @change=${(e: Event) => this.patch({ scope: inputValue(e) as Scope })}>
                            ${options(
                                [
                                    ["all", i18n.t(fromRecording ? "export.devices.recorded" : "export.devices.all")],
                                    ["selected", i18n.t("export.devices.selected")],
                                ],
                                form.scope,
                            )}
                        </select><span class="hint">${i18n.t("export.coordinator_hint")}</span></label
                    >
                    ${
                        form.scope === "selected"
                            ? html`<div class="full">
                                  <azd-device-picker
                                      .i18n=${i18n}
                                      .devices=${devices}
                                      .selected=${form.devices}
                                      @selection-changed=${(e: CustomEvent<Set<string>>) => this.patch({ devices: e.detail })}
                                  ></azd-device-picker>
                              </div>`
                            : nothing
                    }
                    <fieldset class="full">
                        <legend>${i18n.t("export.data")}</legend>
                        <div class="kinds">
                            ${this.kindsOf(form.instanceId).map(
                                (kind) => html`<label class="check"
                                    ><input
                                        type="checkbox"
                                        .checked=${form.data.has(kind)}
                                        @change=${(e: Event) => {
                                            const data = new Set(form.data);
                                            if (inputChecked(e)) data.add(kind);
                                            else data.delete(kind);
                                            this.patch({ data });
                                        }}
                                    /><span>${i18n.t(`export.data.${kind}`)}</span></label
                                >`,
                            )}
                        </div>
                    </fieldset>
                    <fieldset class="full">
                        <legend>${i18n.t("export.privacy")}</legend>
                        ${(["presence", "switching"] as const).map(
                            (key) => html`<label class="check"
                                ><input
                                    type="checkbox"
                                    name="include_${key}"
                                    .checked=${form[key]}
                                    @change=${(e: Event) => this.patch({ [key]: inputChecked(e) })}
                                /><span>${i18n.t(`export.${key}`)}<span class="hint">${i18n.t(`export.${key}_hint`)}</span></span></label
                            >`,
                        )}
                    </fieldset>
                    <label class="field"
                        >${i18n.t("export.time")}
                        <select @change=${(e: Event) => this.patch({ time: inputValue(e) as ExportForm["time"] })}>
                            ${options(
                                (["relative", "absolute"] as const).map((t) => [t, i18n.t(`export.time.${t}`)]),
                                form.time,
                            )}
                        </select></label
                    >
                    <label class="field"
                        >${i18n.t("export.resolution")}
                        <select @change=${(e: Event) => this.patch({ resolution: inputValue(e) as ExportForm["resolution"] })}>
                            ${options(
                                (["auto", "5m", "1h"] as const).map((r) => [r, i18n.t(`export.resolution.${r}`)]),
                                form.resolution,
                            )}
                        </select></label
                    >
                    ${this.renderActions(form, missingSelection)}
                </form>
                ${this.busy === "preview" ? html`<p class="muted" aria-busy="true" role="status">${i18n.t("export.generating")}</p>` : nothing}
                ${this.message ? html`<p class=${this.message.kind === "error" ? "error-box" : ""} role=${this.message.kind === "error" ? "alert" : "status"}>${this.message.text}</p>` : nothing}
                ${this.preview ? this.renderPreview(this.preview, recording) : nothing}
            </div>
        </azd-card>`;
    }

    /** Sections the network of the instance has; ZHA has no groups and no messages to replay. */
    private kindsOf(instanceId: string): ExportDataKind[] {
        const instance = this.ctx.store.status.state.data?.instances.find((i) => i.id === instanceId);
        return EXPORT_DATA_KINDS.filter((k) => !(isZha(instance) && (k === "groups" || k === "messages")));
    }

    private chosenKinds(form: ExportForm): ExportDataKind[] {
        return this.kindsOf(form.instanceId).filter((k) => form.data.has(k));
    }

    /** Choice of the instance, only with more than one. */
    private renderInstanceField(instances: InstanceConfig[], form: ExportForm): TemplateResult | typeof nothing {
        if (instances.length <= 1) return nothing;
        return html`<label class="field"
            >${this.ctx.i18n.t("export.instance")}
            <select @change=${(e: Event) => this.patch({ instanceId: inputValue(e), devices: new Set() })}>
                ${options(
                    instances.map((i) => [i.id, i.name]),
                    form.instanceId,
                )}
            </select></label
        >`;
    }

    /** An export from the recording covers its whole time; no period to choose. */
    private renderRecordingRange(recording: RecordingStatus | undefined): TemplateResult {
        const { i18n } = this.ctx;
        return html`<p class="muted small full">
            ${i18n.t("export.recording_range", {
                from: recording?.started_at ? i18n.dateTime(recording.started_at) : i18n.t("value.missing"),
                to: recording?.stopped_at ? i18n.dateTime(recording.stopped_at) : i18n.t("value.missing"),
            })}
        </p>`;
    }

    private renderPeriodField(form: ExportForm): TemplateResult {
        const { i18n } = this.ctx;
        return html`<label class="field"
            >${i18n.t("export.period")}
            <select @change=${(e: Event) => this.patch({ period: inputValue(e) as ExportPeriod })}>
                ${options(
                    EXPORT_PERIODS.map((p) => [p, i18n.t(`export.period.${p}`)]),
                    form.period,
                )}
            </select></label
        >`;
    }

    private renderActions(form: ExportForm, missingSelection: boolean): TemplateResult {
        const { i18n } = this.ctx;
        return html`<div class="full actions">
            <button
                class="btn"
                type="submit"
                ?disabled=${!!this.busy || this.chosenKinds(form).length === 0 || missingSelection || !form.instanceId}
                aria-busy=${this.busy === "preview" ? "true" : "false"}
            >
                <azd-icon .path=${mdiEyeOutline}></azd-icon>${i18n.t("export.preview")}
            </button>
            ${this.chosenKinds(form).length === 0 ? html`<span class="muted small">${i18n.t("export.data_none")}</span>` : nothing}
            ${missingSelection ? html`<span class="muted small">${i18n.t("export.devices_none")}</span>` : nothing}
        </div>`;
    }

    private recordedDevices(recording: RecordingStatus, instanceId: string): Set<string> {
        return new Set((recording.devices ?? []).filter(([i]) => i === instanceId).map(([, ieee]) => ieee));
    }

    private params(form: ExportForm, fromRecording: boolean): Record<string, unknown> {
        const params: Record<string, unknown> = {
            instance_id: form.instanceId,
            data: this.chosenKinds(form),
            include_presence: form.presence,
            include_switching: form.switching,
            time: form.time,
            statistics_resolution: form.resolution,
            format: "json",
        };
        if (form.scope === "selected") params.devices = [...form.devices];
        // A preview must not end the protection of the recording; that is a separate step.
        if (fromRecording) params.release = false;
        else params.period = form.period;
        return params;
    }

    private async createPreview(event: Event, fromRecording: boolean): Promise<void> {
        event.preventDefault();
        if (this.busy) return;
        const form = this.currentForm();
        const run = this.selectionRun;
        this.preview = null;
        this.downloaded = false;
        this.message = null;
        await this.whileBusy(async () => {
            try {
                const doc = await this.ctx.platform.client.call<ExportDocument>(
                    fromRecording ? "recording/export" : "export/create",
                    this.params(form, fromRecording),
                    { timeoutMs: EXPORT_TIMEOUT_MS },
                );
                // The selection changed while the export was generated: this one no longer fits.
                if (run !== this.selectionRun) return;
                const json = JSON.stringify(doc);
                const pretty = JSON.stringify(doc, null, 2);
                this.preview = {
                    shown: pretty.length > PREVIEW_CHARS ? pretty.slice(0, PREVIEW_CHARS) : pretty,
                    cut: pretty.length > PREVIEW_CHARS,
                    doc,
                    json,
                    bytes: new Blob([json]).size,
                    origin: fromRecording ? "recording" : "live",
                    instanceId: form.instanceId,
                };
            } catch (err) {
                if (run === this.selectionRun)
                    this.message = { kind: "error", text: describeError(this.ctx.i18n, err) };
            }
        }, "preview");
    }

    /** Size of every chosen data section of the export. */
    private dataFacts(doc: ExportDocument): Fact[] {
        const { i18n } = this.ctx;
        const count = (value: number) => i18n.number(value);
        const devices = doc.devices ?? [];
        const removed = devices.filter((d) => d.time_series === "removed").length;
        const summarized = devices.filter((d) => d.time_series === "summary_only").length;
        const points = (doc.observations ?? []).reduce((sum, s) => sum + s.points.length, 0);
        const sections = doc.selection.data;
        const has = (kind: string) => sections.includes(kind);
        return (
            [
                [
                    "devices",
                    html`${count(devices.length)}${removed ? html`; ${i18n.t("export.fact.removed", { count: count(removed) })}` : nothing}${
                        summarized ? html`; ${i18n.t("export.fact.summarized", { count: count(summarized) })}` : nothing
                    }`,
                ],
                ["groups", count(doc.groups?.length ?? 0)],
                [
                    "observations",
                    i18n.t("export.fact.series", {
                        series: count(doc.observations?.length ?? 0),
                        points: count(points),
                    }),
                ],
                [
                    "statistics",
                    i18n.t("export.fact.series_only", { series: count(doc.statistics?.series.length ?? 0) }),
                ],
                ["events", i18n.withUnit(doc.events?.length ?? 0, "unit.events")],
                ["messages", i18n.t("export.fact.messages", { count: count(doc.messages?.items.length ?? 0) })],
            ] as const
        ).map(([kind, value]) => has(kind) && ([i18n.t(`export.data.${kind}`), value] as const));
    }

    private renderPreview(preview: Preview, recording: RecordingStatus | undefined): TemplateResult {
        const { i18n } = this.ctx;
        const doc = preview.doc;
        const count = (value: number) => i18n.number(value);
        const omitted = Object.values(doc.omitted ?? {}).reduce((sum, n) => sum + n, 0);
        const span = doc.time.end - doc.time.start;
        return html`<section class="stack" aria-label=${i18n.t("export.preview_title")}>
            <h3>${i18n.t("export.preview_title")}</h3>
            ${facts([
                [
                    i18n.t("export.fact.period"),
                    doc.time.mode === "relative"
                        ? i18n.t("export.fact.period_relative", { duration: this.duration(span) })
                        : `${i18n.dateTime(doc.time.start)} – ${i18n.dateTime(doc.time.end)}`,
                ],
                [i18n.t("export.fact.origin"), i18n.t(`export.origin.${preview.origin}`)],
                ...this.dataFacts(doc),
                [
                    i18n.t("export.privacy"),
                    `${i18n.t(`export.fact.presence.${doc.selection.presence_sensitive === "included" ? "included" : "removed"}`)}; ${i18n.t(`export.fact.switching.${doc.selection.switching === "included" ? "included" : "summary_only"}`)}`,
                ],
                [i18n.t("export.fact.omitted"), i18n.t("export.fact.omitted_count", { count: count(omitted) })],
                [i18n.t("export.fact.size"), i18n.bytes(preview.bytes)],
            ])}
            ${
                doc.truncated?.length
                    ? html`<div class="banner warn" role="status">${i18n.t("export.truncated", { sections: doc.truncated.join(", ") })}</div>`
                    : nothing
            }
            ${banner("warn", mdiShieldAlertOutline, i18n.t("export.notice"), { role: "note" })}
            <pre tabindex="0" aria-label=${i18n.t("export.json")} data-preview>${preview.shown}</pre>
            ${preview.cut ? html`<p class="muted small">${i18n.t("export.preview_cut", { shown: count(PREVIEW_CHARS) })}</p>` : nothing}
            <div class="actions">
                <button class="btn" ?disabled=${!!this.busy} @click=${() => this.download(preview)}>
                    <azd-icon .path=${mdiDownload}></azd-icon>${i18n.t("export.download")}
                </button>
                ${this.downloaded ? html`<span role="status">${i18n.t("export.downloaded")}</span>` : nothing}
            </div>
            ${
                this.downloaded && preview.origin === "recording" && recording?.state === "stopped"
                    ? html`<p class="muted">${i18n.t("export.recording_release_hint")}</p>`
                    : nothing
            }
        </section>`;
    }

    private async download(preview: Preview): Promise<void> {
        await this.whileBusy(async () => {
            try {
                const { blob, name } = await packDownload(preview.json);
                const url = URL.createObjectURL(blob);
                const link = document.createElement("a");
                link.href = url;
                link.download = name;
                link.style.display = "none";
                document.body.append(link);
                link.click();
                link.remove();
                // The browser has taken the file once the click is handled.
                setTimeout(() => URL.revokeObjectURL(url), 60_000);
                this.downloaded = true;
            } catch (err) {
                this.message = { kind: "error", text: describeError(this.ctx.i18n, err) };
            }
        }, "download");
    }
}
