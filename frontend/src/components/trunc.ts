// Long text values: shortened with the full text one click (or key press) away.

import { css, html, LitElement, nothing } from "lit";
import { shared } from "../styles.ts";

export class AzdTrunc extends LitElement {
    static override properties = {
        text: { type: String },
        limit: { type: Number },
        moreLabel: { type: String },
        lessLabel: { type: String },
        open: { state: true },
    };
    text = "";
    limit = 28;
    moreLabel = "";
    lessLabel = "";
    open = false;

    static override styles = [
        shared,
        css`
            :host {
                display: inline;
                overflow-wrap: anywhere;
            }
            button.link {
                margin-left: 4px;
                font-size: 0.85rem;
            }
        `,
    ];

    override render() {
        if (this.text.length <= this.limit) return html`${this.text}`;
        const shown = this.open ? this.text : `${this.text.slice(0, this.limit)}…`;
        return html`<span title=${this.text}>${shown}</span
            ><button class="link" aria-expanded=${this.open ? "true" : "false"} @click=${() => {
                this.open = !this.open;
            }}>
                ${this.open ? this.lessLabel : this.moreLabel}
            </button>${nothing}`;
    }
}
