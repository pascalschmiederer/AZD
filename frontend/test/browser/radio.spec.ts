// Browser tests of the page "Funkanalyse", the confirmation before
// Zigbee2MQTT is stopped, the stage of a running scan from the backend,
// the management access for admins, the overview card that appears only with a
// scan, keyboard, accessibility and layout. The fake server answers
// energy_scan/* like the core (radio-fake.ts). No fixed waits.

import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

const SHOTS = "../tmp/t012";

interface Sent {
    command: string;
    params: Record<string, unknown>;
}
interface RadioApi {
    server: { sent: Sent[]; energy: { hold: boolean; finish(name?: string | null): void } };
}

const api = (page: Page, fn: (a: RadioApi) => void) => page.evaluate(`(${fn.toString()})(window.azdTest)`);
const sent = (page: Page): Promise<Sent[]> =>
    page.evaluate(() => (window as unknown as { azdTest: RadioApi }).azdTest.server.sent);

function errorsOf(page: Page): string[] {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
        if (message.type() === "error") errors.push(message.text());
    });
    return errors;
}

const view = (page: Page) => page.locator("azd-radio");
const dialog = (page: Page) => page.getByRole("dialog");
const headline = (page: Page) => page.getByRole("heading", { level: 1 });

test("start asks first, shows the stage of the backend and then the scan; the overview card follows", async ({
    page,
}) => {
    const errors = errorsOf(page);
    // Without a scan the overview has no radio card.
    await page.goto("/azd/?mode=ha");
    await expect(headline(page)).toHaveText("Übersicht");
    await expect(page.locator("azd-radio-card").first()).toBeHidden();
    await page.locator("aside").getByRole("link", { name: "Funkanalyse" }).click();
    await expect(headline(page)).toHaveText("Funkanalyse");
    await expect(page).toHaveURL(/\/azd\/radio(\?|$)/);
    const v = view(page);
    await expect(v.getByText("Noch keine Messung gespeichert.").first()).toBeVisible();
    await expect(v.getByText(/Für den Scan wird Zigbee2MQTT gestoppt/)).toBeVisible();
    const start = v.getByRole("button", { name: /Energy Scan starten/ });
    await expect(start).toContainText("unterbrechend");
    // cancel and Esc stop nothing.
    await start.click();
    await expect(dialog(page).getByRole("heading", { name: "Energy Scan starten?" })).toBeVisible();
    await expect(dialog(page)).toContainText("Automationen reagieren nicht");
    await expect(dialog(page)).toContainText("auch bei Fehler, Zeitüberschreitung oder Abbruch");
    await expect(dialog(page)).toContainText("Funk frei");
    await dialog(page).getByRole("button", { name: "Abbrechen" }).click();
    await start.click();
    await page.keyboard.press("Escape");
    await expect(dialog(page)).toBeHidden();
    expect(await sent(page)).toEqual([]);
    await api(page, (a) => {
        a.server.energy.hold = true;
    });
    await start.click();
    await dialog(page).getByRole("textbox", { name: "Name der Messung" }).fill("Mittag");
    await dialog(page).getByRole("button", { name: "Zigbee2MQTT stoppen und messen" }).click();
    await expect
        .poll(() => sent(page))
        .toEqual([
            {
                command: "energy_scan/start",
                params: { instance_id: "11111111-1111-4111-8111-111111111111", confirm: true, name: "Mittag" },
            },
        ]);
    // the stage comes from the backend and survives a reload.
    await expect(v.getByText(/Energy Scan läuft: Kanäle messen \(1 von 3\)/)).toBeVisible();
    await expect(start).toBeDisabled();
    await api(page, (a) => a.server.energy.finish("Mittag"));
    await expect(v.getByText(/„Mittag“/).first()).toBeVisible();
    await expect(v.getByText(/Messung: „Mittag“ · .* · Energie je Kanal, relativ 0–100 %/).first()).toBeVisible();
    await expect(v.getByText(/1 von 3 Messungen/).first()).toBeVisible();
    await expect(v.getByText("Ein Kanalwechsel erfolgt nie automatisch.", { exact: false }).first()).toBeVisible();
    await expect(v.getByText(/Letzte Messung: 27,1 s ohne Zigbee2MQTT/)).toBeVisible();
    // The task leads back here.
    await page
        .locator("aside")
        .getByRole("link", { name: /Übersicht/ })
        .click();
    const card = page.locator("azd-radio-card").first();
    await expect(card.getByRole("heading", { name: "Funkkanäle" })).toBeVisible();
    await expect(card).toContainText("Momentaufnahme");
    await card.getByRole("link", { name: "Funkanalyse öffnen" }).click();
    await expect(headline(page)).toHaveText("Funkanalyse");
    expect(errors).toEqual([]);
});

