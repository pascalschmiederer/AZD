// Browser tests of the shared criteria that need a real browser: HA elements registered
// late, routing, reconnect, refresh, dialogs, layout widths, accessibility and themes. No fixed waiting: every check waits for a condition.

import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

const SHOTS = "../tmp/frontend/screenshots";

interface TestApi {
    server: { calls: Record<string, number> };
    drop(): void;
    restore(): void;
    subscriptions(): number;
    app(): (HTMLElement & { requestUpdate(): void }) | null;
}

function errorsOf(page: Page): string[] {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
        if (message.type() === "error") errors.push(message.text());
    });
    return errors;
}

/** The instance name as a heading inside a card (the header select also contains it). */
const zuhause = (page: Page) => page.locator("strong", { hasText: "Zuhause" }).first();
/** Data has arrived: a card heading is shown and nothing is loading any more. */
async function ready(page: Page): Promise<void> {
    await expect(page.locator("azd-card").first()).toBeVisible();
    await expect(page.getByText("Wird geladen")).toHaveCount(0);
}
const headline = (page: Page) => page.getByRole("heading", { level: 1 });
const calls = (page: Page, command: string) =>
    page.evaluate((c) => (window as unknown as { azdTest: TestApi }).azdTest.server.calls[c] ?? 0, command);

test("late HA elements: the page renders at once and switches without a fixed wait", async ({ page }) => {
    const errors = errorsOf(page);
    await page.goto("/azd/?mode=ha-delayed");
    await expect(headline(page)).toHaveText("Übersicht");
    const card = page.locator("azd-card").first();
    await expect(card.locator(".own")).toHaveCount(1);
    await expect(card.locator("ha-card")).toHaveCount(1);
    await expect(page.getByText("Infrastruktur").first()).toBeVisible();
    expect(errors).toEqual([]);
});

test("deep links open their view; unknown paths lead to the start view", async ({ page }) => {
    await page.goto("/azd/settings/storage?mode=ha");
    await expect(headline(page)).toHaveText("Einstellungen");
    await expect(page.getByLabel(/Rohdaten aufbewahren/)).toHaveValue("48");
    await page.goto("/azd/does/not/exist?mode=ha");
    await expect(headline(page)).toHaveText("Übersicht");
    await expect(page).toHaveURL(/\/azd\/(\?.*)?$/);
});

test("header arrow and browser back lead to the same place without growing the history", async ({ page }) => {
    await page.goto("/azd/?mode=ha");
    await page.getByRole("link", { name: "Einstellungen" }).first().click();
    await page.getByRole("link", { name: "Speicher" }).click();
    await expect(page).toHaveURL(/\/azd\/settings\/storage/);
    const length = await page.evaluate(() => history.length);
    await page.getByRole("button", { name: "Zurück" }).click();
    await expect(page).toHaveURL(/\/azd\/settings$/);
    expect(await page.evaluate(() => history.length)).toBe(length);
    await page.goBack();
    await expect(headline(page)).toHaveText("Übersicht");
});

test("returning to a view restores its scroll position", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 500 });
    await page.goto("/azd/?mode=ha");
    await ready(page);
    const content = page.locator("azd-app .content");
    await content.evaluate((element) => {
        element.scrollTop = 300;
    });
    const scrolled = await content.evaluate((element) => element.scrollTop);
    expect(scrolled).toBeGreaterThan(0);
    // Phones: "Einstellungen" is in the "Mehr" sheet of the bottom bar.
    await page.getByRole("button", { name: "Mehr" }).click();
    await page.getByRole("dialog", { name: "Weitere Ansichten" }).getByRole("link", { name: "Einstellungen" }).click();
    await expect(headline(page)).toHaveText("Einstellungen");
    await page.goBack();
    await expect(headline(page)).toHaveText("Übersicht");
    await expect.poll(() => content.evaluate((element) => element.scrollTop)).toBe(scrolled);
});

test("coming back from the background refreshes the data", async ({ page }) => {
    await page.goto("/azd/?mode=ha");
    await ready(page);
    const before = await calls(page, "system/status");
    await page.evaluate(() => {
        Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
        document.dispatchEvent(new Event("visibilitychange"));
    });
    await expect.poll(() => calls(page, "system/status")).toBeGreaterThan(before);
});

