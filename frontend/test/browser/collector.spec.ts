// Browser tests of the collector installation from the interface. The band "collector
// not installed" links to the settings tab "Sammler", which offers install, update and
// removal; each asks first in the shared Lit dialog naming effect and version; the phases
// running, confirmed, failed and timed out look different; readers and replay see no actions.

import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

const SHOTS = "../tmp/frontend/screenshots";
const HOME = "11111111-1111-4111-8111-111111111111";
const GARAGE = "22222222-2222-4222-8222-222222222222";

interface Sent {
    command: string;
    params: Record<string, unknown>;
}
interface CollectorApi {
    sent: Sent[];
    delayMs: number;
    next: { phase: string; reason: string | null; error: string | null };
    set(id: string, state: string, blocked?: string | null): void;
}

const sent = (page: Page): Promise<Sent[]> =>
    page.evaluate(
        () => (window as unknown as { azdTest: { server: { collector: CollectorApi } } }).azdTest.server.collector.sent,
    );

async function control(page: Page, body: string, arg: unknown = null): Promise<void> {
    await page.evaluate(
        ([code, value]) => {
            const collector = (window as unknown as { azdTest: { server: { collector: CollectorApi } } }).azdTest.server
                .collector;
            new Function("c", "v", code as string)(collector, value);
        },
        [body, arg],
    );
}

const dialog = (page: Page) => page.getByRole("dialog");
const card = (page: Page, name: string) =>
    page
        .locator("azd-card")
        .filter({ has: page.getByRole("heading", { name, exact: true }) })
        .filter({
            has: page.getByRole("heading", { name: "Sammler in Zigbee2MQTT" }),
        });

async function open(page: Page, extra = ""): Promise<void> {
    // Actions on the collector live in the settings tab "Sammler" (real test 2026-12-23).
    await page.goto(`/azd/settings/collector?mode=ha${extra}`);
    await expect(page.getByRole("heading", { name: "Sammler in Zigbee2MQTT" }).first()).toBeVisible();
}

function errorsOf(page: Page): string[] {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
        if (message.type() === "error") errors.push(message.text());
    });
    return errors;
}

test("band links to the settings; the button asks first; Esc and cancel send nothing; one click installs once", async ({
    page,
}) => {
    const errors = errorsOf(page);
    let nativeDialogs = 0;
    page.on("dialog", () => {
        nativeDialogs += 1;
    });
    await page.goto("/azd/?mode=ha");
    const band = page.locator(".banner", { hasText: "Sammler nicht installiert" });
    await expect(band.getByRole("button")).toHaveCount(1); // only "dismiss": no action on the overview
    await band.getByRole("link", { name: "Sammler in den Einstellungen" }).click();
    await expect(page).toHaveURL(/\/azd\/settings\/collector(\?|$)/);
    const install = card(page, "Garage").getByRole("button", { name: /^Sammler installieren/ });
    await expect(install).toContainText("ohne Funkverkehr");
    await install.click();
    await expect(dialog(page).getByRole("heading", { name: "Sammler installieren?" })).toBeVisible();
    await expect(dialog(page)).toContainText("0.0.55");
    await expect(dialog(page)).toContainText("Garage");
    await expect(dialog(page)).toContainText("sendet von sich aus nichts an deine Geräte");
    await expect(dialog(page)).toContainText("SHA-256");
    await page.keyboard.press("Escape");
    await expect(dialog(page)).toBeHidden();
    await install.click();
    await dialog(page).getByRole("button", { name: "Abbrechen" }).click();
    expect(await sent(page)).toEqual([]);
    await control(page, "c.delayMs = 1500;");
    await install.click();
    await dialog(page).getByRole("button", { name: "Sammler installieren" }).dblclick();
    await expect(card(page, "Garage").getByText(/Läuft:/)).toBeVisible();
    await expect(card(page, "Garage").getByText(/Bestätigt: Sammler 0\.0\.55 ist installiert/)).toBeVisible();
    expect(await sent(page)).toEqual([
        { command: "collector/install", params: { instance_id: GARAGE, version: "0.0.55" } },
    ]);
    await expect(card(page, "Garage").getByText("aktuell", { exact: true })).toBeVisible();
    expect(nativeDialogs).toBe(0);
    expect(errors).toEqual([]);
});

test("update available: the dialog names both versions", async ({ page }) => {
    await open(page, "&collector=update_available");
    const home = card(page, "Zuhause");
    await expect(home.getByText("Aktualisierung verfügbar")).toBeVisible();
    await home.getByRole("button", { name: /^Auf 0\.0\.55 aktualisieren/ }).click();
    await expect(dialog(page).getByRole("heading", { name: "Sammler aktualisieren?" })).toBeVisible();
    await expect(dialog(page)).toContainText("0.0.40");
    await expect(dialog(page)).toContainText("0.0.55");
    await dialog(page).getByRole("button", { name: "Aktualisieren" }).click();
    await expect(home.getByText(/Bestätigt:/)).toBeVisible();
    expect(await sent(page)).toEqual([
        { command: "collector/install", params: { instance_id: HOME, version: "0.0.55" } },
    ]);
});

