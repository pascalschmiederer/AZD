// Browser tests of the key metric cards and response time chart on the
// overview and on the device page. Values come from the fake stats/summary and
// stats/series (metrics-fake.ts); the views only show them. No fixed waiting.

import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

const SHOTS = "../tmp/t007d/screenshots";
const DEVICE = "/azd/devices/11111111-1111-4111-8111-111111111111/0x00158d0000000004";

interface TestApi {
    server: {
        calls: Record<string, number>;
        metrics: { asked: Array<{ command: string; params: Record<string, unknown> }> };
    };
    drop(): void;
    restore(): void;
}

const asked = (page: Page) =>
    page.evaluate(() => (window as unknown as { azdTest: TestApi }).azdTest.server.metrics.asked);
const calls = (page: Page, command: string) =>
    page.evaluate((c) => (window as unknown as { azdTest: TestApi }).azdTest.server.calls[c] ?? 0, command);
const tile = (page: Page, key: string) => page.locator(`[data-metric="${key}"]`).first();
const period = (page: Page, name: string) =>
    page.getByRole("group", { name: "Zeitraum" }).first().getByRole("button", { name, exact: true });
const chart = (page: Page) => page.locator("azd-rtt-chart").first();

async function ready(page: Page): Promise<void> {
    await expect(page.locator("azd-card").first()).toBeVisible();
    await expect(page.getByText("Wird geladen")).toHaveCount(0);
}

test("overview: four cards with units and reasons, chart beside the infrastructure", async ({ page }) => {
    await page.goto("/azd/?mode=ha");
    await ready(page);
    await expect(tile(page, "response_time")).toContainText("42 ms");
    await expect(tile(page, "response_time")).toContainText("Median · p95 110,5 ms");
    await expect(tile(page, "response_time")).toContainText("gemessen");
    await expect(tile(page, "response_time")).not.toContainText("letzte 24 h");
    // observation time of the values.
    await expect(page.locator("[data-as-of]").first()).toContainText("Stand: 22.12.26");
    await expect(tile(page, "unanswered_requests")).toContainText("0,5 %");
    await expect(tile(page, "unanswered_requests")).toContainText("6 von 1.210 · davon 4 Zeitüberschreitungen");
    // unsupported and not yet available values say so with a reason, never 0.
    await expect(tile(page, "retries")).toContainText("Nicht unterstützt");
    await expect(tile(page, "retries")).toContainText("Sammler oder Coordinator liefern diesen Wert nicht.");
    // "Netzwerk stabil seit" with a real value from the diagnosis engine.
    await expect(tile(page, "stable_since")).toContainText("19.12.26");
    await expect(tile(page, "stable_since")).toContainText("berechnet");
    // Overview asks only for the instance values.
    const summary = (await asked(page)).filter((a) => a.command === "stats/summary");
    expect(summary.every((a) => a.params.include_devices === false)).toBe(true);
    // Chart: p95 and median lines, the outage as a cross, the unrecorded slice hatched.
    const svg = chart(page).locator("svg").first();
    await expect(svg.locator("path.p95").first()).toBeAttached();
    await expect(svg.locator("path.p50").first()).toBeAttached();
    await expect(svg.locator("line.outage")).toHaveCount(2);
    await expect(svg.locator("rect[fill^='url(']").first()).toBeAttached();
    await expect(chart(page).getByText("Ausfall (keine Antwort)")).toBeVisible();
    await expect(chart(page).getByText("nicht aufgezeichnet")).toBeVisible();
    await expect(
        svg.getByText("125 ms").or(svg.getByText("150 ms")).or(svg.getByText("300 ms")).first(),
    ).toBeAttached();
    // Infrastructure stays on the page next to the chart.
    await expect(page.getByText("Infrastruktur").first()).toBeVisible();
});

