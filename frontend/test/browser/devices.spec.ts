// Browser tests of the device list, device page, tabs, events and the bridge state
// in the overview. Data comes from the fake server (fixtures.ts); nothing is sent to Z2M.

import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

const SHOTS = "../tmp/frontend/screenshots";
const HOME = "11111111-1111-4111-8111-111111111111";

interface TestApi {
    server: {
        calls: Record<string, number>;
        deviceList: Array<Record<string, unknown>>;
        diagnosis: { releaseEvaluations(): number };
    };
    drop(): void;
    restore(): void;
    push(event: { api_version: number; type: string; data: Record<string, unknown> }): void;
}

const headline = (page: Page) => page.getByRole("heading", { level: 1 });
const rows = (page: Page) => page.locator("azd-devices tbody tr");
const search = (page: Page) => page.getByRole("searchbox", { name: /Suche nach Name/ });

function errorsOf(page: Page): string[] {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
        if (message.type() === "error") errors.push(message.text());
    });
    return errors;
}

/** Push a changed device the way the core does (device_changed with a list entry). */
async function pushChange(page: Page, index: number, patch: Record<string, unknown>): Promise<void> {
    await page.evaluate(
        ([i, change, home]) => {
            const api = (window as unknown as { azdTest: TestApi }).azdTest;
            const device = { ...api.server.deviceList[i as number], ...(change as Record<string, unknown>) };
            api.server.deviceList[i as number] = device;
            api.push({
                api_version: 1,
                type: "device_changed",
                data: { instance_id: home, ieee: device.ieee, device },
            });
        },
        [index, patch, HOME] as const,
    );
}

test("navigation reaches the devices; the list shows inventory with diagnostics", async ({ page }) => {
    const errors = errorsOf(page);
    await page.goto("/azd/?mode=ha");
    await page.getByRole("link", { name: "Geräte" }).first().click();
    await expect(headline(page)).toHaveText("Geräte");
    await expect(page).toHaveURL(/\/azd\/devices/);
    await expect(rows(page)).toHaveCount(24);
    await expect(page.getByText("24 von 24 Geräten")).toBeVisible();
    // Sorted by the diagnosis: the most urgent rating first.
    await expect(page.getByLabel("Sortierung")).toHaveValue("diagnosis");
    await expect(rows(page).first().locator("[data-category]")).toHaveAttribute("data-category", "critical");
    expect(errors).toEqual([]);
});

test("LQI and last seen are optional columns, hidden at first and remembered (T-007e)", async ({ page }) => {
    await page.goto("/azd/devices?mode=ha");
    await expect(rows(page)).toHaveCount(24);
    const header = page.locator("azd-devices thead th");
    await expect(header).toHaveText(["Name", "Instanz", "Bereich", "Typ", "Verfügbarkeit", "Diagnose"]);
    // Hidden columns are no sort key either.
    const sortOptions = page.getByLabel("Sortierung").locator("option");
    await expect(sortOptions.filter({ hasText: "Signal (LQI)" })).toHaveCount(0);
    // Keyboard: open the choice and tick LQI.
    await page.getByText("Spalten", { exact: true }).focus();
    await page.keyboard.press("Enter");
    const axe = await new AxeBuilder({ page }).analyze();
    const serious = axe.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(serious.map((v) => v.id)).toEqual([]);
    await page.getByRole("checkbox", { name: "Signal (LQI)" }).focus();
    await page.keyboard.press("Space");
    await expect(header).toHaveText(["Name", "Instanz", "Bereich", "Typ", "Verfügbarkeit", "Diagnose", "Signal (LQI)"]);
    // Missing values are a dash with "nicht verfügbar", never 0.
    const noLqi = rows(page).filter({ hasText: "Büro Taster" }).first();
    await expect(noLqi.getByText("nicht verfügbar").first()).toBeAttached();
    await page.getByLabel("Sortierung").selectOption("linkquality");
    // The choice stays after a reload (browser storage); "zuletzt gesehen" stays hidden.
    await page.reload();
    await expect(rows(page)).toHaveCount(24);
    await expect(header).toHaveText(["Name", "Instanz", "Bereich", "Typ", "Verfügbarkeit", "Diagnose", "Signal (LQI)"]);
    await page.getByText("Spalten", { exact: true }).click();
    await page.getByRole("checkbox", { name: "Zuletzt gesehen" }).check();
    await page.getByRole("checkbox", { name: "Signal (LQI)" }).uncheck();
    await expect(header).toHaveText([
        "Name",
        "Instanz",
        "Bereich",
        "Typ",
        "Verfügbarkeit",
        "Diagnose",
        "Zuletzt gesehen",
    ]);
    // Sorting by the column that went away falls back to the diagnosis, also after choosing it again.
    await expect(page.getByLabel("Sortierung")).toHaveValue("diagnosis");
    await page.getByRole("checkbox", { name: "Signal (LQI)" }).check();
    await expect(page.getByLabel("Sortierung")).toHaveValue("diagnosis");
});

