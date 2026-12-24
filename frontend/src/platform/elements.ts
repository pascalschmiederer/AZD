// Adapter for host elements: in Home Assistant, cards and icons come from HA's own
// elements; everywhere else (and while HA has not registered them yet, or if a HA
// release drops them) our own replacement renders. No fixed waiting time: a component
// shows the replacement first and switches once the HA element is defined.

import { css, html, LitElement, nothing, type PropertyValues, svg } from "lit";

const hostElements = { enabled: false };

/** Called once by the HA entry point. */
export function useHostElements(enabled: boolean): void {
    hostElements.enabled = enabled;
}

/** Whether the HA element ``tag`` should be used now; schedules ``onReady`` if it may come later. */
function hostElement(tag: string, onReady: () => void): boolean {
    if (!hostElements.enabled || typeof customElements === "undefined") return false;
    if (customElements.get(tag)) return true;
    void customElements.whenDefined(tag).then(onReady);
    return false;
}

export class AzdCard extends LitElement {
    static override properties = { heading: { type: String } };
    heading = "";
    private host = false;

    static override styles = css`
        :host {
            display: block;
        }
        .own,
        ha-card {
            display: block;
            height: 100%;
            box-sizing: border-box;
        }
        .own {
            background: var(--ha-card-background, var(--card-background-color, #fff));
            border: var(--ha-card-border-width, 1px) solid var(--ha-card-border-color, var(--divider-color, #e0e0e0));
            border-radius: var(--ha-card-border-radius, 12px);
            box-shadow: var(--ha-card-box-shadow, none);
            color: var(--primary-text-color, #212121);
        }
        .inner {
            padding: 16px;
        }
        h2 {
            margin: 0 0 12px;
            font-size: var(--ha-font-size-l, 1.15rem);
            font-weight: var(--ha-font-weight-medium, 500);
            line-height: 1.3;
        }
    `;

    override connectedCallback(): void {
        super.connectedCallback();
        this.host = hostElement("ha-card", () => {
            this.host = true;
            this.requestUpdate();
        });
    }

    override render() {
        const inner = html`<div class="inner" part="inner">
            ${this.heading ? html`<h2>${this.heading}</h2>` : nothing}<slot></slot>
        </div>`;
        return this.host ? html`<ha-card>${inner}</ha-card>` : html`<div class="own">${inner}</div>`;
    }
}

export class AzdIcon extends LitElement {
    static override properties = { path: { type: String } };
    path = "";
    private host = false;

    static override styles = css`
        :host {
            display: inline-flex;
            width: var(--azd-icon-size, 24px);
            height: var(--azd-icon-size, 24px);
            flex: none;
            color: inherit;
        }
        svg,
        ha-svg-icon {
            width: 100%;
            height: 100%;
            --mdc-icon-size: var(--azd-icon-size, 24px);
        }
        svg {
            fill: currentColor;
        }
    `;

    override connectedCallback(): void {
        super.connectedCallback();
        this.host = hostElement("ha-svg-icon", () => {
            this.host = true;
            this.requestUpdate();
        });
    }

    protected override willUpdate(changed: PropertyValues<this>): void {
        if (!this.hasAttribute("aria-hidden")) this.setAttribute("aria-hidden", "true");
        super.willUpdate(changed);
    }

    override render() {
        if (this.host) return html`<ha-svg-icon .path=${this.path}></ha-svg-icon>`;
        return html`<svg viewBox="0 0 24 24" focusable="false">${svg`<path d=${this.path}></path>`}</svg>`;
    }
}

export function defineElements(): void {
    define("azd-card", AzdCard);
    define("azd-icon", AzdIcon);
}

/** Register once; loading the module twice must not throw. */
export function define(tag: string, element: CustomElementConstructor): void {
    if (!customElements.get(tag)) customElements.define(tag, element);
}
