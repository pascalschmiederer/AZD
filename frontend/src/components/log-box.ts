// Live log box of the log view. Lines are appended to the DOM as they come, never re-rendered: re-rendering
// resets the scroll position and was why "Follow" did nothing in the earlier panel.
// Scrolling up pauses following and counts unread lines; "latest" resumes. While
// paused nothing is trimmed above the reader (only far beyond the limit, and then with
// the scroll position kept). Messages are set as text, never as HTML.

import type { LogLine } from "../api/log-types.ts";

export interface LogBoxState {
    follow: boolean;
    unread: number;
}

/** Distance to the bottom (px) that still counts as "at the newest line". */
const AT_BOTTOM_PX = 24;

export class LogBox {
    follow = true;
    unread = 0;
    private box: HTMLElement | null = null;
    private readonly onScroll = () => this.scrolled();

    private readonly render: (line: LogLine) => HTMLElement;
    private readonly changed: (state: LogBoxState) => void;
    /** Lines kept while following; while paused up to five times as many. */
    private readonly max: number;

    constructor(render: (line: LogLine) => HTMLElement, changed: (state: LogBoxState) => void, max: number) {
        this.render = render;
        this.changed = changed;
        this.max = max;
    }

    /** Use ``box`` (the scroll container); call again when it was re-created. */
    attach(box: HTMLElement | null): void {
        if (box === this.box) return;
        this.box?.removeEventListener("scroll", this.onScroll);
        this.box = box;
        box?.addEventListener("scroll", this.onScroll, { passive: true });
    }

    detach(): void {
        this.attach(null);
    }

    /** Show ``lines`` instead of the current ones (filter changed, first load). */
    replace(lines: LogLine[]): void {
        const box = this.box;
        if (!box) return;
        box.replaceChildren();
        this.unread = 0;
        this.add(lines.slice(-this.max));
        this.toBottom();
        this.report();
    }

    /** Append new lines; while paused they only raise the unread counter. */
    append(lines: LogLine[]): void {
        if (lines.length === 0 || !this.box) return;
        this.add(lines);
        if (this.follow) {
            this.trim(this.max);
            this.toBottom();
        } else {
            this.unread += lines.length;
            this.trim(this.max * 5);
        }
        this.report();
    }

    /** "Zum neuesten": jump to the end and follow again. */
    latest(): void {
        this.follow = true;
        this.unread = 0;
        this.trim(this.max);
        this.toBottom();
        this.report();
    }

    private add(lines: LogLine[]): void {
        const box = this.box;
        if (!box) return;
        const fragment = document.createDocumentFragment();
        for (const line of lines) fragment.append(this.render(line));
        box.append(fragment);
    }

    private trim(limit: number): void {
        const box = this.box;
        if (!box) return;
        const extra = box.childElementCount - limit;
        if (extra <= 0) return;
        const before = box.scrollHeight;
        for (let i = 0; i < extra; i++) box.firstElementChild?.remove();
        if (!this.follow) {
            // Keep the reader's text where it is.
            box.scrollTop -= before - box.scrollHeight;
        }
    }

    private toBottom(): void {
        const box = this.box;
        if (!box) return;
        box.scrollTop = box.scrollHeight;
    }

    private scrolled(): void {
        const box = this.box;
        if (!box) return;
        const atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < AT_BOTTOM_PX;
        if (this.follow && !atBottom) {
            this.follow = false;
            this.report();
        } else if (!this.follow && atBottom) {
            this.follow = true;
            this.unread = 0;
            this.report();
        }
    }

    private report(): void {
        this.changed({ follow: this.follow, unread: this.unread });
    }
}

/** One log line as DOM: time, level and the message as plain text. */
/** Placeholder the core puts in place of device values (azd_core.z2m_log.HIDDEN). */
export const HIDDEN_VALUES = "<values hidden>";

export function logLineElement(line: LogLine, time: string, level: string, hidden = HIDDEN_VALUES): HTMLElement {
    const row = document.createElement("div");
    row.className = `line lvl-${line.level}`;
    const at = document.createElement("span");
    at.className = "at";
    at.textContent = time;
    const lvl = document.createElement("span");
    lvl.className = "lvl";
    lvl.textContent = level;
    const message = document.createElement("span");
    message.className = "msg";
    message.textContent = line.message.replaceAll(HIDDEN_VALUES, hidden);
    row.append(at, " ", lvl, " ", message);
    return row;
}

/** Styles of the log box (used inside the components' shadow roots). */
export const LOG_BOX_CSS = `
    .logbox {
        overflow: auto;
        overscroll-behavior: contain;
        font-family: var(--code-font-family, ui-monospace, "Roboto Mono", monospace);
        font-size: 0.8rem;
        line-height: 1.45;
        padding: 8px;
        border-radius: 8px;
        border: 1px solid var(--divider-color, #e0e0e0);
        background: var(--secondary-background-color, #f5f5f5);
        color: var(--primary-text-color, #212121);
    }
    /* Colour only as a border: coloured text on the grey box would be too faint. */
    .logbox .line {
        white-space: pre-wrap;
        overflow-wrap: anywhere;
        padding: 1px 0 1px 6px;
        border-left: 3px solid transparent;
    }
    .logbox .at {
        color: var(--secondary-text-color, #616161);
    }
    .logbox .lvl {
        font-weight: 600;
    }
    .logbox .lvl-error {
        border-left-color: var(--error-color, #db4437);
    }
    .logbox .lvl-warning,
    .logbox .lvl-warn {
        border-left-color: var(--warning-color, #ffa600);
    }
`;
