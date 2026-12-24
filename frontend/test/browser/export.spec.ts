// Browser tests of the export selection with privacy defaults, preview of the generated
// document, download of exactly that document, full recording (start, state, stop, export,
// end of protection), read-only users, layout, accessibility and screenshots.
// No fixed waiting: every check waits for a condition.

import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

const SHOTS = "../tmp/t006e/screenshots";
const PAGE = "/azd/settings/export?mode=ha";

interface Received {
    command: string;
    params: Record<string, unknown>;
}
interface TestApi {
    server: {
        calls: Record<string, number>;
        deviceList: Array<{ name: string | null; ieee: string }>;
        exports: { received: Received[]; lastDocument: Record<string, unknown> | null; delayMs: number };
    };
}

const api = (page: Page) =>
    page.evaluate(() => {
        const server = (window as unknown as { azdTest: TestApi }).azdTest.server;
        return {
            received: server.exports.received,
            document: server.exports.lastDocument,
            devices: server.deviceList,
            calls: server.calls,
        };
    });
const last = async (page: Page, command: string): Promise<Record<string, unknown> | undefined> =>
    (await api(page)).received.filter((r) => r.command === command).at(-1)?.params;

function errorsOf(page: Page): string[] {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
        if (message.type() === "error") errors.push(message.text());
    });
    return errors;
}

const exportCard = (page: Page) => page.locator("azd-card#export");
const recordingCard = (page: Page) => page.locator("azd-card", { hasText: "Vollaufzeichnung" }).first();
const preview = (page: Page) => page.locator("pre[data-preview]");
const dialog = (page: Page) => page.locator("azd-confirm-dialog dialog");
/** Checkbox of one device in a picker: its name, a space, then model and type. */
const deviceBox = (scope: ReturnType<Page["locator"]>, name: string | null | undefined) =>
    scope.getByRole("checkbox", { name: new RegExp(`^${name} (ZBMINIR2|WSDCGQ11LM)`) });
const devicesSelect = (scope: ReturnType<Page["locator"]>) => scope.getByRole("combobox", { name: /^Geräte/ });

async function open(page: Page, url = PAGE): Promise<void> {
    await page.goto(url);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Einstellungen");
    await expect(recordingCard(page).getByText("Zustand")).toBeVisible();
}

test("export: privacy defaults, preview of the generated document, download of exactly that file", async ({ page }) => {
    const errors = errorsOf(page);
    await open(page);
    await expect(page.getByRole("link", { name: "Export und Aufzeichnung" })).toHaveAttribute("aria-current", "page");
    const card = exportCard(page);
    await expect(card.getByLabel("Bewegungs- und Anwesenheitsdaten einbeziehen")).not.toBeChecked();
    await expect(card.getByLabel("Schaltzeiten einbeziehen")).not.toBeChecked();
    for (const label of ["Geräteinventar", "Rohbeobachtungen", "Statistik", "Ereignisse", "Verfügbarkeit"])
        await expect(card.getByRole("checkbox", { name: label, exact: true })).toBeChecked();
    await expect(card.getByText(/Pseudonymisierung garantiert keine vollständige Anonymität/)).toBeVisible();

    await card.getByRole("button", { name: "Vorschau erzeugen" }).click();
    await expect(preview(page)).toBeVisible();
    const params = await last(page, "export/create");
    expect(params).toMatchObject({
        instance_id: "11111111-1111-4111-8111-111111111111",
        period: "24h",
        include_presence: false,
        include_switching: false,
        time: "relative",
        format: "json",
    });
    expect(params?.data).toHaveLength(9);
    expect(params?.devices).toBeUndefined();

    // The preview is the document the server generated, unchanged.
    const { document, devices } = await api(page);
    const shown = (await preview(page).textContent()) ?? "";
    expect(shown).toBe(JSON.stringify(document, null, 2));
    // ... and shows no name and no IEEE address of the network.
    for (const device of devices) {
        if (device.name) expect(shown).not.toContain(device.name);
        expect(shown.toLowerCase()).not.toContain(device.ieee.toLowerCase());
    }
    const section = card.getByRole("region", { name: "Vorschau" });
    await expect(section.getByText(/Pseudonymisierung garantiert keine vollständige Anonymität/)).toBeVisible();
    await expect(
        section.getByText("Bewegung und Anwesenheit entfernt; Schaltzeiten nur zusammengefasst"),
    ).toBeVisible();
    await expect(section.getByText("24 h, Zeiten relativ zum Beginn")).toBeVisible();

    const download = page.waitForEvent("download");
    await section.getByRole("button", { name: "Herunterladen" }).click();
    const file = await download;
    expect(file.suggestedFilename()).toBe("azd-export.json.gz");
    const content = JSON.parse(gunzipSync(readFileSync((await file.path()) ?? "")).toString("utf8"));
    expect(content).toEqual(document);
    await expect(section.getByText("Heruntergeladen.")).toBeVisible();
    // A download is no second export.
    expect((await api(page)).calls["export/create"]).toBe(1);
    expect(errors).toEqual([]);
});

