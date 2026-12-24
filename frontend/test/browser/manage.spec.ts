// Browser tests of the remaining actions: "Vom Gerät abrufen", log level and
// restart of Zigbee2MQTT. Writing device management and pairing are left to Zigbee2MQTT.
// Every confirmation is the shared Lit dialog (never confirm()); cancelling
// or Esc sends nothing; readers see no actions; replay locks them. The fake server records
// what was sent.

import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

const HOME = "11111111-1111-4111-8111-111111111111";
/** Device 3 of the fixtures: a mains-powered router. */
const ROUTER = `0x00158d${(3).toString(16).padStart(10, "0")}`;
const DEVICE = `/azd/devices/${HOME}/${ROUTER}`;

interface Sent {
    command: string;
    params: Record<string, unknown>;
}

const sent = (page: Page): Promise<Sent[]> =>
    page.evaluate(() => (window as unknown as { azdTest: { server: { sent: Sent[] } } }).azdTest.server.sent);

function errorsOf(page: Page): string[] {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
        if (message.type() === "error") errors.push(message.text());
    });
    return errors;
}

/** Open the device page on its tab "Verwaltung" with the actions. */
async function openDevice(page: Page, extra = ""): Promise<void> {
    await page.goto(`${DEVICE}/manage?mode=ha${extra}`);
    await expect(page.getByRole("heading", { level: 2 }).first()).toBeVisible();
}

const dialog = (page: Page) => page.getByRole("dialog");

test("device management of Zigbee2MQTT is not offered (T-033 point 6)", async ({ page }) => {
    const errors = errorsOf(page);
    await openDevice(page);
    await expect(page.getByRole("button", { name: /Vom Gerät abrufen/ })).toBeVisible();
    await expect(page.getByText("Meldet an Zigbee2MQTT")).toBeVisible();
    for (const name of [
        /^Umbenennen/,
        /^Entfernen/,
        /^Neu konfigurieren/,
        /^Neu interviewen/,
        /^Binding anlegen/,
        /^Reporting/,
        /^Binding .* entfernen/,
    ])
        await expect(page.getByRole("button", { name })).toHaveCount(0);
    await page.goto("/azd/devices/groups?mode=ha");
    await expect(page.getByText("Erdgeschoss Licht").first()).toBeVisible();
    await expect(page.locator("azd-devices").getByRole("button")).toHaveCount(0);
    await page.goto("/azd/devices?mode=ha");
    await expect(page.locator("azd-devices tbody tr").first()).toBeVisible();
    await expect(page.getByRole("button", { name: /Gerät hinzufügen/ })).toHaveCount(0);
    expect(await sent(page)).toEqual([]);
    expect(errors).toEqual([]);
});

test("Vom Gerät abrufen asks only on click and shows answer and time", async ({ page }) => {
    await openDevice(page);
    await expect(page.getByRole("button", { name: /Vom Gerät abrufen/ })).toBeEnabled();
    expect(await sent(page)).toEqual([]); // nothing is read when the page opens
    await page.getByRole("button", { name: /Vom Gerät abrufen/ }).click();
    const result = page.locator("azd-device-actions .read");
    await expect(result).toContainText("Gerät hat geantwortet");
    await expect(result).toContainText("84");
    await expect(result).toContainText("power_on_behavior");
    expect((await sent(page)).map((s) => s.command)).toEqual(["device/read"]);
});

test("log level shows only the confirmed value; restart asks first", async ({ page }) => {
    // Only in the settings, not on the overview (real test 2026-12-23).
    await page.goto("/azd/settings/z2m?mode=ha");
    const select = page.getByRole("combobox", { name: /Log-Level von Zigbee2MQTT/ }).first();
    await expect(select).toHaveValue("info");
    await select.selectOption("debug");
    expect(await sent(page)).toEqual([]); // choosing alone sends nothing (arrow keys)
    await page.getByRole("button", { name: "Übernehmen" }).first().click();
    await expect(page.getByText("Bestätigt:")).toBeVisible();
    await expect(select).toHaveValue("info"); // bridge/info has not reported debug yet
    expect(await sent(page)).toEqual([{ command: "bridge/log_level", params: { instance_id: HOME, level: "debug" } }]);
    await page
        .getByRole("button", { name: /^Zigbee2MQTT neu starten/ })
        .first()
        .click();
    await expect(dialog(page).getByRole("heading", { name: "Zigbee2MQTT neu starten?" })).toBeVisible();
    await page.keyboard.press("Escape");
    expect(await sent(page)).toHaveLength(1);
    // The text of Zigbee2MQTT comes back when it refuses.
    await page.evaluate(() => {
        (window as unknown as { azdTest: { server: { nextStatus: string } } }).azdTest.server.nextStatus = "rejected";
    });
    await select.selectOption("debug");
    await page.getByRole("button", { name: "Übernehmen" }).first().click();
    await expect(page.getByText("Abgelehnt von Zigbee2MQTT: refused by the test")).toBeVisible();
});

test("readers see no actions; replay locks them", async ({ page }) => {
    await openDevice(page, "&write=0");
    await expect(page.getByText("Meldet an Zigbee2MQTT")).toBeVisible();
    await expect(page.getByRole("button", { name: /Vom Gerät abrufen/ })).toHaveCount(0);
    await openDevice(page, "&replay=1");
    await expect(page.getByText("Replay – Aktionen sind gesperrt, AZD sendet nichts.")).toBeVisible();
    await expect(page.getByRole("button", { name: /Vom Gerät abrufen/ })).toHaveCount(0);
});

test("confirmation dialog: no serious accessibility findings, focus inside, Esc closes", async ({ page }) => {
    let nativeDialogs = 0;
    page.on("dialog", () => {
        nativeDialogs += 1;
    });
    await page.goto("/azd/settings/z2m?mode=ha");
    await page
        .getByRole("button", { name: /^Zigbee2MQTT neu starten/ })
        .first()
        .click();
    await expect(dialog(page)).toBeVisible();
    const result = await new AxeBuilder({ page }).analyze();
    const serious = result.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
    await page.keyboard.press("Tab");
    const inside = await page.evaluate(() => {
        let active: Element | null = document.activeElement;
        while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
        return Boolean(active?.closest("dialog"));
    });
    expect(inside).toBe(true);
    await page.keyboard.press("Escape");
    await expect(dialog(page)).toBeHidden();
    expect(await sent(page)).toEqual([]);
    expect(nativeDialogs).toBe(0); // never the browser's confirm()
});