test("search keeps focus and cursor while live updates arrive", async ({ page }) => {
    await page.goto("/azd/devices?mode=ha");
    await expect(rows(page)).toHaveCount(24);
    await search(page).click();
    await page.keyboard.type("Werk");
    await expect(rows(page)).toHaveCount(6);
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowLeft");
    for (let i = 0; i < 5; i++) await pushChange(page, 1, { linkquality: 10 + i });
    await pushChange(page, 9, { availability: "offline" });
    await expect(search(page)).toBeFocused();
    expect(await search(page).evaluate((input) => (input as HTMLInputElement).selectionStart)).toBe(2);
    await page.keyboard.type("x");
    await expect(search(page)).toHaveValue("Wexrk");
    await expect(page.getByText("Kein Gerät passt")).toBeVisible();
    await page.getByRole("button", { name: "Suche leeren" }).click();
    await expect(search(page)).toBeFocused();
    await expect(rows(page)).toHaveCount(24);
});

test("filter by availability and type, sort by name both ways", async ({ page }) => {
    await page.goto("/azd/devices?mode=ha");
    await expect(rows(page)).toHaveCount(24);
    await page.getByLabel("Verfügbarkeit filtern").selectOption("offline");
    await expect(rows(page)).toHaveCount(1);
    await expect(rows(page).first()).toContainText("Werkstatt Steckdose");
    await page.getByLabel("Verfügbarkeit filtern").selectOption("");
    await page.getByLabel("Typ filtern").selectOption("Router");
    await expect(rows(page)).toHaveCount(8);
    await page.getByLabel("Typ filtern").selectOption("");
    await page.getByLabel("Bereich filtern").selectOption("Erdgeschoss");
    await expect(rows(page)).toHaveCount(6);
    await page.getByLabel("Bereich filtern").selectOption("");
    const first = () => rows(page).first().locator(".name-cell a").innerText();
    await page.getByLabel("Sortierung").selectOption("name");
    const ascending = await first();
    await page.getByRole("button", { name: /Aufsteigend|Absteigend/ }).click();
    await expect.poll(first).not.toBe(ascending);
});

test("a pushed availability change updates the row without reloading the list", async ({ page }) => {
    await page.goto("/azd/devices?mode=ha");
    await expect(rows(page)).toHaveCount(24);
    const before = await page.evaluate(
        () => (window as unknown as { azdTest: TestApi }).azdTest.server.calls["device/list"],
    );
    await pushChange(page, 3, { availability: "offline" });
    await expect(rows(page).filter({ hasText: "Werkstatt Bewegung" }).first()).toContainText("Offline");
    const after = await page.evaluate(
        () => (window as unknown as { azdTest: TestApi }).azdTest.server.calls["device/list"],
    );
    expect(after).toBe(before);
});