test("focusing the window again refreshes the data, at most once in a short time (real test 2026-12-23)", async ({
    page,
}) => {
    await page.goto("/azd/?mode=ha");
    await ready(page);
    const before = await calls(page, "system/status");
    await page.evaluate(() => {
        window.dispatchEvent(new Event("focus"));
        window.dispatchEvent(new Event("focus"));
    });
    await expect.poll(() => calls(page, "system/status")).toBe(before + 1);
});

test("a lost connection keeps the data as outdated; afterwards one stream is live", async ({ page }) => {
    await page.goto("/azd/?mode=ha");
    await expect(zuhause(page)).toBeVisible();
    await expect
        .poll(() => page.evaluate(() => (window as unknown as { azdTest: TestApi }).azdTest.subscriptions()))
        .toBe(1);
    await page.evaluate(() => (window as unknown as { azdTest: TestApi }).azdTest.drop());
    await expect(page.getByRole("alert").filter({ hasText: "Verbindung unterbrochen" })).toBeVisible();
    await expect(zuhause(page)).toBeVisible();
    await expect(page.locator("azd-card.stale").first()).toBeVisible();
    await page.evaluate(() => (window as unknown as { azdTest: TestApi }).azdTest.restore());
    await expect(page.getByRole("alert").filter({ hasText: "Verbindung unterbrochen" })).toHaveCount(0);
    await expect(page.locator("azd-card.stale")).toHaveCount(0);
    await expect
        .poll(() => page.evaluate(() => (window as unknown as { azdTest: TestApi }).azdTest.subscriptions()))
        .toBe(1);
});

test("refresh reads every source once, even on a double click", async ({ page }) => {
    await page.goto("/azd/?mode=ha");
    await expect(zuhause(page)).toBeVisible();
    await expect(page.getByRole("button", { name: "Aktualisieren" })).toBeEnabled();
    const before = await calls(page, "system/status");
    await page.getByRole("button", { name: "Aktualisieren" }).dblclick();
    await expect(page.getByRole("button", { name: "Aktualisieren" })).toBeEnabled();
    expect(await calls(page, "system/status")).toBe(before + 1);
    expect(await calls(page, "storage/settings")).toBe(2);
});

test("a failing source is reported on its own; the rest stays visible", async ({ page }) => {
    await page.goto("/azd/?mode=ha&fail=storage/settings");
    await expect(page.getByText("Nicht aktualisiert: Speicher-Einstellungen")).toBeVisible();
    await expect(page.getByText("Infrastruktur").first()).toBeVisible();
    await page.goto("/azd/settings/storage?mode=ha&fail=storage/settings");
    await expect(page.getByText("Laden fehlgeschlagen.")).toBeVisible();
});

test("without any status answer no number is shown, only the error", async ({ page }) => {
    await page.goto("/azd/?mode=ha&fail=system/status");
    await expect(page.getByRole("alert").filter({ hasText: "Gerade nicht verfügbar" }).first()).toBeVisible();
    await expect(page.locator("azd-overview .stat")).toHaveCount(0);
});

test("the last known state is shown as outdated while the server does not answer", async ({ page }) => {
    await page.goto("/azd/?mode=ha");
    await expect(zuhause(page)).toBeVisible();
    await page.goto("/azd/?mode=ha&fail=system/status");
    await expect(zuhause(page)).toBeVisible();
    await expect(page.getByText("veraltet").first()).toBeVisible();
    // Outdated, but nothing is called offline because of it.
    await expect(page.getByText("Getrennt")).toHaveCount(0);
});

