// Browser tests of the page "Performance": ways back per device, hops, route changes and
// route discoveries. Answers come from routing-fake.ts; the view only shows them.

import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

const SHOTS = "../tmp/t103/screenshots";
const part = (page: Page, name: string) => page.locator(`azd-performance [data-part="${name}"]`).first();
const kpi = (page: Page, name: string) => page.locator(`azd-performance [data-kpi="${name}"]`).first();

interface TestApi {
    server: { routing: { asked: Array<{ command: string; params: Record<string, unknown> }> }; sent: unknown[] };
}
const server = <T>(page: Page, read: (s: TestApi["server"]) => T): Promise<T> =>
    page.evaluate(`(${read.toString()})(window.azdTest.server)`) as Promise<T>;

async function axe(page: Page): Promise<void> {
    const result = await new AxeBuilder({ page }).analyze();
    const serious = result.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
}

test("own navigation entry; ways of a device with the faster one named, too few answers without a number", async ({
    page,
}, info) => {
    await page.setViewportSize({ width: 1440, height: 1750 });
    await page.goto("/azd/?mode=ha");
    await page.locator("aside").getByRole("link", { name: "Performance", exact: true }).click();
    await expect(page).toHaveURL(/\/azd\/performance$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Performance");
    await expect(kpi(page, "rtt")).toContainText("56 ms");
    // 652 of 653 is not everything.
    await expect(kpi(page, "known")).toContainText("99,8 %");
    await expect(kpi(page, "changes")).toContainText("113");

    const devices = part(page, "devices");
    const first = devices.locator("details").first();
    await expect(first).toHaveAttribute("open", "");
    await expect(first.locator("summary")).toContainText("31 ms schneller");
    const rows = first.locator("tbody tr");
    await expect(rows.nth(0)).toContainText("13,1 s");
    await expect(rows.nth(0).locator(".p95.over")).toHaveCount(1);
    await expect(rows.nth(1).locator(".p95.over")).toHaveCount(0);
    await expect(rows.nth(2)).toContainText("unbekanntes Gerät (Adresse 0x7ff1)");
    await expect(rows.nth(2)).toContainText("zu wenig Daten");
    await expect(rows.nth(2)).not.toContainText("ms");
    await expect(devices.locator("details").nth(1).locator("summary")).toContainText(
        "Meistgenutzter Weg ist der schnellste",
    );
    await expect(devices.locator("details").nth(2).locator("summary")).toContainText("Kaum Unterschied");
    await expect(devices).toContainText("mit zu wenig Daten: 17 (unter 10 Antworten je Rückweg)");

    await expect(part(page, "hops").locator("tbody tr")).toHaveCount(4);
    await expect(part(page, "last-hops")).toContainText("Weitere Last Hops mit zu wenig Daten: 1");
    await expect(part(page, "changes").locator("tbody tr").nth(0)).toContainText("Direkt → ");
    await expect(part(page, "changes").locator("tbody tr").nth(0)).toContainText("+18 ms");
    await expect(part(page, "changes").locator("tbody tr").nth(1)).toContainText("−31 ms");
    // A lamp that is cut from power on purpose: its searches stand apart, nothing is hidden.
    await expect(kpi(page, "searches").locator(".value")).toHaveText("11");
    await expect(kpi(page, "searches")).toContainText("Geräte: 1 · stromlos: 8");
    const searches = part(page, "searches").locator("tbody tr");
    await expect(searches).toHaveCount(2);
    await expect(searches.nth(0).locator(".chip")).toHaveCount(0);
    await expect(searches.nth(1)).toContainText("zeitweise stromlos");
    await expect(searches.nth(1).locator("td").nth(1)).toHaveText("8");
    await expect(searches.nth(1).locator("td").nth(2)).toHaveText("8");
    await axe(page);
    await page.screenshot({ path: `${SHOTS}/${info.project.name}-hell.png` });
    // Reading only: nothing was sent.
    expect(await server(page, (s) => s.sent.length)).toBe(0);
    await first.getByRole("link").click();
    await expect(page).toHaveURL(/\/azd\/devices\//);
});

test("period: up to 14 days, comparisons only for the last two; others keep their own", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto("/azd/performance?mode=ha");
    const periods = page.getByRole("group", { name: "Zeitraum" }).getByRole("button");
    await expect(periods).toHaveText(["1 h", "24 h", "48 h", "7 d", "14 d"]);
    await expect(page.getByText("Einzelwerte erst ab")).toHaveCount(0);
    await periods.nth(2).click();
    await expect(page.getByText(/Einzelwerte erst ab \d/).first()).toBeVisible();
    const last = await server(page, (s) => s.routing.asked.filter((a) => a.command === "routing/performance").at(-1));
    expect(last?.params.period).toBe("48h");
    await expect(part(page, "changes")).not.toContainText("nur für die letzten 48 Stunden");
    await periods.nth(3).click();
    await expect(part(page, "changes")).toContainText("Vergleiche gibt es nur für die letzten 48 Stunden.");
    await expect(page.getByText("erst ab")).toHaveCount(0);
    await periods.nth(4).click();
    await expect(page.getByText(/Rückwege sind erst ab \d.* gespeichert/).first()).toBeVisible();
    const longest = await server(page, (s) =>
        s.routing.asked.filter((a) => a.command === "routing/performance").at(-1),
    );
    expect(longest?.params.period).toBe("14d");
    await page.locator("aside").getByRole("link", { name: "Übersicht" }).click();
    await expect(page.getByRole("group", { name: "Zeitraum" }).getByRole("button", { name: "24 h" })).toHaveAttribute(
        "aria-pressed",
        "true",
    );
});

test("coordinator without last hop: reason instead of empty tables, response time stays", async ({ page }) => {
    await page.goto("/azd/performance?mode=ha&routing=unsupported");
    await expect(page.getByText("Vergleich nach Rückweg nicht verfügbar", { exact: false }).first()).toBeVisible();
    await expect(kpi(page, "rtt")).toContainText("56 ms");
    await expect(kpi(page, "known")).toContainText("nicht verfügbar");
    await expect(part(page, "devices")).toHaveCount(0);
});

test("answers but nothing to compare, and a failed load", async ({ page }) => {
    await page.goto("/azd/performance?mode=ha&routing=few");
    await expect(part(page, "devices")).toContainText(
        "Noch kein Gerät mit mindestens zwei Rückwegen zu je 10 Antworten.",
    );
    await expect(part(page, "changes")).toContainText("Kein Wechsel, bei dem davor und danach je 10 Antworten");
    await expect(part(page, "searches")).toContainText("Keine im Zeitraum.");
    await page.goto("/azd/performance?mode=ha&routing=failing");
    await expect(page.getByText("Performance-Werte ließen sich nicht laden.", { exact: false }).first()).toBeVisible();
});

test("phone, dark: compact rows without overflow", async ({ page }, info) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/azd/performance?mode=ha&hatheme=system-dark");
    await expect(part(page, "devices").locator("details").first()).toBeVisible();
    await expect(page.getByRole("combobox", { name: "Zeitraum" })).toHaveValue("24h");
    await expect(page.locator(".bottom-nav [data-more]")).toHaveAttribute("aria-current", "page");
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(wide).toBeLessThanOrEqual(0);
    await axe(page);
    await page.screenshot({ path: `${SHOTS}/${info.project.name}-handy.png` });
});