test("focus and Enter stay with the device when the ratings re-sort the list (T-030)", async ({ page }) => {
    const errors = errorsOf(page);
    // Ratings arrive after the list: first sorted by name, then by the diagnosis.
    await page.goto("/azd/devices?mode=ha&diag=hold");
    await expect(rows(page)).toHaveCount(24);
    const names = () => rows(page).locator(".name-cell a").allInnerTexts();
    const before = (await names()).indexOf("Wohnzimmer Lampe");
    const link = page.getByRole("link", { name: "Wohnzimmer Lampe", exact: true });
    await link.focus();
    await page.evaluate(() =>
        (window as unknown as { azdTest: TestApi }).azdTest.server.diagnosis.releaseEvaluations(),
    );
    await expect(rows(page).first().locator("[data-category]")).toHaveAttribute("data-category", "critical");
    expect((await names()).indexOf("Wohnzimmer Lampe")).not.toBe(before);
    await expect(link).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(new RegExp(`/azd/devices/${HOME}/0x00158d0000000004(\\?|$)`));
    expect(errors).toEqual([]);
});

test("the tooltip of last seen names the source of the time, German and English (T-030)", async ({ page }) => {
    const errors = errorsOf(page);
    const check = async (lang: string, label: string, sources: Record<string, string>) => {
        await page.goto(`/azd/devices?mode=ha&lang=${lang}`);
        await expect(rows(page)).toHaveCount(24);
        await page.getByText(label, { exact: true }).click();
        await page.getByRole("checkbox", { name: lang === "de" ? "Zuletzt gesehen" : "Last seen" }).check();
        // The fixtures report "z2m"; two devices get the other values of last_seen_source.
        await pushChange(page, 2, { last_seen_source: "collector" });
        await pushChange(page, 5, { last_seen_source: null });
        const ieee = (i: number) =>
            page.evaluate((n) => (window as unknown as { azdTest: TestApi }).azdTest.server.deviceList[n]?.ieee, i);
        for (const [i, text] of [
            [3, sources.z2m],
            [2, sources.collector],
            [5, sources.none],
        ] as const) {
            const row = rows(page).filter({ has: page.locator(`a[href$="/${await ieee(i)}"]`) });
            await expect(row.locator("time")).toHaveAttribute("title", new RegExp(` · ${text}$`));
        }
    };
    await check("de", "Spalten", {
        z2m: "Quelle: von Zigbee2MQTT gemeldet",
        collector: "Quelle: vom Sammler beobachtet",
        none: "Quelle unbekannt",
    });
    await check("en", "Columns", {
        z2m: "source: reported by Zigbee2MQTT",
        collector: "source: observed by the collector",
        none: "source unknown",
    });
    expect(errors).toEqual([]);
});