test("the confirmation dialog closes with Esc and with back; cancel changes nothing", async ({ page }) => {
    await page.goto("/azd/settings/storage?mode=ha");
    const field = page.getByLabel(/Rohdaten aufbewahren/);
    await expect(field).toHaveValue("48");
    await field.fill("24");
    await page.getByRole("button", { name: "Speichern" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Abbrechen" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await page.getByRole("button", { name: "Speichern" }).click();
    await expect(dialog).toBeVisible();
    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(page).toHaveURL(/\/azd\/settings\/storage/);
    expect(await calls(page, "storage/settings/update")).toBe(0);
});

test("replay: the infrastructure card shows no MQTT connection (T-011)", async ({ page }) => {
    await page.goto("/azd/?mode=ha&replay=1");
    await ready(page);
    const card = page.locator("azd-card", { hasText: "Infrastruktur" }).first();
    await expect(card).toContainText("Replay, kein MQTT");
    await expect(card).not.toContainText("Verbunden");
    await page.goto("/azd/settings/system?mode=ha&replay=1");
    await expect(page.locator("azd-card", { hasText: "Zuhause" }).first()).toContainText("Replay, kein MQTT");
});

test("readers see no write actions", async ({ page }) => {
    await page.goto("/azd/settings/storage?mode=ha&write=0");
    await expect(page.getByLabel(/Rohdaten aufbewahren/)).toBeDisabled();
    await expect(page.getByRole("button", { name: "Speichern" })).toHaveCount(0);
    // Instances are managed on HA's integrations page; AZD shows them only.
    await page.goto("/azd/settings/instances?mode=ha");
    await expect(page.locator("strong", { hasText: "Garage" })).toBeVisible();
    await expect(page.getByText("Geräte & Dienste")).toBeVisible();
    await expect(page.getByRole("button", { name: "Entfernen" })).toHaveCount(0);
});

test("the module can be loaded twice", async ({ page }) => {
    const errors = errorsOf(page);
    await page.goto("/azd/?mode=ha");
    await expect(headline(page).first()).toBeVisible();
    await page.evaluate(async () => {
        const url = "/harness.js?again=1";
        await import(url);
    });
    await expect(headline(page).first()).toBeVisible();
    expect(errors.filter((e) => !e.includes("already"))).toEqual([]);
});

test("detaching leaves no stream behind; attaching again is live", async ({ page }) => {
    await page.goto("/azd/?mode=ha");
    await expect(zuhause(page)).toBeVisible();
    const count = () => page.evaluate(() => (window as unknown as { azdTest: TestApi }).azdTest.subscriptions());
    await expect.poll(count).toBe(1);
    await page.evaluate(() => {
        const root = document.querySelector("azd-panel")?.shadowRoot;
        const app = root?.querySelector("azd-app");
        if (root && app) {
            app.remove();
            (window as unknown as { detached: Element }).detached = app;
        }
    });
    await expect.poll(count).toBe(0);
    await page.evaluate(() => {
        const root = document.querySelector("azd-panel")?.shadowRoot;
        root?.append((window as unknown as { detached: Element }).detached);
    });
    await expect(zuhause(page)).toBeVisible();
    await expect.poll(count).toBe(1);
});

for (const scheme of ["light", "dark"] as const) {
    test(`no serious accessibility findings (${scheme})`, async ({ page }) => {
        await page.emulateMedia({ colorScheme: scheme });
        for (const path of [
            "/azd/",
            "/azd/settings/storage",
            "/azd/settings/instances",
            "/azd/devices",
            "/azd/devices/11111111-1111-4111-8111-111111111111/0x00158d0000000004",
            "/azd/devices/11111111-1111-4111-8111-111111111111/0x00158d0000000004/manage",
            "/azd/devices/groups",
            "/azd/devices/bindings",
            "/azd/events",
        ]) {
            await page.goto(`${path}?mode=ha&hatheme=system`);
            await ready(page);
            const result = await new AxeBuilder({ page }).analyze();
            const serious = result.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
            expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
        }
    });
}

for (const width of [360, 390, 768, 1440]) {
    test(`layout at ${width} px: nothing overflows`, async ({ page, browserName }) => {
        await page.setViewportSize({ width, height: 900 });
        for (const scheme of ["light", "dark"] as const) {
            await page.emulateMedia({ colorScheme: scheme });
            for (const [path, name] of [
                ["/azd/", "uebersicht"],
                ["/azd/settings/storage", "speicher"],
                ["/azd/settings/instances", "instanzen"],
                ["/azd/devices", "geraete"],
                [`/azd/devices/11111111-1111-4111-8111-111111111111/0x00158d0000000005`, "geraet"],
                [`/azd/devices/11111111-1111-4111-8111-111111111111/0x00158d0000000005/manage`, "geraet-verwaltung"],
                ["/azd/events", "ereignisse"],
            ]) {
                await page.goto(`${path}?mode=ha&hatheme=system`);
                await ready(page);
                const overflow = await page.evaluate(() => {
                    const root = document.querySelector("azd-panel")?.shadowRoot?.querySelector("azd-app")?.shadowRoot;
                    const content = root?.querySelector(".content") as HTMLElement | null;
                    return {
                        page: document.documentElement.scrollWidth - document.documentElement.clientWidth,
                        // the shell scrolls inside; nothing may stretch the document below it
                        pageHeight: document.documentElement.scrollHeight - document.documentElement.clientHeight,
                        content: content ? content.scrollWidth - content.clientWidth : 0,
                    };
                });
                expect(overflow.page, `${name} page`).toBeLessThanOrEqual(0);
                expect(overflow.pageHeight, `${name} page height`).toBeLessThanOrEqual(0);
                expect(overflow.content, `${name} content`).toBeLessThanOrEqual(0);
                const refresh = page.getByRole("button", { name: "Aktualisieren" });
                await expect(refresh).toBeInViewport();
                // On phones only the icon; the name stays for screen readers.
                await expect(refresh.locator(".refresh-label")).toBeVisible({ visible: width > 600 });
                if (browserName === "chromium") {
                    await page.screenshot({ path: `${SHOTS}/${name}-${width}-${scheme}.png`, fullPage: true });
                }
            }
        }
    });
}

test("HA panel screenshot (fake HA elements)", async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "one screenshot is enough");
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/azd/?mode=ha");
    await expect(zuhause(page)).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/ha-uebersicht-1440.png`, fullPage: true });
});

test("phones: bottom bar with four views and 'Mehr'; the sheet closes with Esc, back and a tap beside it", async ({
    page,
}) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await page.goto("/azd/?mode=ha");
    await ready(page);
    const bar = page.getByRole("navigation", { name: "AZD-Navigation" }).filter({ visible: true });
    await expect(bar).toHaveCount(1);
    await expect(bar.getByRole("link")).toHaveText(["Übersicht", "Geräte", "Router", "Diagnose"]);
    await expect(bar.getByRole("link", { name: "Übersicht" })).toHaveAttribute("aria-current", "page");
    // Header in one line: the title and refresh side by side.
    const title = await headline(page).boundingBox();
    const refresh = await page.getByRole("button", { name: "Aktualisieren" }).boundingBox();
    expect(title && refresh && Math.abs(title.y + title.height / 2 - (refresh.y + refresh.height / 2))).toBeLessThan(
        12,
    );
    // Period: one select in the title line between title and refresh, the buttons hidden.
    const period = page.getByRole("combobox", { name: "Zeitraum" });
    await expect(period).toBeVisible();
    await expect(page.getByRole("group", { name: "Zeitraum" })).toBeHidden();
    const select = await period.boundingBox();
    expect(select && title && refresh && select.x > title.x && select.x + select.width <= refresh.x).toBe(true);
    expect(select && refresh && Math.abs(select.y + select.height / 2 - (refresh.y + refresh.height / 2))).toBeLessThan(
        12,
    );
    await expect(period).toHaveValue("24h");
    await period.selectOption("7d");
    await expect(page.locator('[data-metric="response_time"]').first()).toContainText("letzte 7 Tage");
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect(page.getByRole("group", { name: "Zeitraum" }).getByRole("button", { name: "7 d" })).toHaveAttribute(
        "aria-pressed",
        "true",
    );
    await expect(period).toBeHidden();
    await page.setViewportSize({ width: 390, height: 800 });
    // The bar sits flush at the bottom and nothing overflows.
    const box = await bar.boundingBox();
    expect(box && Math.round(box.y + box.height)).toBe(800);

    const more = bar.getByRole("button", { name: "Mehr" });
    const sheet = page.getByRole("dialog", { name: "Weitere Ansichten" });
    await more.click();
    await expect(sheet).toBeVisible();
    await expect(sheet.getByRole("link")).toHaveText([
        "Netzwerkkarte",
        "Funkanalyse",
        "Tests",
        "Aufgaben",
        "Ereignisse",
        "Z2M-Log",
        "Einstellungen",
    ]);
    const result = await new AxeBuilder({ page }).analyze();
    expect(result.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => v.id)).toEqual(
        [],
    );
    // Esc: closed, focus back on "Mehr", the view unchanged.
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    await expect(more).toBeFocused();
    await expect(headline(page)).toHaveText("Übersicht");
    // Back: closes the sheet and stays on the view.
    await more.click();
    await expect(sheet).toBeVisible();
    await page.goBack();
    await expect(sheet).toBeHidden();
    await expect(headline(page)).toHaveText("Übersicht");
    // A tap beside the sheet closes it; a drag beside it does not.
    await more.click();
    await expect(sheet).toBeVisible();
    await page.mouse.move(200, 60);
    await page.mouse.down();
    await page.mouse.move(260, 160, { steps: 5 });
    await page.mouse.up();
    await expect(sheet).toBeVisible();
    await page.mouse.click(200, 60);
    await expect(sheet).toBeHidden();
    await expect(headline(page)).toHaveText("Übersicht");

    // A view from the sheet: navigates, the sheet is gone, "Mehr" marks the place.
    await more.click();
    await sheet.getByRole("link", { name: "Netzwerkkarte" }).click();
    await expect(sheet).toBeHidden();
    await expect(headline(page)).toHaveText("Netzwerkkarte");
    await expect(more).toHaveAttribute("aria-current", "page");
    await expect(bar.getByRole("link", { name: "Übersicht" })).toHaveAttribute("aria-current", "false");
    // Back leads to the previous view, not into the sheet again.
    await page.goBack();
    await expect(headline(page)).toHaveText("Übersicht");
    await expect(sheet).toBeHidden();
});

test("wide screens: side navigation, no bottom bar", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/azd/?mode=ha");
    await ready(page);
    await expect(page.locator("azd-app .bottom-nav")).toBeHidden();
    await expect(page.locator("azd-app aside")).toBeVisible();
    // The same order as on phones.
    await expect(page.locator("azd-app aside").getByRole("link")).toHaveText([
        "Übersicht",
        "Geräte",
        "Router",
        "Diagnose",
        "Netzwerkkarte",
        "Funkanalyse",
        "Tests",
        "Aufgaben",
        "Ereignisse",
        "Z2M-Log",
        "Einstellungen",
    ]);
});

test("storage profile: picking 'SD-Karte schonen' fills both fields, saving sends them", async ({ page }) => {
    await page.goto("/azd/settings/storage?mode=ha");
    const profile = page.locator("select[name=profile]");
    await expect(profile).toHaveValue("standard");
    await profile.selectOption("sd_card");
    await expect(page.getByLabel(/Rohdaten aufbewahren/)).toHaveValue("24");
    await expect(page.getByLabel(/Schreibintervall/)).toHaveValue("300");
    await expect(page.getByText("Nach einem harten Absturz fehlen bis zu 5 Minuten Daten.")).toBeVisible();
    // Nothing is saved by picking; saving asks because the retention gets shorter.
    expect(await calls(page, "storage/settings/update")).toBe(0);
    await page.getByRole("button", { name: "Speichern" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Speichern" }).click();
    await expect.poll(() => calls(page, "storage/settings/update")).toBe(1);
    // A changed field makes it "Eigene Werte"; "Standard" fills the defaults back in.
    await page.getByLabel(/Schreibintervall/).fill("200");
    await expect(profile).toHaveValue("custom");
    await profile.selectOption("standard");
    await expect(page.getByLabel(/Rohdaten aufbewahren/)).toHaveValue("48");
    await expect(page.getByLabel(/Schreibintervall/)).toHaveValue("120");
});

test("storage: input typed while saving is kept as a new draft", async ({ page }) => {
    await page.goto("/azd/settings/storage?mode=ha");
    const interval = page.getByLabel(/Schreibintervall/);
    await expect(interval).toHaveValue("120");
    await page.evaluate(() => {
        const test = (window as unknown as { azdTest: { server: { latency: Record<string, number> } } }).azdTest;
        test.server.latency["storage/settings/update"] = 800;
    });
    await interval.fill("300");
    await page.getByRole("button", { name: "Speichern" }).click();
    await interval.fill("200"); // the answer is still on its way
    await expect(page.getByText("Gespeichert")).toBeVisible();
    await expect(interval).toHaveValue("200");
    await expect(page.locator("select[name=profile]")).toHaveValue("custom");
    await expect(page.getByRole("button", { name: "Speichern" })).toBeEnabled();
});