test("the overview names an available update, offers it and links to the settings", async ({ page }) => {
    await page.goto("/azd/?mode=ha&collector=update_available");
    const band = page.locator(".banner", { hasText: "Neuer Sammler verfügbar" });
    await expect(band.first()).toContainText("0.0.40 → 0.0.55");
    // User decision 2026-12-24: the update is offered right in the band, asking first.
    await band
        .first()
        .getByRole("button", { name: /^Auf 0\.0\.55 aktualisieren/ })
        .click();
    await expect(dialog(page).getByRole("heading", { name: "Sammler aktualisieren?" })).toBeVisible();
    await dialog(page).getByRole("button", { name: "Abbrechen" }).click();
    expect(await sent(page)).toEqual([]);
    await band.first().getByRole("link", { name: "Sammler in den Einstellungen" }).click();
    await expect(page).toHaveURL(/\/azd\/settings\/collector(\?|$)/);
});

test("the overview says when a newer collector than AZD's runs", async ({ page }) => {
    await page.goto("/azd/?mode=ha&collector=newer_installed");
    const band = page.locator(".banner", { hasText: "Sammler passt nicht zu AZD" });
    await expect(band.first()).toContainText("0.1.0 → 0.0.55");
    await expect(band.first().getByRole("button", { name: /^Auf 0\.0\.55 aktualisieren/ })).toBeVisible();
});

test("a current collector can be installed again", async ({ page }) => {
    await open(page);
    const home = card(page, "Zuhause");
    await expect(home.getByText("aktuell", { exact: true })).toBeVisible();
    await home.getByRole("button", { name: /^0\.0\.55 neu installieren/ }).click();
    await expect(dialog(page)).toContainText("0.0.55");
    await dialog(page).getByRole("button", { name: "Aktualisieren" }).click();
    await expect(home.getByText(/Bestätigt:/)).toBeVisible();
    expect(await sent(page)).toEqual([
        { command: "collector/install", params: { instance_id: HOME, version: "0.0.55" } },
    ]);
});

test("the switch 'update automatically' is sent and follows the stored state", async ({ page }) => {
    await open(page);
    const auto = page.getByRole("checkbox", { name: "Sammler automatisch aktualisieren" });
    await expect(auto).not.toBeChecked();
    await auto.check();
    await expect
        .poll(() =>
            page.evaluate(
                () =>
                    (
                        window as unknown as {
                            azdTest: { server: { activeTests: { sent: Array<{ command: string; params: unknown }> } } };
                        }
                    ).azdTest.server.activeTests.sent,
            ),
        )
        .toEqual([{ command: "operations/settings/update", params: { collector_auto_update: 1 } }]);
    await expect(auto).toBeChecked();
    await auto.uncheck();
    await expect(auto).not.toBeChecked();
});

test("a newer collector is only replaced after an explicit confirmation", async ({ page }) => {
    await open(page, "&collector=newer_installed");
    const home = card(page, "Zuhause");
    await expect(home.getByText("neuere Version installiert")).toBeVisible();
    await home.getByRole("button", { name: /^Ältere Version 0\.0\.55 installieren/ }).click();
    await dialog(page).getByRole("button", { name: "Aktualisieren" }).click();
    await expect(dialog(page).getByRole("alert")).toContainText("ausdrücklich");
    expect(await sent(page)).toEqual([]);
    await dialog(page)
        .getByRole("checkbox", { name: /0\.1\.0 durch die ältere 0\.0\.55/ })
        .check();
    await dialog(page).getByRole("button", { name: "Aktualisieren" }).click();
    await expect(home.getByText(/Bestätigt:/)).toBeVisible();
    expect(await sent(page)).toEqual([
        { command: "collector/install", params: { instance_id: HOME, version: "0.0.55", allow_downgrade: true } },
    ]);
});

test("an unknown installed version is only replaced after an explicit confirmation", async ({ page }) => {
    await open(page, "&collector=unknown_version");
    const home = card(page, "Zuhause");
    await home.getByRole("button", { name: /^0\.0\.55 neu installieren/ }).click();
    await dialog(page).getByRole("button", { name: "Aktualisieren" }).click();
    await expect(dialog(page).getByRole("alert")).toContainText("ausdrücklich");
    expect(await sent(page)).toEqual([]);
    await dialog(page)
        .getByRole("checkbox", { name: /0\.2\.0-dev/ })
        .check();
    await dialog(page).getByRole("button", { name: "Aktualisieren" }).click();
    await expect(home.getByText(/Bestätigt:/)).toBeVisible();
    expect(await sent(page)).toEqual([
        { command: "collector/install", params: { instance_id: HOME, version: "0.0.55", allow_downgrade: true } },
    ]);
});

