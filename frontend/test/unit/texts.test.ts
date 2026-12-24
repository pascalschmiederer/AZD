// Every visible text comes from the translation files: both files have the
// same keys, every literal key used in the code exists, and templates contain no text.

import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../src");
const locales = path.join(root, "locales");

function sources(dir: string): string[] {
    return readdirSync(dir).flatMap((name) => {
        const full = path.join(dir, name);
        if (statSync(full).isDirectory()) return sources(full);
        return full.endsWith(".ts") ? [full] : [];
    });
}

function load(code: string): Record<string, string> {
    return JSON.parse(readFileSync(path.join(locales, `${code}.json`), "utf8")) as Record<string, string>;
}

/** Template literals tagged with html, with their ${...} parts removed. */
export function templates(code: string): string[] {
    const found: string[] = [];
    let index = code.indexOf("html`");
    while (index >= 0) {
        let i = index + 5;
        let text = "";
        let depth = 0;
        let quote: string | null = null;
        for (; i < code.length; i++) {
            const c = code[i];
            if (depth === 0) {
                if (c === "\\") {
                    i++;
                    continue;
                }
                if (c === "`") break;
                if (c === "$" && code[i + 1] === "{") {
                    depth = 1;
                    i++;
                    text += " ";
                    continue;
                }
                text += c;
                continue;
            }
            // Inside ${ ... }: skip strings and nested templates (those are checked on their own).
            if (quote) {
                if (c === "\\") i++;
                else if (c === quote) quote = null;
                continue;
            }
            if (c === '"' || c === "'" || c === "`") quote = c;
            else if (c === "{") depth++;
            else if (c === "}") depth--;
        }
        found.push(text);
        index = code.indexOf("html`", index + 5);
    }
    return found;
}

/** Words written directly between tags (not attribute values, not CSS). */
export function visibleText(template: string): string[] {
    const withoutTags = template
        .replace(/<style[\s\S]*?<\/style>/g, " ")
        .replace(/<[^>]*>/g, " ")
        .replace(/&[a-z]+;/g, " ");
    return withoutTags
        .split(/\s+/)
        .map((word) => word.trim())
        .filter((word) => /[A-Za-zÄÖÜäöüß]/.test(word));
}

/** Words allowed outside the translation files: product names and units without language. */
const ALLOWED = new Set(["AZD", "(TLS)", "(Z2M"]);

test("German and English have the same keys", () => {
    const de = load("de");
    const en = load("en");
    assert.deepEqual(Object.keys(de).sort(), Object.keys(en).sort());
    for (const [key, value] of Object.entries(de)) assert.ok(value.trim(), `empty German text ${key}`);
    for (const [key, value] of Object.entries(en)) assert.ok(value.trim(), `empty English text ${key}`);
});

test("placeholders match between the languages", () => {
    const de = load("de");
    const en = load("en");
    const names = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    for (const key of Object.keys(de)) assert.deepEqual(names(de[key] ?? ""), names(en[key] ?? ""), key);
});

test("every literal key used in the code exists", () => {
    const de = load("de");
    const missing: string[] = [];
    for (const file of sources(root)) {
        const code = readFileSync(file, "utf8");
        const patterns = [/\bt\(\s*"([a-z0-9_.]+)"/g, /(?:withUnit\([^,]+,\s*|key:\s*)"([a-z0-9_]+\.[a-z0-9_.]+)"/g];
        for (const pattern of patterns) {
            for (const match of code.matchAll(pattern)) {
                const key = match[1] ?? "";
                if (!(key in de)) missing.push(`${path.relative(root, file)}: ${key}`);
            }
        }
    }
    assert.deepEqual(missing, []);
});

test("templates contain no hard-coded text", () => {
    const found: string[] = [];
    for (const file of sources(root)) {
        for (const template of templates(readFileSync(file, "utf8"))) {
            for (const word of visibleText(template)) {
                if (!ALLOWED.has(word)) found.push(`${path.relative(root, file)}: ${word}`);
            }
        }
    }
    assert.deepEqual(found, []);
});

test("the text check finds text written into a template", () => {
    // biome-ignore lint/suspicious/noTemplateCurlyInString: source code of a template on purpose
    const sample = "const x = html`<p>Hallo ${name}</p><span>${t('a')}</span>`;";
    assert.deepEqual(visibleText(templates(sample)[0] ?? ""), ["Hallo"]);
});
