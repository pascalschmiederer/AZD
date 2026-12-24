// Browser tests of the diagnosis after a restart of Zigbee2MQTT: while the devices
// settle, the list and the device page show the rating from before the restart,
// marked as such, instead of "Zu wenig Daten". The fake (&diag=restart) answers like
// the core; the views only show it.

import { expect, test } from "@playwright/test";

const HOME = "11111111-1111-4111-8111-111111111111";
const ieee = (i: number) => `0x00158d${i.toString(16).padStart(10, "0")}`;
const row = (page: import("@playwright/test").Page, i: number) => page.locator(`a.row[data-key="${HOME}/${ieee(i)}"]`);

test("list and panel show the rating from before the restart, marked", async ({ page }) => {
    await page.goto("/azd/diagnosis/devices?mode=ha&diag=restart");
    await expect(page.locator("azd-diagnosis h2").first()).toHaveText("Handlungsbedarf");
    // Counts stay those of the earlier rating; the head says how many are shown that way.
    await expect(page.getByText("2 kritisch · 1 Warnung · 7 beobachten · 12 unauffällig")).toBeVisible();
    await expect(page.locator(".head [data-before-restart]")).toContainText("mit Bewertung von vor dem Neustart");
    await expect(row(page, 0)).toContainText("Kritisch");
    await expect(row(page, 0).locator("[data-before-restart]")).toHaveText("vor dem Neustart");
    // A device with too few values before the restart stays "Zu wenig Daten", unmarked.
    await expect(row(page, 10).locator("[data-before-restart]")).toHaveCount(0);
    await row(page, 0).click();
    const panel = page.locator("azd-diagnosis-sheet dialog");
    await expect(panel.locator("[data-before-restart]")).toContainText("Stand vor dem Neustart");
    await expect(panel.locator("[data-before-restart]")).toContainText("(Zigbee2MQTT)");
    await expect(panel.locator("[data-cause]")).toContainText("Antwortet nicht");
    await expect(panel.getByText("Zu wenig Daten seit dem Neustart")).toBeVisible();
});

test("device page: the verdict card marks the rating from before the restart", async ({ page }) => {
    await page.goto(`/azd/devices/${HOME}/${ieee(2)}?mode=ha&diag=restart`);
    const card = page.locator("azd-diagnosis-summary");
    await expect(card.locator("[data-category]")).toHaveText("Warnung");
    await expect(card.locator("[data-before-restart]")).toContainText("Stand vor dem Neustart");
    // Without a restart nothing is marked.
    await page.goto(`/azd/devices/${HOME}/${ieee(2)}?mode=ha`);
    await expect(card.locator("[data-category]")).toHaveText("Warnung");
    await expect(card.locator("[data-before-restart]")).toHaveCount(0);
});
