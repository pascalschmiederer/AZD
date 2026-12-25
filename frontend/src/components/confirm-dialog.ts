// Confirmation dialog (never the browser's confirm()). Native <dialog>: keeps the focus
// inside, closes with Esc; "back" (browser, Android, iOS gesture) closes it as well.
// With fields it is also the form of the device management: the fields may
// depend on the values entered so far, and a validation keeps it open with a hint.

import { css, html, LitElement, nothing, type TemplateResult } from "lit";
import { shared } from "../styles.ts";

export type FieldValue = string | boolean | string[];
export type FormValues = Record<string, FieldValue>;

export interface DialogField {
    key: string;
    label: string;
    kind: "text" | "number" | "checkbox" | "select" | "checks";
    /** Choices of select and checks: [value, label]. */
    options?: Array<[string, string]>;
    help?: string;
    min?: number;
    max?: number;
    required?: boolean;
}

export interface ConfirmOptions {
    title: string;
    text: string;
    confirm: string;
    cancel: string;
    danger?: boolean;
    /** Extra lines below the text (consequences, explanations). */
    notes?: string[];
    /** Form fields; a function gets the current values and may change the fields. */
    fields?: DialogField[] | ((values: FormValues) => DialogField[]);
    initial?: FormValues;
    /** Text of a problem that keeps the dialog open, or null when the values are fine. */
    validate?: (values: FormValues) => string | null;
}

/** Longest wait for the browser's step back after a dialog. */
const POP_WAIT_MS = 2000;

export class AzdConfirmDialog extends LitElement {
    static override properties = {
        options: { attribute: false },
        values: { attribute: false },
        problem: { attribute: false },
    };
    options: ConfirmOptions | null = null;
    values: FormValues = {};
    problem: string | null = null;
    private resolve: ((value: FormValues | null) => void) | null = null;
    private readonly onPop = () => this.finish(null, false);

    static override styles = [
        shared,
        css`
            dialog {
                border: none;
                border-radius: 16px;
                padding: 24px;
                max-width: min(480px, calc(100vw - 32px));
                background: var(--card-background-color, #fff);
                color: var(--primary-text-color, #212121);
                box-shadow: 0 12px 40px rgba(0, 0, 0, 0.3);
            }
            dialog::backdrop {
                background: rgba(0, 0, 0, 0.4);
            }
            h2 {
                margin: 0 0 12px;
                font-size: 1.25rem;
            }
            p {
                margin: 0 0 24px;
                line-height: 1.5;
            }
            .notes {
                margin: -12px 0 16px;
                padding-left: 20px;
                line-height: 1.5;
            }
            .fields {
                display: grid;
                gap: 12px;
                margin-bottom: 20px;
            }
            fieldset.checks-box {
                border: none;
                padding: 0;
                margin: 0;
                min-width: 0;
            }
            .checks {
                display: grid;
                gap: 2px;
                max-height: 220px;
                overflow: auto;
            }
            .problem {
                margin: -8px 0 16px;
            }
            .actions {
                display: flex;
                justify-content: flex-end;
                gap: 8px;
                flex-wrap: wrap;
            }
        `,
    ];

    /** Settled once the history entry of the previous dialog is gone. */
    private leaving: Promise<void> = Promise.resolve();

    /** Show the dialog; resolves true only when the user confirms. */
    async ask(options: ConfirmOptions): Promise<boolean> {
        return (await this.form(options)) !== null;
    }

    /** Show the dialog with fields; resolves the values, or null when cancelled. */
    form(options: ConfirmOptions): Promise<FormValues | null> {
        this.finish(null, true);
        this.options = options;
        this.values = { ...(options.initial ?? {}) };
        this.problem = null;
        return new Promise((resolve) => {
            this.resolve = resolve;
            void Promise.all([this.updateComplete, this.leaving]).then(() => {
                const dialog = this.renderRoot.querySelector("dialog");
                if (!dialog) return;
                dialog.showModal();
                history.pushState({ ...(history.state ?? {}), azdDialog: true }, "");
                window.addEventListener("popstate", this.onPop);
            });
        });
    }

    override disconnectedCallback(): void {
        super.disconnectedCallback();
        this.finish(null, true);
    }

    private finish(result: FormValues | null, popHistory: boolean): void {
        const resolve = this.resolve;
        if (!resolve) return;
        this.resolve = null;
        window.removeEventListener("popstate", this.onPop);
        const dialog = this.renderRoot?.querySelector("dialog");
        if (dialog?.open) dialog.close();
        this.options = null;
        if (popHistory && (history.state as { azdDialog?: boolean } | null)?.azdDialog)
            void this.leaveEntry().then(() => resolve(result));
        else resolve(result);
    }

