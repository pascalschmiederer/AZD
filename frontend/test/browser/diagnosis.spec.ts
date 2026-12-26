// Browser tests of the diagnosis view, stops with own paths,
// diagnosis of a device as side panel or bottom sheet, status band,
// profile editor and the flows of Z. 477. Ratings come from the
// fake diagnostics/evaluate (diagnosis-fake.ts); the views only show them.

import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

const SHOTS = "../tmp/t007d2/screenshots";
const HOME = "11111111-1111-4111-8111-111111111111";
const ieee = (i: number) => `0x00158d${i.toString(16).padStart(10, "0")}`;
const PANEL = (i: number) => `/azd/diagnosis/devices/${HOME}/${ieee(i)}`;

interface TestApi {
    server: {
        sent: Array<{ command: string; params: Record<string, unknown> }>;
        diagnosis: { asked: Array<{ command: string; params: Record<string, unknown> }> };
    };
    push(event: unknown): void;
}

const sent = (page: Page) => page.evaluate(() => (window as unknown as { azdTest: TestApi }).azdTest.server.sent);
const asked = (page: Page) =>
    page.evaluate(() => (window as unknown as { azdTest: TestApi }).azdTest.server.diagnosis.asked);
const row = (page: Page, i: number) => page.locator(`a.row[data-key="${HOME}/${ieee(i)}"]`);
const sheet = (page: Page) => page.locator("azd-diagnosis-sheet dialog");

async function ready(page: Page): Promise<void> {
    await expect(page.locator("azd-diagnosis h2").first()).not.toHaveText("Wird geladen");
    await expect(page.locator("a.row").first()).toBeVisible();
}

async function axe(page: Page): Promise<void> {
    const result = await new AxeBuilder({ page }).analyze();
    const serious = result.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
}

test("verdict, stop and the list sorted by rating; fine devices folded (A7.28)", async ({ page }) => {
    await page.goto("/azd/diagnosis?mode=ha");
    await ready(page);
    await expect(page.locator("azd-diagnosis h2").first()).toHaveText("Handlungsbedarf");
    await expect(page.getByText("2 kritisch · 1 Warnung · 7 beobachten · 12 unauffällig")).toBeVisible();
    // The stop "Geräte" has its own path and is the current one.
    const stop = page.locator('nav.stops a[aria-current="page"]');
    await expect(stop).toHaveAttribute("href", "/azd/diagnosis/devices");
    // Needs attention first, with the cause in short and the value that carries it.
    const groups = page.locator("section.group h3");
    await expect(groups.nth(0)).toContainText("Handlungsbedarf (3)");
    await expect(groups.nth(1)).toContainText("Beobachten (7)");
    await expect(page.locator("a.row").first()).toContainText("Antwortet nicht · 9 von 12 ohne Antwort");
    await expect(row(page, 0)).toContainText("Kritisch");
    // Fine devices are folded but counted.
    await expect(page.getByRole("button", { name: "12 unauffällige Geräte anzeigen" })).toBeVisible();
    await expect(row(page, 20)).toHaveCount(0);
});

test("'Mehr anzeigen' keeps the focus; search finds folded devices and survives a live update", async ({ page }) => {
    await page.goto("/azd/diagnosis/devices?mode=ha");
    await ready(page);
    const more = page.getByRole("button", { name: "2 weitere anzeigen" });
    await more.focus();
    await page.keyboard.press("Enter");
    // The focus moves to the first row that appeared, never to the page.
    await expect(page.locator('section[aria-labelledby="g-watch"] a.row').nth(5)).toBeFocused();
    await expect(page.locator('section[aria-labelledby="g-watch"] a.row')).toHaveCount(7);
    // Search: a fine (folded) device is found.
    const search = page.getByRole("searchbox", { name: "Gerät suchen" });
    await search.fill("Wohnzimmer Lampe 3");
    await expect(row(page, 20)).toBeVisible();
    await expect(page.getByText("1 von 24 Geräten")).toBeVisible();
    // A pushed rating does not clear the search field.
    await page.evaluate(() =>
        (window as unknown as { azdTest: TestApi }).azdTest.push({
            api_version: 1,
            type: "diagnosis_updated",
            data: { instance_id: "11111111-1111-4111-8111-111111111111" },
        }),
    );
    await expect
        .poll(async () => (await asked(page)).filter((a) => a.command === "diagnostics/evaluate").length)
        .toBeGreaterThan(1);
    await expect(search).toHaveValue("Wohnzimmer Lampe 3");
    await expect(search).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(search).toHaveValue("");
});

