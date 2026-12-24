// Builds the entry points of the frontend (Home Assistant panel and Lovelace card).
// Usage: node build.mjs [--out <dir>] [--harness]
//   default: writes the versioned bundles into the integration
//   --out:   writes azd-panel.js and azd-card.js into <dir> instead (used to check that the
//            committed bundles are up to date)
//   --harness: additionally builds the browser test harness into <dir>/harness.js
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as esbuild from "esbuild";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "..");

const args = process.argv.slice(2);
const outIndex = args.indexOf("--out");
const outDir = outIndex >= 0 ? path.resolve(args[outIndex + 1] ?? "") : null;
const harness = args.includes("--harness");

// The Lovelace card shows only a few texts: every language is bundled with just these keys
// instead of all of them. The build fails when a source file of the card bundle names a
// literal key outside the list (keys built at run time from variables are not checked).
const CARD_KEYS = /^(map\.|unit\.|format\.)|^(state\.loading|devices\.no_instances)$/;
const cardLocales = {
    name: "card-locales",
    setup(build) {
        build.onLoad({ filter: /[\\/]locales[\\/][a-z]{2,3}\.json$/ }, async (args) => {
            const messages = JSON.parse(await readFile(args.path, "utf8"));
            const kept = Object.entries(messages).filter(([key]) => CARD_KEYS.test(key));
            return { contents: JSON.stringify(Object.fromEntries(kept)), loader: "json" };
        });
        build.onEnd(async (result) => {
            const used = new Set();
            for (const output of Object.values(result.metafile?.outputs ?? {}))
                for (const [input, info] of Object.entries(output.inputs))
                    if (info.bytesInOutput > 0 && input.startsWith("src/") && input.endsWith(".ts")) used.add(input);
            const missing = [];
            for (const input of used) {
                const source = await readFile(path.join(here, input), "utf8");
                // Only literal keys and literal prefixes (`map.kind.${…}`) can be checked here.
                for (const m of source.matchAll(
                    /i18n\??\.(?:t|textOr|has)\(\s*(?:(["'`])([^"'`$]+)\1|`([^`$]*)\$\{)/g,
                )) {
                    const key = m[2] ?? `${m[3]}x`;
                    if (!CARD_KEYS.test(key)) missing.push(`${input}: ${m[2] ?? `${m[3]}…`}`);
                }
            }
            if (missing.length) throw new Error(`Card texts missing in CARD_KEYS:\n${missing.join("\n")}`);
        });
    },
};

const targets = [
    {
        entry: "src/entry-ha.ts",
        out: outDir
            ? path.join(outDir, "azd-panel.js")
            : path.join(repo, "custom_components/azd/frontend/azd-panel.js"),
    },
    {
        // Lovelace card, HA only.
        entry: "src/entry-card.ts",
        plugins: [cardLocales],
        out: outDir ? path.join(outDir, "azd-card.js") : path.join(repo, "custom_components/azd/frontend/azd-card.js"),
    },
];
if (harness) {
    if (!outDir) throw new Error("--harness needs --out");
    targets.push({ entry: "test/browser/harness.ts", out: path.join(outDir, "harness.js") });
}

for (const target of targets) {
    await esbuild.build({
        absWorkingDir: here,
        entryPoints: [target.entry],
        outfile: target.out,
        bundle: true,
        format: "esm",
        target: "es2021",
        minify: true,
        legalComments: "eof",
        charset: "utf8",
        logLevel: "warning",
        metafile: Boolean(target.plugins),
        plugins: target.plugins ?? [],
    });
}