test("the device page shows chips, diagnostics with origin, installed firmware and bindings", async ({ page }) => {
    const errors = errorsOf(page);
    await page.goto("/azd/devices?mode=ha");
    // Keyboard: Enter on a row link opens the device exactly once.
    const length = await page.evaluate(() => history.length);
    await page.getByRole("link", { name: "Wohnzimmer Lampe", exact: true }).focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(new RegExp(`/azd/devices/${HOME}/0x00158d0000000004`));
    expect(await page.evaluate(() => history.length)).toBe(length + 1);
    await expect(headline(page)).toHaveText("Gerät");
    const head = page.locator("azd-device .head");
    await expect(head.getByRole("heading", { name: "Wohnzimmer Lampe" })).toBeVisible();
    // Tab "Diagnose" first: only the chips the diagnosis needs.
    const tabs = page.getByRole("navigation", { name: "Bereiche des Geräts" });
    await expect(tabs.getByRole("link", { name: "Diagnose" })).toHaveAttribute("aria-current", "page");
    // The diagnosis is not unremarkable ("Beobachten"): its chip comes first.
    await expect(head.locator(".chip")).toHaveText([
        "Beobachten",
        "Online",
        "End Device",
        "Strom: Batterie",
        "Batterie schwach",
    ]);
    // Battery below the threshold of the core: only the warning chip, no level.
    await expect(head.locator(".chip.warn", { hasText: "Batterie schwach" })).toBeVisible();
    // Percentages of the key metrics are shares of requests, no battery level.
    const level = /\d\s?%|mV/;
    await expect(page.locator("azd-metric-device [data-metric='availability']")).toContainText("%");
    // The route section shows shares of the traffic per hop, also no battery level.
    const inMetrics = await page.locator("azd-metric-device").getByText(level).count();
    const inRoute = await page.locator("azd-device-route").getByText(level).count();
    await expect(page.locator("azd-device").getByText(level)).toHaveCount(inMetrics + inRoute);
    // Verdict and metrics only: no raw values, no collector statistics, no management.
    const cards = page.locator("azd-device azd-card");
    await expect(page.locator("azd-diagnosis-summary")).toBeVisible();
    await expect(
        cards.filter({ hasText: /Diagnosewerte|Kommunikation \(Sammler|Bindungen|Gerätedetails/ }),
    ).toHaveCount(0);
    await expect(head.getByText("Bereich: Erdgeschoss")).toHaveCount(0);
    await expect(page.locator("azd-device-actions")).toHaveCount(0);
    // Tab "Verwaltung" with the keyboard: own path, further chips, bindings and details.
    await tabs.getByRole("link", { name: "Verwaltung" }).focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(new RegExp(`/azd/devices/${HOME}/0x00158d0000000004/manage`));
    await expect(tabs.getByRole("link", { name: "Verwaltung" })).toHaveAttribute("aria-current", "page");
    await expect(page.locator("azd-device .manage-chips").getByText("Bereich: Erdgeschoss")).toBeVisible();
    await expect(page.locator("azd-device-actions").getByRole("button", { name: /Vom Gerät abrufen/ })).toBeVisible();
    await expect(page.getByText("vom Sammler beobachtet").first()).toBeVisible();
    // Firmware: no card, no update state (decision of 2026-12-23).
    await expect(page.locator("azd-card", { hasText: "Update" })).toHaveCount(0);
    await expect(page.getByText("Meldet an Zigbee2MQTT")).toBeVisible();
    await expect(page.getByText("verwaist").first()).toBeVisible();
    await expect(page.getByText("Gesteuert von")).toBeVisible();
    await expect(page.locator("azd-metric-device")).toHaveCount(0);
    // Never sensor readings.
    await expect(page.getByText(/Temperatur:|Luftfeuchte:|°C/)).toHaveCount(0);
    // Browser back returns to the tab "Diagnose", the header arrow to the list.
    await page.goBack();
    await expect(page).toHaveURL(new RegExp(`/azd/devices/${HOME}/0x00158d0000000004(\\?|$)`));
    await expect(page.locator("azd-diagnosis-summary")).toBeVisible();
    await page.getByRole("button", { name: "Zurück" }).click();
    await expect(page).toHaveURL(/\/azd\/devices(\?.*)?$/);
    expect(errors).toEqual([]);
});

test("a device without a readable value is only pinged and says so", async ({ page }) => {
    await page.goto(`/azd/devices/${HOME}/0x00158d0000000004/manage?mode=ha&readable=none`);
    const actions = page.locator("azd-device-actions");
    await expect(actions.getByRole("button", { name: /Vom Gerät abrufen/ })).toBeEnabled();
    await expect(actions.locator("[data-nothing-readable]")).toContainText("nur, ob es antwortet");
    // With a readable value the button works and the note is absent.
    await page.goto(`/azd/devices/${HOME}/0x00158d0000000004/manage?mode=ha`);
    await expect(actions.getByRole("button", { name: /Vom Gerät abrufen/ })).toBeEnabled();
    await expect(actions.locator("[data-nothing-readable]")).toHaveCount(0);
});

test("offline device shows its notice; long texts are shortened and can be expanded", async ({ page }) => {
    await page.goto(`/azd/devices/${HOME}/0x00158d0000000001?mode=ha`);
    await expect(page.locator(".banner.warn", { hasText: "Laut Zigbee2MQTT offline" })).toBeVisible();
    await page.goto(`/azd/devices/${HOME}/0x00158d0000000005/manage?mode=ha`);
    const trunc = page.locator("azd-device azd-trunc").first();
    await expect(trunc.getByRole("button", { name: "mehr" })).toBeVisible();
    await expect(trunc).not.toContainText("trotzdem lesbar bleibt");
    await trunc.getByRole("button", { name: "mehr" }).click();
    await expect(trunc).toContainText("trotzdem lesbar bleibt");
});

test("the installed firmware version is one row of the details card", async ({ page }) => {
    await page.goto(`/azd/devices/${HOME}/0x00158d0000000003/manage?mode=ha`);
    const details = page.locator("azd-card", { hasText: "Gerätedetails" });
    await expect(details.getByText("Firmware", { exact: true })).toBeVisible();
    await expect(details).toContainText("1.1.1 (20261117)");
    // Mains-powered device: no battery chip at all.
    await expect(page.locator("azd-device .head").getByText(/Batterie/)).toHaveCount(0);
});

test("an unknown device says so", async ({ page }) => {
    await page.goto(`/azd/devices/${HOME}/0x00158dffffffffff?mode=ha`);
    await expect(page.getByText("Dieses Gerät kennt AZD nicht.")).toBeVisible();
});

test("tabs: groups and bindings, no firmware tab", async ({ page }) => {
    await page.goto("/azd/devices?mode=ha");
    await page.getByRole("link", { name: "Gruppen" }).click();
    await expect(page).toHaveURL(/\/azd\/devices\/groups/);
    await expect(page.getByRole("heading", { name: "Erdgeschoss Licht" })).toBeVisible();
    await expect(page.getByText("verwaist").first()).toBeVisible();
    await page.getByRole("link", { name: "Bindings" }).click();
    await expect(page.getByText("Zigbee2MQTT (Coordinator)").first()).toBeVisible();
    await expect(page.locator("nav.subtabs a")).toHaveCount(3);
    await expect(page.getByRole("link", { name: "Firmware" })).toHaveCount(0);
    // A groups push reads only the groups again, not the device list.
    await page.getByRole("link", { name: "Gruppen" }).click();
    await expect(page.getByRole("heading", { name: "Erdgeschoss Licht" })).toBeVisible();
    const count = (c: string) =>
        page.evaluate((name) => (window as unknown as { azdTest: TestApi }).azdTest.server.calls[name] ?? 0, c);
    const groups = await count("group/list");
    const list = await count("device/list");
    await page.evaluate((home) => {
        (window as unknown as { azdTest: TestApi }).azdTest.push({
            api_version: 1,
            type: "bridge_changed",
            data: { instance_id: home, part: "groups" },
        });
    }, HOME);
    await expect.poll(() => count("group/list")).toBe(groups + 1);
    expect(await count("device/list")).toBe(list);
});

test("events: filterable list with older pages", async ({ page }) => {
    await page.goto("/azd/?mode=ha");
    await page.getByRole("link", { name: "Ereignisse" }).first().click();
    await expect(headline(page)).toHaveText("Ereignisse");
    await expect(page.locator("ul.events strong", { hasText: "Adresswechsel" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Atelier Thermostat" })).toBeVisible();
    await page.getByLabel("Ereignisart").selectOption("data_gap");
    await expect
        .poll(() => page.evaluate(() => (window as unknown as { azdTest: TestApi }).azdTest.server.calls["event/list"]))
        .toBeGreaterThan(1);
    await page.getByRole("button", { name: "Ältere laden" }).click();
    await expect(page.getByRole("button", { name: "Ältere laden" })).toHaveCount(0);
});

test("overview: Zigbee2MQTT state and counts; a lost UI link reads 'connecting', not offline", async ({ page }) => {
    await page.goto("/azd/?mode=ha");
    const infra = page.locator("azd-card", { hasText: "Infrastruktur" }).first();
    await expect(infra.getByText("Online")).toBeVisible();
    await expect(infra.getByText("Version 2.14.4")).toBeVisible();
    await expect(infra.getByText("Werkstatt Bewegung")).toBeVisible();
    await expect(page.locator(".stat", { hasText: "Router" })).toContainText("8");
    await expect(page.locator(".stat", { hasText: "offline" })).toContainText("1");
    await expect(page.getByRole("link", { name: /Firmware/ })).toHaveCount(0);
    await page.evaluate(() => (window as unknown as { azdTest: TestApi }).azdTest.drop());
    await expect(infra.getByText("Wird verbunden")).toBeVisible();
    await expect(infra.getByText("Offline")).toHaveCount(0);
});

test("1,500 devices: the list is usable within 3 s and search answers within 1 s", async ({ page }) => {
    // Limit documented in the test name; the load target is 3 x 500 devices.
    await page.goto("/azd/devices?mode=ha&devices=1500");
    const started = Date.now();
    await expect(rows(page)).toHaveCount(1500, { timeout: 10_000 });
    expect(Date.now() - started).toBeLessThan(3000);
    // Best of three searches: a slow filter makes every run slow, a load spike on the
    // test machine (parallel checks) only one of them.
    const times: number[] = [];
    for (const term of ["Küche Decke 9", "Küche Decke 9", "Küche Decke 9"]) {
        await search(page).fill("");
        await expect(rows(page)).toHaveCount(1500, { timeout: 10_000 });
        const typed = Date.now();
        await search(page).fill(term);
        await expect(rows(page).first()).toContainText(term);
        times.push(Date.now() - typed);
    }
    expect(Math.min(...times)).toBeLessThan(1000);
});

test("device pages in HA with fake HA elements", async ({ page, browserName }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`/azd/devices/${HOME}/0x00158d0000000004?mode=ha`);
    await expect(page.getByRole("heading", { name: "Wohnzimmer Lampe" })).toBeVisible();
    if (browserName === "chromium") await page.screenshot({ path: `${SHOTS}/ha-geraet-1440.png`, fullPage: true });
    await page.goto(`/azd/devices/${HOME}/0x00158d0000000004/manage?mode=ha`);
    await expect(page.getByText("Meldet an Zigbee2MQTT")).toBeVisible();
    if (browserName === "chromium")
        await page.screenshot({ path: `${SHOTS}/ha-geraet-verwaltung-1440.png`, fullPage: true });
    await page.goto("/azd/devices?mode=ha");
    await expect(rows(page)).toHaveCount(24);
    if (browserName === "chromium") await page.screenshot({ path: `${SHOTS}/ha-geraete-1440.png`, fullPage: true });
});

test("T-007e screenshots: device tabs and the list with its column choice", async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "screenshots once");
    const shots = "../tmp/t007e/screenshots";
    for (const scheme of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme: scheme });
        for (const width of [360, 390, 768, 1440]) {
            // Tall enough that the content (it scrolls inside the shell) fits whole.
            await page.setViewportSize({ width, height: 2600 });
            await page.goto(`/azd/devices/${HOME}/0x00158d0000000004?mode=ha&hatheme=system`);
            await expect(page.locator("azd-diagnosis-summary [data-category]")).toBeVisible();
            await expect(page.locator("azd-metric-device [data-metric]").first()).toBeVisible();
            await expect(page.locator("azd-metric-device svg").first()).toBeVisible();
            await page.screenshot({ path: `${shots}/geraet-diagnose-${width}-${scheme}.png`, fullPage: true });
            await page.goto(`/azd/devices/${HOME}/0x00158d0000000004/manage?mode=ha&hatheme=system`);
            await expect(page.getByText("Meldet an Zigbee2MQTT")).toBeVisible();
            await expect(page.getByRole("button", { name: "Vom Gerät abrufen" })).toBeVisible();
            await page.screenshot({ path: `${shots}/geraet-verwaltung-${width}-${scheme}.png`, fullPage: true });
            await page.goto("/azd/devices?mode=ha&hatheme=system");
            await expect(rows(page)).toHaveCount(24);
            await page.getByText("Spalten", { exact: true }).click();
            await page.screenshot({ path: `${shots}/geraete-${width}-${scheme}.png`, fullPage: true });
        }
    }
});

