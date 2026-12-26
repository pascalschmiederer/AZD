// Browser tests of the ZeroStack row in Settings → System (check by click, switch
// only when confirmed) and the coordinator telemetry in the diagnosis panel, the
// router card and "Weg zum Coordinator". The fake answers like the core
// (infrastructure-fake.ts); invented values only.

import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { COORDINATOR, HOME, ieee } from "./fixtures.ts";

interface Sent {
    command: string;
    params: Record<string, unknown>;
}
interface ZsApi {
    server: {
        sent: Sent[];
        infra: { nextZsCheck: string; zsSwitchFails: boolean };
    };
}

function errorsOf(page: Page): string[] {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
        if (message.type() === "error") errors.push(message.text());
    });
    return errors;
}

const zsRow = (page: Page) => page.locator("azd-system-status [data-zerostack-row]").first();

async function sent(page: Page): Promise<Sent[]> {
    return page.evaluate(() =>
        (window as unknown as { azdTest: ZsApi }).azdTest.server.sent.filter((s) => s.command.startsWith("zerostack/")),
    );
}

async function setInfra(page: Page, values: Partial<ZsApi["server"]["infra"]>): Promise<void> {
    await page.evaluate((v) => {
        Object.assign((window as unknown as { azdTest: ZsApi }).azdTest.server.infra, v);
    }, values);
}

async function axe(page: Page): Promise<void> {
    const result = await new AxeBuilder({ page }).analyze();
    const serious = result.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
}

test("not checked: no switch, nothing sent; the check by click confirms and only then shows the switch (A11.30, F-569)", async ({
    page,
}) => {
    const errors = errorsOf(page);
    await page.goto("/azd/settings/system?mode=ha");
    const row = zsRow(page);
    await expect(row.locator("[data-zs-state]")).toHaveText("nicht geprüft");
    await expect(row.locator("[data-zs-switch]")).toHaveCount(0);
    expect(await sent(page)).toEqual([]);
    await row.getByRole("button", { name: "Auf ZeroStack prüfen" }).click();
    await expect(row.locator("[data-zs-state]")).toHaveText("aus");
    await expect(row.getByRole("button", { name: "Auf ZeroStack prüfen" })).toHaveCount(0);
    const toggle = row.getByRole("checkbox", { name: "Telemetrie einschalten" });
    await expect(toggle).not.toBeChecked();
    expect((await sent(page)).map((s) => s.command)).toEqual(["zerostack/check"]);
    // Switching on only by a click.
    await toggle.click();
    await expect(row.locator("[data-zs-state]")).toHaveText("an");
    await expect(toggle).toBeChecked();
    const last = (await sent(page)).at(-1);
    expect(last).toEqual({ command: "zerostack/settings/update", params: { instance_id: HOME, telemetry: true } });
    await axe(page);
    expect(errors).toEqual([]);
});

test("check without ZeroStack names it; no answer names the collector (A11.30)", async ({ page }) => {
    await page.goto("/azd/settings/system?mode=ha");
    const row = zsRow(page);
    await setInfra(page, { nextZsCheck: "silent" });
    await row.getByRole("button", { name: "Auf ZeroStack prüfen" }).click();
    await expect(row.getByRole("alert")).toContainText("Der Sammler hat nicht rechtzeitig geantwortet.");
    await expect(row.locator("[data-zs-state]")).toHaveText("nicht geprüft");
    await setInfra(page, { nextZsCheck: "no" });
    await row.getByRole("button", { name: "Auf ZeroStack prüfen" }).click();
    await expect(row.locator("[data-zs-state]")).toHaveText("nicht verfügbar");
    await expect(row.locator("[data-zs-details]")).toContainText("Coordinator ohne ZeroStack");
    await expect(row.getByRole("alert")).toHaveCount(0);
    await expect(row.locator("[data-zs-switch]")).toHaveCount(0);
    // Checking again stays possible (firmware changed).
    await expect(row.getByRole("button", { name: "Auf ZeroStack prüfen" })).toBeVisible();
});