test("the chart answers the keyboard and offers its values as a table", async ({ page }) => {
    await page.goto("/azd/?mode=ha");
    await ready(page);
    const plot = chart(page).locator(".plot");
    await plot.focus();
    await page.keyboard.press("End");
    await expect(chart(page).locator(".tip")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(chart(page).locator(".tip")).toHaveCount(0);
    await chart(page).getByText("Werte als Tabelle").click();
    await expect(chart(page).locator("table")).toContainText("Ausfall: keine von 6 Anfragen beantwortet");
    await expect(chart(page).locator("table")).toContainText("Zu wenig Werte (2 von mindestens 5)");
});

test("changing the period shows loading and asks for the new period", async ({ page }) => {
    await page.goto("/azd/?mode=ha&metrics=slow");
    await ready(page);
    await period(page, "7 d").click();
    await expect(page.getByText("Wird geladen").first()).toBeVisible();
    await expect(period(page, "7 d")).toHaveAttribute("aria-pressed", "true");
    await expect(tile(page, "response_time")).toContainText(" ms");
    const summaries = (await asked(page)).filter((a) => a.command === "stats/summary" && a.params.period === "7d");
    // Both instances were asked for the new period.
    expect(new Set(summaries.map((a) => a.params.instance_id)).size).toBe(2);
    // One control for the whole page, also with two instances: the second follows.
    await expect(page.getByRole("group", { name: "Zeitraum" })).toHaveCount(1);
    await expect(page.locator('[data-metric="response_time"]').nth(1)).toBeVisible();
    // The choice is kept for the device page.
    await page.goto(`${DEVICE}?mode=ha`);
    await ready(page);
    await expect(period(page, "7 d")).toHaveAttribute("aria-pressed", "true");
    // One period control per page (real test 2026-12-23), in the header next to "Aktualisieren".
    await expect(page.getByRole("group", { name: "Zeitraum" })).toHaveCount(1);
    await expect(page.locator("header .tools").getByRole("group", { name: "Zeitraum" })).toBeVisible();
    // Pages without a period have no control.
    await page.goto("/azd/settings?mode=ha");
    await ready(page);
    await expect(page.getByRole("button", { name: "Aktualisieren" })).toBeVisible();
    await expect(page.getByRole("group", { name: "Zeitraum" })).toHaveCount(0);
});

test("marking a range in the chart zooms there; reset and a new period go back (real test 2026-12-23)", async ({
    page,
}) => {
    await page.goto("/azd/?mode=ha");
    await ready(page);
    await period(page, "7 d").click();
    await expect(period(page, "7 d")).toHaveAttribute("aria-pressed", "true");
    await expect(tile(page, "response_time")).toContainText(" ms");
    const plot = chart(page).locator(".plot");
    await plot.scrollIntoViewIfNeeded();
    const box = await plot.boundingBox();
    if (!box) throw new Error("no chart");
    const y = box.y + box.height / 2;
    await page.mouse.move(box.x + box.width * 0.5, y);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.6, y, { steps: 4 });
    await page.mouse.up();
    await expect(page.getByRole("button", { name: "Zoom zurücksetzen" })).toBeVisible();
    const zoomed = (await asked(page)).filter((a) => a.command === "stats/series" && a.params.from !== undefined);
    expect(zoomed.length).toBeGreaterThan(0);
    const last = zoomed[zoomed.length - 1]?.params as { from: number; to: number };
    expect(last.to - last.from).toBeLessThan(2 * 86_400_000); // about a tenth of 7 days
    // The cards keep the period; only the chart follows the range.
    await expect(period(page, "7 d")).toHaveAttribute("aria-pressed", "true");
    await expect(tile(page, "response_time")).toContainText(" ms");
    await page.getByRole("button", { name: "Zoom zurücksetzen" }).click();
    await expect(page.getByRole("button", { name: "Zoom zurücksetzen" })).toHaveCount(0);
    // A plain click is no selection.
    await plot.click({ position: { x: box.width * 0.5, y: box.height / 2 } });
    await expect(page.getByRole("button", { name: "Zoom zurücksetzen" })).toHaveCount(0);
});

test("without data no number appears, only the reason", async ({ page }) => {
    await page.goto("/azd/?mode=ha&metrics=empty");
    await ready(page);
    await expect(tile(page, "response_time")).toContainText("Keine Daten");
    await expect(tile(page, "response_time")).toContainText("Keine Anfragen gesehen.");
    await expect(tile(page, "response_time")).not.toContainText("0 ms");
    await expect(page.locator("azd-rtt-chart")).toHaveCount(0);
    await expect(page.getByText("Keine Antwortzeit gemessen.").first()).toBeVisible();
});

test("while disturbed, stable since names what is open and leads there", async ({ page }) => {
    await page.goto("/azd/?mode=ha&metrics=disturbed");
    await ready(page);
    const card = tile(page, "stable_since");
    await expect(card).toContainText("Gerade gestört");
    await expect(card).toContainText("2 Geräte mit Warnung, 1 kritisch · Coordinator reagiert nicht · seit 22.12.26");
    await expect(card).not.toContainText("Eine Störung ist noch offen");
    await card.getByRole("link", { name: "2 Geräte mit Warnung" }).click();
    await expect(page).toHaveURL(/\/azd\/diagnosis\/devices\/open-warning(\?|$)/);
    // The list holds exactly the devices the link counted, whatever period is chosen.
    await expect(page.getByText("Laufende Bewertung (letzte 24 h): Warnung.")).toBeVisible();
    await expect(page.locator("azd-diagnosis a.row")).toHaveCount(2);
    await page.goBack();
    await tile(page, "stable_since").getByRole("link", { name: "1 kritisch" }).click();
    await expect(page).toHaveURL(/\/azd\/diagnosis\/devices\/open-critical(\?|$)/);
    await expect(page.locator("azd-diagnosis a.row")).toHaveCount(1);
    await page.goBack();
    await tile(page, "stable_since").getByRole("link", { name: "Coordinator reagiert nicht" }).click();
    await expect(page).toHaveURL(/\/azd\/diagnosis\/coordinator(\?|$)/);
});

