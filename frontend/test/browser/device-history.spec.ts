// Browser tests of the device page beyond its basics: the same hints in the diagnosis
// list, its side panel and the device page, the status chip in the head with the jump
// to the reason, and the tab "Verlauf" (desktop and phone). The fakes answer like the
// core (diagnosis-fake.ts, infrastructure-fake.ts, device-history-fake.ts); nothing is sent.

import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { HOME, ieee } from "./fixtures.ts";

const DEVICE = (i: number) => `/azd/devices/${HOME}/${ieee(i)}`;
const head = (page: Page) => page.locator("azd-device .head");
const summary = (page: Page) => page.locator("azd-diagnosis-summary");
const history = (page: Page) => page.locator("azd-device-history");
const tabs = (page: Page) => page.getByRole("navigation", { name: "Bereiche des Geräts" });

function errorsOf(page: Page): string[] {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
        if (message.type() === "error") errors.push(message.text());
    });
    return errors;
}

async function axe(page: Page): Promise<void> {
    const result = await new AxeBuilder({ page }).analyze();
    const serious = result.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
}

async function sent(page: Page): Promise<unknown[]> {
    return page.evaluate(() => (window as unknown as { azdTest: { server: { sent: unknown[] } } }).azdTest.server.sent);
}

test("list, side panel and device page show the same hints for a device with too few values", async ({ page }) => {
    const errors = errorsOf(page);
    // Device 10: "Zu wenig Daten", a weak signal from the rating and from the coordinator.
    await page.goto("/azd/diagnosis/devices?mode=ha&infra=zs");
    const row = page.locator(`a.row[data-key="${HOME}/${ieee(10)}"]`);
    await expect(row).toContainText("Zu wenig Daten");
    await expect(row.locator("[data-hints]")).toHaveText("Außerdem: Schwaches Signal");
    await row.click();
    const panel = page.locator("azd-diagnosis-sheet dialog");
    await expect(panel.locator("ul.more")).toContainText("Schwaches Signal: LQI 41");
    await expect(panel.locator("[data-zs-notes] .chip")).toHaveText(["Schwaches Signal"]);

    await page.goto(`${DEVICE(10)}?mode=ha&infra=zs`);
    await expect(summary(page).locator("[data-category]")).toHaveText("Zu wenig Daten");
    await expect(summary(page).locator("[data-hints]")).toContainText("Schwaches Signal: LQI 41");
    await expect(summary(page).locator("[data-zs-notes] .chip")).toHaveText(["Schwaches Signal"]);
    await expect(summary(page).locator("[data-zs-notes-source]")).toHaveText("Coordinator (ZeroStack)");
    // Only hints left: the head says "Hinweis" and leads to the reason.
    const chip = head(page).locator("[data-status]");
    await expect(chip).toHaveText("Hinweis");
    await chip.click();
    await expect(summary(page).locator("[data-cause]")).toBeFocused();
    expect(errors).toEqual([]);
});

test("status chip: only when the diagnosis is not unremarkable; from another tab it jumps to the reason", async ({
    page,
}) => {
    await page.goto(`${DEVICE(0)}?mode=ha`);
    await expect(head(page).locator("[data-status]")).toHaveText("Kritisch");
    await page.goto(`${DEVICE(2)}?mode=ha`);
    await expect(head(page).locator("[data-status]")).toHaveText("Warnung");
    // Unremarkable without hints: no chip; the other chips stay.
    await page.goto(`${DEVICE(12)}?mode=ha`);
    await expect(summary(page).locator("[data-category]")).toHaveText("Unauffällig");
    await expect(head(page).locator(".chip").first()).toHaveText("Online");
    await expect(head(page).locator("[data-status]")).toHaveCount(0);
    // "Beobachten" on the management tab: the click opens the diagnosis tab at the reason.
    await page.goto(`${DEVICE(4)}/manage?mode=ha`);
    const chip = head(page).locator("[data-status]");
    await expect(chip).toHaveText("Beobachten");
    await chip.click();
    await expect(page).toHaveURL(new RegExp(`${DEVICE(4)}(\\?|$)`));
    await expect(tabs(page).getByRole("link", { name: "Diagnose" })).toHaveAttribute("aria-current", "page");
    await expect(summary(page).locator("[data-cause]")).toBeFocused();
    await expect(summary(page).locator("[data-cause]")).toContainText("Schwaches Signal");
    expect(await sent(page)).toEqual([]);
});

