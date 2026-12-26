// Browser tests of the network map. Answers come from
// network-map-fake.ts in the layout of the core; the view only draws them.

import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

const SHOTS = "../tmp/t009";
const HOME = "11111111-1111-4111-8111-111111111111";
const ieee = (i: number) => `0x00158d${i.toString(16).padStart(10, "0")}`;

interface TestApi {
    server: {
        calls: Record<string, number>;
        sent: Array<{ command: string; params: Record<string, unknown> }>;
        map: { gets: number; sent: Array<{ command: string; params: Record<string, unknown> }> };
    };
}

const sentMap = (page: Page) =>
    page.evaluate(() => (window as unknown as { azdTest: TestApi }).azdTest.server.map.sent.map((s) => s.command));
const sentAll = (page: Page) =>
    page.evaluate(() => (window as unknown as { azdTest: TestApi }).azdTest.server.map.sent);
const sentCount = (page: Page) =>
    page.evaluate(() => (window as unknown as { azdTest: TestApi }).azdTest.server.sent.length);
const view = (page: Page) => page.locator("azd-network-map");
const canvas = (page: Page) => page.locator("azd-map-canvas");
const transform = (page: Page) => canvas(page).locator("g.viewport").getAttribute("transform");
/**
 * Waits until the force layout is at rest (the canvas drops ``data-settling``) and
 * returns the time waited in ms. Waits inside the page: polling the large shadow DOM
 * from outside slows some engines down by itself.
 */
const atRest = async (page: Page, timeout = 5000): Promise<number> => {
    await expect(canvas(page).first()).toBeAttached();
    return canvas(page)
        .first()
        .evaluate(
            (el, limit) =>
                new Promise<number>((resolve, reject) => {
                    const start = performance.now();
                    const check = () => {
                        const waited = performance.now() - start;
                        if (!el.hasAttribute("data-settling")) resolve(waited);
                        else if (waited > limit) reject(new Error(`still settling after ${limit} ms`));
                        else setTimeout(check, 20);
                    };
                    check();
                }),
            timeout,
        );
};
/** Drawn position of every node (map units), read from the SVG. */
const positions = (page: Page) =>
    canvas(page)
        .first()
        .evaluate((el) => {
            const out: Record<string, [number, number]> = {};
            for (const g of el.shadowRoot?.querySelectorAll("g.node") ?? []) {
                const m = /translate\(([-\d.e]+) ([-\d.e]+)\)/.exec(g.getAttribute("transform") ?? "");
                if (m) out[g.getAttribute("data-ieee") ?? ""] = [Number(m[1]), Number(m[2])];
            }
            return out;
        });
const maxShift = (a: Record<string, [number, number]>, b: Record<string, [number, number]>) =>
    Math.max(
        0,
        ...Object.keys(a)
            .filter((k) => b[k])
            .map((k) => Math.hypot((a[k]?.[0] ?? 0) - (b[k]?.[0] ?? 0), (a[k]?.[1] ?? 0) - (b[k]?.[1] ?? 0))),
    );

async function axe(page: Page): Promise<void> {
    const result = await new AxeBuilder({ page }).analyze();
    const serious = result.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
}

test("nav entry opens the map; opening sends nothing to the network (A9.1)", async ({ page }) => {
    await page.goto("/azd/?mode=ha");
    await page.getByRole("link", { name: "Netzwerkkarte" }).first().click();
    await expect(page).toHaveURL(/\/azd\/map$/);
    await expect(canvas(page).locator("g.node").first()).toBeVisible();
    // Shapes per role, legend only with drawn kinds and counts.
    await expect(canvas(page).locator("g.node.coordinator")).toHaveCount(1);
    expect(await canvas(page).locator("g.node.router").count()).toBeGreaterThan(3);
    const legend = view(page).locator(".legend");
    await expect(legend.locator('[data-kind="possible"]')).toBeVisible();
    await expect(legend.locator('[data-kind="unknown"]')).toHaveCount(0);
    await expect(legend.getByText(/Schwach \(\d+\)/)).toBeVisible();
    // Nothing goes to the network; at most the rest state of the layout is kept.
    await atRest(page);
    const sent = await page.evaluate(() =>
        (window as unknown as { azdTest: TestApi }).azdTest.server.sent.map((s) => s.command),
    );
    expect(sent.filter((c) => c !== "network_map/layout/settle")).toEqual([]);
    await axe(page);
});

test("draws the known map at once while the backend is slow; mount and ready signals (A9.1, A9.16)", async ({
    page,
}) => {
    await page.goto("/azd/map?mode=ha");
    await expect(canvas(page).locator("g.node").first()).toBeVisible();
    const first = await view(page).getAttribute("data-mount");
    await expect(view(page)).toHaveAttribute("data-ready", first ?? "");
    // The backend now answers after 1.5 s: leaving and opening again draws at once.
    await page.evaluate(() => {
        (window as unknown as { azdTest: { server: { map: { mode: string } } } }).azdTest.server.map.mode = "slow";
    });
    await page.getByRole("link", { name: "Übersicht" }).first().click();
    await expect(view(page)).toHaveCount(0);
    const started = Date.now();
    await page.getByRole("link", { name: "Netzwerkkarte" }).first().click();
    await expect(canvas(page).locator("g.node").first()).toBeVisible();
    expect(Date.now() - started).toBeLessThan(1000);
    // The second opening waits for its own mount signal, not for a fixed time.
    const second = await view(page).getAttribute("data-mount");
    expect(second).not.toBe(first);
    await expect(view(page)).toHaveAttribute("data-ready", second ?? "");
});

test("selection shows details and the path; Esc clears it; search counts hits (A9.6, A9.7)", async ({ page }) => {
    await page.goto(`/azd/map/${HOME}/${ieee(4)}?mode=ha`);
    const detail = view(page).locator(".detail");
    await expect(detail.locator("h2")).toBeVisible();
    await expect(detail.getByText("Letzter Weg")).toBeVisible();
    await expect(detail.getByRole("link", { name: "Diagnose öffnen" })).toHaveAttribute(
        "href",
        `/azd/diagnosis/devices/${HOME}/${ieee(4)}`,
    );
    expect(await canvas(page).locator("line.hl").count()).toBeGreaterThan(0);
    // Same wording as the device page for a contradicted route record.
    await expect(detail.locator("[data-parent-stale]")).toHaveText("möglicherweise veraltet");
    await page.keyboard.press("Escape");
    await expect(detail.getByText("Übersicht")).toBeVisible();
    const search = view(page).getByRole("searchbox", { name: "Gerät suchen" });
    await search.fill("Küche");
    await expect(view(page).locator(".count")).toHaveText(/^1\/\d+$/);
    expect(await canvas(page).locator("g.node.dim").count()).toBeGreaterThan(0);
    await search.fill("gibt-es-nicht");
    await expect(view(page).locator(".count")).toHaveText("keine Treffer");
});