test("changing the period shows the loading state and asks the core for that period (A7.28)", async ({ page }) => {
    await page.goto("/azd/diagnosis?mode=ha&diag=slow");
    await ready(page);
    // The head holds only the period; the profiles are a settings tab (real test 2026-12-23).
    await expect(page.locator("azd-diagnosis").getByRole("link", { name: "Profile" })).toHaveCount(0);
    await page.getByRole("group", { name: "Zeitraum" }).getByRole("button", { name: "7 d" }).click();
    await expect(page.locator("azd-diagnosis").getByText("Wird geladen").first()).toBeVisible();
    await ready(page);
    await expect(page.getByText("Zeitraum: letzte 7 Tage").first()).toBeVisible();
    const periods = (await asked(page)).filter((a) => a.command === "diagnostics/evaluate").map((a) => a.params.period);
    expect(periods).toContain("7d");
});

test("without measurements the head says 'noch keine Werte' (F-555)", async ({ page }) => {
    await page.goto("/azd/diagnosis?mode=ha&diag=empty");
    await expect(page.locator("azd-diagnosis h2").first()).toHaveText("Noch keine Werte");
    await expect(page.getByText("Noch hat kein Gerät genug Messwerte")).toBeVisible();
});

test("deep link opens the panel; Esc closes it and the focus returns to the row (A7.29, A7.30)", async ({ page }) => {
    await page.goto(`${PANEL(0)}?mode=ha`);
    await expect(sheet(page)).toBeVisible();
    await expect(sheet(page).locator("[data-cause]")).toHaveText(
        "Antwortet nicht: 9 von 12 Anfragen blieben ohne Antwort (75 %). Grenze 50 % ab 4 Anfragen. Meist: keine Route. Seit 1,6 Stunden. Zeitraum: letzte 24 h",
    );
    await axe(page);
    await page.keyboard.press("Escape");
    await expect(sheet(page)).toHaveCount(0);
    await expect(page).toHaveURL(/\/azd\/diagnosis\/devices$/);
    // Opened from the list: back to the row; the history does not grow.
    await row(page, 2).click();
    await expect(sheet(page)).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`${ieee(2)}$`));
    await page.getByRole("button", { name: "Schließen" }).click();
    await expect(sheet(page)).toHaveCount(0);
    await expect(row(page, 2)).toBeFocused();
    // Browser back closes the panel as well.
    await row(page, 2).click();
    await expect(sheet(page)).toBeVisible();
    await page.goBack();
    await expect(sheet(page)).toHaveCount(0);
    await expect(page).toHaveURL(/\/azd\/diagnosis\/devices$/);
});

test("a click beside the panel closes it without opening the row under it; drags and text selection keep it", async ({
    page,
}) => {
    await page.goto("/azd/diagnosis/devices?mode=ha");
    await ready(page);
    await row(page, 2).click();
    await expect(sheet(page)).toBeVisible();
    const panel = await sheet(page).boundingBox();
    // Selecting text inside the panel and letting go beside it keeps it open.
    const cause = await sheet(page).locator("[data-cause]").boundingBox();
    expect(panel && cause).toBeTruthy();
    if (!panel || !cause) return;
    await page.mouse.move(cause.x + cause.width - 4, cause.y + 4);
    await page.mouse.down();
    await page.mouse.move(panel.x - 200, cause.y + 4, { steps: 8 });
    await page.mouse.up();
    await expect(sheet(page)).toBeVisible();
    // A drag that starts beside it keeps it open as well.
    await page.mouse.move(80, 300);
    await page.mouse.down();
    await page.mouse.move(180, 360, { steps: 5 });
    await page.mouse.up();
    await expect(sheet(page)).toBeVisible();
    // A click beside it, right on another row: the panel closes, that row stays closed.
    const target = page.locator(`a.row:not([data-key="${HOME}/${ieee(2)}"])`).first();
    const box = await target.boundingBox();
    expect(box).toBeTruthy();
    if (!box) return;
    expect(box.x + 20).toBeLessThan(panel.x);
    await page.mouse.click(box.x + 20, box.y + box.height / 2);
    await expect(sheet(page)).toHaveCount(0);
    await expect(page).toHaveURL(/\/azd\/diagnosis\/devices(\?|$)/);
    await expect(row(page, 2)).toBeFocused();
    // A second click opens the other device.
    await page.mouse.click(box.x + 20, box.y + box.height / 2);
    await expect(sheet(page)).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`${await target.getAttribute("data-key")}$`));
});