test("a running scan links to its task in the task list", async ({ page }) => {
    await page.goto("/azd/radio?mode=ha&radio=demo");
    await api(page, (a) => {
        a.server.energy.hold = true;
    });
    await view(page)
        .getByRole("button", { name: /Energy Scan starten/ })
        .click();
    await dialog(page).getByRole("button", { name: "Zigbee2MQTT stoppen und messen" }).click();
    await expect(view(page).getByText(/Kanäle messen/)).toBeVisible();
    await expect(view(page).getByRole("link", { name: "In den Aufgaben ansehen" })).toBeVisible();
    await view(page).getByRole("link", { name: "In den Aufgaben ansehen" }).click();
    await expect(headline(page)).toHaveText("Aufgaben");
    await expect(page.locator("azd-tasks").getByText("Energy Scan").first()).toBeVisible();
});

test("operating channel, Wi-Fi position, missing channel, meaning; compare, rename and delete", async ({ page }) => {
    const errors = errorsOf(page);
    await page.goto("/azd/radio?mode=ha&radio=demo");
    const v = view(page);
    await expect(v.getByText(/„Nacht, vor Kartenscan“/).first()).toBeVisible();
    const chart = v.locator("azd-energy-chart").first();
    await expect(chart).toContainText("in Betrieb");
    await expect(chart).toContainText("Betriebskanal 11 (enthält eigenen Zigbee-Verkehr)");
    await expect(chart).toContainText("WLAN-Kanal überlappt (Frequenzlage, nicht gemessen)");
    for (const term of ["Messgröße", "Grenzen", "Betriebskanal", "Nachher"])
        await expect(v.getByRole("term").filter({ hasText: term })).toBeVisible();
    // Keyboard: show "Abend" (channel 14 not measured) with Enter.
    await v.getByRole("button", { name: "Abend", exact: true }).focus();
    await page.keyboard.press("Enter");
    await expect(v.getByText(/„Abend“/).first()).toBeVisible();
    await chart.getByText("Werte als Tabelle").click();
    await expect(chart.getByRole("row", { name: /14 nicht gemessen/ })).toBeVisible();
    // Compare two scans; the table carries its unit.
    await v.getByRole("checkbox", { name: "Nachmittag zum Vergleich auswählen" }).check();
    await v.getByRole("checkbox", { name: "Nacht, vor Kartenscan zum Vergleich auswählen" }).focus();
    await page.keyboard.press("Space");
    await expect(v.getByRole("heading", { name: "Größte Unterschiede" })).toBeVisible();
    await expect(v.getByRole("checkbox", { name: "Vormittag zum Vergleich auswählen" })).toBeDisabled();
    await expect(v.getByRole("columnheader", { name: "Differenz (Prozentpunkte)" })).toBeVisible();
    await expect(v.getByRole("row", { name: /Kanal 20/ })).toContainText("+25");
    // Rename.
    await v.getByRole("button", { name: "Abend umbenennen" }).click();
    await dialog(page).getByRole("textbox", { name: "Name der Messung" }).fill("Spätabend");
    await dialog(page).getByRole("button", { name: "Speichern" }).click();
    await expect(v.getByRole("button", { name: "Spätabend", exact: true })).toBeVisible();
    // Deleting the shown scan asks and then shows the newest.
    await v.getByRole("button", { name: "Spätabend löschen" }).click();
    await expect(dialog(page).getByRole("heading", { name: "Messung löschen?" })).toBeVisible();
    await dialog(page).getByRole("button", { name: "Löschen" }).click();
    await expect(v.getByRole("button", { name: "Spätabend", exact: true })).toHaveCount(0);
    await expect(v.getByText(/„Nacht, vor Kartenscan“/).first()).toBeVisible();
    await expect
        .poll(async () => (await sent(page)).map((s) => s.command))
        .toEqual(["energy_scan/rename", "energy_scan/delete"]);
    expect(errors).toEqual([]);
});

