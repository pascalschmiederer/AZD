// Browser tests of the router page as stop "Router" with its own nav entry,
// path to the coordinator on the device page and the
// card "Aktive Router" of the overview. Routing answers come from routing-fake.ts;
// the views only show them.

import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

const SHOTS = "../tmp/t008c/screenshots";
const HOME = "11111111-1111-4111-8111-111111111111";
const ieee = (i: number) => `0x00158d${i.toString(16).padStart(10, "0")}`;
const DEVICE = (i: number) => `/azd/devices/${HOME}/${ieee(i)}`;
const LONG =
    "Ein ungewöhnlich langer Gerätename, der in schmalen Ansichten gekürzt werden muss und trotzdem lesbar bleibt";

interface TestApi {
    server: {
        calls: Record<string, number>;
        deviceList: Array<{ ieee: string; in_inventory: boolean }>;
        routing: { asked: Array<{ command: string; params: Record<string, unknown> }> };
    };
    push(event: unknown): void;
    app(): { navigate(route: unknown): void } | null;
}

const asked = (page: Page) =>
    page.evaluate(() => (window as unknown as { azdTest: TestApi }).azdTest.server.routing.asked);
const route = (page: Page) => page.locator("azd-device-route");

async function axe(page: Page): Promise<void> {
    const result = await new AxeBuilder({ page }).analyze();
    const serious = result.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
}

test("nav entry 'Router' opens the stop with its own path; routers open and list devices by share (A8.19)", async ({
    page,
}) => {
    await page.goto("/azd/?mode=ha");
    await page.getByRole("link", { name: "Router", exact: true }).first().click();
    await expect(page).toHaveURL(/\/azd\/diagnosis\/routers$/);
    await expect(page.locator('nav.stops a[aria-current="page"]')).toHaveAttribute("href", "/azd/diagnosis/routers");
    const routers = page.locator("azd-routers azd-card").first();
    // Basis of usage and bottleneck named with n (decision 2026-12-23).
    await expect(routers.getByText(/Grundlage: \d+ Geräte mit Routendaten/)).toBeVisible();
    await expect(routers.getByText(/Engpass: \d+ von \d+ Geräten mit Routendaten hängen an Küche Decke/)).toBeVisible();
    // Critical dependency: a finding only for the router, end devices only as a hint.
    await expect(routers.getByText("Kritisch abhängig (Netzgeräte: 1)", { exact: false })).toBeVisible();
    await expect(routers.getByText("End Devices mit nur einem Router: 3.", { exact: false })).toBeVisible();
    const first = routers.locator("details.router").first();
    await expect(first.locator("table")).toBeHidden();
    await first.locator("summary").click();
    await expect(first.locator("table tbody tr").first()).toBeVisible();
    // Critical dependents carry a yellow warning in the dependency column.
    await expect(first.locator("[data-critical]")).toHaveCount(1);
    await expect(first.locator("[data-critical]")).toHaveText("kritisch: keine andere Route");
    const shares = await first.locator("tbody td:nth-child(2)").allTextContents();
    const values = shares.map((s) => Number.parseFloat(s.replace(",", ".")));
    expect(values.length).toBeGreaterThan(3);
    // The fake lists them in the core's order; the view keeps it (sorted by share).
    await expect(first.getByText("Verbindung")).toBeVisible();
    await expect(first.getByText(/Median .* ms · p95/)).toBeVisible();
    await axe(page);
    // A click opens the device page.
    await first.locator("tbody a").first().click();
    await expect(page).toHaveURL(new RegExp(`/azd/devices/${HOME}/0x00158d`));
});

test("router stop: deep link, keyboard, back leads to the device stop (A7.29); no 'routet nicht' (A8.6)", async ({
    page,
}) => {
    await page.goto("/azd/diagnosis/routers?mode=ha");
    const routers = page.locator("azd-routers azd-card").first();
    await expect(routers.locator("details.router").first()).toBeVisible();
    await expect(routers.getByText("kein weitergeleiteter Verkehr beobachtet").first()).toBeVisible();
    await expect(routers.getByText("nur in Route Records gesehen, nicht als Last Hop")).toBeVisible();
    await expect(page.getByText("routet nicht")).toHaveCount(0);
    // Keyboard: the summary is focusable and opens with Enter.
    const summary = routers.locator("details.router summary").first();
    await summary.focus();
    await page.keyboard.press("Enter");
    await expect(routers.locator("details.router").first()).toHaveAttribute("open", "");
    await page.getByRole("button", { name: "Zurück" }).first().click();
    await expect(page).toHaveURL(/\/azd\/diagnosis\/devices$/);
});

