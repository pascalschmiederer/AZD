// Browser tests of the Zigbee2MQTT log view. The fake server answers log/list
// like the core (log-fake.ts); nothing reaches a network. No fixed waits. Pairing was
// removed (user decision of 2026-12-23).

import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

const SHOTS = "../tmp/t006d/screenshots";

/** Run code against the fake log of the page. */
async function fake(page: Page, code: string): Promise<void> {
    await page.evaluate((body) => {
        const server = (window as unknown as { azdTest: { server: { log: unknown } } }).azdTest.server;
        new Function("log", body)(server.log);
    }, code);
}

for (const theme of ["light", "dark"]) {
    test(`log view is accessible (${theme})`, async ({ page }) => {
        await page.emulateMedia({ colorScheme: theme === "dark" ? "dark" : "light" });
        await page.goto("/azd/log?mode=ha&hatheme=system");
        await fake(page, "log.add('warning', 'Device left the network'); log.add('error', 'Interview failed')");
        await expect(page.locator("azd-log-view .logbox .line")).toHaveCount(2);
        const logScan = await new AxeBuilder({ page }).analyze();
        expect(logScan.violations.filter((v) => ["serious", "critical"].includes(v.impact ?? ""))).toEqual([]);
        await page.screenshot({ path: `${SHOTS}/log-${theme}.png` });
    });
}

test("readers see no log entry and get no log lines (F-119)", async ({ page }) => {
    await page.goto("/azd/devices?mode=ha&write=0");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Geräte");
    await expect(page.getByRole("link", { name: "Z2M-Log" })).toHaveCount(0);
    await page.goto("/azd/log?mode=ha&write=0");
    await expect(page.getByText(/sehen nur Benutzer mit Schreibrecht/)).toBeVisible();
    const calls = await page.evaluate(
        () => (window as unknown as { azdTest: { server: { calls: Record<string, number> } } }).azdTest.server.calls,
    );
    expect(calls["log/list"] ?? 0).toBe(0);
});

test("log view: lines after reload, display filter, pause and 1,000 lines per second (F-553, F-554)", async ({
    page,
}) => {
    await page.goto("/azd/devices?mode=ha");
    await page.getByRole("link", { name: "Z2M-Log" }).first().click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Zigbee2MQTT-Log");
    await fake(page, "log.add('info', 'alpha'); log.add('error', 'beta'); log.add('debug', 'gamma')");
    const lines = page.locator("azd-log-view .logbox .line");
    await expect(lines).toHaveCount(3);
    // Device values come from the core as a placeholder; the view names them in German.
    await fake(page, "log.add('info', \"MQTT publish: topic 'zigbee2mqtt/Bad', payload '<values hidden>'\")");
    await expect(lines.last()).toContainText("payload '(Gerätewerte ausgeblendet)'");
    await expect(lines.last()).not.toContainText("<values hidden>");
    // Back to the three lines the rest of this test counts (the view keeps its four).
    await fake(page, "log.lines.pop()");
    // The filter changes only the view: no other parameter goes to the core.
    await page.getByLabel("Mindestlevel (nur Anzeige)").selectOption("error");
    await expect(lines).toHaveCount(1);
    await expect(lines.first()).toContainText("beta");
    await page.getByLabel("Text filtern (nur Anzeige)").fill("alp");
    await expect(lines).toHaveCount(0);
    await page.getByLabel("Mindestlevel (nur Anzeige)").selectOption("debug");
    await expect(lines).toHaveCount(1);
    await page.getByLabel("Text filtern (nur Anzeige)").fill("");
    // A new view (as after a reload) shows the lines the core kept.
    await page.getByRole("link", { name: "Übersicht" }).first().click();
    await page.getByRole("link", { name: "Z2M-Log" }).first().click();
    await expect(lines).toHaveCount(3);
    // 1,000 lines per second for three seconds: the page stays responsive.
    await page.evaluate(() => {
        const log = (
            window as unknown as {
                azdTest: { server: { log: { add(level: string, message: string): void } } };
            }
        ).azdTest.server.log;
        let n = 0;
        const timer = setInterval(() => {
            for (let i = 0; i < 100; i++) log.add("debug", `burst line ${n++} with some payload text`);
            if (n >= 3000) clearInterval(timer);
        }, 100);
        const w = window as unknown as { maxGap: number };
        w.maxGap = 0;
        let last = performance.now();
        const frame = () => {
            const now = performance.now();
            w.maxGap = Math.max(w.maxGap, now - last);
            last = now;
            if (n < 3000) requestAnimationFrame(frame);
        };
        requestAnimationFrame(frame);
    });
    await expect(lines.last()).toContainText("burst line 2999", { timeout: 15_000 });
    const gap = await page.evaluate(() => (window as unknown as { maxGap: number }).maxGap);
    expect(gap).toBeLessThan(500);
    // Reading older lines pauses the automatic scrolling.
    const box = page.locator("azd-log-view .logbox");
    await box.evaluate((b) => {
        b.scrollTop = 0;
    });
    await expect(page.getByText(/Pausiert/)).toBeVisible();
    await fake(page, "log.add('info', 'after pause')");
    await expect(page.getByText(/Pausiert – 1 neue Zeilen/)).toBeVisible();
    expect(await box.evaluate((b) => b.scrollTop)).toBe(0);
    await page.getByRole("button", { name: /Zum neuesten/ }).click();
    await expect(page.getByText("Folgt den neuesten Zeilen")).toBeVisible();
});

test("pairing is not offered anywhere (T-033 point 6)", async ({ page }) => {
    for (const url of ["/azd/?mode=ha", "/azd/devices?mode=ha"]) {
        await page.goto(url);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        await expect(page.getByRole("button", { name: /Gerät hinzufügen|Beitritt öffnen/ })).toHaveCount(0);
    }
    await page.goto("/azd/?mode=ha");
    await expect(page.locator("azd-bridge-actions")).toHaveCount(0);
});