test("keyboard: arrows move between nodes, Enter selects (G10)", async ({ page }) => {
    await page.goto("/azd/map?mode=ha");
    const focusable = canvas(page).locator('g.node[tabindex="0"]');
    await expect(focusable).toHaveCount(1);
    await focusable.focus();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Enter");
    await expect(view(page).locator(".detail h2")).not.toHaveText("Übersicht");
    await expect(canvas(page).locator('g.node[aria-pressed="true"]')).toHaveCount(1);
});

test("a deep link selects its device even after the selection was cleared (A9.7)", async ({ page }) => {
    await page.goto(`/azd/map/${HOME}/${ieee(4)}?mode=ha`);
    await expect(canvas(page).locator(`g.node[data-ieee="${ieee(4)}"]`)).toHaveClass(/selected/);
    await page.keyboard.press("Escape");
    await expect(canvas(page).locator("g.node.selected")).toHaveCount(0);
    await page.evaluate(
        (path) => {
            const app = (
                window as unknown as { azdTest: { app(): { navigate(r: unknown): void } | null } }
            ).azdTest.app();
            app?.navigate(path);
        },
        { view: "map", instanceId: HOME, ieee: ieee(7) },
    );
    await expect(canvas(page).locator(`g.node[data-ieee="${ieee(7)}"]`)).toHaveClass(/selected/);
});

test("a router that stopped answering keeps its table, marked failed (A9.14, A9.15)", async ({ page }) => {
    await page.goto(`/azd/map/${HOME}/${ieee(3)}?mode=ha`);
    const detail = view(page).locator(".detail");
    await expect(detail.getByText("nicht beantwortet")).toBeVisible();
    await expect(detail.getByText(/Stand des vorigen Scans/)).toBeVisible();
});

test("connections tell LQI, kind and age as tooltip (G7)", async ({ page }) => {
    await page.goto("/azd/map?mode=ha");
    const title = await canvas(page).locator("line.possible title").first().textContent();
    expect(title).toMatch(/Mögliche Verbindung/);
    expect(title).toMatch(/LQI laut/);
});