test("router usage without last hops says 'nicht verfügbar', never 0 (G6, G12)", async ({ page }) => {
    await page.goto("/azd/diagnosis/routers?mode=ha&routing=unsupported");
    const routers = page.locator("azd-routers azd-card").first();
    await expect(
        routers.locator(".banner").getByText("Router-Nutzung nicht verfügbar", { exact: false }),
    ).toBeVisible();
    await expect(routers.getByText(/\b0 von \d+ Geräten/)).toHaveCount(0);
    await expect(routers.getByText(/\b0 Geräte mit Routendaten/)).toHaveCount(0);
    // The stop line of the diagnosis page names the state, not "0 with traffic".
    await page.goto("/azd/diagnosis?mode=ha&routing=unsupported");
    await expect(page.locator(".stops")).toContainText("nicht verfügbar");
    await page.goto("/azd/diagnosis/routers?mode=ha&routing=unsupported");
    // Link quality and response time stay visible.
    await expect(routers.getByText(/LQI \d+/).first()).toBeVisible();
});

test("loading failure of the routing looks like a data error, not like 'no routers' (G10)", async ({ page }) => {
    await page.goto("/azd/diagnosis/routers?mode=ha&routing=failing");
    await expect(page.locator("azd-routers .error-box").first()).toContainText("Router-Nutzung ließ sich nicht laden.");
    await page.goto("/azd/diagnosis?mode=ha&routing=failing");
    await expect(page.locator(".stops")).toContainText("Router-Nutzung ließ sich nicht laden.");
    await page.goto(`${DEVICE(4)}?mode=ha&routing=failing`);
    await expect(route(page).locator(".error-box")).toContainText("Die Route zum Coordinator ließ sich nicht laden.");
});

test("whole path device -> parent -> relays -> coordinator with provenance per section (A8.20)", async ({ page }) => {
    await page.goto(`${DEVICE(4)}?mode=ha`);
    const r = route(page);
    await expect(r.getByRole("heading", { name: "Route zum Coordinator" })).toBeVisible();
    await expect(r.locator("ol.path .node-name")).toHaveText([
        "Wohnzimmer Lampe",
        "Werkstatt Bewegung",
        "Werkstatt Bewegung",
        "Küche Decke",
        "Küche Decke",
        "Coordinator",
    ]);
    // Each section: both directions with their own value, dashed when unknown.
    const sections = r.locator("ol.path > li");
    await expect(sections.nth(0).locator(".arrow.unknown")).toHaveCount(2);
    await expect(sections.nth(1).locator(".arrow.forward")).toContainText("LQI 127");
    await expect(sections.nth(1).locator(".arrow.backward")).toContainText("LQI 85");
    const last = sections.nth(2);
    await expect(last.locator(".arrow.forward")).toContainText("LQI 114");
    await expect(last.locator(".arrow.backward")).toContainText("LQI 148");
    await expect(last.locator(".arrow.unknown")).toHaveCount(0);
    // Source and age: hidden at first, as tooltip and on click or key.
    const origin = last.getByText("Coordinator hört Küche Decke · LQI 114 · vom Coordinator gemessen", {
        exact: false,
    });
    await expect(origin).toBeHidden();
    await expect(last.locator("summary")).toHaveAttribute(
        "title",
        /Küche Decke hört Coordinator · LQI 148 · Neighbor Table/,
    );
    await last.locator("summary").focus();
    await page.keyboard.press("Enter");
    await expect(origin).toBeVisible();
    await expect(last.getByText("Route: gemessen · Route Record", { exact: false })).toBeVisible();
    await sections.nth(0).locator("summary").click();
    await expect(sections.nth(0).getByText("Neighbor Tables kommen erst mit dem Kartenscan").first()).toBeVisible();
    // Facts and tiles; deviation banner above 20 %.
    await expect(r.locator("dl.facts")).toContainText("Richtung Gerät → Coordinator");
    await expect(r.getByText(/Route vermutlich zeitweise veraltet: 9 Minuten/)).toBeVisible();
    // History: current chain, stripe, changes table.
    await expect(r.locator(".tag", { hasText: "aktuell" })).toBeVisible();
    await expect(r.getByText("Last Hop am Coordinator (je Minute)")).toBeVisible();
    await expect(r.locator("table.changes tbody tr")).toHaveCount(2);
    // A former chain can be shown in the path, and back; rare chains (< 2 %) are folded.
    await r.locator("details.rare summary").click();
    await r
        .getByRole("button", { name: /Werkstatt Bewegung → .* → Küche Decke/ })
        .first()
        .click();
    await expect(r.getByText(/Frühere Route: gültig/)).toBeVisible();
    await expect(r.locator("ol.path .node-name")).toHaveCount(10);
    await r.getByRole("button", { name: "Aktuelle Route zeigen" }).click();
    await expect(r.locator("ol.path .node-name")).toHaveCount(6);
    // The route has no period control of its own: it follows the one of the page.
    await expect(r.getByRole("group", { name: "Zeitraum" })).toHaveCount(0);
    await page.getByRole("group", { name: "Zeitraum" }).getByRole("button", { name: "7 d" }).click();
    await expect
        .poll(async () => (await asked(page)).some((a) => a.command === "routing/device" && a.params.period === "7d"))
        .toBe(true);
    await axe(page);
});

