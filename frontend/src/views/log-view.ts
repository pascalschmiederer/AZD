// "Z2M-Log": the last lines of the Zigbee2MQTT log of one
// instance. Only with the write permission: the lines carry MQTT payloads, and the
// core refuses them to readers. The core keeps the last lines, so they are there again
// after a reload. Level and text filters change only what is shown here, never the
// level of Zigbee2MQTT. New lines are fetched every second and appended in one go, so
// even 1,000 lines per second do not block the page; reading older lines pauses the
// automatic scrolling until "Zum neuesten".

import { css, html, nothing, type PropertyValues, type TemplateResult, unsafeCSS } from "lit";
import { live } from "lit/directives/live.js";
import type { LogLine, LogPage } from "../api/log-types.ts";
import type { InstanceStatus } from "../api/types.ts";
import { LOG_BOX_CSS, LogBox, logLineElement } from "../components/log-box.ts";
import { SafeElement } from "../components/safe-element.ts";
import { instancesWith } from "../context.ts";
import { mdiArrowDown } from "../icons.ts";
import { shared } from "../styles.ts";
import { callErrorText } from "./actions.ts";

const POLL_MS = 1_000;
/** Lines kept on the page (the core keeps 1,000 per instance). */
const KEEP = 2_000;
/** Lines in the box while following. */
const SHOWN = 1_000;
export const LOG_LEVELS = ["debug", "info", "warning", "error"] as const;

/** Whether a line passes the display filter (minimum level and text). */
export function lineVisible(line: LogLine, minLevel: string, text: string): boolean {
    const rank = (level: string) => {
        const index = LOG_LEVELS.indexOf((level === "warn" ? "warning" : level) as (typeof LOG_LEVELS)[number]);
        return index < 0 ? 1 : index;
    };
    if (rank(line.level) < rank(minLevel)) return false;
    return text === "" || line.message.toLowerCase().includes(text.toLowerCase());
}

export class AzdLogView extends SafeElement {
    static override properties = {
        ...SafeElement.properties,
        minLevel: { state: true },
        text: { state: true },
        follow: { state: true },
        unread: { state: true },
        loaded: { state: true },
        problem: { state: true },
        gap: { state: true },
        chosen: { state: true },
    };
    minLevel = "debug";
    text = "";
    follow = true;
    unread = 0;
    loaded = false;
    problem: string | null = null;
    gap = false;
    /** Instance picked in the view when the header shows all. */
    chosen = "";

    private lines: LogLine[] = [];
    private cursor = 0;
    private timer: ReturnType<typeof setInterval> | null = null;
    private reading = false;
    private instanceOf = "";
    private readonly box = new LogBox(
        (line) =>
            logLineElement(
                line,
                new Date(line.at).toLocaleTimeString(this.ctx.i18n.language),
                this.ctx.i18n.textOr(`log.level.${line.level}`, line.level),
                this.ctx.i18n.t("log.values_hidden"),
            ),
        (state) => {
            this.follow = state.follow;
            this.unread = state.unread;
        },
        SHOWN,
    );

    static override styles = [
        shared,
        unsafeCSS(LOG_BOX_CSS),
        css`
            .logbox {
                height: calc(100dvh - 300px);
                min-height: 240px;
            }
            .toolbar {
                display: flex;
                flex-wrap: wrap;
                gap: 8px 12px;
                align-items: flex-end;
                margin-bottom: 12px;
            }
            .toolbar label.field {
                flex: 1 1 180px;
                min-width: 0;
            }
            .state {
                display: flex;
                flex-wrap: wrap;
                gap: 8px;
                align-items: center;
                margin-bottom: 8px;
                min-height: 40px;
            }
        `,
    ];

    override connectedCallback(): void {
        super.connectedCallback();
        this.timer = setInterval(() => void this.read(), POLL_MS);
    }

    override disconnectedCallback(): void {
        super.disconnectedCallback();
        if (this.timer) clearInterval(this.timer);
        this.timer = null;
        this.box.detach();
    }

    private instances(): InstanceStatus[] {
        return instancesWith(this.ctx, "backend_log");
    }

    private instanceId(): string {
        const all = this.instances();
        const wanted = this.ctx.instanceId ?? this.chosen;
        return all.some((i) => i.id === wanted) ? wanted : (all[0]?.id ?? "");
    }