test("without management access: not available with reason; an admin sets it up", async ({ page }) => {
    await page.goto("/azd/radio?mode=ha&radio=unset");
    const v = view(page);
    await expect(v.getByText(/Energy Scan nicht verfügbar: Keine Management-Schnittstelle eingerichtet/)).toBeVisible();
    await expect(v.getByRole("button", { name: /Energy Scan starten/ })).toBeDisabled();
    await v.getByRole("button", { name: "Einrichten" }).click();
    await dialog(page).locator('select[name="way"]').selectOption("ha_supervisor");
    await dialog(page).getByRole("textbox", { name: "Zigbee2MQTT-Add-on" }).fill("zigbee2mqtt");
    await dialog(page).getByRole("button", { name: "Speichern" }).click();
    await expect(v.getByRole("button", { name: /Energy Scan starten/ })).toBeEnabled();
    const [update] = (await sent(page)).filter((s) => s.command === "energy_scan/settings/update");
    expect(update?.params).toMatchObject({
        instances: {
            "11111111-1111-4111-8111-111111111111": {
                service: { kind: "ha_supervisor", addon: "zigbee2mqtt" },
                coordinator: null,
            },
        },
    });
    expect(update?.params).not.toHaveProperty("allow_api_disruptive");
});

test("Zigbee2MQTT not back: alert with manual steps; readers and replay cannot start", async ({ page }) => {
    await page.goto("/azd/radio?mode=ha&radio=attention");
    await expect(view(page).getByRole("alert")).toContainText("läuft nach dem Energy Scan nicht wieder");
    await expect(view(page).getByRole("alert")).toContainText("von Hand starten");
    await page.goto("/azd/radio?mode=ha&radio=demo&write=0");
    await expect(
        view(page)
            .getByText(/„Nacht, vor Kartenscan“/)
            .first(),
    ).toBeVisible();
    await expect(
        view(page).getByRole("button", { name: /Energy Scan starten|Einrichten|umbenennen|löschen/ }),
    ).toHaveCount(0);
    await page.goto("/azd/radio?mode=ha&radio=demo&replay=1");
    await expect(
        view(page)
            .getByText(/„Nacht, vor Kartenscan“/)
            .first(),
    ).toBeVisible();
    await expect(view(page).getByRole("button", { name: /Energy Scan starten/ })).toHaveCount(0);
});

test("HA panel shows the radio analysis", async ({ page }) => {
    await page.goto("/azd/radio?mode=ha&radio=demo");
    await expect(headline(page)).toHaveText("Funkanalyse");
    await expect(view(page).locator("azd-energy-chart").first()).toContainText("in Betrieb");
});

for (const scheme of ["light", "dark"] as const) {
    test(`radio: no serious accessibility findings (${scheme})`, async ({ page }) => {
        await page.emulateMedia({ colorScheme: scheme });
        await page.goto("/azd/radio?mode=ha&hatheme=system&radio=demo");
        await expect(view(page).locator("azd-energy-chart").first()).toBeVisible();
        await view(page).getByRole("checkbox").nth(0).check();
        await view(page).getByRole("checkbox").nth(1).check();
        await expect(view(page).getByRole("heading", { name: "Größte Unterschiede" })).toBeVisible();
        const result = await new AxeBuilder({ page }).analyze();
        const serious = result.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
        expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
    });
}

/** Custom HA theme (CSS variables on the document, as in collector.spec.ts). */
const CUSTOM: Record<string, string> = {
    "--primary-background-color": "#fdf6e3",
    "--secondary-background-color": "#eee8d5",
    "--card-background-color": "#fffdf5",
    "--primary-text-color": "#073642",
    "--secondary-text-color": "#4f5b5f",
    "--divider-color": "#c9c1a8",
    "--primary-color": "#6a1b9a",
    "--text-primary-color": "#ffffff",
};