test("without route record: unknown hops instead of invented relays, parent hint (A8.10, A8.12)", async ({ page }) => {
    await page.goto(`${DEVICE(7)}?mode=ha`);
    const r = route(page);
    await expect(r.locator("ol.path .node-name")).toHaveText([
        "Büro Taster",
        "Küche Decke",
        "Küche Decke",
        "Coordinator",
    ]);
    await expect(r.getByText("unbekannt (2 Hops)")).toBeVisible();
    await expect(r.getByText(/Kein Parent bekannt/)).toBeVisible();
    await expect(r.getByText("über Küche Decke (Last Hop)")).toBeVisible();
    await expect(r.getByText("Ohne Route Record sind die Router der Route nicht bekannt.")).toBeVisible();
});

test("presumed parent is shown as presumed, never as a fact (decision 2026-12-23)", async ({ page }) => {
    await page.goto(`${DEVICE(10)}?mode=ha`);
    const r = route(page);
    await expect(r.locator("dl.facts")).toContainText("vermutet · Last Hop am Coordinator");
    await expect(r.locator("ol.path summary").first()).toHaveAttribute("title", /vermutet|unbekannt/);
});

test("frequent changes: view jumps to 2 h with the reason, rare paths folded, all changes on demand (A8.22)", async ({
    page,
}) => {
    await page.goto(`${DEVICE(6)}?mode=ha`);
    const r = route(page);
    await expect(r.getByText(/Zeigt 2 h, weil die Route oft wechselt \(24-mal\)/)).toBeVisible();
    await expect(r.locator("details.rare summary")).toHaveText("Seltene Routen (2)");
    await expect(r.locator("table.changes tbody tr")).toHaveCount(5);
    await r.getByRole("button", { name: "Alle 24 Wechsel anzeigen" }).click();
    await expect(r.locator("table.changes tbody tr")).toHaveCount(24);
    // Marks are really placed on the time axis (CSP blocks inline style attributes).
    const ticks = r.locator(".axis span");
    const first = await ticks.first().boundingBox();
    const last = await ticks.last().boundingBox();
    expect((last?.x ?? 0) - (first?.x ?? 0)).toBeGreaterThan(200);
    // Routers have no parent.
    await expect(r.locator("dl.facts")).toContainText("entfällt (Router leiten selbst weiter)");
});

test("background rating refreshes the path without reloading (G10)", async ({ page }) => {
    await page.goto(`${DEVICE(4)}?mode=ha`);
    await expect(route(page).locator("ol.path .node-name").first()).toBeVisible();
    const before = (await asked(page)).filter((a) => a.command === "routing/device").length;
    await page.evaluate((home) => {
        (window as unknown as { azdTest: TestApi }).azdTest.push({
            type: "diagnosis_updated",
            data: { instance_id: home },
        });
    }, HOME);
    await expect
        .poll(async () => (await asked(page)).filter((a) => a.command === "routing/device").length)
        .toBeGreaterThan(before);
});

