// Static server for the browser tests: the harness page for every path (deep links),
// the harness bundle built by `node build.mjs --out ../tmp/frontend/build --harness`.
// The page is sent with a strict Content-Security-Policy (no inline scripts or styles), so
// views that would need inline styles fail here instead of in a hardened host.
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
// AZD_HARNESS_BUILD: another build folder, so parallel test runs do not share one.
const build = path.resolve(process.env.AZD_HARNESS_BUILD ?? path.resolve(here, "../../../tmp/frontend/build"));
const port = Number(process.env.AZD_HARNESS_PORT ?? 4310);
const csp =
    "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; " +
    "connect-src 'self'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'; object-src 'none'";

createServer((request, response) => {
    const url = new URL(request.url ?? "/", "http://localhost");
    let file = path.join(here, "harness.html");
    let type = "text/html; charset=utf-8";
    if (url.pathname === "/harness.js") {
        file = path.join(build, "harness.js");
        type = "text/javascript; charset=utf-8";
    } else if (url.pathname === "/harness.css") {
        file = path.join(here, "harness.css");
        type = "text/css; charset=utf-8";
    } else if (url.pathname === "/favicon.ico") {
        response.writeHead(404).end();
        return;
    }
    response.writeHead(200, { "Content-Type": type, "Content-Security-Policy": csp, "Cache-Control": "no-store" });
    response.end(readFileSync(file));
}).listen(port, "127.0.0.1");