test("selection survives the way to the diagnosis and back (A9.7)", async ({ page }) => {
    await page.goto(`/azd/map/${HOME}/${ieee(4)}?mode=ha`);
    const name = await view(page).locator(".detail h2").textContent();
    await view(page).getByRole("link", { name: "Diagnose öffnen" }).click();
    await expect(page).toHaveURL(/\/azd\/diagnosis\/devices\//);
    await page.goBack();
    await expect(view(page).locator(".detail h2")).toHaveText(name ?? "");
});

test("diagnosis and device page link to the map with the device selected (way back to A9.7)", async ({ page }) => {
    const mapUrl = `/azd/map/${HOME}/${ieee(4)}`;
    const selected = canvas(page).locator(`g.node[data-ieee="${ieee(4)}"]`);
    await page.goto(`/azd/diagnosis/devices/${HOME}/${ieee(4)}?mode=ha`);
    const fromDiagnosis = page.getByRole("link", { name: "Auf Karte zeigen" });
    await expect(fromDiagnosis).toHaveAttribute("href", mapUrl);
    await fromDiagnosis.click();
    await expect(page).toHaveURL(new RegExp(`${mapUrl}$`));
    await expect(selected).toHaveClass(/selected/);
    await page.goto(`/azd/devices/${HOME}/${ieee(4)}?mode=ha`);
    const fromDevice = page.getByRole("link", { name: "Auf Karte zeigen" });
    await expect(fromDevice).toHaveAttribute("href", mapUrl);
    await fromDevice.click();
    await expect(selected).toHaveClass(/selected/);
    await expect(view(page).locator(".detail h2")).not.toHaveText("Übersicht");
});

test("without the collector channel: not streamed, offline zone, path gap (A9.17)", async ({ page }) => {
    // First end device of the fixtures: its path has a gap of 2 hops in this mode.
    await page.goto(`/azd/map/${HOME}/${ieee(1)}?mode=ha&map=z2m`);
    const detail = view(page).locator(".detail");
    await expect(detail.getByText(/2 Sprünge, Zwischenstationen unbekannt/)).toBeVisible();
    // The edge across the gap is not highlighted: only the known hop to the parent.
    await expect(canvas(page).locator("line.hl")).toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(detail.getByText("Offline-Router ohne Position")).toBeVisible();
    await expect(view(page).locator(".scanbar")).toContainText(/Scan über Zigbee2MQTT[\s\S]*nicht gestreamt/);
    await expect(view(page).getByText(/Ohne Sammler-Kanal fragt Zigbee2MQTT selbst ab/)).toBeVisible();
    const skip = view(page).getByLabel("Offline-Router auslassen");
    await expect(skip).toBeDisabled();
    await view(page)
        .getByRole("button", { name: /Aktualisieren/ })
        .click();
    await expect(view(page).getByText("Zigbee2MQTT fragt alle Router ab")).toBeVisible();
    await expect(view(page).getByText(/Nächster Scan in 10 min möglich/)).toBeVisible({ timeout: 5000 });
    const sent = (await sentAll(page)).filter((s) => s.command !== "network_map/layout/settle");
    expect(sent.map((s) => s.command)).toEqual(["network_map/scan"]);
    expect(sent[0]?.params.skip_offline).toBeUndefined();
});

test("the view stays where it is when new data arrives (A9.9)", async ({ page }) => {
    await page.goto("/azd/map?mode=ha");
    await expect(canvas(page).locator("g.node").first()).toBeVisible();
    await view(page).getByRole("button", { name: "Vergrößern" }).click();
    const before = await transform(page);
    const gets = () => page.evaluate(() => (window as unknown as { azdTest: TestApi }).azdTest.server.map.gets);
    const count = await gets();
    const first = await canvas(page).locator("g.node").first().elementHandle();
    await page.evaluate(() =>
        (window as unknown as { azdTest: { push(e: unknown): void } }).azdTest.push({
            api_version: 1,
            type: "network_map_changed",
            data: { instance_id: "11111111-1111-4111-8111-111111111111", reason: "layout" },
        }),
    );
    // Waits for the new answer itself, not for a fixed time.
    await expect.poll(gets).toBeGreaterThan(count);
    await expect(canvas(page).locator("g.node").first()).toBeVisible();
    expect(await transform(page)).toBe(before);
    // No full redraw: the same node element is still there.
    expect(await first?.evaluate((el) => el.isConnected)).toBe(true);
});

test("scan: progress, current query, last answer, end and lock time (A9.13-A9.15, V38)", async ({ page }) => {
    await page.goto("/azd/map?mode=ha&map=fastscan");
    const start = view(page).getByRole("button", { name: /Aktualisieren/ });
    await expect(start).toBeVisible();
    // The hint names the routers asked and the bound the scan waits for (from the core).
    const hint = view(page).locator("[data-scan-hint]");
    await expect(hint).toContainText(/Fragt \d+ Router nacheinander ab/);
    await expect(hint).toContainText(/je Router, höchstens \d+ min/);
    await view(page).getByLabel("Routen mit auslesen").check();
    await expect(hint).toContainText(/auch die Routing-Tabelle gelesen.*höchstens \d+ min/);
    await start.click();
    await expect(
        view(page)
            .getByText(/Router \d von 4/)
            .first(),
    ).toBeVisible();
    await expect(view(page).locator("progress")).toBeVisible();
    await expect(view(page).getByText(/Nächster Scan in 10 min möglich/)).toBeVisible({ timeout: 5000 });
    await expect(start).toBeDisabled();
    const sent = (await sentAll(page)).filter((s) => s.command !== "network_map/layout/settle");
    expect(sent.map((s) => s.command)).toEqual(["network_map/scan"]);
    expect(sent[0]?.params.routes).toBe(true);
});

test("scan can be cancelled; the map stays (A9.15)", async ({ page }) => {
    await page.goto("/azd/map?mode=ha");
    await view(page)
        .getByRole("button", { name: /Aktualisieren/ })
        .click();
    await view(page).getByRole("button", { name: "Abbrechen" }).click();
    await expect(view(page).getByText(/abgebrochen/)).toBeVisible();
    await expect(canvas(page).locator("g.node").first()).toBeVisible();
});

interface HeldMap {
    server: {
        latency: Record<string, number>;
        map: { hold: boolean; end(state: string, push?: boolean): void };
    };
    push(e: unknown): void;
}
const chip = (page: Page) => page.locator("a.task-chip");

/** Starts a scan that runs until the test ends it; returns when its progress shows. */
async function startHeldScan(page: Page, map: string): Promise<void> {
    await page.goto(`/azd/map?mode=ha${map ? `&map=${map}` : ""}`);
    await expect(canvas(page).locator("g.node").first()).toBeVisible();
    await page.evaluate(() => {
        (window as unknown as { azdTest: HeldMap }).azdTest.server.map.hold = true;
    });
    await view(page)
        .getByRole("button", { name: /Aktualisieren/ })
        .click();
    // Through Zigbee2MQTT itself there is no count: said so instead of "0 of 4".
    await expect(view(page).getByText(map ? /Zigbee2MQTT fragt 4 Router ab/ : /Router 0 von 4/)).toBeVisible();
    await expect(chip(page)).toBeVisible();
}

const FINISHED: Record<string, RegExp> = {
    succeeded: /Scan über Zigbee2MQTT|AZD-Scan/,
    cancelled: /abgebrochen/,
    failed: /fehlgeschlagen/,
};

for (const map of ["z2m", ""]) {
    for (const state of ["succeeded", "cancelled", "failed"]) {
        test(`T-052: the end of a ${map ? "not streamed" : "streamed"} scan (${state}) shows while the map is being read`, async ({
            page,
        }) => {
            await startHeldScan(page, map);
            // Reads take 1.5 s on the way back (answer computed at once, like a real link).
            // A pushed change starts reading map and tasks; the scan ends while both
            // answers, still showing it running, are on their way.
            await page.evaluate(() => {
                const api = (window as unknown as { azdTest: HeldMap }).azdTest;
                api.server.latency = { "network_map/get": 1500, "task/list": 1500 };
                const home = "11111111-1111-4111-8111-111111111111";
                api.push({ api_version: 1, type: "diagnosis_updated", data: { instance_id: home } });
                api.push({ api_version: 1, type: "task_changed", data: {} });
            });
            await page.waitForTimeout(800);
            await page.evaluate(
                (end) => (window as unknown as { azdTest: HeldMap }).azdTest.server.map.end(end),
                state,
            );
            // Well before the fallback read while scanning (10 s).
            await expect(view(page).locator("progress")).toHaveCount(0, { timeout: 5000 });
            await expect(view(page).locator(".scanbar")).toContainText(FINISHED[state] ?? /x/);
            if (map) await expect(view(page).locator(".scanbar")).toContainText("nicht gestreamt");
            await expect(chip(page)).toHaveCount(0, { timeout: 5000 });
        });
    }
}

test("T-052: a lost end of the scan heals without reload (map and task list read again)", async ({ page }) => {
    test.setTimeout(45_000);
    await startHeldScan(page, "z2m");
    await page.evaluate(() => (window as unknown as { azdTest: HeldMap }).azdTest.server.map.end("succeeded", false));
    await expect(view(page).locator(".scanbar")).toContainText(/Scan über Zigbee2MQTT/, { timeout: 15_000 });
    await expect(view(page).locator("progress")).toHaveCount(0);
    await expect(chip(page)).toHaveCount(0, { timeout: 20_000 });
});

test("over the collector's table queries the counter moves per router, on the map and in the tasks", async ({
    page,
}) => {
    await page.goto("/azd/map?mode=ha");
    await expect(canvas(page).locator("g.node").first()).toBeVisible();
    await view(page)
        .getByRole("button", { name: /Aktualisieren/ })
        .click();
    const bar = view(page).locator(".scanbar");
    await expect(bar.getByText(/Router [1-3] von 4/)).toBeVisible();
    await expect(bar.locator("[data-no-progress]")).toHaveCount(0);
    await expect(chip(page)).toContainText(/[1-3]\/4/);
    // The counter moves on; under load the scan can pass a step between two looks, so
    // the highest router seen counts, not one exact step.
    let highest = 0;
    await expect
        .poll(
            async () => {
                const text = (await bar.textContent()) ?? "";
                const seen = Number(/Router (\d) von 4/.exec(text)?.[1] ?? 0);
                highest = Math.max(highest, seen);
                return highest;
            },
            // The default looks get rarer (up to 1 s) and miss whole steps of the scan.
            { intervals: [50] },
        )
        .toBeGreaterThanOrEqual(3);
});

test("a scan through Zigbee2MQTT says it reports no progress per router, on the map and in the tasks", async ({
    page,
}) => {
    await startHeldScan(page, "z2m");
    const bar = view(page).locator(".scanbar");
    await expect(bar.locator("[data-no-progress]")).toHaveText(
        "Zigbee2MQTT fragt 4 Router ab und meldet dabei keinen Zwischenstand; die Karte kommt am Ende auf einmal.",
    );
    await expect(bar).not.toContainText("Router 0 von 4");
    await expect(bar.locator("progress")).not.toHaveAttribute("value");
    // Task chip and task list: no "0/4" that never moves.
    await expect(chip(page)).not.toContainText("0/4");
    await chip(page).click();
    await expect(page.getByText("4 Router, kein Zwischenstand von Zigbee2MQTT")).toBeVisible();
    await expect(page.locator("azd-tasks progress")).toHaveCount(0);
    await page.evaluate(() => (window as unknown as { azdTest: HeldMap }).azdTest.server.map.end("succeeded"));
});

test("a click on the empty map clears the selection; dragging the map keeps it", async ({ page }) => {
    await page.goto(`/azd/map/${HOME}/${ieee(4)}?mode=ha`);
    const detail = view(page).locator(".detail h2");
    await expect(detail).not.toHaveText("Übersicht");
    await atRest(page);
    const stage = await view(page).locator(".stage").boundingBox();
    if (!stage) throw new Error("no stage");
    // Top left corner of the stage: no node there (the zoom buttons are on the right).
    const x = stage.x + 12;
    const y = stage.y + 12;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 60, y + 40, { steps: 5 });
    await page.mouse.up();
    await expect(detail).not.toHaveText("Übersicht");
    await page.mouse.click(x, y);
    await expect(detail).toHaveText("Übersicht");
});

