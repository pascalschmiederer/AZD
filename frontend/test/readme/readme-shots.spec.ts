// Takes the README pictures of the main views in German and English, light theme,
// with the harness's made-up network (no real names or addresses).
import { expect, type Page, test } from "@playwright/test";

// Relative to the frontend folder, where Playwright runs.
const OUT = "../docs/bilder";
const HOME = "11111111-1111-4111-8111-111111111111";
const DEVICE = `${HOME}/0x00158d0000000004`;

interface Shot {
    name: string;
    path: string;
    width?: number;
    height?: number;
    full?: boolean;
    /** Show one instance and close notices, as a healthy setup looks. */
    home?: boolean;
    /** Pick this device in the start card, so that the result below fits the window. */
    pick?: string;
    /** Only this element instead of the window. */
    element?: string;
}

const SHOTS: Shot[] = [
    { name: "uebersicht", path: "/azd/?mode=ha&infra=zs", home: true },
    { name: "diagnose", path: "/azd/diagnosis/devices?mode=ha" },
    { name: "router", path: "/azd/diagnosis/routers?mode=ha&infra=zs" },
    { name: "geraet", path: `/azd/devices/${DEVICE}?mode=ha&infra=zs`, full: true },
    {
        name: "weg",
        path: `/azd/devices/${DEVICE}?mode=ha&infra=zs`,
        element: "azd-device-route",
        height: 2400,
    },
    { name: "performance", path: "/azd/performance?mode=ha", height: 830 },
    { name: "karte", path: "/azd/map?mode=ha" },
    { name: "funkanalyse", path: "/azd/radio?mode=ha&radio=demo" },
    { name: "tests", path: "/azd/tests?mode=ha&tests=demo", pick: "Atelier Thermostat 3" },
    { name: "handy", path: "/azd/?mode=ha&infra=zs", width: 390, height: 844, home: true },
];

async function settle(page: Page): Promise<void> {
    await expect(page.locator("azd-app, azd-panel, body").first()).toBeVisible();
    await expect(page.getByText(/Wird geladen|Loading/)).toHaveCount(0, { timeout: 15_000 });
    await page.evaluate(() => document.fonts.ready);
    // Let the map layout and charts come to rest.
    await page.waitForTimeout(2500);
}

for (const lang of ["de", "en"]) {
    for (const shot of SHOTS) {
        test(`${shot.name} ${lang}`, async ({ page }) => {
            await page.setViewportSize({ width: shot.width ?? 1280, height: shot.height ?? 800 });
            await page.goto(`${shot.path}&lang=${lang}&hatheme=system`);
            await settle(page);
            if (shot.home) {
                await page
                    .getByRole("combobox", { name: /Instanz|Instance/ })
                    .first()
                    .selectOption({ label: "Zuhause" });
                const close = page.getByRole("button", { name: /Schließen|Close|Ausblenden|Dismiss/ });
                for (const button of await close.all()) if (await button.isVisible()) await button.click();
                await settle(page);
            }
            if (shot.pick) {
                const picker = page.locator("azd-device-picker");
                await picker.getByRole("searchbox").fill(shot.pick);
                await picker.locator("li input").first().check();
            }
            if (shot.element) {
                const block = page.locator(shot.element).first();
                await block.scrollIntoViewIfNeeded();
                await block.screenshot({ path: `${OUT}/${shot.name}-${lang}.png` });
                return;
            }
            await page.screenshot({ path: `${OUT}/${shot.name}-${lang}.png`, fullPage: shot.full ?? false });
        });
    }
}
