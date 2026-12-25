// Browser tests of the diagnosis stop "Coordinator bis HA", settings section
// "System" (self-diagnosis, medium, diagnosis settings) and the event history with
// filters and groups. The fake server answers like the core (infrastructure-fake.ts).

import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

const SHOTS = "../tmp/t011";

interface Sent {
    command: string;
    params: Record<string, unknown>;
}
interface InfraApi {
    server: {
        sent: Sent[];
        infra: { healthAnswers: boolean; nextCheck: string; hostCard: string };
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

const coord = (page: Page) => page.locator("azd-coordinator");
const system = (page: Page) => page.locator("azd-system-status");
const eventsView = (page: Page) => page.locator("azd-events");
const dialog = (page: Page) => page.getByRole("dialog");

async function sent(page: Page): Promise<string[]> {
    return page.evaluate(() => (window as unknown as { azdTest: InfraApi }).azdTest.server.sent.map((s) => s.command));
}

test("stop 'Coordinator bis HA': path, coordinator facts, unknowns and no network key (A7.29, A11.16, A11.25)", async ({
    page,
}) => {
    const errors = errorsOf(page);
    await page.goto("/azd/diagnosis?mode=ha");
    const stop = page.locator("nav.stops a", { hasText: "Coordinator bis HA" });
    await expect(stop).toContainText("Alles in Ordnung");
    await stop.click();
    await expect(page).toHaveURL(/\/azd\/diagnosis\/coordinator/);
    await expect(page.locator('nav.stops a[aria-current="page"]')).toHaveAttribute(
        "href",
        "/azd/diagnosis/coordinator",
    );
    const home = coord(page).locator("azd-card", { hasText: "Weg von Funk bis Home Assistant" }).first();
    await expect(home.locator('li[data-segment="radio"]')).toContainText("31 ms typisch · 180 ms schlechteste");
    await expect(home.locator('li[data-segment="mqtt"]')).toContainText("geschätzt");
    await expect(home.locator('li[data-segment="ha"]')).toContainText("wird nicht gemessen");
    await expect(home).toContainText("Keine Hinweise fürs ganze Netz.");
    const facts = coord(page).locator("azd-card", { hasText: "Coordinator und Netz" }).first();
    await expect(facts).toContainText("zStack3x0");
    await expect(facts).toContainText("2.7.1 · 20240710");
    await expect(facts).toContainText("zstack · TCP");
    await expect(facts).toContainText("0x1A62");
    // The second instance has no bridge/info yet: every fact is "unbekannt".
    const garage = coord(page).locator("azd-card", { hasText: "Coordinator und Netz" }).nth(1);
    await expect(garage).toContainText("unbekannt");
    // Neither the network key nor a port address appear anywhere.
    const text = (await coord(page).locator("azd-card").allInnerTexts()).join(" ");
    expect(text).not.toContain("network_key");
    expect(errors).toEqual([]);
});

test("an open coordinator hang and a flag are shown as one infrastructure problem (A11.12, A11.15)", async ({
    page,
}) => {
    await page.goto("/azd/diagnosis/coordinator?mode=ha&infra=incident");
    await expect(page.locator("nav.stops a", { hasText: "Coordinator bis HA" })).toContainText(
        "Coordinator reagiert nicht",
    );
    const incident = coord(page).locator("azd-card", { hasText: "Aktuelle Störung" });
    await expect(incident).toContainText("Coordinator reagiert nicht");
    await expect(incident).toContainText("vermutet");
    await expect(coord(page)).toContainText("Zigbee2MQTT ist zeitweise ausgelastet");
    await expect(coord(page).getByText("Reagiert nicht").first()).toBeVisible();
});

test("'Jetzt prüfen' asks the bridge; no answer means not reachable (A11.27)", async ({ page }) => {
    await page.goto("/azd/diagnosis/coordinator?mode=ha");
    const facts = coord(page).locator("azd-card", { hasText: "Coordinator und Netz" }).first();
    // the action shows its impact class (passive: no Zigbee radio traffic).
    await expect(facts.locator('[data-impact="passive"]')).toHaveText("passiv");
    await facts.getByRole("button", { name: "Jetzt prüfen" }).click();
    await expect(facts).toContainText("Antwortet (38 ms)");
    await page.evaluate(() => {
        (window as unknown as { azdTest: InfraApi }).azdTest.server.infra.healthAnswers = false;
    });
    await facts.getByRole("button", { name: "Jetzt prüfen" }).click();
    await expect(facts).toContainText("Keine Antwort in 10 s: nicht erreichbar");
    expect((await sent(page)).filter((c) => c === "bridge/health_check")).toHaveLength(2);
});

test("check for missing routers: confirm, list, read failure is no empty success (A11.28)", async ({ page }) => {
    await page.goto("/azd/diagnosis/coordinator?mode=ha");
    const card = coord(page).locator("azd-card", { hasText: "Fehlende Router laut Coordinator" }).first();
    await expect(card).toContainText("Noch nicht geprüft.");
    await expect(card).toContainText("aktiv");
    await card.getByRole("button", { name: "Erneut prüfen" }).click();
    await expect(dialog(page)).toContainText("etwa 45 s");
    await dialog(page).getByRole("button", { name: "Abbrechen" }).click();
    expect(await sent(page)).not.toContain("coordinator/check");
    await card.getByRole("button", { name: "Erneut prüfen" }).click();
    await dialog(page).getByRole("button", { name: "Erneut prüfen" }).click();
    await expect(card).toContainText("Fehlen in der Tabelle des Coordinators: 1");
    // The name of the current inventory wins over the one in the answer.
    await expect(card).toContainText("Werkstatt Bewegung");
    await page.evaluate(() => {
        (window as unknown as { azdTest: InfraApi }).azdTest.server.infra.nextCheck = "read_failed";
    });
    await card.getByRole("button", { name: "Erneut prüfen" }).click();
    await dialog(page).getByRole("button", { name: "Erneut prüfen" }).click();
    await expect(card).toContainText("Ließ sich nicht lesen.");
});

test("readers see no bridge/health and no check buttons (A11.26, G2)", async ({ page }) => {
    await page.goto("/azd/diagnosis/coordinator?mode=ha&write=0");
    await expect(coord(page).locator("azd-card", { hasText: "Coordinator und Netz" }).first()).toContainText(
        "zStack3x0",
    );
    // Only the firmware comparison, which reads stored data, offers a button to readers.
    await expect(coord(page).getByRole("button").filter({ hasNotText: "Vergleichen" })).toHaveCount(0);
    await expect(coord(page).getByText("Zustand von Zigbee2MQTT")).toHaveCount(0);
    expect(await sent(page)).toEqual([]);
});

test("settings 'System' warns of a further collector copy by name (T-011)", async ({ page }) => {
    await page.goto("/azd/settings/system?mode=ha&infra=copy");
    const home = system(page).locator("azd-card", { hasText: "Zuhause" }).first();
    await expect(home).toContainText("Zweiter Sammler unter anderem Namen (azd_collector_alt.js)");
    const garage = system(page).locator("azd-card", { hasText: "Garage" }).first();
    await expect(garage).not.toContainText("Weitere Kopie des Sammlers");
});

test("bridge/health shows its receive time and 'veraltet' (A11.26)", async ({ page }) => {
    await page.goto("/azd/diagnosis/coordinator?mode=ha");
    const card = coord(page).locator("azd-card", { hasText: "Zustand von Zigbee2MQTT" }).first();
    await expect(card).toContainText("veraltet");
    await expect(card).toContainText("Empfangen");
});

test("settings 'System': self-diagnosis per instance, SD card hint, diagnosis settings (A11.19, A11.24, A11.30)", async ({
    page,
}) => {
    const errors = errorsOf(page);
    await page.goto("/azd/settings/system?mode=ha&infra=sd");
    await expect(system(page)).toContainText("SD-Karte");
    await expect(system(page).locator("[data-medium-hint]")).toContainText(
        "schont das Profil „SD-Karte schonen“ den Datenträger: Rohdaten 24 h, Schreiben alle 5 min",
    );
    await expect(system(page).locator("[data-medium-hint]").getByRole("link", { name: "Profil wählen" })).toBeVisible();
    const home = system(page).locator("azd-card", { hasText: "Zuhause" }).first();
    for (const text of [
        "Verbunden",
        "Funkverkehr aktiv",
        "Daten kommen an",
        "Nachrichten pro Minute",
        "Letzte Telemetrie",
        "Verarbeitung in AZD",
        "Erkannte Lücken",
        "Fähigkeiten",
        "Interne Fehler",
        "Sammler 0.6.0 · Zigbee2MQTT 2.14.4 · herdsman 6.0.0",
    ])
        await expect(home).toContainText(text);
    await expect(home.locator('dd[data-field="queue"]')).toContainText("3 von höchstens 10.000 Nachrichten warten");
    await expect(home.locator('dd[data-field="messages"]')).toContainText("MQTT 42,4");
    const garage = system(page).locator("azd-card", { hasText: "Garage" }).first();
    await expect(garage).toContainText("Installiert, aber keine Daten");
    // right after the start no rate and no queue length, never 0.
    await expect(garage.locator('dd[data-field="messages"]')).toContainText("zu wenig Daten: erst 2 von 5 Minuten");
    await expect(garage.locator('dd[data-field="queue"]')).toContainText("nicht verfügbar");
    const settings = system(page).locator("azd-card", { hasText: "Diagnose-Einstellungen" });
    await expect(settings).toContainText("Hintergrundprüfungen");
    await expect(settings).toContainText("ZeroStack-Telemetrie");
    // Switch and interval of the background checks for all mains devices (real test 2026-12-23).
    const bgSwitch = settings.getByRole("checkbox", { name: "Hintergrundprüfungen aktiv" });
    await expect(bgSwitch).not.toBeChecked();
    await bgSwitch.check();
    await expect(bgSwitch).toBeChecked();
    // Hours, not minutes (real test 2026-12-23).
    const interval = settings.getByLabel("Jedes Gerät höchstens alle");
    await expect(interval).toHaveValue("3600");
    await expect(interval.locator("option")).toHaveText(["1 Stunde", "6 Stunden", "12 Stunden", "24 Stunden"]);
    await interval.selectOption("43200");
    await expect(interval).toHaveValue("43200");
    await settings.getByRole("button", { name: "Jetzt prüfen" }).first().click();
    await expect(settings).toContainText("Antwortet");
    expect(errors).toEqual([]);
});

test("thresholds: a wrong value shows the error and keeps the old one; a valid one is saved (G8, F-569)", async ({
    page,
}) => {
    await page.goto("/azd/settings/system?mode=ha");
    const card = system(page).locator("azd-card", { hasText: "Grenzwerte für Infrastrukturprobleme" });
    const field = card.getByRole("spinbutton", { name: /Hänger: Anteil fehlgeschlagener Sendungen/ });
    await expect(field).toHaveValue("90");
    await field.fill("500");
    await card.getByRole("button", { name: "Speichern" }).click();
    await expect(card).toContainText("Die bisherigen Werte gelten weiter.");
    await expect(field).toHaveValue("90");
    await field.fill("80");
    await card.getByRole("button", { name: "Speichern" }).click();
    await expect(card).toContainText("Gespeichert.");
    await expect(field).toHaveValue("80");
    await expect(card).toContainText("geändert");
    await card.getByRole("button", { name: "Alle auf Standard" }).click();
    await expect(field).toHaveValue("90");
});

test("event history: related events as a group, translated, filter by type, period and device (A11.31)", async ({
    page,
}) => {
    const errors = errorsOf(page);
    await page.goto("/azd/events?mode=ha");
    const group = eventsView(page).locator('li.group[data-correlation="corr-0"]');
    await expect(group).toContainText("Zusammenhängend: 4 Ereignisse");
    await expect(group).toContainText("Stabilisiert");
    await expect(group).toContainText("Vorbei nach 5 min: Zigbee2MQTT nicht erreichbar.");
    await expect(group).toContainText("Zigbee2MQTT ist nach einer Unterbrechung wieder online.");
    await expect(eventsView(page)).toContainText("Erreichbarkeitsprüfung ist fehlgeschlagen (keine Antwort).");
    await eventsView(page).getByRole("combobox", { name: "Ereignisart" }).selectOption("test_failed");
    await expect(eventsView(page).locator(".event")).toHaveCount(1);
    await eventsView(page).getByRole("combobox", { name: "Zeitraum" }).selectOption("24");
    await expect(eventsView(page).locator(".event")).toHaveCount(1);
    // More than one instance: the instance filter offers the device filter of that instance.
    await eventsView(page).getByRole("combobox", { name: "Instanz" }).selectOption({ label: "Zuhause" });
    await expect(eventsView(page).getByRole("combobox", { name: "Gerät" })).toBeVisible();
    expect(errors).toEqual([]);
});

for (const scheme of ["light", "dark"] as const) {
    test(`coordinator, system and events: no serious accessibility findings (${scheme})`, async ({ page }) => {
        await page.emulateMedia({ colorScheme: scheme });
        for (const path of ["/azd/diagnosis/coordinator", "/azd/settings/system", "/azd/events"]) {
            await page.goto(`${path}?mode=ha&hatheme=system&infra=incident`);
            await expect(page.locator("azd-coordinator, azd-system-status, azd-events").first()).toBeVisible();
            await expect(page.getByText("Wird geladen").first()).toBeHidden();
            const result = await new AxeBuilder({ page }).analyze();
            const serious = result.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
            expect(serious.map((v) => `${path} ${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual(
                [],
            );
        }
    });
}

for (const width of [360, 390, 768, 1440]) {
    test(`T-011 layout at ${width} px: nothing overflows`, async ({ page, browserName }) => {
        await page.setViewportSize({ width, height: 900 });
        for (const [scheme, label] of [
            ["light", "hell"],
            ["dark", "dunkel"],
        ] as const) {
            await page.emulateMedia({ colorScheme: scheme });
            for (const [path, name, seed] of [
                ["/diagnosis/coordinator", "coordinator", "incident"],
                ["/settings/system", "system", "sd"],
                ["/events", "ereignisse", "incident"],
            ] as const) {
                await page.goto(`/azd${path}?mode=ha&hatheme=system&infra=${seed}`);
                await expect(page.locator("azd-coordinator, azd-system-status, azd-events").first()).toBeVisible();
                await expect(page.getByText("Wird geladen").first()).toBeHidden();
                const overflow = await page.evaluate(() => {
                    const root = document.querySelector("azd-panel")?.shadowRoot?.querySelector("azd-app")?.shadowRoot;
                    const content = root?.querySelector(".content") as HTMLElement | null;
                    return Math.max(
                        document.documentElement.scrollWidth - document.documentElement.clientWidth,
                        content ? content.scrollWidth - content.clientWidth : 0,
                    );
                });
                expect(overflow, `${name} ${label}`).toBeLessThanOrEqual(0);
                if (name === "coordinator") {
                    // All three stops are fully visible, none cut off at the right edge.
                    const stops = page.locator("nav.stops a");
                    await expect(stops).toHaveCount(3);
                    for (const box of await stops.evaluateAll((all) =>
                        all.map((a) => a.getBoundingClientRect().toJSON() as DOMRect),
                    )) {
                        expect(box.left).toBeGreaterThanOrEqual(0);
                        expect(box.right).toBeLessThanOrEqual(width);
                    }
                }
                if (browserName === "chromium" && (width !== 390 || label === "hell"))
                    await page.screenshot({ path: `${SHOTS}/${name}-${width}-${label}.png`, fullPage: true });
            }
        }
    });
}

test("HA panel shows the coordinator stop", async ({ page }) => {
    await page.goto("/azd/diagnosis/coordinator?mode=ha");
    await expect(coord(page)).toContainText("Weg von Funk bis Home Assistant");
});

test("coordinator board from HA entities: values with origin, nothing without entities (A11.29, V37)", async ({
    page,
}) => {
    const errors = errorsOf(page);
    await page.goto("/azd/diagnosis/coordinator?mode=ha&infra=host");
    const board = coord(page).locator('azd-card[data-card="host"]').first();
    await expect(board).toContainText("Coordinator-Board (Home Assistant)");
    await expect(board.locator('dd[data-role="connection_mode"]')).toContainText("eth");
    await expect(board.locator('dd[data-role="connection_mode"]')).toContainText("aus Board connection_mode");
    await expect(board.locator('dd[data-role="uptime"]')).toContainText("3 Tage");
    await expect(board.locator('dd[data-role="firmware_update"]')).toContainText(
        "Update verfügbar: 20240710 → 20250321",
    );
    // A missing value is "nicht verfügbar", never 0.
    await expect(board.locator('dd[data-role="board_temperature"]')).toContainText("nicht verfügbar");
    // Read only: the card offers no switch or button.
    await expect(board.locator("button, input, ha-switch")).toHaveCount(0);
    expect(errors).toEqual([]);
    // Same component outside the HA shell, light and dark: no serious axe findings.
    for (const scheme of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme: scheme });
        await page.goto("/azd/diagnosis/coordinator?mode=ha&hatheme=system&infra=host");
        await expect(coord(page).locator('azd-card[data-card="host"]').first()).toContainText("eth");
        const results = await new AxeBuilder({ page }).analyze();
        expect(results.violations.filter((v) => v.impact === "serious" || v.impact === "critical")).toEqual([]);
    }
});

test("coordinator board: a binary sensor shows a translated state, not on/off (A11.29)", async ({ page }) => {
    await page.goto("/azd/diagnosis/coordinator?mode=ha&infra=hostbinary");
    const mode = coord(page).locator('azd-card[data-card="host"] dd[data-role="connection_mode"]').first();
    await expect(mode).toContainText("verbunden");
    await expect(mode).not.toContainText(/\bon\b/);
});

test("coordinator board: hint for admins without assignment, hidden for readers and without host entities (A11.29, G9)", async ({
    page,
}) => {
    await page.goto("/azd/diagnosis/coordinator?mode=ha&infra=hostnone");
    const board = coord(page).locator('azd-card[data-card="host"]').first();
    await expect(board).toContainText("Coordinator-Gerät“ das Gerät wählen");
    await page.goto("/azd/diagnosis/coordinator?mode=ha&infra=hostnone&write=0");
    await expect(coord(page).locator("azd-card", { hasText: "Coordinator und Netz" }).first()).toBeVisible();
    await expect(coord(page).locator('azd-card[data-card="host"]')).toHaveCount(0);
    // The platform offers no host entities (unsupported): no card, no placeholder.
    await page.goto("/azd/diagnosis/coordinator?mode=ha");
    await expect(coord(page).locator("azd-card", { hasText: "Coordinator und Netz" }).first()).toBeVisible();
    await expect(coord(page).locator('azd-card[data-card="host"]')).toHaveCount(0);
});

test("event history: older event types get translated texts, recovery action grouped with the stop (A11.31)", async ({
    page,
}) => {
    const errors = errorsOf(page);
    await page.goto("/azd/events?mode=ha&infra=older");
    const view = eventsView(page);
    const scan = view.locator('li.group[data-correlation="corr-scan"]');
    await expect(scan).toContainText("Wiederherstellungsmaßnahme");
    await expect(scan).toContainText("AZD hat Zigbee2MQTT nach dem Energy Scan wieder gestartet; es läuft wieder.");
    await expect(scan).toContainText("Zigbee2MQTT war für einen Energy Scan 4 min gestoppt und läuft wieder.");
    await expect(view).toContainText("Der Coordinator ist neu gestartet (Grund: Watchdog).");
    await expect(view).toContainText(
        "Die serielle Verbindung zum Coordinator ist ausgefallen (ASH-Schicht, Status 0x21).",
    );
    await expect(view).toContainText("Der Zigbee-Stack des Coordinators meldet: Netz ausgefallen.");
    await expect(view).toContainText("Bewertung geändert: unauffällig → Warnung.");
    await expect(view).toContainText("Anlernen fehlgeschlagen: Das Gerät hat das Netz nach 14 s wieder verlassen");
    // without the duration no "0 s"; failure codes and causes are translated.
    await expect(view).toContainText("Anlernen fehlgeschlagen: Das Gerät hat das Netz wieder verlassen");
    await expect(view).not.toContainText("nach 0 s");
    await expect(view).toContainText("Coordinator kennt keinen Weg zum Gerät");
    await expect(view).toContainText("Zigbee2MQTT ist offline");
    await expect(view).not.toContainText("no_route");
    await expect(view).not.toContainText("bridge_state_offline");
    await expect(view).not.toContainText("English text of");
    await view.getByRole("combobox", { name: "Ereignisart" }).selectOption("recovery_action");
    await expect(view.locator(".event")).toHaveCount(1);
    expect(errors).toEqual([]);
});

test("English: coordinator stop, host card and system texts are translated (G10)", async ({ page }) => {
    await page.goto("/azd/diagnosis/coordinator?mode=ha&lang=en&infra=host");
    await expect(page.locator("nav.stops a").nth(2)).toBeVisible();
    await expect(coord(page).locator('[data-card="host"]').first()).toContainText("Connection mode");
    await expect(coord(page).locator('[data-impact="passive"]').first()).toHaveText("passive");
    const text = (await coord(page).locator("azd-card").allInnerTexts()).join(" ");
    expect(text).not.toMatch(/coord\.|sys\.|event\.|unbekannt|Jetzt prüfen/);
});

test("settings tab 'Info' lists every version AZD knows, no device firmware (real test 2026-12-23)", async ({
    page,
}) => {
    await page.goto("/azd/settings/info?mode=ha");
    const info = page.locator("azd-info");
    await expect(info.locator('[data-field="azd"]')).toHaveText(/0\.0\.0-test/);
    await expect(info).toContainText("Python");
    await expect(info).toContainText("3.14.10");
    await expect(info).toContainText("SQLite");
    const home = info.locator("azd-card").nth(1);
    await expect(home.locator('[data-field="z2m"]')).toHaveText("2.14.4");
    await expect(home).toContainText("zigbee-herdsman");
    await expect(home.locator('[data-field="coordinator"]')).toHaveText("zStack3x0");
    await expect(home).toContainText("Netzwerk (TCP)");
    await expect(home.locator('[data-field="collector"]')).toHaveText("0.6.0");
    // Only the coordinator, never the devices of the network.
    await expect(info).not.toContainText("Küche Decke");
    // The capabilities moved here from the overview, in the user's language.
    await expect(home.locator("[data-caps]")).toContainText("Empfangene Funkrahmen");
    await expect(home.locator("[data-caps]")).toContainText("Z-Stack-Bytestrom");
    // Grouped: available first; what only another adapter delivers last and not as a fault.
    const groups = home.locator("[data-caps] [data-cap-group]");
    await expect(groups).toHaveCount(4);
    expect(await groups.evaluateAll((g) => g.map((e) => e.getAttribute("data-cap-group")))).toEqual([
        "available",
        "partial",
        "missing",
        "other_adapter",
    ]);
    const other = home.locator('[data-cap-group="other_adapter"]');
    await expect(other).toContainText("Nur mit einem anderen Adapter");
    await expect(other).toContainText("NCP-Fehler");
    await expect(other).toContainText("anderer Adapter");
    await expect(other).not.toContainText("nicht unterstützt");
    await expect(home.locator('[data-cap-group="missing"]')).toContainText("Verwaltung von Zigbee2MQTT");
    const partial = home.locator('[data-cap-group="partial"]');
    await expect(partial).toContainText("noch nicht geprüft; die Prüfung startest du unter Einstellungen → System");
    // Each reason sits under its own name, with clear space before the next entry.
    const rows = partial.locator(".cap");
    const first = await rows.nth(0).boundingBox();
    const second = await rows.nth(1).boundingBox();
    expect(first && second && second.y - (first.y + first.height)).toBeGreaterThanOrEqual(8);
    await page.goto("/azd/?mode=ha");
    await expect(page.getByRole("heading", { name: "Infrastruktur" }).first()).toBeVisible();
    await expect(page.getByRole("heading", { name: "Fähigkeiten" })).toHaveCount(0);
    const result = await new AxeBuilder({ page }).analyze();
    const serious = result.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(serious.map((v) => v.id)).toEqual([]);
});