    protected override updated(changed: PropertyValues): void {
        super.updated(changed);
        this.box.attach(this.renderRoot.querySelector<HTMLElement>(".logbox"));
        const id = this.instanceId();
        if (id && id !== this.instanceOf) {
            // Other instance: start from its buffer.
            this.instanceOf = id;
            this.lines = [];
            this.cursor = 0;
            this.loaded = false;
            this.box.replace([]);
            void this.read();
        }
    }

    private async read(): Promise<void> {
        const id = this.instanceOf;
        if (!id || this.reading || !this.ctx || !this.ctx.platform.canWrite) return;
        this.reading = true;
        try {
            const page = await this.ctx.platform.client.call<LogPage>("log/list", {
                instance_id: id,
                after: this.cursor,
            });
            if (id !== this.instanceOf) return;
            this.problem = null;
            this.cursor = page.next;
            if (page.gap && this.loaded) this.gap = true;
            this.lines.push(...page.lines);
            if (this.lines.length > KEEP) this.lines.splice(0, this.lines.length - KEEP);
            const shown = page.lines.filter((l) => lineVisible(l, this.minLevel, this.text));
            if (this.loaded) this.box.append(shown);
            else this.box.replace(shown);
            this.loaded = true;
        } catch (err) {
            this.problem = callErrorText(this.ctx, err);
        } finally {
            this.reading = false;
        }
    }

    private refilter(): void {
        this.box.replace(this.lines.filter((l) => lineVisible(l, this.minLevel, this.text)));
    }

    protected renderSafe(): TemplateResult {
        const { i18n } = this.ctx;
        if (!this.ctx.platform.canWrite)
            return html`<p class="banner info" role="status">${i18n.t("log.write_only")}</p>`;
        const instances = this.instances();
        if (!this.ctx.store.status.state.data)
            return html`<p class="muted" aria-busy="true">${i18n.t("state.loading")}</p>`;
        if (instances.length === 0) return html`<p class="muted">${i18n.t("devices.no_instances")}</p>`;
        const id = this.instanceId();
        const level = instances.find((i) => i.id === id)?.bridge?.log_level ?? null;
        return html`<div class="toolbar">
                ${
                    instances.length > 1 && !this.ctx.instanceId
                        ? html`<label class="field"
                              >${i18n.t("header.instance")}
                              <select
                                  .value=${live(id)}
                                  @change=${(e: Event) => {
                                      this.chosen = (e.target as HTMLSelectElement).value;
                                  }}
                              >
                                  ${instances.map((i) => html`<option value=${i.id}>${i.name}</option>`)}
                              </select></label
                          >`
                        : nothing
                }
                <label class="field"
                    >${i18n.t("log.min_level")}
                    <select
                        .value=${live(this.minLevel)}
                        @change=${(e: Event) => {
                            this.minLevel = (e.target as HTMLSelectElement).value;
                            this.refilter();
                        }}
                    >
                        ${LOG_LEVELS.map((l) => html`<option value=${l}>${i18n.t(`log.min.${l}`)}</option>`)}
                    </select></label
                >
                <label class="field"
                    >${i18n.t("log.search")}
                    <input
                        type="search"
                        .value=${live(this.text)}
                        @input=${(e: Event) => {
                            this.text = (e.target as HTMLInputElement).value;
                            this.refilter();
                        }}
                    />
                </label>
            </div>
            <p class="hint">
                ${i18n.t("log.hint", {
                    level: level ? i18n.textOr(`log.level.${level}`, level) : i18n.t("value.missing"),
                })}
            </p>
            <div class="state">
                ${
                    this.follow
                        ? html`<span class="muted small">${i18n.t("log.following")}</span>`
                        : html`<span class="chip" role="status">${i18n.t("log.paused", { count: this.unread })}</span>
                              <button class="btn secondary" @click=${() => this.box.latest()}>
                                  <azd-icon .path=${mdiArrowDown}></azd-icon>${i18n.t("log.latest")}
                              </button>`
                }
                ${this.gap ? html`<span class="muted small">${i18n.t("log.gap")}</span>` : nothing}
            </div>
            ${this.problem ? html`<p class="error-box" role="alert">${this.problem}</p>` : nothing}
            ${this.loaded ? nothing : html`<p class="muted" aria-busy="true">${i18n.t("state.loading")}</p>`}
            <div class="logbox" role="log" aria-label=${i18n.t("log.lines")} tabindex="0"></div>`;
    }
}
