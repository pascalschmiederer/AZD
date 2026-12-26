// Tab "Verlauf" of the device page: what happened to the device in the page's period,
// newest first. Every entry comes from device/history of the core (events, rating
// changes, availability, route and parent changes, joins, tests); this view only words
// them. Nothing is sent.

import { css, html, nothing, type TemplateResult } from "lit";
import type { DeviceHistory, HistoryEntry, TablesChangedEntry, TestEntry } from "../api/device-history-types.ts";
import type { MetricPeriod } from "../api/metrics-types.ts";
import type { RouteNode } from "../api/routing-types.ts";
import { appLink } from "../components/links.ts";
import { SafeElement } from "../components/safe-element.ts";
import { shared } from "../styles.ts";
import { loadingLine } from "./actions.ts";
import { codeText } from "./coordinator.ts";
import { dot } from "./device-format.ts";
import { eventSummary } from "./events.ts";
import { PERIOD_EVENT, storedPeriod } from "./metric-cards.ts";
import { chainText, nodeName } from "./routing-format.ts";

type Tone = "ok" | "warn" | "bad" | "unknown";

interface Line {
    title: string;
    text: string;
    tone: Tone;
    link?: TemplateResult;
    /** Small print below the text, such as where the entry comes from. */
    note?: string;
    suspected?: boolean;
}

const LEVEL_TONE: Record<string, Tone> = { critical: "bad", warning: "warn", normal: "ok" };

export class AzdDeviceHistory extends SafeElement {
    static override properties = {
        ...SafeElement.properties,
        instanceId: { type: String },
        ieee: { type: String },
        period: { state: true },
    };
    instanceId = "";
    ieee = "";
    /** The page's period (one control per page, in the header). */
    period: MetricPeriod = "24h";
    private readonly onPeriod = (event: Event) => {
        this.period = (event as CustomEvent<MetricPeriod>).detail;
    };