test("the legend lies below the map and covers no node, on wide and narrow screens", async ({ page }) => {
    for (const width of [1280, 390]) {
        await page.setViewportSize({ width, height: 800 });
        await page.goto("/azd/map?mode=ha&map=real");
        await expect(canvas(page).locator("g.node").first()).toBeVisible();
        await atRest(page);
        await view(page).getByRole("button", { name: "Einpassen" }).click();
        const legend = await view(page).locator(".under").boundingBox();
        const area = await canvas(page).boundingBox();
        if (!legend || !area) throw new Error("no box");
        expect(legend.y).toBeGreaterThanOrEqual(area.y + area.height - 1);
        const coordinator = await canvas(page).locator("g.node.coordinator").boundingBox();
        if (!coordinator) throw new Error("no coordinator");
        expect(coordinator.y + coordinator.height).toBeLessThanOrEqual(legend.y);
    }
});

test("readers and replay cannot scan or move nodes (A9.13)", async ({ page }) => {
    await page.goto("/azd/map?mode=ha&write=0");
    await expect(view(page).getByText("Nur Administratoren können die Karte aktualisieren.")).toBeVisible();
    await expect(view(page).getByRole("button", { name: /Aktualisieren/ })).toHaveCount(0);
    await expect(view(page).getByRole("button", { name: "Neu anordnen" })).toHaveCount(0);
    await page.goto("/azd/map?mode=ha&replay=1");
    await expect(view(page).getByText("Replay – Scan nicht möglich")).toBeVisible();
    await expect(view(page).getByRole("button", { name: /Aktualisieren/ })).toHaveCount(0);
});

test("dragging a node pins it via layout/move (A9.8)", async ({ page }) => {
    await page.goto("/azd/map?mode=ha");
    const node = canvas(page).locator("g.node.router").first();
    await expect(node).toBeVisible();
    await atRest(page);
    const box = await node.boundingBox();
    if (!box) throw new Error("no box");
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + 80, box.y + 60, { steps: 6 });
    await page.mouse.up();
    await expect.poll(async () => (await sentMap(page)).includes("network_map/layout/move")).toBe(true);
});

test("every router filter keeps the map drawable: no invalid positions", async ({ page }) => {
    await page.goto("/azd/map?mode=ha&map=real");
    await expect(canvas(page).locator("g.node").first()).toBeVisible();
    await atRest(page);
    const filter = view(page).locator("select").nth(3);
    const count = Math.min(5, await filter.locator("option").count());
    for (let i = 1; i < count; i++) {
        await filter.selectOption({ index: i });
        await atRest(page);
        const drawn = await canvas(page)
            .locator("g.node, g.viewport")
            .evaluateAll((all) => all.map((g) => g.getAttribute("transform") ?? ""));
        expect(drawn.length).toBeGreaterThan(1);
        expect(drawn.filter((t) => /NaN|Infinity/.test(t))).toEqual([]);
    }
});

test("500 devices draw within 3 s (A9.11)", async ({ page }) => {
    await page.goto("/azd/map?mode=ha&mapnodes=500");
    const started = Date.now();
    await expect(canvas(page).locator("g.node")).toHaveCount(501, { timeout: 3000 });
    expect(Date.now() - started).toBeLessThan(3000);
});

test("empty map: no tables yet, scan hint instead of an error", async ({ page }) => {
    await page.goto("/azd/map?mode=ha&map=empty");
    await expect(view(page).getByText("Noch kein Kartenscan.")).toBeVisible();
    await expect(canvas(page).locator("g.node.coordinator")).toHaveCount(1);
});

test("HA panel shows the map; under an HA theme no serious accessibility findings", async ({ page }) => {
    await page.goto("/azd/map?mode=ha&hatheme=default");
    // Custom HA theme (CSS variables on the document, as in radio.spec.ts).
    await page.evaluate(() => {
        const vars: Record<string, string> = {
            "--primary-background-color": "#fdf6e3",
            "--secondary-background-color": "#eee8d5",
            "--card-background-color": "#fffdf5",
            "--primary-text-color": "#073642",
            "--secondary-text-color": "#4f5b5f",
            "--divider-color": "#c9c1a8",
            "--primary-color": "#6a1b9a",
            "--text-primary-color": "#ffffff",
        };
        for (const [name, value] of Object.entries(vars)) document.documentElement.style.setProperty(name, value);
    });
    await expect(page.locator("azd-panel azd-network-map azd-map-canvas g.node").first()).toBeVisible();
    await axe(page);
});

test("widths and themes: nothing overflows; screenshots", async ({ page }, info) => {
    test.skip(info.project.name !== "chromium", "screenshots once");
    for (const width of [360, 390, 768, 1440]) {
        for (const scheme of ["light", "dark"] as const) {
            await page.setViewportSize({ width, height: 900 });
            await page.emulateMedia({ colorScheme: scheme });
            await page.goto(`/azd/map/${HOME}/${ieee(3)}?mode=ha&hatheme=system`);
            await expect(canvas(page).locator("g.node").first()).toBeVisible();
            const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
            expect(overflow).toBeLessThanOrEqual(0);
            await page.screenshot({ path: `${SHOTS}/karte-${width}-${scheme}.png`, fullPage: true });
        }
    }
    await axe(page);
});