test("reinstalling over a changed collector says that the changes are lost", async ({ page }) => {
    await open(page, "&collector=modified");
    const home = card(page, "Zuhause");
    await home.getByRole("button", { name: /^0\.0\.55 neu installieren/ }).click();
    await expect(dialog(page)).toContainText("von Hand geändert");
    await dialog(page).getByRole("button", { name: "Abbrechen" }).click();
    expect(await sent(page)).toEqual([]);
});

test("failure shows the text of Zigbee2MQTT, a timeout its own text, both with the manual", async ({ page }) => {
    await open(page);
    const garage = card(page, "Garage");
    await control(
        page,
        "c.next = { phase: 'failed', reason: 'z2m_rejected', error: 'azd_collector.cjs contains invalid code: boom' };",
    );
    await garage.getByRole("button", { name: /^Sammler installieren/ }).click();
    await dialog(page).getByRole("button", { name: "Sammler installieren" }).click();
    const failed = garage.getByText(
        /Fehlgeschlagen: Zigbee2MQTT meldet „azd_collector\.cjs contains invalid code: boom“/,
    );
    await expect(failed).toBeVisible();
    await expect(garage.getByRole("link", { name: "Installation von Hand" })).toBeVisible();
    await control(page, "c.next = { phase: 'timeout', reason: 'z2m_no_answer', error: null };");
    await garage.getByRole("button", { name: /^Sammler installieren/ }).click();
    await dialog(page).getByRole("button", { name: "Sammler installieren" }).click();
    await expect(garage.getByText(/Zeitüberschreitung: Zigbee2MQTT hat nicht geantwortet/)).toBeVisible();
    await expect(failed).toBeHidden();
});

test("blocked by Zigbee2MQTT: reason and manual, no button", async ({ page }) => {
    await open(page);
    await control(page, `c.set(v, "not_installed", "external_js_disabled");`, GARAGE);
    await page.getByRole("button", { name: "Aktualisieren" }).click();
    const garage = card(page, "Garage");
    await expect(garage.getByText(/advanced\.enable_external_js: false/)).toBeVisible();
    await expect(garage.getByRole("link", { name: "Installation von Hand" })).toBeVisible();
    await expect(page.getByRole("button", { name: /^Sammler installieren/ })).toHaveCount(0);
});

test("removing asks first and is sent once", async ({ page }) => {
    await open(page);
    const home = card(page, "Zuhause");
    await home.getByRole("button", { name: /^Sammler entfernen/ }).click();
    await expect(dialog(page).getByRole("heading", { name: "Sammler entfernen?" })).toBeVisible();
    await expect(dialog(page)).toContainText("Geräte verwalten geht weiter");
    await dialog(page).getByRole("button", { name: "Sammler entfernen" }).click();
    await expect(home.getByText("Bestätigt: Sammler aus Zigbee2MQTT entfernt.")).toBeVisible();
    expect(await sent(page)).toEqual([{ command: "collector/remove", params: { instance_id: HOME } }]);
    await expect(home.getByText("nicht installiert").first()).toBeVisible();
});

test("readers and replay see the state but no actions", async ({ page }) => {
    await open(page, "&write=0&collector=update_available");
    await expect(card(page, "Zuhause").getByText("Aktualisierung verfügbar")).toBeVisible();
    await expect(page.getByRole("button", { name: /Sammler|aktualisieren/ })).toHaveCount(0);
    await open(page, "&replay=1");
    await expect(page.getByRole("button", { name: /^Sammler/ })).toHaveCount(0);
});

test("dialog: no serious accessibility findings, focus inside; English texts", async ({ page }) => {
    await open(page, "&collector=update_available");
    await card(page, "Zuhause")
        .getByRole("button", { name: /^Auf 0\.0\.55 aktualisieren/ })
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
    await page.goto("/azd/settings/collector?mode=ha&lang=en&collector=update_available");
    await expect(page.getByText("Update available").first()).toBeVisible();
    await expect(page.getByRole("button", { name: /^Update to 0\.0\.55/ })).toBeVisible();
});