    static override styles = [
        shared,
        css`
            ul.history {
                list-style: none;
                margin: 0;
                padding: 0;
            }
            ul.history > li {
                display: grid;
                grid-template-columns: minmax(130px, auto) minmax(0, 1fr);
                gap: 2px 16px;
                padding: 10px 0;
                border-bottom: 1px solid var(--divider-color, #e0e0e0);
            }
            ul.history > li:last-child {
                border-bottom: none;
            }
            .what {
                display: flex;
                align-items: baseline;
                gap: 8px;
                min-width: 0;
            }
            .what > div {
                min-width: 0;
                overflow-wrap: anywhere;
            }
            .suspected {
                font-style: italic;
            }
            .note {
                margin: 12px 0 0;
            }
            @media (max-width: 600px) {
                ul.history > li {
                    grid-template-columns: minmax(0, 1fr);
                }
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
    }

    protected renderSafe(): TemplateResult {
        const { i18n } = this.ctx;
        const state = this.watch(
            this.ctx.store.query<DeviceHistory>("device/history", {
                instance_id: this.instanceId,
                ieee: this.ieee,
                period: this.period,
            }),
        );
        const data = state.data;
        const period = i18n.t(`metrics.period.${this.period}`);
        return html`<azd-card .heading=${i18n.t("history.title")}>
            <p class="muted small">${i18n.t("history.subtitle", { period })}</p>
            ${
                !data
                    ? loadingLine(this.ctx, state.error)
                    : data.entries.length === 0
                      ? html`<div data-empty>
                            <p>${i18n.t("history.empty")}</p>
                            <p class="muted small">${i18n.t("history.empty_help")}</p>
                        </div>`
                      : html`<ul class="history ${state.stale ? "stale" : ""}">
                            ${data.entries.map((e) => this.renderEntry(e, data.generated_at))}
                        </ul>`
            }
            ${data?.truncated ? html`<p class="muted small note">${i18n.t("history.truncated", { n: i18n.number(data.entries.length) })}</p>` : nothing}
            ${data && !data.joins_complete ? html`<p class="muted small note" data-joins-partial>${i18n.t("history.joins_partial")}</p>` : nothing}
        </azd-card>`;
    }

    private renderEntry(e: HistoryEntry, now: number): TemplateResult {
        const { i18n } = this.ctx;
        const line = this.line(e);
        return html`<li data-kind=${e.kind}>
            <div>
                <div><time datetime=${new Date(e.at).toISOString()}>${i18n.dateTime(e.at)}</time></div>
                <div class="muted small">${i18n.ago(e.at, now)}</div>
            </div>
            <div class="what">
                ${dot(line.tone)}
                <div>
                    <strong>${line.title}</strong>
                    <div class=${line.suspected ? "suspected" : ""}>
                        ${line.text}${line.suspected ? ` ${i18n.t("diag.suspected")}` : ""}
                    </div>
                    ${line.note ? html`<div class="muted small">${line.note}</div>` : nothing}
                    ${line.link ? html`<div class="small">${line.link}</div>` : nothing}
                </div>
            </div>
        </li>`;
    }

    private line(e: HistoryEntry): Line {
        const { i18n } = this.ctx;
        switch (e.kind) {
            case "event": {
                const ev = e.event;
                const d = ev.details ?? {};
                const tone =
                    ev.type === "rating_changed"
                        ? (LEVEL_TONE[String(d.to_level)] ?? "unknown")
                        : ["mass_outage", "test_failed", "pairing_failed"].includes(ev.type)
                          ? "warn"
                          : "unknown";
                // A rating change says only from what to what: the title names the event.
                const level = (v: unknown) => codeText(this.ctx, "event.level", String(v ?? ""));
                const text =
                    ev.type === "rating_changed" && d.category !== "removed"
                        ? i18n.t("history.rating.text", { from: level(d.from_level), to: level(d.to_level) })
                        : eventSummary(this.ctx, ev);
                return {
                    title: codeText(this.ctx, "event.type", ev.type),
                    text,
                    tone,
                    suspected: ev.certainty === "suspected",
                };
            }
            case "availability":
                return {
                    title: i18n.t(`history.availability.${e.state}`),
                    text: i18n.t(e.exact ? "history.availability.note" : "history.availability.found"),
                    tone: e.state === "online" ? "ok" : "warn",
                };
            case "route_changed":
                return {
                    title: i18n.t("history.route.title"),
                    text: i18n.t("history.route.text", {
                        from: chainText(i18n, e.from),
                        to: chainText(i18n, e.to),
                        hops_from: i18n.number(e.hops_from),
                        hops_to: i18n.number(e.hops_to),
                    }),
                    tone: "unknown",
                };
            case "parent_changed":
                return {
                    title: i18n.t(e.previous ? "history.parent.changed" : "history.parent.first"),
                    text: e.previous
                        ? i18n.t("history.parent.text", {
                              from: nodeName(i18n, e.previous),
                              to: nodeName(i18n, e.parent),
                          })
                        : i18n.t("history.parent.first_text", { to: nodeName(i18n, e.parent) }),
                    tone: "unknown",
                    note: e.sources.every((s) => s === "neighbor_table") ? i18n.t("history.tables.time") : undefined,
                };
            case "tables_changed":
                return this.tablesLine(e);
            case "joined":
                return {
                    title: i18n.t("history.joined.title"),
                    text: i18n.t("history.joined.text", { parent: nodeName(i18n, e.parent) }),
                    tone: "unknown",
                };
            case "test":
                return this.testLine(e);
        }
    }

    private tablesLine(e: TablesChangedEntry): Line {
        const { i18n } = this.ctx;
        const names = (nodes: RouteNode[]) => nodes.map((n) => nodeName(i18n, n)).join(", ");
        const parts = [
            e.added.length ? i18n.t("history.tables.added", { names: names(e.added) }) : "",
            e.removed.length ? i18n.t("history.tables.removed", { names: names(e.removed) }) : "",
            ...e.routes.map((r) =>
                i18n.t("history.tables.route", {
                    to: nodeName(i18n, r.destination),
                    before: nodeName(i18n, r.from),
                    now: nodeName(i18n, r.to),
                }),
            ),
        ].filter(Boolean);
        const text = parts.join(" · ");
        return {
            title: i18n.t(e.added.length || e.removed.length ? "history.tables.neighbors" : "history.tables.routing"),
            text: text.charAt(0).toLocaleUpperCase() + text.slice(1),
            tone: "unknown",
            note: i18n.t("history.tables.time"),
        };
    }

    private testLine(e: TestEntry): Line {
        const { i18n } = this.ctx;
        const link = appLink(this.ctx, { view: "tests", taskId: e.task_id }, i18n.t("history.test.open"));
        const title = codeText(this.ctx, "task.type", e.test);
        if (e.total === null || e.total === undefined || e.total === 0) {
            const why = e.task_reason?.code ?? e.state;
            return {
                title,
                text: i18n.t("history.test.no_answers", { state: codeText(this.ctx, "history.test.state", why) }),
                tone: "unknown",
                link,
            };
        }
        const counts = { answered: i18n.number(e.answered ?? 0), total: i18n.number(e.total) };
        const median =
            e.median_ms === null ? "" : i18n.t("history.test.median", { ms: i18n.withUnit(e.median_ms, "unit.ms") });
        const reason = e.reason?.code
            ? i18n.t("history.test.reason", { reason: codeText(this.ctx, "read.reason", e.reason.code) })
            : "";
        const key =
            e.passed === true
                ? "history.test.passed"
                : e.passed === false
                  ? "history.test.failed"
                  : "history.test.unrated";
        return {
            title,
            text: `${i18n.t(key, counts)}${median}${e.passed === true ? "" : reason}`,
            tone: e.passed === true ? "ok" : e.passed === false ? "warn" : "unknown",
            link,
        };
    }
}