// -- force layout -------------------------------------------------------------

const REAL = "/azd/map?mode=ha&map=real";
const ROUTER = (i: number) => `0x00178801${i.toString(16).padStart(8, "0")}`;
const DEVICE = (i: number) => `0x00158d01${i.toString(16).padStart(8, "0")}`;
/** Same rules as network-map-real.ts (29 routers, 4 of them loose, 59 devices). */
const uplink = (i: number): number | null => (i >= 25 ? null : i < 8 ? -1 : Math.floor((i - 8) / 3));
const parentOf = (i: number) => (i % 10 === 0 ? "0x00124b0000000001" : ROUTER((i * 7) % 25));
const dist = (a: [number, number] | undefined, b: [number, number] | undefined) =>
    a && b ? Math.hypot(a[0] - b[0], a[1] - b[1]) : Number.NaN;

test("T-034: end devices bundle at their parent, linked routers lie closer, loose ones near the group", async ({
    page,
}) => {
    await page.goto(REAL);
    await expect(canvas(page).locator("g.node")).toHaveCount(89);
    await atRest(page);
    const pos = await positions(page);
    const hubs = ["0x00124b0000000001", ...Array.from({ length: 29 }, (_, i) => ROUTER(i))];
    let nearest = 0;
    for (let i = 0; i < 59; i++) {
        const own = dist(pos[DEVICE(i)], pos[parentOf(i)]);
        const closest = Math.min(...hubs.map((h) => dist(pos[DEVICE(i)], pos[h])));
        if (own <= closest + 0.01) nearest += 1;
    }
    expect(nearest / 59).toBeGreaterThanOrEqual(0.9);
    // Linked router pairs (uplinks) against pairs without a link.
    const linked: number[] = [];
    const unlinked: number[] = [];
    for (let i = 0; i < 25; i++)
        for (let j = i + 1; j < 25; j++) {
            const d = dist(pos[ROUTER(i)], pos[ROUTER(j)]);
            const link = uplink(j) === i || uplink(i) === j || (i % 4 === 1 && j === i + 5);
            (link ? linked : unlinked).push(d);
        }
    const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
    expect(mean(linked)).toBeLessThan(0.6 * mean(unlinked));
    // Routers keep room for their groups and labels; loose routers stay near the group.
    let closestHubs = Number.POSITIVE_INFINITY;
    for (const a of hubs) for (const b of hubs) if (a < b) closestHubs = Math.min(closestHubs, dist(pos[a], pos[b]));
    expect(closestHubs).toBeGreaterThanOrEqual(60);
    const centre = pos["0x00124b0000000001"];
    const loose = new Set([25, 26, 27, 28].map(ROUTER));
    const reach = Math.max(
        ...Object.entries(pos)
            .filter(([k]) => !loose.has(k))
            .map(([, p]) => dist(p, centre)),
    );
    for (let i = 25; i < 29; i++) expect(dist(pos[ROUTER(i)], centre)).toBeLessThanOrEqual(reach * 1.15);
});

test("T-034: labels of the fitted map do not overlap", async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 1000 });
    await page.goto(REAL);
    await atRest(page);
    const boxes = await canvas(page).evaluate((el) =>
        [...(el.shadowRoot?.querySelectorAll("g.labels text") ?? [])].map((t) => {
            const r = (t as SVGTextElement).getBBox();
            return [r.x, r.y, r.x + r.width, r.y + r.height];
        }),
    );
    // Most routers carry their name, and no two names cover each other.
    expect(boxes.length).toBeGreaterThanOrEqual(24); // of 30 (coordinator and routers)
    for (let i = 0; i < boxes.length; i++)
        for (let j = i + 1; j < boxes.length; j++) {
            const [a, b] = [boxes[i] as number[], boxes[j] as number[]];
            const overlap =
                Math.min(a[2] ?? 0, b[2] ?? 0) - Math.max(a[0] ?? 0, b[0] ?? 0) > 1 &&
                Math.min(a[3] ?? 0, b[3] ?? 0) - Math.max(a[1] ?? 0, b[1] ?? 0) > 1;
            expect(overlap, `labels ${i} and ${j}`).toBe(false);
        }
});

test("T-034: the rest state is the same on every opening and is kept once (A9.8)", async ({ page, context }) => {
    await page.goto(REAL);
    await atRest(page);
    const first = await positions(page);
    await expect.poll(() => sentMap(page)).toEqual(["network_map/layout/settle"]);
    // A fresh opening (new fake server, nothing kept) settles to the same picture.
    const other = await context.newPage();
    await other.goto(REAL);
    await atRest(other);
    expect(maxShift(first, await positions(other))).toBeLessThanOrEqual(5);
    // Opening again with the kept rest state: nothing moves, nothing is written.
    await page.getByRole("link", { name: "Übersicht" }).first().click();
    await page.getByRole("link", { name: "Netzwerkkarte" }).first().click();
    await expect(canvas(page).locator("g.node")).toHaveCount(89);
    await expect(canvas(page)).not.toHaveAttribute("data-settling", "");
    expect(maxShift(first, await positions(page))).toBeLessThanOrEqual(0.1);
    expect(await sentMap(page)).toEqual(["network_map/layout/settle"]);
});

test("T-034: a new device moves the others by at most 5 px", async ({ page }) => {
    await page.goto(REAL);
    await atRest(page);
    const before = await positions(page);
    await page.evaluate(() => {
        const test = (window as unknown as { azdTest: { server: { map: { extra: number } }; push(e: unknown): void } })
            .azdTest;
        test.server.map.extra = 1;
        test.push({
            api_version: 1,
            type: "network_map_changed",
            data: { instance_id: "11111111-1111-4111-8111-111111111111", reason: "table" },
        });
    });
    await expect(canvas(page).locator("g.node")).toHaveCount(90);
    await atRest(page);
    const after = await positions(page);
    expect(maxShift(before, after)).toBeLessThanOrEqual(5);
    // The new device sits at its parent.
    expect(dist(after[DEVICE(59)], after[parentOf(59)])).toBeLessThan(80);
});

