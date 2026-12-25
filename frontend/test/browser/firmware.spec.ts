// Browser tests of the firmware comparison: the card at the stop "Coordinator bis HA",
// the marker of a firmware change in the response time chart and the event
// "firmware_changed" with its link. The fake server answers like the core
// (firmware-fake.ts); nothing may be sent to the network.

import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

interface Api {
    server: {
        sent: Array<{ command: string }>;
        firmware: { asked: Array<Record<string, unknown>> };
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

const card = (page: Page) => page.locator('azd-firmware-compare azd-card[data-card="firmware"]');

test("firmware card: current version, comparison with rates, too little data and not available", async ({ page }) => {
    const errors = errorsOf(page);
    await page.goto("/azd/diagnosis/coordinator?mode=ha");
    const fw = card(page).first();
    await expect(fw.locator("[data-fw-current]")).toContainText("1.0.5 (20261218)");
    const change = fw.getByRole("combobox", { name: "Update" });
    await expect(change.locator("option").first()).toContainText("1.0.4 (20250101) → 1.0.5 (20261218)");
    await fw.getByRole("combobox", { name: "Länge je Zeitraum" }).selectOption("6h");
    await fw.getByRole("button", { name: "Vergleichen" }).click();
    const result = fw.locator("[data-fw-result]");
    await expect(result.locator("[data-fw-counts]")).toContainText("3 besser, 1 schlechter, 2 gleich");
    await expect(result.locator('tr[data-figure="response_median"]')).toContainText("84 ms");
    await expect(result.locator('tr[data-figure="response_median"]')).toContainText("−43 ms (−51,2 %)");
    await expect(result.locator('tr[data-figure="response_median"]')).toContainText("besser");
    await expect(result.locator('tr[data-figure="unanswered_share"]')).toContainText("schlechter");
    await expect(result.locator('tr[data-figure="report_loss_share"]')).toContainText("zu wenig Daten");
    await expect(result.locator('tr[data-figure="mac_retry_share"]')).toContainText("nicht verfügbar");
    await expect(result.locator('tr[data-figure="route_changes_per_day"]')).toContainText("14 je Tag");
    await expect(result.locator('[data-fw-period="fw.after"]')).toContainText("92,5 % erfasst");
    // Equally long periods around the change: before ends at it, after starts 30 min later.
    const asked = await page.evaluate(
        () => (window as unknown as { azdTest: Api }).azdTest.server.firmware.asked.at(-1) ?? null,
    );
    const at = Date.UTC(2026, 11, 22, 12, 0);
    expect(asked).toMatchObject({
        before_from: at - 6 * 3_600_000,
        after_from: at + 30 * 60_000,
        span_ms: 6 * 3_600_000,
    });
    const sent = await page.evaluate(() => (window as unknown as { azdTest: Api }).azdTest.server.sent.length);
    expect(sent).toBe(0);
    const axe = await new AxeBuilder({ page }).analyze();
    const serious = axe.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
    expect(errors).toEqual([]);
});

for (const width of [390, 1280]) {
    test(`firmware card without a change: one time and one click (${width} px)`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        await page.goto("/azd/diagnosis/coordinator?mode=ha&firmware=none");
        const fw = card(page).first();
        await expect(fw.locator("[data-fw-none]")).toBeVisible();
        // Preset, no error before the first click, no list without a detected update.
        const time = fw.getByLabel("Update am");
        await expect(time).toHaveValue(/^20\d{2}-/);
        await expect(fw.getByRole("alert")).toHaveCount(0);
        await expect(fw.getByRole("combobox")).toHaveCount(1);
        await fw.getByRole("button", { name: "Vergleichen" }).click();
        await expect(fw.locator("[data-fw-result]")).toBeVisible();
        await time.fill("2026-12-20T12:00");
        await fw.getByRole("button", { name: "Vergleichen" }).click();
        const asked = () =>
            page.evaluate(
                () => (window as unknown as { azdTest: Api }).azdTest.server.firmware.asked.at(-1)?.after_from,
            );
        const chosen = await page.evaluate(() => new Date("2026-12-20T12:30").getTime());
        await expect.poll(asked).toBe(chosen);
        await time.fill("");
        await expect(fw.getByRole("alert")).toHaveCount(0);
        await fw.getByRole("button", { name: "Vergleichen" }).click();
        await expect(fw.getByRole("alert")).toContainText("Gib an, wann das Update war.");
    });
}

test("firmware card: a time of one's own replaces the detected update", async ({ page }) => {
    await page.goto("/azd/diagnosis/coordinator?mode=ha");
    const fw = card(page).first();
    const change = fw.getByRole("combobox", { name: "Update" });
    await expect(change).toHaveValue("fw-1");
    await fw.getByLabel("Update am").fill("2026-12-20T12:00");
    await fw.getByLabel("Update am").blur();
    await expect(change).toHaveValue("custom");
    await expect(fw.getByLabel("Update am")).toHaveValue("2026-12-20T12:00");
    await change.selectOption("fw-1");
    await expect(fw.getByLabel("Update am")).toHaveValue(/^2026-12-22T/);
});

test("response time chart marks the firmware change", async ({ page }) => {
    await page.goto("/azd/?mode=ha");
    const chart = page.locator("azd-rtt-chart").first();
    await expect(chart.locator("[data-marker]")).toHaveCount(1);
    await expect(chart.locator('[data-legend="marker"]')).toContainText("Firmware gewechselt");
    await expect(chart.locator(".plot")).toHaveAttribute(
        "aria-label",
        /Firmware gewechselt: 1\.0\.4 \(20250101\) → 1\.0\.5/,
    );
});

test("event 'Firmware gewechselt' names both versions and links to the comparison", async ({ page }) => {
    await page.goto("/azd/events?mode=ha&firmware=event");
    const event = page.locator('azd-events .event[data-type="firmware_changed"]');
    await expect(event).toContainText("Firmware gewechselt");
    await expect(event).toContainText(
        "Die Firmware des Coordinators wurde gewechselt: 1.0.4 (20250101) → 1.0.5 (20261218).",
    );
    await event.getByRole("link", { name: "Vorher und nachher vergleichen" }).click();
    await expect(page).toHaveURL(/\/azd\/diagnosis\/coordinator/);
    await expect(card(page).first()).toBeVisible();
});