test("phones: a tap above the bottom sheet closes it", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await page.goto("/azd/diagnosis/devices?mode=ha");
    await ready(page);
    await row(page, 1).click();
    await expect(sheet(page)).toBeVisible();
    const box = await sheet(page).boundingBox();
    expect((box?.y ?? 0) > 60).toBe(true);
    await page.mouse.click(195, 40);
    await expect(sheet(page)).toHaveCount(0);
    await expect(page).toHaveURL(/\/azd\/diagnosis\/devices(\?|$)/);
    await expect(row(page, 1)).toBeFocused();
});

test("narrow screens show a bottom sheet", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await page.goto(`${PANEL(1)}?mode=ha`);
    await expect(sheet(page)).toBeVisible();
    const box = await sheet(page).boundingBox();
    expect(box).not.toBeNull();
    expect(Math.round((box?.y ?? 0) + (box?.height ?? 0))).toBe(800);
    expect(Math.round(box?.width ?? 0)).toBe(390);
    await expect(sheet(page)).toContainText("Laut Zigbee2MQTT offline");
});

test("change the profile in the panel and see the new rating at once (A7.33, A7.35)", async ({ page }) => {
    await page.goto(`${PANEL(3)}?mode=ha`);
    await expect(sheet(page).locator("[data-category]").first()).toHaveText("Beobachten");
    await expect(sheet(page).locator("[data-cause]")).toContainText("Median 300 ms");
    await sheet(page).getByText("Grenzwerte und Profil").click();
    // Assignment and its reason are visible.
    await expect(sheet(page).locator("[data-assign]")).toContainText(
        "Fallback: Router, weil es ein Router ohne eindeutige Kategorie ist",
    );
    // An empty field shows what it inherits and from where.
    await sheet(page).locator('details[data-group="response_time"] > summary').click();
    await expect(sheet(page).locator('[data-field="response_ms"] [data-hint]')).toHaveText(
        "Leer: übernimmt 400 ms (Standard).",
    );
    await sheet(page)
        .getByRole("combobox", { name: /^Profil/ })
        .selectOption("thermostat");
    // The inherited value follows the chosen profile before saving.
    await expect(sheet(page).locator('[data-field="response_ms"] [data-hint]')).toHaveText(
        "Leer: übernimmt 1.500 ms (Standardprofil).",
    );
    await sheet(page).getByRole("button", { name: "Speichern" }).click();
    await expect(sheet(page).getByText("Gespeichert, gilt ab sofort.")).toBeVisible();
    await expect(sheet(page).locator("[data-category]").first()).toHaveText("Unauffällig");
    // Only own values were sent; nothing inherited is frozen.
    const save = (await sent(page)).find((s) => s.command === "diagnostics/device/save");
    expect(save?.params).toEqual({ instance_id: HOME, ieee: ieee(3), profile: "thermostat", settings: {} });
    // The open group stayed open while editing and saving.
    await expect(sheet(page).locator('details[data-group="response_time"]')).toHaveAttribute("open", "");
    // Closing the area and opening it again: the groups start closed.
    await sheet(page).getByText("Grenzwerte und Profil").click();
    await sheet(page).getByText("Grenzwerte und Profil").click();
    await expect(sheet(page).locator('details[data-group="response_time"]')).not.toHaveAttribute("open", "");
});