/** Drag ``ieee`` by (dx, dy) screen pixels with mouse or touch pointer events. */
async function dragNode(page: Page, ieee: string, dx: number, dy: number, touch = false): Promise<void> {
    const node = canvas(page).locator(`g.node[data-ieee="${ieee}"]`);
    const box = await node.boundingBox();
    if (!box) throw new Error("no box");
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    if (!touch) {
        await page.mouse.move(x, y);
        await page.mouse.down();
        await page.mouse.move(x + dx, y + dy, { steps: 12 });
        return;
    }
    await node.evaluate(
        (el, [x0, y0, ddx, ddy]) => {
            const svg = el.closest("svg") as SVGSVGElement;
            const fire = (target: Element, type: string, cx: number, cy: number) =>
                target.dispatchEvent(
                    new PointerEvent(type, {
                        pointerId: 7,
                        pointerType: "touch",
                        isPrimary: true,
                        bubbles: true,
                        composed: true,
                        clientX: cx,
                        clientY: cy,
                        button: 0,
                    }),
                );
            fire(el, "pointerdown", x0 as number, y0 as number);
            for (let i = 1; i <= 12; i++)
                fire(
                    svg,
                    "pointermove",
                    (x0 as number) + ((ddx as number) * i) / 12,
                    (y0 as number) + ((ddy as number) * i) / 12,
                );
        },
        [x, y, dx, dy],
    );
}

async function dropNode(page: Page, touch = false): Promise<void> {
    if (!touch) {
        await page.mouse.up();
        return;
    }
    await canvas(page).evaluate((el) => {
        const svg = el.shadowRoot?.querySelector("svg") as SVGSVGElement;
        svg.dispatchEvent(
            new PointerEvent("pointerup", { pointerId: 7, pointerType: "touch", bubbles: true, composed: true }),
        );
    });
}

for (const touch of [false, true]) {
    test(`T-034: dragging pulls the neighbours along, then rest within 3 s; pinned stay (${touch ? "touch" : "mouse"})`, async ({
        page,
    }) => {
        await page.goto(REAL);
        await atRest(page);
        // A router dragged before is pinned and must not move with the next drag.
        await dragNode(page, ROUTER(1), 60, 40, touch);
        await dropNode(page, touch);
        await atRest(page);
        await expect
            .poll(async () => (await sentMap(page)).filter((c) => c === "network_map/layout/move").length)
            .toBe(1);
        const start = await positions(page);
        const router = ROUTER(0);
        const children = [8, 9, 10].map(ROUTER); // routers hanging on router 0
        await dragNode(page, router, 150, 90, touch);
        await page.waitForTimeout(300); // a few frames while the node is held
        const during = await positions(page);
        const followed = children.filter((c) => dist(during[c], start[c]) > 5).length;
        expect(followed).toBeGreaterThan(0);
        await dropNode(page, touch);
        const took = await atRest(page, 3000);
        console.log(`T-034 Ziehen (${touch ? "Touch" : "Maus"}): Ruhe nach ${took} ms`);
        expect(took).toBeLessThan(3000);
        const end = await positions(page);
        expect(dist(end[ROUTER(1)], start[ROUTER(1)])).toBeLessThanOrEqual(0.1);
        // The new rest state of the swung neighbours is kept in one call.
        await expect
            .poll(async () => (await sentMap(page)).filter((c) => c === "network_map/layout/settle").length)
            .toBeGreaterThanOrEqual(2);
    });
}

test("T-034: 1,500 devices settle within 3 s, then the map stops (no frames at rest)", async ({ page }) => {
    await page.addInitScript(() => {
        const w = window as unknown as { rafCount: number; settling: number[] };
        w.rafCount = 0;
        w.settling = [];
        const raf = window.requestAnimationFrame.bind(window);
        window.requestAnimationFrame = (cb) => {
            w.rafCount += 1;
            return raf(cb);
        };
        // When the canvas starts and ends settling (page time), without polling the DOM.
        const toggle = Element.prototype.toggleAttribute;
        Element.prototype.toggleAttribute = function (name: string, force?: boolean) {
            if (name === "data-settling" && force !== this.hasAttribute(name)) w.settling.push(performance.now());
            return toggle.call(this, name, force);
        };
    });
    await page.goto("/azd/map?mode=ha&mapnodes=1500");
    await expect(canvas(page).locator("g.node")).toHaveCount(1501, { timeout: 5000 });
    await atRest(page, 10_000);
    const marks = await page.evaluate(() => (window as unknown as { settling: number[] }).settling);
    // From the first drawing (settling starts) to the rest.
    const took = Math.round((marks.at(-1) ?? 0) - (marks[0] ?? 0));
    console.log(`T-034 1500 Geräte: Einschwingen ${took} ms (${marks.length / 2} Lauf/Läufe)`);
    expect(took).toBeLessThan(3000);
    const frames = () => page.evaluate(() => (window as unknown as { rafCount: number }).rafCount);
    const before = await frames();
    const still = await positions(page);
    await page.waitForTimeout(700);
    expect(await frames()).toBe(before);
    expect(maxShift(still, await positions(page))).toBe(0);
    await expect(canvas(page)).not.toHaveAttribute("data-settling", "");
});

test("T-034: reduced motion shows the rest state at once, the same as with animation", async ({ page, context }) => {
    await page.goto(REAL);
    await atRest(page);
    const animated = await positions(page);
    const reduced = await context.newPage();
    await reduced.emulateMedia({ reducedMotion: "reduce" });
    await reduced.addInitScript(() => {
        const w = window as unknown as { rafCount: number };
        w.rafCount = 0;
        const raf = window.requestAnimationFrame.bind(window);
        window.requestAnimationFrame = (cb) => {
            w.rafCount += 1;
            return raf(cb);
        };
    });
    await reduced.goto(REAL);
    await atRest(reduced, 5000);
    expect(maxShift(animated, await positions(reduced))).toBeLessThanOrEqual(5);
    // One frame computes the rest state; no animation frames follow.
    expect(await reduced.evaluate(() => (window as unknown as { rafCount: number }).rafCount)).toBeLessThan(10);
});

