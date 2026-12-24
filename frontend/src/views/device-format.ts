// Small display helpers shared by the device views. They only translate values the core
// delivered; nothing is computed or judged here (the battery flag comes from the core).

import { html, type TemplateResult } from "lit";
import type { Translator } from "../i18n.ts";
import type { Tone } from "../status-model.ts";

/** Longer texts are shortened and can be expanded. */
export const TRUNCATE_AT = 28;

export function dot(tone: Tone): TemplateResult {
    return html`<span class="dot ${tone}"></span>`;
}

export function availabilityTone(value: string | null | undefined): Tone {
    if (value === "online") return "ok";
    if (value === "offline") return "bad";
    return "unknown";
}

export function availabilityText(i18n: Translator, value: string | null | undefined): string {
    return i18n.t(`device.availability.${value === "online" || value === "offline" ? value : "unknown"}`);
}

export function typeText(i18n: Translator, type: string | null | undefined): string {
    if (type === "Router" || type === "EndDevice" || type === "Coordinator") return i18n.t(`device.type.${type}`);
    return i18n.t("value.missing");
}

/** Zigbee2MQTT power sources with a translation; anything else is shown as delivered. */
const POWER_SOURCES: Record<string, string> = {
    Battery: "battery",
    "Mains (single phase)": "mains",
    "Mains (3 phase)": "mains3",
    "DC Source": "dc",
    "Emergency mains constantly powered": "emergency",
    "Emergency mains and transfer switch": "emergency",
    Unknown: "unknown",
};

export function powerText(i18n: Translator, value: string): string {
    const key = POWER_SOURCES[value];
    return key ? i18n.t(`device.power.${key}`) : value;
}

const INTERVIEW_STATES = new Set(["PENDING", "IN_PROGRESS", "SUCCESSFUL", "FAILED"]);

export function interviewText(i18n: Translator, value: string): string {
    return INTERVIEW_STATES.has(value) ? i18n.t(`device.interview.${value}`) : value;
}

/** Missing value: a dash with the reason as text for screen readers, never 0. */
export function missing(i18n: Translator): TemplateResult {
    return html`<span class="muted" title=${i18n.t("value.missing")}>–<span class="visually-hidden"
            >${i18n.t("value.missing")}</span
        ></span>`;
}

export function deviceName(i18n: Translator, name: string | null | undefined, ieee: string): string {
    return name ?? i18n.t("device.unnamed", { ieee });
}

export function sourceText(i18n: Translator, source: string | null | undefined): string {
    if (!source) return i18n.t("source_of.none");
    return i18n.textOr(`source_of.${source}`, source);
}

export function age(
    i18n: Translator,
    at: number | null | undefined,
    now: number = Date.now(),
    title?: (time: string) => string,
): TemplateResult {
    if (!at) return missing(i18n);
    const time = i18n.dateTime(at);
    return html`<time datetime=${new Date(at).toISOString()} title=${title ? title(time) : time}>${i18n.ago(at, now)}</time>`;
}

/** "Zuletzt gesehen" with the source of the time in the tooltip. */
export function lastSeen(
    i18n: Translator,
    at: number | null | undefined,
    source: string | null | undefined,
): TemplateResult {
    return age(i18n, at, Date.now(), (time) =>
        source
            ? i18n.t("device.last_seen_title", { time, source: sourceText(i18n, source) })
            : i18n.t("device.last_seen_title_unknown", { time }),
    );
}

export function chip(tone: Tone | "info", text: string, icon?: string): TemplateResult {
    return html`<span class="chip ${tone}"
        >${icon ? html`<azd-icon .path=${icon}></azd-icon>` : dot(tone === "info" ? "unknown" : tone)}${text}</span
    >`;
}