test("export: a changed selection drops the preview; devices and data kinds reach the server", async ({ page }) => {
    await open(page);
    const card = exportCard(page);
    await card.getByRole("button", { name: "Vorschau erzeugen" }).click();
    await expect(preview(page)).toBeVisible();
    await card.getByLabel("Bewegungs- und Anwesenheitsdaten einbeziehen").check();
    await expect(preview(page)).toHaveCount(0);

    await card.getByLabel("Zeitraum").selectOption("7d");
    await card.getByLabel("Z2M- und Sammler-Nachrichten (Replay)").uncheck();
    await devicesSelect(card).selectOption("selected");
    const button = card.getByRole("button", { name: "Vorschau erzeugen" });
    await expect(button).toBeDisabled();
    const { devices } = await api(page);
    const target = devices[4];
    await card.getByRole("searchbox", { name: "Geräte suchen" }).fill(target?.name ?? "");
    await deviceBox(card, target?.name).check();
    await expect(card.getByText("1 von 24 gewählt")).toBeVisible();
    await button.click();
    await expect(preview(page)).toBeVisible();
    const params = await last(page, "export/create");
    expect(params).toMatchObject({ period: "7d", include_presence: true, devices: [target?.ieee] });
    expect(params?.data).not.toContain("messages");
    await expect(card.getByText("Bewegung und Anwesenheit enthalten", { exact: false })).toBeVisible();
});

test("export: an answer for an older selection is dropped", async ({ page }) => {
    await open(page);
    await page.evaluate(() => {
        (window as unknown as { azdTest: TestApi }).azdTest.server.exports.delayMs = 600;
    });
    const card = exportCard(page);
    await card.getByRole("button", { name: "Vorschau erzeugen" }).click();
    await card.getByLabel("Schaltzeiten einbeziehen").check();
    await expect
        .poll(async () => (await api(page)).received.filter((r) => r.command === "export/create").length)
        .toBe(1);
    await expect(card.getByRole("button", { name: "Vorschau erzeugen" })).toBeEnabled();
    await expect(preview(page)).toHaveCount(0);
    await card.getByRole("button", { name: "Vorschau erzeugen" }).click();
    await expect(preview(page)).toBeVisible();
    expect(await last(page, "export/create")).toMatchObject({ include_switching: true });
});