test("radio under a custom HA theme: no serious accessibility findings", async ({ page }) => {
    await page.goto("/azd/radio?mode=ha&hatheme=default&radio=demo");
    await page.evaluate((vars) => {
        for (const [name, value] of Object.entries(vars)) document.documentElement.style.setProperty(name, value);
    }, CUSTOM);
    await expect(view(page).locator("azd-energy-chart").first()).toBeVisible();
    const result = await new AxeBuilder({ page }).analyze();
    // Only this view: HA's own colours of other parts are not a finding of it.
    const mine = (n: { target: unknown[] }) => JSON.stringify(n.target).includes("azd-radio");
    const serious = result.violations
        .filter((v) => v.impact === "serious" || v.impact === "critical")
        .filter((v) => v.nodes.some(mine));
    expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
});

for (const width of [360, 390, 768, 1440]) {
    test(`radio layout at ${width} px: nothing overflows`, async ({ page, browserName }) => {
        await page.setViewportSize({ width, height: 900 });
        for (const [base, scheme, label] of [
            ["/azd", "light", "hell"],
            ["/azd", "dark", "dunkel"],
            ["/azd", "light", "custom"],
        ] as const) {
            await page.emulateMedia({ colorScheme: scheme });
            for (const [path, name] of [
                ["/radio", "funk"],
                ["/", "uebersicht-funk"],
            ]) {
                const mode = label === "custom" ? "ha&hatheme=default" : "ha&hatheme=system";
                await page.goto(`${base}${path}?mode=${mode}&radio=demo`);
                if (label === "custom")
                    await page.evaluate((vars) => {
                        for (const [key, value] of Object.entries(vars))
                            document.documentElement.style.setProperty(key, value);
                    }, CUSTOM);
                await expect(page.locator("azd-energy-chart").first()).toBeVisible();
                if (path === "/radio") {
                    await view(page).getByRole("checkbox").nth(0).check();
                    await view(page).getByRole("checkbox").nth(1).check();
                    await expect(view(page).getByRole("heading", { name: "Größte Unterschiede" })).toBeVisible();
                }
                const overflow = await page.evaluate(() => {
                    // The shell may scroll its own content area or the page.
                    const root = document.querySelector("azd-panel")?.shadowRoot?.querySelector("azd-app")?.shadowRoot;
                    const content = root?.querySelector(".content") as HTMLElement | null;
                    return Math.max(
                        document.documentElement.scrollWidth - document.documentElement.clientWidth,
                        content ? content.scrollWidth - content.clientWidth : 0,
                    );
                });
                expect(overflow, `${name} ${label}`).toBeLessThanOrEqual(0);
                if (browserName === "chromium")
                    await page.screenshot({ path: `${SHOTS}/${name}-${width}-${label}.png`, fullPage: true });
            }
        }
    });
}

test("the name field suggests the time; the unchanged suggestion is no own name (real test 2026-12-23)", async ({
    page,
}) => {
    await page.goto("/azd/radio?mode=ha");
    const v = view(page);
    await api(page, (a) => {
        a.server.energy.hold = true;
    });
    await v.getByRole("button", { name: /Energy Scan starten/ }).click();
    const field = dialog(page).getByRole("textbox", { name: "Name der Messung" });
    await expect(field).toHaveValue(/^\d{4}_\d{2}_\d{2}_\d{2}_\d{2}_\d{2}$/);
    const suggested = await field.inputValue();
    await dialog(page).getByRole("button", { name: "Zigbee2MQTT stoppen und messen" }).click();
    await expect
        .poll(() => sent(page))
        .toEqual([
            {
                command: "energy_scan/start",
                params: { instance_id: "11111111-1111-4111-8111-111111111111", confirm: true },
            },
        ]);
    // Without an own name the list shows the time in the same form.
    await api(page, (a) => a.server.energy.finish(null));
    await expect(v.getByText(/^\d{4}_\d{2}_\d{2}_\d{2}_\d{2}_\d{2}$/).first()).toBeVisible();
    expect(suggested).toMatch(/^\d{4}_/);
});