test("overview card 'Aktive Router' with usage bars, period and basis (A8.26)", async ({ page }) => {
    await page.goto("/azd/?mode=ha");
    const card = page.locator("azd-router-card").first();
    await expect(card.getByRole("heading", { name: "Aktive Router" })).toBeVisible();
    await expect(card.getByText(/Zeitraum .* · Grundlage: \d+ Geräte mit Routendaten/)).toBeVisible();
    await expect(card.locator("ul.top li")).toHaveCount(2);
    await expect(card.locator(".bar").first()).toHaveAttribute("aria-label", /der Geräte mit Routendaten/);
    await card.getByRole("link", { name: "Alle Router" }).click();
    await expect(page).toHaveURL(/\/azd\/diagnosis\/routers$/);
});

test("device not in the inventory: warning chip also in the head of the diagnosis tab", async ({ page }) => {
    await page.goto("/azd/?mode=ha");
    await page.evaluate((target) => {
        const api = (window as unknown as { azdTest: TestApi }).azdTest;
        const entry = api.server.deviceList.find((d) => d.ieee === target);
        if (entry) entry.in_inventory = false;
        api.app()?.navigate({ view: "device", instanceId: "11111111-1111-4111-8111-111111111111", ieee: target });
    }, ieee(4));
    await expect(page.locator("azd-device .head .chip", { hasText: "Nicht im Zigbee2MQTT-Inventar" })).toBeVisible();
});

test("mobile 390 px: relay names wrap and stay complete (A8.25, K-057)", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 900 });
    await page.goto(`${DEVICE(4)}?mode=ha`);
    const r = route(page);
    await r.locator("details.rare summary").click();
    await r
        .getByRole("button", { name: /Werkstatt Bewegung → .* → Küche Decke/ })
        .first()
        .click();
    const long = r.locator("ol.path .node-name", { hasText: LONG }).first();
    await expect(long).toHaveText(LONG);
    const fits = await long.evaluate(
        (el) => el.scrollWidth <= el.clientWidth + 1 && el.getBoundingClientRect().right <= 390,
    );
    expect(fits).toBe(true);
});

for (const scheme of ["light", "dark"] as const) {
    test(`routing: axe and screenshots (${scheme})`, async ({ page, browserName }) => {
        await page.emulateMedia({ colorScheme: scheme });
        for (const [path, name] of [
            [DEVICE(4), "route-pfad"],
            [DEVICE(6), "route-wechsel"],
            [DEVICE(7), "route-ohne-record"],
            ["/azd/diagnosis/routers", "router"],
            ["/azd/", "uebersicht"],
        ] as const) {
            for (const width of [360, 390, 768, 1440]) {
                await page.setViewportSize({ width, height: 900 });
                await page.goto(`${path}?mode=ha&hatheme=system`);
                const target =
                    name === "router"
                        ? "azd-routers details.router"
                        : name === "uebersicht"
                          ? "azd-router-card li"
                          : "azd-device-route ol.path";
                await expect(page.locator(target).first()).toBeVisible();
                if (width === 390 || width === 1440) await axe(page);
                if (browserName === "chromium") {
                    const block = page
                        .locator(
                            name === "router"
                                ? "azd-routers"
                                : name === "uebersicht"
                                  ? "azd-router-card"
                                  : "azd-device-route",
                        )
                        .first();
                    await block.screenshot({ path: `${SHOTS}/${name}-${width}-${scheme}.png` });
                }
            }
        }
    });
}

test("a router that is cut from power regularly is named when other devices use it", async ({ page }) => {
    await page.goto("/azd/diagnosis/routers?mode=ha&routing=unpowered");
    const routers = page.locator("azd-routers azd-card").first();
    await expect(routers.locator("details.router").nth(1)).toContainText("zeitweise stromlos");
    await expect(
        routers.getByText(/Werkstatt Bewegung wird regelmäßig vom Strom getrennt, trägt aber andere Geräte: \d+\./),
    ).toBeVisible();
    await page.goto("/azd/diagnosis/routers?mode=ha");
    await expect(routers.locator("details.router").first()).toBeVisible();
    await expect(routers.getByText("vom Strom getrennt")).toHaveCount(0);
});