test("T-034: filters leave nodes out (with links); the search only dims; reset brings them back", async ({ page }) => {
    await page.goto(`/azd/map/${HOME}/${DEVICE(1)}?mode=ha&map=real`);
    await atRest(page);
    const before = await positions(page);
    await expect(canvas(page).locator(`g.node[data-ieee="${DEVICE(1)}"]`)).toHaveClass(/selected/);
    const role = view(page).getByLabel("Rolle");
    await role.selectOption("router");
    // End devices and their links are gone; the selected device was filtered out.
    await expect(canvas(page).locator("g.node.end_device")).toHaveCount(0);
    expect(
        await canvas(page)
            .locator("line")
            .evaluateAll(
                (ls, devices) => ls.filter((l) => devices.some((d) => l.getAttribute("data-id")?.includes(d))).length,
                [DEVICE(0).slice(0, 10)],
            ),
    ).toBe(0);
    await expect(view(page).locator(".detail h2")).toHaveText("Übersicht");
    await expect(view(page).locator(".detail")).toContainText("29 von 29");
    await expect(view(page).locator(".detail")).toContainText("0 von 59");
    await atRest(page);
    // Nothing of the filtered view is kept.
    await expect.poll(() => sentMap(page)).toEqual(["network_map/layout/settle"]);
    // Live data keep the filtered view where it is.
    const filtered = await positions(page);
    const gets = () => page.evaluate(() => (window as unknown as { azdTest: TestApi }).azdTest.server.map.gets);
    const count = await gets();
    await page.evaluate(() =>
        (window as unknown as { azdTest: { push(e: unknown): void } }).azdTest.push({
            api_version: 1,
            type: "network_map_changed",
            data: { instance_id: "11111111-1111-4111-8111-111111111111", reason: "table" },
        }),
    );
    await expect.poll(gets).toBeGreaterThan(count);
    await atRest(page);
    expect(maxShift(filtered, await positions(page))).toBeLessThanOrEqual(0.1);
    await role.selectOption("");
    await expect(canvas(page).locator("g.node")).toHaveCount(89);
    expect(maxShift(before, await positions(page))).toBeLessThanOrEqual(0.1);
    // The search does not remove anything, it dims the rest.
    await view(page).getByRole("searchbox", { name: "Gerät suchen" }).fill("Sensor 1 ");
    await expect(canvas(page).locator("g.node")).toHaveCount(89);
    expect(await canvas(page).locator("g.node.dim").count()).toBeGreaterThan(0);
});

// -- Lovelace card -----------------------------------------------------------

test("Lovelace card: last stored map, read-only, in the card picker (A9.20, A9.21)", async ({ page }) => {
    await page.goto("/?mode=card");
    const card = page.locator("azd-network-map-card");
    await expect(card.locator("azd-map-canvas g.node").first()).toBeVisible();
    await expect(card.getByText("Zigbee-Netzwerkkarte")).toBeVisible();
    // Read-only: no action buttons, only the nodes of the drawing.
    await expect(card.locator("button")).toHaveCount(0);
    const picker = await page.evaluate(
        () => (window as unknown as { customCards?: Array<{ type: string }> }).customCards?.map((c) => c.type) ?? [],
    );
    expect(picker).toContain("azd-network-map-card");
    // Selecting a node offers AZD and the HA device page; nothing is sent.
    await card.locator(`azd-map-canvas g.node[data-ieee="${ieee(4)}"]`).click();
    await expect(card.getByRole("link", { name: "In Home Assistant öffnen" })).toHaveAttribute(
        "href",
        "/config/devices/device/dev-4",
    );
    await expect(card.getByRole("link", { name: "Karte in AZD öffnen" })).toHaveAttribute(
        "href",
        `/azd/map/${HOME}/${ieee(4)}`,
    );
    expect(await sentMap(page)).toEqual([]);
    expect(await sentCount(page)).toBe(0);
    await axe(page);
});

test("Lovelace card: a profile change reads again without reload; removing ends the subscription (A9.21)", async ({
    page,
}) => {
    await page.goto("/?mode=card");
    const card = page.locator("azd-network-map-card");
    await expect(card.locator("azd-map-canvas g.node").first()).toBeVisible();
    const gets = () => page.evaluate(() => (window as unknown as { azdTest: TestApi }).azdTest.server.map.gets);
    const subscriptions = () =>
        page.evaluate(() => (window as unknown as { azdTest: { subscriptions(): number } }).azdTest.subscriptions());
    await expect.poll(subscriptions).toBe(1);
    const before = await gets();
    await page.evaluate(() =>
        (window as unknown as { azdTest: { push(e: unknown): void } }).azdTest.push({
            api_version: 1,
            type: "diagnostics_changed",
            data: { instance_id: "" },
        }),
    );
    await expect.poll(gets).toBe(before + 1);
    await page.evaluate(() => document.querySelector("azd-network-map-card")?.remove());
    await expect.poll(subscriptions).toBe(0);
});

/** Scale and shift of the drawn map, read from the viewport group. */
const view3 = async (page: Page): Promise<{ k: number; x: number; y: number }> => {
    const m = /translate\(([-\d.e]+) ([-\d.e]+)\) scale\(([-\d.e]+)\)/.exec((await transform(page)) ?? "");
    if (!m) throw new Error("no transform");
    return { x: Number(m[1]), y: Number(m[2]), k: Number(m[3]) };
};

/** Fire touch pointer events on the map: each step is ``[type, pointer id, x, y]``. */
async function touches(page: Page, steps: Array<[string, number, number, number]>, onNode?: string): Promise<void> {
    await canvas(page).evaluate(
        (el, [list, node]) => {
            const svg = el.shadowRoot?.querySelector("svg") as SVGSVGElement;
            const start = node ? (el.shadowRoot?.querySelector(`g.node[data-ieee="${node}"]`) ?? svg) : svg;
            for (const [type, id, cx, cy] of list as Array<[string, number, number, number]>)
                (type === "pointerdown" ? start : svg).dispatchEvent(
                    new PointerEvent(type, {
                        pointerId: id,
                        pointerType: "touch",
                        isPrimary: id === 1,
                        bubbles: true,
                        composed: true,
                        clientX: cx,
                        clientY: cy,
                        button: 0,
                    }),
                );
        },
        [steps, onNode ?? null] as const,
    );
}

/** A point on the map far from every node (screen pixels), for pan and pinch. */
const emptySpot = (page: Page) =>
    canvas(page).evaluate((el) => {
        const box = el.getBoundingClientRect();
        const centres = [...(el.shadowRoot?.querySelectorAll("g.node") ?? [])].map((g) => {
            const r = g.getBoundingClientRect();
            return [r.x + r.width / 2, r.y + r.height / 2];
        });
        let best = { x: box.x + box.width / 2, y: box.y + box.height / 2, d: -1 };
        for (let fx = 0.2; fx <= 0.8; fx += 0.05)
            for (let fy = 0.2; fy <= 0.8; fy += 0.05) {
                const x = box.x + box.width * fx;
                const y = box.y + box.height * fy;
                const d = Math.min(...centres.map(([cx, cy]) => Math.hypot((cx ?? 0) - x, (cy ?? 0) - y)));
                if (d > best.d) best = { x, y, d };
            }
        return best;
    });