test("a failed switch shows the error and the stored state again (F-569)", async ({ page }) => {
    await page.goto("/azd/settings/system?mode=ha&infra=zs");
    const row = zsRow(page);
    const toggle = row.getByRole("checkbox", { name: "Telemetrie einschalten" });
    await expect(toggle).toBeChecked();
    await expect(row.locator("[data-zs-details]")).toContainText("24 Geräte beim Coordinator");
    await setInfra(page, { zsSwitchFails: true });
    await toggle.click();
    await expect(row.getByRole("alert")).toBeVisible();
    await expect(toggle).toBeChecked();
    await expect(row.locator("[data-zs-state]")).toHaveText("an");
});

test("read only: no check and no switch", async ({ page }) => {
    await page.goto("/azd/settings/system?mode=ha&write=0");
    const row = zsRow(page);
    await expect(row.locator("[data-zs-state]")).toHaveText("nicht geprüft");
    await expect(row.locator("[data-zs-check]")).toHaveCount(0);
    await expect(row.locator("[data-zs-switch]")).toHaveCount(0);
});

test("history below the switch: totals, bars, most retries; the period is chosen by click", async ({ page }) => {
    const errors = errorsOf(page);
    await page.goto("/azd/settings/system?mode=ha&infra=zs");
    const history = page.locator("azd-system-status [data-zs-history]").first();
    await expect(history.locator("[data-zs-history-summary]")).toContainText("120 Frames gesendet");
    await expect(history.locator("[data-zs-history-summary]")).toContainText("37,5");
    await expect(history.locator("[data-zs-bars] rect")).toHaveCount(3);
    await expect(history.locator("[data-zs-history-devices] li")).toHaveCount(1);
    await history.locator('[data-period="7d"]').click();
    await expect(history.locator('[data-period="7d"]')).toHaveAttribute("aria-pressed", "true");
    await expect(history.locator("[data-zs-bars]")).toHaveAttribute("aria-label", /60 min/);
    await expect(history.locator("[data-zs-history-dropped]")).toHaveCount(0);
    await history.locator('[data-period="14d"]').click();
    await expect(history.locator("[data-zs-history-dropped]")).toContainText("Lücke: 3 Werte");
    await axe(page);
    expect(errors).toEqual([]);
});

test("without telemetry there is no history", async ({ page }) => {
    await page.goto("/azd/settings/system?mode=ha");
    await expect(zsRow(page).locator("[data-zs-state]")).toHaveText("nicht geprüft");
    await expect(page.locator("azd-system-status [data-zs-history]")).toHaveCount(0);
});

test("device values with source 'Coordinator (ZeroStack)' in diagnosis, router card and route (A11.35, F-373)", async ({
    page,
}) => {
    const errors = errorsOf(page);
    await page.goto(`/azd/diagnosis/devices/${HOME}/${ieee(0)}?mode=ha&infra=zs`);
    const sheet = page.locator("azd-diagnosis-sheet dialog [data-zerostack]");
    await expect(sheet).toContainText("Coordinator (ZeroStack)");
    await expect(sheet.locator("[data-zs-link]")).toContainText("14 von 40 Sendungen wiederholt");
    await expect(sheet.locator("[data-zs-topo]")).toContainText("letzter Sprung direkt");
    await expect(sheet.locator("[data-zs-dup]")).toContainText("31 APS");
    await expect(sheet.locator("[data-zs-notes] .chip")).toHaveText([
        "Coordinator-Wiederholungen",
        "Schwaches Signal",
        "Wiederholte Nachrichten",
    ]);
    await axe(page);

    await page.goto("/azd/diagnosis/routers?mode=ha&infra=zs");
    const router = page.locator("azd-routers details.router").first();
    await router.locator("summary").click();
    const card = router.locator("[data-zerostack]");
    await expect(card).toContainText("Coordinator (ZeroStack)");
    await expect(card.locator("[data-zs-link]")).toBeVisible();
    await expect(card.locator("[data-zs-dup]")).toHaveCount(0);

    await page.goto(`/azd/devices/${HOME}/${ieee(4)}?mode=ha&infra=zs`);
    const route = page.locator("azd-device-route [data-zerostack]");
    await expect(route).toContainText("Coordinator (ZeroStack)");
    await expect(route.locator("[data-zs-topo]")).toContainText("3 Sprünge");
    await expect(route).toContainText("getrennt von den gemessenen Sprüngen oben");
    // The last section names the coordinator's RSSI beside its LQI when the table has the same sender.
    const rssi = page.locator("azd-device-route ol.path [data-rssi]");
    await expect(rssi).toHaveCount(1);
    await expect(rssi).toHaveText("RSSI -70 dBm");
    await expect(page.locator("azd-device-route ol.path summary").last()).toHaveAttribute(
        "title",
        /-70 dBm · RSSI am Coordinator.*Gerätetabelle über ZeroStack/,
    );
    expect(errors).toEqual([]);
});