test("exclusions: editing switches inheritance off, switching it on keeps the own list (F-573, K-074, K-075)", async ({
    page,
}) => {
    await page.goto(`${PANEL(4)}?mode=ha`);
    await sheet(page).getByText("Grenzwerte und Profil").click();
    await sheet(page).locator('details[data-group="exclusions"] > summary').click();
    const inherit = sheet(page).locator("input[data-inherit]");
    await expect(inherit).toBeChecked();
    await sheet(page).locator('input[data-warning="weak_signal"]').check();
    await expect(inherit).not.toBeChecked();
    await inherit.check();
    await expect(sheet(page).locator('input[data-warning="weak_signal"]')).not.toBeChecked();
    await expect(sheet(page).locator("[data-exclusion-source]")).toHaveText("Übernommen: keine (Standard).");
    await inherit.uncheck();
    await expect(sheet(page).locator('input[data-warning="weak_signal"]')).toBeChecked();
    await sheet(page).getByRole("button", { name: "Speichern" }).click();
    // The warning is excluded: the device is no longer "Beobachten", its value stays.
    await expect(sheet(page).locator("[data-category]").first()).toHaveText("Unauffällig");
    await expect(sheet(page).getByText("Ausgeblendet (Messwerte bleiben sichtbar): Schwaches Signal")).toBeVisible();
    const saves = (await sent(page)).filter((s) => s.command === "diagnostics/device/save");
    expect(saves.at(-1)?.params.settings).toEqual({ excluded_warnings: ["weak_signal"] });
    // An empty own list is sent as an own list, not as inheritance.
    await sheet(page).locator('input[data-warning="weak_signal"]').uncheck();
    await sheet(page).getByRole("button", { name: "Speichern" }).click();
    await expect
        .poll(async () => (await sent(page)).filter((s) => s.command === "diagnostics/device/save").length)
        .toBe(2);
    expect((await sent(page)).filter((s) => s.command === "diagnostics/device/save").at(-1)?.params.settings).toEqual({
        excluded_warnings: [],
    });
});

test("a contradictory value is rejected with the field and nothing changes (A7.10)", async ({ page }) => {
    await page.goto(`${PANEL(3)}?mode=ha`);
    await sheet(page).getByText("Grenzwerte und Profil").click();
    await sheet(page).locator('details[data-group="response_time"] > summary').click();
    await sheet(page).getByLabel("Beobachten ab Median").fill("900");
    await sheet(page).getByRole("button", { name: "Speichern" }).click();
    await expect(sheet(page).getByRole("status")).toContainText("watch_ms is above response_ms");
    await expect(sheet(page).getByLabel("Beobachten ab Median")).toHaveValue("900");
    await expect(sheet(page).locator("[data-category]").first()).toHaveText("Beobachten");
});

test("the profiles are a tab of their own in the settings (real test 2026-12-23)", async ({ page }) => {
    await page.goto("/azd/settings?mode=ha");
    await page.getByRole("link", { name: "Diagnoseprofile" }).click();
    await expect(page).toHaveURL(/\/azd\/settings\/profiles(\?|$)/);
    await expect(page.locator("azd-settings azd-profile-editor")).toBeVisible();
    await expect(page.getByRole("button", { name: "Neues Profil" })).toBeVisible();
});

test("profile editor: create, set a value, assign, delete; devices fall back (A7.33)", async ({ page }) => {
    await page.goto("/azd/diagnosis/profiles?mode=ha");
    await page.getByRole("button", { name: "Neues Profil" }).click();
    await page.locator("azd-confirm-dialog").getByLabel("Name").fill("Kühlgeräte");
    await page.locator("azd-confirm-dialog").getByRole("button", { name: "Anlegen" }).click();
    await expect(page.locator("azd-profile-editor azd-card").first()).toContainText("Kühlgeräte");
    await page.locator('details[data-group="response_time"] > summary').click();
    await expect(page.locator('[data-field="response_ms"] [data-hint]')).toHaveText(
        "Leer: übernimmt 400 ms (Standard).",
    );
    await page.getByLabel("Antwortgrenze Median").fill("900");
    await page.getByRole("button", { name: "Speichern" }).click();
    await expect(page.getByText("Gespeichert, gilt ab sofort.")).toBeVisible();
    await expect(page.locator('[data-field="response_ms"] [data-hint]')).toHaveText(
        "Eigener Wert; ohne ihn gilt 400 ms (Standard).",
    );
    await expect(page.locator('details[data-group="response_time"]')).toHaveAttribute("open", "");
    await page.getByLabel("Gerät diesem Profil zuweisen").selectOption(ieee(3));
    await page.getByRole("button", { name: "Zuweisen" }).click();
    await expect(page.locator("azd-profile-editor .meta")).toContainText("Geräte: 1");
    await page.getByRole("button", { name: "Profil löschen" }).click();
    await page.locator("azd-confirm-dialog").getByRole("button", { name: "Profil löschen" }).click();
    await expect(
        page.getByText("Profil gelöscht. Seine Geräte (1) nutzen jetzt die globalen und Instanzwerte."),
    ).toBeVisible();
    const del = (await sent(page)).find((s) => s.command === "diagnostics/profile/delete");
    expect(del?.params.instance_id).toBe(HOME);
    // The old link opens the settings tab; back leads to the settings (real test 2026-12-23).
    await page.getByRole("button", { name: "Zurück", exact: true }).click();
    await expect(page).toHaveURL(/\/azd\/settings$/);
});