test("the coordinator page points to its own diagnosis instead of failing device metrics", async ({ page }) => {
    await page.goto(`/azd/devices/${HOME}/0x00124b0000000001?mode=ha`);
    await expect(page.getByText("Den Coordinator findest du in der Diagnose", { exact: false })).toBeVisible();
    await expect(page.locator("azd-metric-device, azd-device-route, azd-diagnosis-summary")).toHaveCount(0);
    await expect(page.locator(".banner.warn")).toHaveCount(0);
    await page.getByRole("link", { name: "Zu „Coordinator bis HA“" }).click();
    await expect(page).toHaveURL(/\/azd\/diagnosis\/coordinator/);
});

test("devices only the collector saw: labelled, explained and filterable (T-086)", async ({ page }) => {
    await page.goto("/azd/?mode=ha");
    await page.evaluate(() => {
        const api = (window as unknown as { azdTest: TestApi }).azdTest;
        Object.assign(api.server.deviceList[4] ?? {}, {
            in_inventory: false,
            name: null,
            type: null,
            availability: null,
            model: null,
            vendor: null,
            manufacturer: null,
            model_id: null,
        });
    });
    await page.getByRole("link", { name: "Geräte" }).first().click();
    await expect(rows(page)).toHaveCount(24);
    const note = page.locator("[data-outside-note]");
    await expect(note).toContainText("1 Gerät kennt Zigbee2MQTT nicht");
    const ghost = rows(page).filter({ hasText: "Nicht in Zigbee2MQTT" });
    await expect(ghost).toHaveCount(1);
    await expect(ghost).toContainText(/neue Adresse vor/);
    await page.getByLabel("Herkunft filtern").selectOption("other");
    await expect(rows(page)).toHaveCount(1);
    await page.getByLabel("Herkunft filtern").selectOption("z2m");
    await expect(rows(page)).toHaveCount(23);
    await page.getByLabel("Herkunft filtern").selectOption("");
    await ghost.getByRole("link").click();
    await expect(page.locator("azd-device [data-outside]")).toContainText("Zigbee2MQTT kennt dieses Gerät nicht");
});

