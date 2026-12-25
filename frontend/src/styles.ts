// Shared look: Home Assistant's CSS variables with fallbacks, so the views follow the
// user's HA theme.

import { css } from "lit";

export const shared = css`
    /* The period control of a page (periodPicker): segmented buttons everywhere. */
    .periods {
        display: inline-flex;
        border: 1px solid var(--divider-color, #e0e0e0);
        border-radius: 20px;
        padding: 3px;
        gap: 2px;
        flex-wrap: wrap;
    }
    .periods button {
        font: inherit;
        font-size: 0.875rem;
        min-height: 36px;
        min-width: 44px;
        padding: 4px 12px;
        border: none;
        border-radius: 16px;
        background: none;
        color: var(--secondary-text-color, #616161);
        cursor: pointer;
    }
    .periods button[aria-pressed="true"] {
        background: color-mix(in srgb, var(--primary-color, #03a9f4) 16%, transparent);
        color: var(--primary-text-color, #212121);
    }
    .periods button:focus-visible {
        outline: 2px solid var(--primary-color, #03a9f4);
        outline-offset: 1px;
    }
    :host {
        display: block;
        color: var(--primary-text-color, #212121);
        font-family: var(--ha-font-family-body, Roboto, "Noto Sans", system-ui, sans-serif);
        -webkit-font-smoothing: antialiased;
    }
    *,
    *::before,
    *::after {
        box-sizing: border-box;
    }
    .muted {
        color: var(--secondary-text-color, #616161);
    }
    .small {
        font-size: 0.875rem;
    }
    button.btn,
    a.btn {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        min-height: 40px;
        padding: 0 16px;
        border-radius: 20px;
        border: 1px solid transparent;
        font: inherit;
        font-weight: 500;
        font-size: 0.9rem;
        cursor: pointer;
        text-decoration: none;
        background: var(--primary-color, #03a9f4);
        color: var(--text-primary-color, #fff);
        --azd-icon-size: 18px;
    }
    button.btn.secondary,
    a.btn.secondary {
        background: transparent;
        color: var(--primary-color, #03a9f4);
        border-color: var(--divider-color, #e0e0e0);
    }
    button.btn.danger {
        background: var(--error-color, #db4437);
        color: #fff;
    }
    button.btn:disabled {
        opacity: 0.5;
        cursor: default;
    }
    button.icon-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 40px;
        height: 40px;
        border-radius: 50%;
        border: none;
        background: transparent;
        color: inherit;
        cursor: pointer;
        padding: 0;
    }
    button.icon-btn:hover,
    button.btn.secondary:hover {
        background: color-mix(in srgb, var(--primary-color, #03a9f4) 10%, transparent);
    }
    /* WebKit focuses a part inside a date field, so the field itself is not :focus-visible. */
    :focus-visible,
    input[type="datetime-local"]:focus-within {
        outline: 2px solid var(--primary-color, #03a9f4);
        outline-offset: 2px;
    }
    .badge {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        font-size: 0.85rem;
        line-height: 1.3;
    }
    .dot {
        width: 10px;
        height: 10px;
        border-radius: 50%;
        flex: none;
        background: var(--disabled-text-color, #bdbdbd);
    }
    .dot.ok {
        background: var(--success-color, #43a047);
    }
    .dot.warn {
        background: var(--warning-color, #ffa600);
    }
    .dot.bad {
        background: var(--error-color, #db4437);
    }
    .dot.unknown {
        background: transparent;
        border: 2px solid var(--disabled-text-color, #9e9e9e);
    }
    .chip {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        min-height: 28px;
        padding: 2px 10px;
        border-radius: 14px;
        font-size: 0.85rem;
        line-height: 1.2;
        border: 1px solid var(--divider-color, #e0e0e0);
        background: var(--card-background-color, #fff);
        white-space: nowrap;
        --azd-icon-size: 16px;
    }
    .chip.ok {
        border-color: color-mix(in srgb, var(--success-color, #43a047) 45%, transparent);
    }
    .chip.warn {
        border-color: color-mix(in srgb, var(--warning-color, #ffa600) 60%, transparent);
        background: color-mix(in srgb, var(--warning-color, #ffa600) 12%, var(--card-background-color, #fff));
    }
    .chip.bad {
        border-color: color-mix(in srgb, var(--error-color, #db4437) 50%, transparent);
        background: color-mix(in srgb, var(--error-color, #db4437) 10%, var(--card-background-color, #fff));
    }
    .chips {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
    }
    a.link,
    button.link {
        color: var(--primary-color, #03a9f4);
        background: none;
        border: none;
        padding: 0;
        font: inherit;
        cursor: pointer;
        text-decoration: underline;
        text-underline-offset: 2px;
    }
    a.link:hover,
    button.link:hover {
        text-decoration: underline;
    }
    .table-scroll {
        overflow-x: auto;
        max-width: 100%;
    }
    table.data {
        width: 100%;
        border-collapse: collapse;
        font-size: 0.925rem;
    }
    table.data th {
        text-align: left;
        font-weight: 500;
        color: var(--secondary-text-color, #616161);
        padding: 8px 10px;
        border-bottom: 1px solid var(--divider-color, #e0e0e0);
        white-space: nowrap;
    }
    table.data td {
        padding: 10px;
        border-bottom: 1px solid var(--divider-color, #e0e0e0);
        vertical-align: middle;
    }
    table.data tbody tr:hover {
        background: color-mix(in srgb, var(--primary-color, #03a9f4) 5%, transparent);
    }
    table.data td.num,
    table.data th.num {
        text-align: right;
        white-space: nowrap;
        font-variant-numeric: tabular-nums;
    }
    /* Tables of class "stack" become a list on narrow screens; cells name their column. */
    @media (max-width: 600px) {
        table.stack thead {
            display: none;
        }
        table.stack tr {
            display: block;
            border-bottom: 1px solid var(--divider-color, #e0e0e0);
            padding: 6px 0;
        }
        table.stack td {
            display: block;
            border: none;
            padding: 2px 0;
            text-align: left;
        }
        table.stack td::before {
            content: attr(data-label) ": ";
            color: var(--secondary-text-color, #616161);
        }
    }
    .toolbar {
        display: flex;
        flex-wrap: wrap;
        gap: 8px 12px;
        align-items: center;
        margin-bottom: 12px;
    }
    .toolbar select.plain,
    .toolbar input.search {
        min-height: 40px;
    }
    .toolbar select.plain {
        width: auto;
        flex: 0 1 auto;
        max-width: 100%;
    }
    @media (max-width: 600px) {
        .toolbar select.plain {
            flex: 1 1 140px;
        }
    }
    input.search {
        font: inherit;
        font-size: 1rem;
        padding: 8px 12px;
        border-radius: 8px;
        border: 1px solid var(--divider-color, #bdbdbd);
        background: var(--card-background-color, #fff);
        color: var(--primary-text-color, #212121);
        min-width: 0;
        flex: 1 1 220px;
    }
    .banner {
        display: flex;
        align-items: flex-start;
        gap: 12px;
        padding: 12px 16px;
        border-radius: var(--ha-card-border-radius, 12px);
        border: 1px solid transparent;
        line-height: 1.4;
    }
    .banner.info {
        background: color-mix(in srgb, var(--info-color, #039be5) 12%, var(--card-background-color, #fff));
        border-color: color-mix(in srgb, var(--info-color, #039be5) 35%, transparent);
    }
    .banner.warn {
        background: color-mix(in srgb, var(--warning-color, #ffa600) 14%, var(--card-background-color, #fff));
        border-color: color-mix(in srgb, var(--warning-color, #ffa600) 40%, transparent);
    }
    .banner.error {
        background: color-mix(in srgb, var(--error-color, #db4437) 12%, var(--card-background-color, #fff));
        border-color: color-mix(in srgb, var(--error-color, #db4437) 40%, transparent);
    }
    .banner .grow {
        flex: 1;
        min-width: 0;
    }
    .banner a {
        color: var(--primary-color, #03a9f4);
    }
    /* Label beside value; a long label wraps instead of squeezing the value (the value
       keeps at least 10em). On phones the label stands above its value. */
    dl.facts {
        display: grid;
        grid-template-columns: minmax(0, max-content) minmax(min(100%, 10em), 1fr);
        gap: 6px 16px;
        margin: 0;
    }
    dl.facts dt {
        color: var(--secondary-text-color, #616161);
        overflow-wrap: break-word;
    }
    dl.facts dd {
        margin: 0;
        overflow-wrap: anywhere;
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
    label.field {
        display: flex;
        flex-direction: column;
        gap: 4px;
        font-size: 0.875rem;
        color: var(--secondary-text-color, #616161);
    }
    label.field input,
    label.field select,
    select.plain {
        font: inherit;
        font-size: 1rem;
        min-height: 44px;
        padding: 8px 12px;
        border-radius: 8px;
        border: 1px solid var(--divider-color, #bdbdbd);
        background: var(--card-background-color, #fff);
        color: var(--primary-text-color, #212121);
        width: 100%;
    }
    label.check {
        display: flex;
        align-items: center;
        gap: 8px;
        min-height: 40px;
    }
    .hint {
        font-size: 0.8rem;
        color: var(--secondary-text-color, #616161);
    }
    .component-error {
        padding: 16px;
        color: var(--error-color, #db4437);
    }
    .stale {
        opacity: 0.7;
    }
    .error-box {
        color: var(--error-color, #db4437);
    }
    /* Actions to Zigbee2MQTT: impact label and outcome of an action. */
    .impact {
        display: inline-block;
        font-size: 0.75rem;
        line-height: 1.4;
        padding: 0 8px;
        border-radius: 10px;
        border: 1px solid var(--divider-color, #bdbdbd);
        color: var(--secondary-text-color, #616161);
        white-space: nowrap;
        font-weight: 400;
    }
    /* On a filled button the label takes the button's text colour (contrast). */
    .btn .impact {
        color: inherit;
    }
    .impact-active {
        border-color: var(--warning-color, #ffa600);
    }
    .impact-disruptive {
        border-width: 2px;
        border-color: var(--error-color, #db4437);
    }
    .action-row {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        align-items: center;
    }
    .action-row .btn {
        flex-wrap: wrap;
    }
    .action-status {
        margin: 8px 0 0;
        padding: 6px 10px;
        border-left: 4px solid var(--divider-color, #bdbdbd);
        font-size: 0.875rem;
        overflow-wrap: anywhere;
    }
    .action-status.confirmed {
        border-left-color: var(--success-color, #43a047);
    }
    .action-status.pending {
        border-left-color: var(--warning-color, #ffa600);
    }
    .action-status.rejected,
    .action-status.error {
        border-left-color: var(--error-color, #db4437);
    }
    /* Tabs below a page (devices, device page, tasks): links with their own paths. */
    nav.subtabs {
        display: flex;
        gap: 4px;
        border-bottom: 1px solid var(--divider-color, #e0e0e0);
        margin-bottom: 16px;
        overflow-x: auto;
    }
    nav.subtabs a {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        padding: 10px 16px;
        color: var(--secondary-text-color, #616161);
        text-decoration: none;
        border-bottom: 2px solid transparent;
        white-space: nowrap;
        --azd-icon-size: 18px;
    }
    /* Phones: three tabs with icons fit without scrolling. */
    @media (max-width: 480px) {
        nav.subtabs a {
            padding: 10px 8px;
            gap: 6px;
            --azd-icon-size: 16px;
        }
    }
    nav.subtabs a[aria-current="page"] {
        color: var(--primary-color, #03a9f4);
        border-bottom-color: var(--primary-color, #03a9f4);
        font-weight: 500;
    }
    .visually-hidden {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip: rect(0 0 0 0);
        white-space: nowrap;
    }
    @media (prefers-reduced-motion: reduce) {
        *,
        *::before,
        *::after {
            animation: none !important;
            transition: none !important;
        }
    }
`;
