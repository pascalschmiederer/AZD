// Shared building blocks of the views: notice band, fact list, select
// options and data tables, so every view renders them the same way and only describes
// its content.

import { html, nothing, type TemplateResult } from "lit";
import { repeat } from "lit/directives/repeat.js";

/** Notice band with icon; ``end`` follows the text (e.g. a close button). */
export function banner(
    tone: "info" | "warn" | "error",
    icon: string,
    body: unknown,
    { end = nothing as unknown, role = "status", cls = "" } = {},
): TemplateResult {
    return html`<div class="banner ${tone} ${cls}" role=${role}>
        <azd-icon .path=${icon}></azd-icon>
        <div class="grow">${body}</div>
        ${end}
    </div>`;
}

/** One row of a fact list: label, value and an optional ``data-field`` name of the value;
 * left out when the value is null, undefined or false. */
export type Fact = readonly [label: unknown, value: unknown, field?: string] | null | undefined | false | 0 | "";

/** Definition list of facts (``dl.facts``); rows without a value are left out. */
export function facts(rows: Fact[], cls = "facts"): TemplateResult {
    return html`<dl class=${cls}>
        ${rows.map((r) =>
            r && r[1] !== null && r[1] !== undefined && r[1] !== false
                ? html`<dt>${r[0]}</dt>
                      <dd data-field=${r[2] ?? nothing}>${r[1]}</dd>`
                : nothing,
        )}
    </dl>`;
}

/** Options of a select: [value, label]; ``selected`` is marked. */
export function options(items: ReadonlyArray<readonly [string, string]>, selected: string): TemplateResult[] {
    return items.map(
        ([value, label]) => html`<option value=${value} ?selected=${value === selected}>${label}</option>`,
    );
}

/** Value of the element that fired an input or change event. */
export function inputValue(event: Event): string {
    return (event.target as HTMLInputElement | HTMLSelectElement).value;
}

/** Checked state of the checkbox that fired a change event. */
export function inputChecked(event: Event): boolean {
    return (event.target as HTMLInputElement).checked;
}

/** One column of a data table; ``label`` false hides the column. */
export interface Column<R> {
    label: string | false;
    cell: (row: R) => unknown;
    /** Class of header and cells (e.g. "num"). */
    cls?: string;
    /** Name of the cell when the table becomes a list on narrow screens (``data-label``). */
    named?: boolean;
}

/**
 * Table ``table.data`` from column descriptions; hidden columns (label false) are left out.
 * ``row`` wraps the cells of a row (default: a plain ``tr``); ``key`` keeps rows keyed.
 */
export function dataTable<R>(
    cls: string,
    columns: Array<Column<R> | false>,
    rows: readonly R[],
    {
        row = (_row: R, cells: TemplateResult) => html`<tr>${cells}</tr>`,
        key,
    }: { row?: (row: R, cells: TemplateResult) => TemplateResult; key?: (row: R) => string } = {},
): TemplateResult {
    const shown = columns.filter((c): c is Column<R> & { label: string } => !!c && c.label !== false);
    const render = (r: R) =>
        row(
            r,
            html`${shown.map((c) => html`<td class=${c.cls ?? nothing} data-label=${c.named ? c.label : nothing}>${c.cell(r)}</td>`)}`,
        );
    return html`<table class="data ${cls}">
        <thead>
            <tr>
                ${shown.map((c) => html`<th scope="col" class=${c.cls ?? nothing}>${c.label}</th>`)}
            </tr>
        </thead>
        <tbody>
            ${key ? repeat(rows, key, render) : rows.map(render)}
        </tbody>
    </table>`;
}

/** Select with an accessible name; ``change`` gets the chosen value. */
export function select(
    label: string,
    value: string,
    items: ReadonlyArray<readonly [string, string]>,
    change: (value: string) => void,
    cls = "plain",
): TemplateResult {
    return html`<select class=${cls} aria-label=${label} @change=${(e: Event) => change(inputValue(e))}>
        ${options(items, value)}
    </select>`;
}