/** HA themes are CSS variables on the document (set through the CSSOM: the page's CSP has no inline styles). */
const HA_THEMES: Record<string, Record<string, string>> = {
    light: {},
    dark: {
        "--primary-background-color": "#111111",
        "--secondary-background-color": "#202020",
        "--card-background-color": "#1c1c1c",
        "--primary-text-color": "#e1e1e1",
        "--secondary-text-color": "#9e9e9e",
        "--divider-color": "#3a3a3a",
        "--primary-color": "#03a9f4",
        "--text-primary-color": "#ffffff",
    },
    custom: {
        "--primary-background-color": "#fdf6e3",
        "--secondary-background-color": "#eee8d5",
        "--card-background-color": "#fffdf5",
        "--primary-text-color": "#073642",
        "--secondary-text-color": "#4f5b5f",
        "--divider-color": "#c9c1a8",
        "--primary-color": "#6a1b9a",
        "--text-primary-color": "#ffffff",
    },
};
/**
 * axe runs under the contrast-checked themes (hatheme=system, light and dark) and the custom HA theme. HA's
 * own default and dark themes put white text on #03a9f4 for every primary button of HA
 * itself; axe flags that for all views alike, so it is not a finding of this view.
 */
const AXE = new Set(["system light", "system dark", "ha custom"]);
const VARIANTS = [
    ["system", "light"],
    ["system", "dark"],
    ["ha", "light"],
    ["ha", "dark"],
    ["ha", "custom"],
] as const;

for (const width of [360, 390, 768, 1440]) {
    test(`collector card at ${width} px, system light/dark, HA light/dark/custom`, async ({ page, browserName }) => {
        await page.setViewportSize({ width, height: 900 });
        for (const [mode, theme] of VARIANTS) {
            await page.emulateMedia({ colorScheme: theme === "dark" ? "dark" : "light", reducedMotion: "reduce" });
            const base =
                mode === "ha"
                    ? "/azd/settings/collector?mode=ha&hatheme=default"
                    : "/azd/settings/collector?mode=ha&hatheme=system";
            await page.goto(`${base}&collector=newer_installed`);
            if (mode === "ha")
                await page.evaluate((vars) => {
                    for (const [name, value] of Object.entries(vars))
                        document.documentElement.style.setProperty(name, value);
                }, HA_THEMES[theme] ?? {});
            await expect(page.getByRole("heading", { name: "Sammler in Zigbee2MQTT" }).first()).toBeVisible();
            const overflow = await page.evaluate(
                () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
            );
            expect(overflow, `${mode} ${theme}`).toBeLessThanOrEqual(0);
            const button = page.getByRole("button", { name: /^Ältere Version 0\.0\.55 installieren/ });
            await button.scrollIntoViewIfNeeded();
            await expect(button).toBeInViewport();
            if ((width === 1440 || width === 360) && AXE.has(`${mode} ${theme}`)) {
                const result = await new AxeBuilder({ page }).analyze();
                // Only this view: other cards on the page have their own tests.
                const mine = (n: { target: unknown[] }) => JSON.stringify(n.target).includes("azd-collector-install");
                const serious = result.violations
                    .filter((v) => v.impact === "serious" || v.impact === "critical")
                    .filter((v) => v.nodes.some(mine));
                expect(
                    serious.map(
                        (v) =>
                            `${v.id}: ${v.nodes
                                .filter(mine)
                                .map((n) => n.target.join(" "))
                                .join(", ")}`,
                    ),
                    `${mode} ${theme}`,
                ).toEqual([]);
            }
            if (browserName === "chromium" && (width === 360 || width === 1440)) {
                await page.getByRole("heading", { name: "Sammler in Zigbee2MQTT" }).first().scrollIntoViewIfNeeded();
                await page.screenshot({ path: `${SHOTS}/sammler-${mode}-${width}-${theme}.png` });
            }
        }
    });
}

for (const width of [360, 390, 768]) {
    test(`update notice on the overview at ${width} px`, async ({ page }) => {
        await page.setViewportSize({ width, height: 800 });
        await page.goto("/azd/?mode=ha&collector=update_available");
        const band = page.locator(".banner", { hasText: "Neuer Sammler verfügbar" }).first();
        await expect(band).toBeVisible();
        const overflow = await page.evaluate(
            () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        expect(overflow).toBeLessThanOrEqual(0);
        const button = band.getByRole("button", { name: /^Auf 0\.0\.55 aktualisieren/ });
        await expect(button).toBeInViewport({ ratio: 1 });
        // The button must not cover the text (it did at 360 px before the action wrapped).
        const text = await band.locator(".grow").boundingBox();
        const box = await button.boundingBox();
        expect(text && box).toBeTruthy();
        if (text && box) {
            const apart =
                box.x >= text.x + text.width ||
                box.x + box.width <= text.x ||
                box.y >= text.y + text.height ||
                box.y + box.height <= text.y;
            expect(apart).toBe(true);
            expect(text.width).toBeGreaterThan(200);
        }
        await band.screenshot({ path: `${SHOTS}/sammler-hinweis-${width}.png` });
    });
}