test("without telemetry the device views show no ZeroStack block", async ({ page }) => {
    await page.goto(`/azd/devices/${HOME}/${ieee(4)}?mode=ha`);
    await expect(page.locator("azd-device-route ol.path")).toBeVisible();
    await expect(page.locator("[data-zerostack]")).toHaveCount(0);
    await expect(page.locator("[data-rssi]")).toHaveCount(0);
});

test("RSSI beside the LQI only where it is safe: heard directly, fresh, telemetry on", async ({ page }) => {
    const errors = errorsOf(page);
    await page.goto("/azd/devices?mode=ha&infra=zs");
    await page.getByText("Spalten", { exact: true }).click();
    await page.getByRole("checkbox", { name: "Signal (LQI)" }).check();
    const direct = page.locator("tr", { has: page.locator(`a[href$="${ieee(0)}"]`) });
    await expect(direct.locator("[data-rssi]")).toHaveText("· RSSI -88 dBm");
    // Heard through a router: its LQI stays alone, no dash, no placeholder.
    const relayed = page.locator("tr", { has: page.locator(`a[href$="${ieee(4)}"]`) });
    await expect(relayed).toBeVisible();
    await expect(relayed.locator("[data-rssi]")).toHaveCount(0);
    await expect(page.locator("[data-rssi]")).toHaveCount(1);
    // Router page: beside the coordinator's LQI of the directly heard router.
    await page.goto("/azd/diagnosis/routers?mode=ha&infra=zs");
    const kitchen = page.locator("azd-routers details.router", { has: page.locator(`a[href$="${ieee(0)}"]`) });
    await expect(kitchen.locator("summary [data-rssi]")).toHaveText("· RSSI -88 dBm");
    // Map: in the tooltip of the link between coordinator and that router only.
    await page.goto("/azd/map?mode=ha&infra=zs");
    const ends = [`[data-a="${ieee(0)}"][data-b="${COORDINATOR}"]`, `[data-a="${COORDINATOR}"][data-b="${ieee(0)}"]`];
    const line = page.locator(ends.map((e) => `azd-map-canvas line${e}`).join(", ")).first();
    await expect(line.locator("title")).toContainText("RSSI laut Coordinator: -88 dBm");
    const between = page.locator(ends.map((e) => `azd-map-canvas line${e}`).join(", "));
    const withRssi = page.locator("azd-map-canvas line", { has: page.locator("title", { hasText: "RSSI" }) });
    await expect(withRssi).toHaveCount(await between.count());
    // Without telemetry nothing about RSSI anywhere.
    await page.goto("/azd/devices?mode=ha");
    await expect(page.locator("azd-devices table")).toBeVisible();
    await expect(page.locator("[data-rssi]")).toHaveCount(0);
    await expect(page.locator("azd-devices")).not.toContainText("RSSI");
    expect(errors).toEqual([]);
});