    /**
     * Remove the dialog's history entry. ``history.back()`` takes effect later: an answer
     * given at once could navigate first, and the late step back would undo that.
     */
    private leaveEntry(): Promise<void> {
        const left = new Promise<void>((done) => {
            const finished = () => {
                window.clearTimeout(timer);
                window.removeEventListener("popstate", finished);
                done();
            };
            // A confirmed action must not hang if the browser drops the step back.
            const timer = window.setTimeout(finished, POP_WAIT_MS);
            window.addEventListener("popstate", finished);
            history.back();
        });
        this.leaving = left;
        return left;
    }

    private fields(): DialogField[] {
        const fields = this.options?.fields;
        if (!fields) return [];
        return typeof fields === "function" ? fields(this.values) : fields;
    }

    private set(key: string, value: FieldValue): void {
        this.values = { ...this.values, [key]: value };
        this.problem = null;
    }

    private submit(): void {
        const options = this.options;
        if (!options) return;
        // Only the values of fields still shown count.
        const shown = new Set(this.fields().map((f) => f.key));
        const values = Object.fromEntries(Object.entries(this.values).filter(([key]) => shown.has(key)));
        const problem = options.validate?.(values) ?? null;
        if (problem) {
            this.problem = problem;
            return;
        }
        this.finish(values, true);
    }

    private renderField(field: DialogField): TemplateResult {
        const value = this.values[field.key];
        const help = field.help ? html`<span class="hint">${field.help}</span>` : nothing;
        if (field.kind === "checkbox")
            return html`<div>
                <label class="check"
                    ><input
                        type="checkbox"
                        name=${field.key}
                        .checked=${value === true}
                        @change=${(e: Event) => this.set(field.key, (e.target as HTMLInputElement).checked)}
                    />${field.label}</label
                >${help}
            </div>`;
        if (field.kind === "checks") {
            const chosen = Array.isArray(value) ? value : [];
            return html`<fieldset class="checks-box">
                <legend class="small">${field.label}</legend>
                <div class="checks">
                    ${(field.options ?? []).map(
                        ([option, label]) => html`<label class="check"
                            ><input
                                type="checkbox"
                                name=${field.key}
                                value=${option}
                                .checked=${chosen.includes(option)}
                                @change=${(e: Event) => {
                                    const on = (e.target as HTMLInputElement).checked;
                                    this.set(field.key, on ? [...chosen, option] : chosen.filter((c) => c !== option));
                                }}
                            />${label}</label
                        >`,
                    )}
                </div>
                ${help}
            </fieldset>`;
        }
        if (field.kind === "select")
            return html`<label class="field"
                >${field.label}
                <select
                    name=${field.key}
                    @change=${(e: Event) => this.set(field.key, (e.target as HTMLSelectElement).value)}
                >
                    ${(field.options ?? []).map(
                        ([option, label]) =>
                            html`<option value=${option} ?selected=${value === option}>${label}</option>`,
                    )}
                </select>
                ${help}</label
            >`;
        return html`<label class="field"
            >${field.label}
            <input
                name=${field.key}
                type=${field.kind === "number" ? "number" : "text"}
                inputmode=${field.kind === "number" ? "numeric" : "text"}
                min=${field.min ?? nothing}
                max=${field.max ?? nothing}
                ?required=${field.required === true}
                .value=${typeof value === "string" ? value : ""}
                @input=${(e: Event) => this.set(field.key, (e.target as HTMLInputElement).value)}
            />
            ${help}</label
        >`;
    }

    override render() {
        const o = this.options;
        return html`<dialog
            aria-labelledby="t"
            @cancel=${(e: Event) => {
                e.preventDefault();
                this.finish(null, true);
            }}
        >
            ${
                o
                    ? html`<form
                          method="dialog"
                          @submit=${(e: Event) => {
                              e.preventDefault();
                              this.submit();
                          }}
                      >
                          <h2 id="t">${o.title}</h2>
                          <p>${o.text}</p>
                          ${o.notes?.length ? html`<ul class="notes">${o.notes.map((n) => html`<li>${n}</li>`)}</ul>` : nothing}
                          ${o.fields ? html`<div class="fields">${this.fields().map((f) => this.renderField(f))}</div>` : nothing}
                          ${this.problem ? html`<p class="problem error-box" role="alert">${this.problem}</p>` : nothing}
                          <div class="actions">
                              <button type="button" class="btn secondary" @click=${() => this.finish(null, true)}>${o.cancel}</button>
                              <button type="submit" class="btn ${o.danger ? "danger" : ""}">${o.confirm}</button>
                          </div>
                      </form>`
                    : nothing
            }
        </dialog>`;
    }
}