test("the profile for a wall switch has the option on and is assigned by hand (T-105)", async ({ page }) => {
    await page.goto("/azd/settings/profiles?mode=ha");
    await page.locator("select[data-level]").selectOption("p:switched_light");
    const editor = page.locator("azd-profile-editor");
    await expect(editor.locator("azd-card").first()).toContainText("Lampe am Wandschalter");
    await expect(editor.locator(".meta")).toContainText("AZD ordnet dieses Profil nie selbst zu");
    await page.locator('details[data-group="availability"] > summary').click();
    await expect(page.locator('[data-field="regularly_unpowered"] [data-hint]')).toContainText(
        "Leer: übernimmt an (Standardprofil).",
    );
    await page.getByLabel("Gerät diesem Profil zuweisen").selectOption(ieee(3));
    await page.getByRole("button", { name: "Zuweisen" }).click();
    await expect(editor.locator(".meta")).toContainText("Geräte: 1");
    const save = (await sent(page)).find((s) => s.command === "diagnostics/device/save");
    expect(save?.params).toMatchObject({ ieee: ieee(3), profile: "switched_light" });
});

test("readers see the settings but cannot change them (T-006 Nr. 3)", async ({ page }) => {
    await page.goto("/azd/diagnosis/profiles?mode=ha&write=0");
    await page.locator('details[data-group="response_time"] > summary').click();
    await expect(page.getByLabel("Antwortgrenze Median")).toBeDisabled();
    await expect(page.getByRole("button", { name: "Speichern" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Neues Profil" })).toHaveCount(0);
    await expect(page.getByText("Nur lesen")).toBeVisible();
});

test("status band: 'Kritisch' and 'Beobachten' link to the filtered list (A7.32)", async ({ page }) => {
    await page.goto("/azd/?mode=ha");
    const critical = page.locator('a.stat[data-rating="critical"]');
    await expect(critical).toContainText("2");
    await expect(critical).toContainText("Kritisch");
    await expect(page.locator('a.stat[data-rating="watch"]')).toContainText("7");
    await expect(page.locator('a.stat[data-rating="warning"]')).toContainText("1");
    await critical.click();
    await expect(page).toHaveURL(/\/azd\/diagnosis\/devices\/critical$/);
    await expect(page.getByText("Gefiltert: Kritisch.")).toBeVisible();
    await expect(page.locator("a.row")).toHaveCount(2);
});

test("a panel opened from a filtered list keeps the filter in its path (T-007e)", async ({ page }) => {
    await page.goto("/azd/diagnosis/devices/critical?mode=ha");
    await ready(page);
    await expect(page.locator("a.row")).toHaveCount(2);
    const first = page.locator("a.row").first();
    const key = await first.getAttribute("data-key");
    await expect(first).toHaveAttribute("href", `/azd/diagnosis/devices/critical/${key}`);
    await first.focus();
    await page.keyboard.press("Enter");
    await expect(sheet(page)).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`/azd/diagnosis/devices/critical/${key}(\\?|$)`));
    // Behind the panel the list stays filtered.
    await expect(page.getByText("Gefiltert: Kritisch.")).toBeVisible();
    await expect(page.locator("a.row")).toHaveCount(2);
    // Closing returns to the filtered list and to the row.
    await page.keyboard.press("Escape");
    await expect(sheet(page)).toHaveCount(0);
    await expect(page).toHaveURL(/\/azd\/diagnosis\/devices\/critical(\?|$)/);
    await expect(first).toBeFocused();
    // A deep link to the panel behind a filter: closing it (the panel is modal, so Esc or
    // its close button) leads to the filtered list, the parent of the path.
    await page.goto(`/azd/diagnosis/devices/critical/${key}?mode=ha`);
    await expect(sheet(page)).toBeVisible();
    await expect(page.locator("a.row")).toHaveCount(2);
    await sheet(page).getByRole("button", { name: "Schließen" }).click();
    await expect(sheet(page)).toHaveCount(0);
    await expect(page).toHaveURL(/\/azd\/diagnosis\/devices\/critical(\?|$)/);
    await page.goto(`/azd/diagnosis/devices/critical/${key}?mode=ha`);
    await expect(sheet(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page).toHaveURL(/\/azd\/diagnosis\/devices\/critical(\?|$)/);
});

test("device list: diagnosis column and filter; device page: verdict with link to the panel", async ({ page }) => {
    await page.goto("/azd/devices?mode=ha");
    await page.getByLabel("Diagnose filtern").selectOption("critical");
    await expect(page.getByText("2 von 24")).toBeVisible();
    await expect(page.locator("td [data-category=critical]").first()).toBeVisible();
    await page.goto(`/azd/devices/${HOME}/${ieee(2)}?mode=ha`);
    const card = page.locator("azd-diagnosis-summary");
    await expect(card.locator("[data-category]")).toHaveText("Warnung");
    await expect(card.locator("[data-cause]")).toContainText("Unzuverlässig: 6 von 40 Anfragen ohne Antwort");
    await card.getByRole("link", { name: "Details und Grenzwerte" }).click();
    await expect(sheet(page)).toBeVisible();
    // The page behind stays the device page (real test 2026-12-23).
    await expect(page).toHaveURL(new RegExp(`/azd/devices/${HOME}/${ieee(2)}(\\?|$)`));
    await expect(page.locator("azd-device")).toBeVisible();
    // Opened from the device page: closing leads back there, not to the list.
    const link = card.getByRole("link", { name: "Details und Grenzwerte" });
    await page.keyboard.press("Escape");
    await expect(sheet(page)).toHaveCount(0);
    await expect(page).toHaveURL(new RegExp(`/azd/devices/${HOME}/${ieee(2)}(\\?|$)`));
    await expect(link).toBeFocused();
    // A click beside the panel closes it the same way.
    await link.click();
    await expect(sheet(page)).toBeVisible();
    await page.mouse.click(40, 400);
    await expect(sheet(page)).toHaveCount(0);
    await expect(page).toHaveURL(new RegExp(`/azd/devices/${HOME}/${ieee(2)}(\\?|$)`));
    await expect(link).toBeFocused();
});

for (const scheme of ["light", "dark"] as const) {
    test(`diagnosis: axe and screenshots (${scheme})`, async ({ page, browserName }) => {
        await page.emulateMedia({ colorScheme: scheme });
        for (const width of [360, 390, 768, 1440]) {
            await page.setViewportSize({ width, height: 900 });
            await page.goto("/azd/diagnosis/devices?mode=ha&hatheme=system");
            await ready(page);
            if (width === 1440 || width === 360) await axe(page);
            if (browserName === "chromium")
                await page.screenshot({ path: `${SHOTS}/diagnose-${width}-${scheme}.png`, fullPage: true });
            await page.goto(`${PANEL(3)}?mode=ha&hatheme=system`);
            await expect(sheet(page)).toBeVisible();
            if (browserName === "chromium")
                await page.screenshot({ path: `${SHOTS}/diagnose-panel-${width}-${scheme}.png` });
            await page.goto("/azd/diagnosis/profiles?mode=ha&hatheme=system");
            await page.locator('details[data-group="response_time"] > summary').click();
            if (width === 1440 || width === 360) await axe(page);
            if (browserName === "chromium")
                await page.screenshot({ path: `${SHOTS}/profile-${width}-${scheme}.png`, fullPage: true });
        }
    });
}

test("the option for devices behind a wall switch is set by hand and explained", async ({ page }) => {
    await page.goto(`${PANEL(3)}?mode=ha`);
    await sheet(page).getByText("Grenzwerte und Profil").click();
    await sheet(page).locator('details[data-group="availability"] > summary').click();
    const field = sheet(page).locator('[data-field="regularly_unpowered"]');
    await expect(field.locator("[data-hint]")).toHaveText(
        "Leer: übernimmt aus (Standard). Für Geräte hinter einem Wandschalter: Zeiten ohne Lebenszeichen zählen dann nicht als Problem.",
    );
    await field.getByLabel("Wird regelmäßig vom Strom getrennt").selectOption("on");
    await sheet(page).getByRole("button", { name: "Speichern" }).click();
    await expect(sheet(page).getByText("Gespeichert, gilt ab sofort.")).toBeVisible();
    const save = (await sent(page)).filter((s) => s.command === "diagnostics/device/save").at(-1);
    expect(save?.params.settings).toEqual({ regularly_unpowered: true });
});