test("without devices outside Zigbee2MQTT there is no origin filter and no note (T-086)", async ({ page }) => {
    await page.goto("/azd/devices?mode=ha");
    await expect(rows(page)).toHaveCount(24);
    await expect(page.getByLabel("Herkunft filtern")).toHaveCount(0);
    await expect(page.locator("[data-outside-note]")).toHaveCount(0);
});

for (const width of [390, 1280]) {
    test(`devices outside Zigbee2MQTT can be hidden everywhere, after saving (${width} px)`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        await page.goto("/azd/settings/instances?mode=ha");
        await page.evaluate(() => {
            const api = (window as unknown as { azdTest: TestApi }).azdTest;
            Object.assign(api.server.deviceList[4] ?? {}, { in_inventory: false, name: null, type: null });
        });
        const card = page.locator("[data-outside-setting]");
        const box = card.getByRole("checkbox", { name: "Überall ausblenden" });
        const save = card.getByRole("button", { name: "Speichern" });
        await expect(save).toBeDisabled();
        await box.check();
        // Chosen is not saved yet: the list still has every device.
        const count = () =>
            page.evaluate(
                () =>
                    (window as unknown as { azdTest: { server: { hideOutside: boolean } } }).azdTest.server.hideOutside,
            );
        expect(await count()).toBe(false);
        await save.click();
        await expect(card.getByRole("status")).toHaveText("Gespeichert.");
        await expect(save).toBeDisabled();
        await page.getByRole("link", { name: "Geräte" }).filter({ visible: true }).first().click();
        await expect(rows(page)).toHaveCount(23);
        const note = page.locator("[data-hidden-note]");
        await expect(note).toContainText("1 Gerät, das Zigbee2MQTT nicht kennt, ist ausgeblendet.");
        await expect(page.locator("[data-outside-note]")).toHaveCount(0);
        // Back again: the setting can be undone.
        await note.getByRole("link", { name: "Ändern" }).click();
        await expect(box).toBeChecked();
        await box.uncheck();
        await save.click();
        await expect(card.getByRole("status")).toHaveText("Gespeichert.");
        await page.getByRole("link", { name: "Geräte" }).filter({ visible: true }).first().click();
        await expect(rows(page)).toHaveCount(24);
        await expect(note).toHaveCount(0);
    });
}