test("touch: a tap selects, one finger pans, two fingers zoom around their centre", async ({ page }) => {
    await page.goto("/azd/map?mode=ha");
    await expect(canvas(page).locator("g.node.router").first()).toBeVisible();
    await atRest(page);
    // Tap on a node: selects it, moves nothing.
    const box = await canvas(page)
        .locator(`g.node[data-ieee="${ieee(4)}"]`)
        .boundingBox();
    if (!box) throw new Error("no box");
    const [tx, ty] = [box.x + box.width / 2, box.y + box.height / 2];
    await touches(
        page,
        [
            ["pointerdown", 1, tx, ty],
            ["pointerup", 1, tx, ty],
        ],
        ieee(4),
    );
    await expect(canvas(page).locator(`g.node[data-ieee="${ieee(4)}"]`)).toHaveClass(/selected/);
    expect(await sentMap(page)).not.toContain("network_map/layout/move");
    // One finger on the empty map pans it.
    const spot = await emptySpot(page);
    const before = await view3(page);
    await touches(page, [
        ["pointerdown", 1, spot.x, spot.y],
        ...Array.from(
            { length: 8 },
            (_, i) =>
                ["pointermove", 1, spot.x + (i + 1) * 5, spot.y + (i + 1) * 3] as [string, number, number, number],
        ),
        ["pointerup", 1, spot.x + 40, spot.y + 24],
    ]);
    const panned = await view3(page);
    expect(panned.x - before.x).toBeCloseTo(40, 0);
    expect(panned.y - before.y).toBeCloseTo(24, 0);
    expect(panned.k).toBe(before.k);
    // Two fingers 60 px apart, the second moves 30 px further: 1.5 times the zoom, and
    // the point between the fingers stays where it is on screen.
    const rect = await canvas(page).evaluate((el) => {
        const r = el.getBoundingClientRect();
        return { x: r.x, y: r.y };
    });
    const mid = { x: spot.x + 15, y: spot.y };
    const mapPoint = { x: (mid.x - rect.x - panned.x) / panned.k, y: (mid.y - rect.y - panned.y) / panned.k };
    await touches(page, [
        ["pointerdown", 1, spot.x - 30, spot.y],
        ["pointerdown", 2, spot.x + 30, spot.y],
        ["pointermove", 2, spot.x + 60, spot.y],
        ["pointerup", 2, spot.x + 60, spot.y],
        ["pointerup", 1, spot.x - 30, spot.y],
    ]);
    const zoomed = await view3(page);
    expect(zoomed.k / panned.k).toBeCloseTo(1.5, 2);
    expect(mapPoint.x * zoomed.k + zoomed.x + rect.x).toBeCloseTo(mid.x, 0);
    expect(mapPoint.y * zoomed.k + zoomed.y + rect.y).toBeCloseTo(mid.y, 0);
    expect(await sentMap(page)).not.toContain("network_map/layout/move");
});

test("touch: a second finger during a drag zooms and the node goes back unmoved", async ({ page }) => {
    await page.goto("/azd/map?mode=ha");
    const node = canvas(page).locator("g.node.router").first();
    await expect(node).toBeVisible();
    await atRest(page);
    const id = (await node.getAttribute("data-ieee")) ?? "";
    const start = (await positions(page))[id];
    const box = await node.boundingBox();
    if (!box) throw new Error("no box");
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
    await touches(
        page,
        [
            ["pointerdown", 1, x, y],
            ["pointermove", 1, x + 20, y + 10],
            ["pointermove", 1, x + 40, y + 20],
            ["pointerdown", 2, x + 140, y + 20],
            ["pointermove", 2, x + 180, y + 20],
            ["pointerup", 2, x + 180, y + 20],
            ["pointerup", 1, x + 40, y + 20],
        ],
        id,
    );
    await atRest(page);
    expect(dist((await positions(page))[id], start)).toBeLessThanOrEqual(0.1);
    expect(await sentMap(page)).not.toContain("network_map/layout/move");
});

test.describe("real touch input (Chromium, touch screen emulated)", () => {
    test.use({ hasTouch: true });
    test("a finger drag on the map pans it and does not scroll the page", async ({ page, browserName }) => {
        test.skip(browserName !== "chromium", "touch input over CDP exists only in Chromium");
        await page.goto("/azd/map?mode=ha");
        await expect(canvas(page).locator("g.node.router").first()).toBeVisible();
        await atRest(page);
        const spot = await emptySpot(page);
        const before = await view3(page);
        const scroll = await page.evaluate(() => [window.scrollX, window.scrollY]);
        const cdp = await page.context().newCDPSession(page);
        const touch = (type: "touchStart" | "touchMove" | "touchEnd", x: number, y: number) =>
            cdp.send("Input.dispatchTouchEvent", {
                type,
                touchPoints: type === "touchEnd" ? [] : [{ x, y, id: 1 }],
            });
        await touch("touchStart", spot.x, spot.y);
        for (let i = 1; i <= 8; i++) await touch("touchMove", spot.x + i * 6, spot.y + i * 4);
        await touch("touchEnd", spot.x + 48, spot.y + 32);
        const after = await view3(page);
        expect(after.x - before.x).toBeCloseTo(48, 0);
        expect(after.y - before.y).toBeCloseTo(32, 0);
        expect(await page.evaluate(() => [window.scrollX, window.scrollY])).toEqual(scroll);
    });
});

test("touch: a cancelled drag under a filter leaves the unfiltered map unchanged", async ({ page }) => {
    await page.goto(`/azd/map?mode=ha&map=real`);
    await atRest(page);
    const before = await positions(page);
    await view(page).getByLabel("Rolle").selectOption("router");
    await expect(canvas(page).locator("g.node.end_device")).toHaveCount(0);
    await atRest(page);
    const id = ROUTER(2);
    const box = await canvas(page).locator(`g.node[data-ieee="${id}"]`).boundingBox();
    if (!box) throw new Error("no box");
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
    await touches(
        page,
        [
            ["pointerdown", 1, x, y],
            ["pointermove", 1, x + 30, y + 20],
            ["pointermove", 1, x + 60, y + 40],
            ["pointerdown", 2, x + 160, y + 40],
            ["pointerup", 2, x + 160, y + 40],
            ["pointerup", 1, x + 60, y + 40],
        ],
        id,
    );
    await atRest(page);
    // The filtered view may settle anew (its nodes swung along); the kept map may not.
    await view(page).getByLabel("Rolle").selectOption("");
    await expect(canvas(page).locator("g.node")).toHaveCount(89);
    await atRest(page);
    expect(maxShift(before, await positions(page))).toBeLessThanOrEqual(0.1);
    expect(await sentMap(page)).not.toContain("network_map/layout/move");
});
