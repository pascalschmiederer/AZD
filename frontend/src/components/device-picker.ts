// Device selection with search for the export and the full recording.
// Lists the devices of one instance (without the coordinator, which every export
// contains) and reports the chosen IEEE addresses with a "selection-changed" event.

import { css, html, LitElement, nothing, type TemplateResult } from "lit";
import type { DeviceEntry } from "../api/types.ts";
import type { Translator } from "../i18n.ts";
import { shared } from "../styles.ts";

export class AzdDevicePicker extends LitElement {
    static override properties = {
        i18n: { attribute: false },
        devices: { attribute: false },
        selected: { attribute: false },
        disabled: { type: Boolean },
        search: { state: true },
    };
    i18n!: Translator;
    /** undefined: still loading. */
    devices: DeviceEntry[] | undefined = undefined;
    selected: ReadonlySet<string> = new Set();
    disabled = false;
    search = "";

    static override styles = [
        shared,
        css`
            .toolbar {
                margin-bottom: 8px;
            }
            ul {
                list-style: none;
                margin: 0;
                padding: 0 4px;
                max-height: 320px;
                overflow-y: auto;
                border: 1px solid var(--divider-color, #e0e0e0);
                border-radius: 8px;
            }
            li + li {
                border-top: 1px solid var(--divider-color, #e0e0e0);
            }
            label.check {
                align-items: center;
                padding: 2px 4px;
                min-width: 0;
            }
            label.check span {
                display: flex;
                flex-direction: column;
                min-width: 0;
                overflow-wrap: anywhere;
            }
            input[type="checkbox"] {
                width: 20px;
                height: 20px;
                flex: none;
            }
        `,
    ];

    private visible(): DeviceEntry[] {
        const needle = this.search.trim().toLowerCase();
        return (this.devices ?? [])
            .filter((d) => d.type !== "Coordinator")
            .filter(
                (d) =>
                    !needle ||
                    [d.name, d.ieee, d.model, d.vendor, d.description].some((v) => v?.toLowerCase().includes(needle)),
            )
            .sort((a, b) => (a.name ?? a.ieee).localeCompare(b.name ?? b.ieee));
    }

    private emit(next: Set<string>): void {
        this.dispatchEvent(new CustomEvent("selection-changed", { detail: next, bubbles: true, composed: true }));
    }

    private toggle(ieee: string, on: boolean): void {
        const next = new Set(this.selected);
        if (on) next.add(ieee);
        else next.delete(ieee);
        this.emit(next);
    }

    private setAll(list: DeviceEntry[], on: boolean): void {
        const next = new Set(this.selected);
        for (const device of list) {
            if (on) next.add(device.ieee);
            else next.delete(device.ieee);
        }
        this.emit(next);
    }

    override render(): TemplateResult {
        const i18n = this.i18n;
        if (!i18n) return html``;
        if (this.devices === undefined) return html`<p class="muted" aria-busy="true">${i18n.t("state.loading")}</p>`;
        const list = this.visible();
        const total = this.devices.filter((d) => d.type !== "Coordinator").length;
        return html`<div class="toolbar">
                <input
                    class="search"
                    type="search"
                    aria-label=${i18n.t("picker.search")}
                    placeholder=${i18n.t("picker.search")}
                    .value=${this.search}
                    @input=${(e: Event) => {
                        this.search = (e.target as HTMLInputElement).value;
                    }}
                />
                <button class="btn secondary" type="button" ?disabled=${this.disabled || list.length === 0} @click=${() => this.setAll(list, true)}>
                    ${i18n.t("picker.all")}
                </button>
                <button class="btn secondary" type="button" ?disabled=${this.disabled || list.length === 0} @click=${() => this.setAll(list, false)}>
                    ${i18n.t("picker.none")}
                </button>
                <span class="muted small" role="status">${i18n.t("picker.count", { selected: i18n.number(this.selected.size), total: i18n.number(total) })}</span>
            </div>
            ${list.length === 0 ? html`<p class="muted">${i18n.t("picker.empty")}</p>` : nothing}
            ${
                list.length
                    ? html`<ul>
                          ${list.map(
                              (d) => html`<li>
                                  <label class="check"
                                      ><input
                                          type="checkbox"
                                          .checked=${this.selected.has(d.ieee)}
                                          ?disabled=${this.disabled}
                                          @change=${(e: Event) => this.toggle(d.ieee, (e.target as HTMLInputElement).checked)}
                                      /><span
                                          >${d.name ?? d.ieee} <span class="muted small"
                                              >${[d.model, d.type ? i18n.t(`device.type.${d.type}`) : null].filter(Boolean).join(" · ")}</span
                                          ></span
                                      ></label
                                  >
                              </li>`,
                          )}
                      </ul>`
                    : nothing
            }`;
    }
}