test("device page: device metrics and its own chart", async ({ page }) => {
    await page.goto(`${DEVICE}?mode=ha`);
    await ready(page);
    await expect(tile(page, "response_time")).toContainText("38,2 ms");
    await expect(tile(page, "availability")).toContainText("97,2 %");
    await expect(tile(page, "availability")).toContainText("berechnet");
    await expect(chart(page).locator("path.p95").first()).toBeAttached();
    const series = (await asked(page)).filter((a) => a.command === "stats/series");
    expect(series.some((a) => a.params.ieee === "0x00158d0000000004")).toBe(true);
});

test("errors of the metric sources stay local; replay is marked", async ({ page }) => {
    await page.goto("/azd/?mode=ha&fail=stats/series&replay=1");
    await ready(page);
    await expect(page.getByText("Kennzahlen ließen sich nicht laden.").first()).toBeVisible();
    await expect(tile(page, "response_time")).toContainText("42 ms");
    await expect(page.locator(".chip.replay").first()).toHaveText("Replay");
});

test("after a lost connection the metrics are read again without reloading", async ({ page }) => {
    await page.goto("/azd/?mode=ha");
    await ready(page);
    const before = await calls(page, "stats/series");
    await page.evaluate(() => (window as unknown as { azdTest: TestApi }).azdTest.drop());
    await page.evaluate(() => (window as unknown as { azdTest: TestApi }).azdTest.restore());
    await expect.poll(() => calls(page, "stats/series")).toBeGreaterThan(before);
    await expect(tile(page, "response_time")).toContainText("42 ms");
});

test("coming back from the background reads the metrics again", async ({ page }) => {
    await page.goto("/azd/?mode=ha");
    await ready(page);
    const before = await calls(page, "stats/summary");
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await expect.poll(() => calls(page, "stats/summary")).toBeGreaterThan(before);
});

test("english texts", async ({ page }) => {
    await page.goto("/azd/?mode=ha&lang=en");
    await expect(tile(page, "response_time")).toContainText("Median · p95 110.5 ms");
    await expect(tile(page, "retries")).toContainText("Not supported");
    await expect(chart(page).getByText("Outage (no answer)")).toBeVisible();
});

for (const scheme of ["light", "dark"] as const) {
    test(`metrics: axe and screenshots (${scheme})`, async ({ page, browserName }) => {
        await page.emulateMedia({ colorScheme: scheme });
        for (const [path, name] of [
            ["/azd/", "uebersicht"],
            [DEVICE, "geraet"],
        ] as const) {
            for (const width of [360, 390, 768, 1440]) {
                await page.setViewportSize({ width, height: 900 });
                await page.goto(`${path}?mode=ha&hatheme=system`);
                await ready(page);
                await expect(chart(page).locator("path.p95").first()).toBeAttached();
                if (width === 1440 || width === 360) {
                    const result = await new AxeBuilder({ page }).analyze();
                    const serious = result.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
                    expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual(
                        [],
                    );
                }
                if (browserName === "chromium") {
                    await page.screenshot({ path: `${SHOTS}/${name}-${width}-${scheme}.png`, fullPage: true });
                    // The shell scrolls inside: the metrics block on its own as well.
                    const block = page.locator(name === "geraet" ? "azd-metric-device" : "azd-metric-overview").first();
                    await block.screenshot({ path: `${SHOTS}/${name}-kennzahlen-${width}-${scheme}.png` });
                }
            }
        }
    });
}

test("HA panel with the metrics (fake HA elements)", async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "one screenshot is enough");
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/azd/?mode=ha");
    await expect(tile(page, "response_time")).toContainText("42 ms");
    await expect(chart(page).locator("path.p95").first()).toBeAttached();
    await page.screenshot({ path: `${SHOTS}/ha-uebersicht-1440.png`, fullPage: true });
    await page.goto(`/azd/devices/11111111-1111-4111-8111-111111111111/0x00158d0000000004?mode=ha`);
    await expect(chart(page).locator("path.p95").first()).toBeAttached();
    await page.screenshot({ path: `${SHOTS}/ha-geraet-1440.png`, fullPage: true });
});