test("keyboard: the stop dialog opens with Enter, closes with Esc and changes nothing", async ({ page }) => {
    await open(page);
    const card = recordingCard(page);
    await card.getByRole("button", { name: "Vollaufzeichnung starten" }).click();
    await expect(card.getByText("Läuft", { exact: true })).toBeVisible();
    await card.getByRole("button", { name: "Aufzeichnung beenden" }).focus();
    await page.keyboard.press("Enter");
    await expect(dialog(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog(page)).toBeHidden();
    expect(await last(page, "recording/stop")).toBeUndefined();
    await expect(card.getByText("Läuft", { exact: true })).toBeVisible();
});

test("replay: the full recording is locked, the export of test data stays", async ({ page }) => {
    await open(page, `${PAGE}&replay=1`);
    await expect(recordingCard(page).getByText("Im Replay ist die Vollaufzeichnung gesperrt")).toBeVisible();
    await expect(page.getByRole("button", { name: "Vollaufzeichnung starten" })).toHaveCount(0);
    await expect(exportCard(page).getByRole("button", { name: "Vorschau erzeugen" })).toBeEnabled();
});

test("full recording: start, state with runtime and space, stop, export without release, end protection", async ({
    page,
}) => {
    const errors = errorsOf(page);
    await open(page);
    const card = recordingCard(page);
    await expect(card.getByText("Keine Aufzeichnung")).toBeVisible();
    await expect(card.getByText("168 Stunden")).toBeVisible();
    await expect(card.getByText("512 MiB", { exact: true })).toBeVisible();
    await expect(card.getByLabel("Dauer (Stunden)")).toHaveValue("24");
    await card.getByRole("button", { name: "Vollaufzeichnung starten" }).click();
    await expect(card.getByText("Läuft", { exact: true })).toBeVisible();
    expect(await last(page, "recording/start")).toEqual({ duration_h: 24 });
    await expect(card.getByText("1 h 30 min")).toBeVisible();
    await expect(card.getByText("96 MiB von 512 MiB (19 %)")).toBeVisible();
    await expect(card.getByRole("progressbar", { name: "Platzbedarf (geschätzt)" })).toHaveAttribute("value", "19");
    await expect(card.getByText("Alle Geräte aller Instanzen")).toBeVisible();

    // The recording runs on the server: leaving the view stops nothing.
    await page.getByRole("link", { name: "Übersicht" }).first().click();
    await page.goBack();
    await expect(card.getByText("Läuft", { exact: true })).toBeVisible();

    // Cancel changes nothing; confirming stops.
    await card.getByRole("button", { name: "Aufzeichnung beenden" }).click();
    await dialog(page).getByRole("button", { name: "Abbrechen" }).click();
    expect(await last(page, "recording/stop")).toBeUndefined();
    await card.getByRole("button", { name: "Aufzeichnung beenden" }).click();
    await dialog(page).getByRole("button", { name: "Aufzeichnung beenden" }).click();
    await expect(card.getByText("Beendet, Daten geschützt")).toBeVisible();
    await expect(card.getByText("Geschützt bis")).toBeVisible();

    await card.getByRole("button", { name: "Aufzeichnung von Zuhause exportieren" }).click();
    const exportPart = exportCard(page);
    await expect(exportPart.getByLabel("Quelle")).toHaveValue("recording");
    await exportPart.getByRole("button", { name: "Vorschau erzeugen" }).click();
    await expect(preview(page)).toBeVisible();
    const params = await last(page, "recording/export");
    expect(params).toMatchObject({ instance_id: "11111111-1111-4111-8111-111111111111", release: false });
    expect(params?.period).toBeUndefined();

    await card.getByRole("button", { name: "Schutz aufheben" }).click();
    await expect(dialog(page)).toContainText("normalen Aufbewahrung");
    await dialog(page).getByRole("button", { name: "Schutz aufheben" }).click();
    await expect(card.getByText("Keine Aufzeichnung")).toBeVisible();
    await expect(card.getByText("freigegeben", { exact: false })).toBeVisible();
    expect(errors).toEqual([]);
});

test("full recording of selected devices sends instance and IEEE of each", async ({ page }) => {
    await open(page);
    const card = recordingCard(page);
    await card.getByLabel("Dauer (Stunden)").fill("48");
    await card.getByLabel("Umfang").selectOption("selected");
    const start = card.getByRole("button", { name: "Vollaufzeichnung starten" });
    await expect(start).toBeDisabled();
    const { devices } = await api(page);
    for (const device of devices.slice(1, 3)) await deviceBox(card, device.name).check();
    await start.click();
    await expect(card.getByText("2 ausgewählte Geräte")).toBeVisible();
    expect(await last(page, "recording/start")).toEqual({
        duration_h: 48,
        devices: devices
            .slice(1, 3)
            .map((d) => ({ instance_id: "11111111-1111-4111-8111-111111111111", ieee: d.ieee })),
    });
});

test("read-only user: recording state visible, no export and no recording action", async ({ page }) => {
    await page.goto("/azd/settings/export?mode=ha&write=0");
    await expect(recordingCard(page).getByText("Keine Aufzeichnung")).toBeVisible();
    await expect(page.getByText("Vorschau und Download sind Administratoren vorbehalten.")).toBeVisible();
    await expect(page.getByText("Starten, Beenden und Exportieren sind Administratoren vorbehalten.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Vorschau erzeugen" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Vollaufzeichnung starten" })).toHaveCount(0);
    const { calls } = await api(page);
    expect(calls["export/create"] ?? 0).toBe(0);
});

for (const scheme of ["light", "dark"] as const) {
    test(`export view: no serious accessibility findings (${scheme})`, async ({ page }) => {
        await page.emulateMedia({ colorScheme: scheme });
        await open(page, `${PAGE}&hatheme=system`);
        await recordingCard(page).getByRole("button", { name: "Vollaufzeichnung starten" }).click();
        await exportCard(page).getByRole("button", { name: "Vorschau erzeugen" }).click();
        await expect(preview(page)).toBeVisible();
        const result = await new AxeBuilder({ page }).analyze();
        const serious = result.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
        expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
    });
}

for (const width of [360, 390, 768, 1440]) {
    test(`export view at ${width} px: nothing overflows (light and dark)`, async ({ page, browserName }) => {
        await page.setViewportSize({ width, height: 900 });
        for (const scheme of ["light", "dark"] as const) {
            await page.emulateMedia({ colorScheme: scheme });
            await open(page, `${PAGE}&hatheme=system`);
            const card = exportCard(page);
            await devicesSelect(card).selectOption("selected");
            await recordingCard(page).getByRole("button", { name: "Vollaufzeichnung starten" }).click();
            await expect(recordingCard(page).getByText("Läuft", { exact: true })).toBeVisible();
            if (browserName === "chromium")
                await page.screenshot({ path: `${SHOTS}/export-oben-${width}-${scheme}.png`, fullPage: true });
            const { devices } = await api(page);
            await deviceBox(card, devices[1]?.name).check();
            await card.getByRole("button", { name: "Vorschau erzeugen" }).click();
            await expect(preview(page)).toBeVisible();
            const overflow = await page.evaluate(() => {
                const root = document.querySelector("azd-panel")?.shadowRoot?.querySelector("azd-app")?.shadowRoot;
                const content = root?.querySelector(".content") as HTMLElement | null;
                return {
                    page: document.documentElement.scrollWidth - document.documentElement.clientWidth,
                    content: content ? content.scrollWidth - content.clientWidth : 0,
                };
            });
            expect(overflow.page).toBeLessThanOrEqual(0);
            expect(overflow.content).toBeLessThanOrEqual(0);
            await expect(page.getByRole("button", { name: "Herunterladen" })).toBeVisible();
            if (browserName === "chromium")
                await page.screenshot({ path: `${SHOTS}/export-${width}-${scheme}.png`, fullPage: true });
        }
    });
}

test("HA panel: export view screenshot (fake HA elements)", async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "one screenshot is enough");
    for (const width of [1440, 390]) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto("/azd/settings/export?mode=ha");
        await expect(recordingCard(page).getByText("Keine Aufzeichnung")).toBeVisible();
        await page.screenshot({ path: `${SHOTS}/ha-export-${width}.png`, fullPage: true });
    }
});