test("tab Verlauf: entries of every kind with time, link to the test, nothing sent", async ({ page }) => {
    const errors = errorsOf(page);
    await page.goto(`${DEVICE(2)}?mode=ha`);
    await tabs(page).getByRole("link", { name: "Verlauf" }).click();
    await expect(page).toHaveURL(new RegExp(`${DEVICE(2)}/history`));
    await expect(tabs(page).getByRole("link", { name: "Verlauf" })).toHaveAttribute("aria-current", "page");
    const items = history(page).locator("ul.history > li");
    await expect(items).toHaveCount(7);
    await expect(items.locator("strong")).toHaveText([
        "Online gemeldet",
        "Gerätetest",
        "Bewertung geändert",
        "Route geändert",
        "Parent gewechselt",
        "Im Netz angemeldet",
        "Routertest",
    ]);
    await expect(items.nth(0)).toContainText("Laut Zigbee2MQTT");
    await expect(items.nth(1)).toContainText("Bestanden: 3 von 3 Antworten, Median 42 ms");
    await expect(items.nth(2)).toContainText("Von unauffällig zu Warnung");
    await expect(items.nth(3)).toContainText(
        "Vorher Küche Decke (2 Hops), jetzt Werkstatt Bewegung → Küche Decke (3 Hops)",
    );
    await expect(items.nth(4)).toContainText("Vorher Küche Decke, jetzt Werkstatt Bewegung");
    await expect(items.nth(5)).toContainText("Über Werkstatt Bewegung");
    await expect(items.nth(6)).toContainText(
        "Nicht bestanden: 0 von 3 Antworten · Der Coordinator kennt keine Route zum Gerät",
    );
    for (const item of await items.all()) await expect(item.locator("time")).toBeVisible();
    await axe(page);
    // The period of the page: 1 h keeps the newest entries only.
    await page.locator("azd-app .periods button[data-period='1h']").click();
    await expect(items).toHaveCount(6);
    await expect(history(page).locator("[data-joins-partial]")).toHaveCount(0);
    await page.locator("azd-app .periods button[data-period='7d']").click();
    await expect(items).toHaveCount(7);
    await expect(history(page).locator("[data-joins-partial]")).toHaveText("Joins nur für die letzten 2 Tage.");
    // The test entry leads to its result.
    await items.nth(1).getByRole("link", { name: "Ergebnis ansehen" }).click();
    await expect(page).toHaveURL(/\/azd\/tests\/t-hist-1/);
    expect(await sent(page)).toEqual([]);
    expect(errors).toEqual([]);
});

test("tab Verlauf: an understandable empty state; the coordinator points to its own stop", async ({ page }) => {
    await page.goto(`${DEVICE(3)}/history?mode=ha`);
    await expect(history(page).locator("[data-empty]")).toContainText("Nichts passiert in diesem Zeitraum.");
    await expect(history(page).locator("[data-empty]")).toContainText("Statuswechsel");
    await page.goto(`/azd/devices/${HOME}/0x00124b0000000001/history?mode=ha`);
    await expect(page.getByText("Den Coordinator findest du in der Diagnose", { exact: false })).toBeVisible();
    await expect(history(page)).toHaveCount(0);
});

test("phone: tabs, status chip and history fit the screen", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${DEVICE(2)}/history?mode=ha`);
    await expect(head(page).locator("[data-status]")).toHaveText("Warnung");
    const items = history(page).locator("ul.history > li");
    await expect(items).toHaveCount(7);
    // One column: the time stands above the text, nothing runs off to the side.
    const time = await items.first().locator("time").boundingBox();
    const what = await items.first().locator(".what").boundingBox();
    expect((what?.y ?? 0) > (time?.y ?? 0)).toBe(true);
    for (const el of ["azd-device-history", "azd-device .head"]) {
        const box = await page.locator(el).first().boundingBox();
        expect(Math.round((box?.x ?? 0) + (box?.width ?? 0))).toBeLessThanOrEqual(390);
    }
    await expect(tabs(page).getByRole("link", { name: "Verlauf" })).toBeVisible();
    // The chip leads to the diagnosis tab on the phone as well.
    await head(page).locator("[data-status]").click();
    await expect(summary(page).locator("[data-cause]")).toBeFocused();
    await page.setViewportSize({ width: 390, height: 844 });
    await axe(page);
});
