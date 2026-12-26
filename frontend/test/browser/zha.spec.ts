// The interface with a ZHA instance: what ZHA does not offer is not shown, nothing speaks of
// Zigbee2MQTT, and the overview tells about an unchecked version and about missing parts.
// The answers are recorded from the real core (zha-fake.ts).

import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

const ID = "11111111-1111-4111-8111-111111111111";
const SENSOR = "0x00158d0000000202";
const PAGES = [
    "",
    "devices",
    `devices/${ID}/${SENSOR}`,
    `devices/${ID}/${SENSOR}/history`,
    `devices/${ID}/${SENSOR}/manage`,
    "diagnosis/devices",
    "diagnosis/routers",
    "diagnosis/coordinator",
    "map",
    `map/${ID}/0x00124b0000000102`,
    "events",
    "settings/instances",
    "settings/storage",
    "settings/system",
    "settings/profiles",
    "settings/export",
    "settings/info",
];

const open = async (page: Page, path: string, query = "") => {
    await page.goto(`/azd/${path}?mode=ha&zha=extended${query}`);
    await expect(page.locator("azd-panel [data-view]").first()).toBeVisible();
    await expect(page.locator('azd-panel [aria-busy="true"]')).toHaveCount(0);
};
const calls = (page: Page) =>
    page.evaluate("[window.azdTest.server.sent.length, window.azdTest.server.calls]") as Promise<
        [number, Record<string, number>]
    >;
/** Shown text of the page including shadow roots, without lists of choices and code. */
const shownText = (page: Page) =>
    page.evaluate(() => {
        const out: string[] = [];
        const walk = (node: Node): void => {
            if (node instanceof Text) out.push(node.data);
            if (node instanceof Element) {
                if (/^(style|script|option|dialog)$/i.test(node.tagName)) return;
                if (node.shadowRoot) node.shadowRoot.childNodes.forEach(walk);
            }
            node.childNodes.forEach(walk);
        };
        walk(document.body);
        return out.join(" ").replace(/\s+/g, " ");
    });

for (const [lang, collector] of [
    ["de", "Sammler"],
    ["en", "collector"],
] as const) {
    test(`no page speaks of Zigbee2MQTT, MQTT or the collector (${lang})`, async ({ page }) => {
        test.setTimeout(90_000);
        for (const path of PAGES) {
            await open(page, path, `&lang=${lang}`);
            const text = await shownText(page);
            expect(text.length, path).toBeGreaterThan(100);
            const found = text.match(new RegExp(`.{0,50}(MQTT|Z2M|${collector}).{0,30}`, "i"));
            expect(found?.[0] ?? null, path).toBeNull();
        }
        // Looking at every page sends nothing.
        expect((await calls(page))[0]).toBe(0);
    });
}

test("navigation and settings leave out what needs answers, scans or Zigbee2MQTT", async ({ page }) => {
    await open(page, "");
    await expect(page.locator("aside a")).toHaveText([
        "Übersicht",
        "Geräte",
        "Router",
        "Diagnose",
        "Netzwerkkarte",
        "Ereignisse",
        "Einstellungen",
    ]);
    await open(page, "settings");
    const sections = page.locator("nav.sections a");
    await expect(sections.filter({ hasText: "Info" })).toHaveCount(1);
    await expect(sections.filter({ hasText: /ZHA|Zigbee2MQTT|Sammler/ })).toHaveCount(0);
    // An old link says why the page is empty.
    for (const path of ["performance", "radio", "tests", "log", "settings/collector", "settings/z2m"]) {
        await open(page, path);
        await expect(page.locator("[data-not-offered]"), path).toHaveText("Das gibt es für ZHA nicht.");
    }
});

test("overview: state of ZHA, no broker and no collector", async ({ page }) => {
    await open(page, "");
    const view = page.locator("azd-overview");
    await expect(view.locator(".band")).toContainText("Alles verbunden");
    await expect(view.locator(".band")).toContainText("ZHA läuft");
    await expect(view.locator(".band")).toContainText("1/1");
    await expect(view.locator(".banner")).toHaveCount(0);
    await expect(view).toContainText("SkyConnect v1.0 · 7.4.4.0");
    await expect(view).toContainText("experimentell");
    const axe = await new AxeBuilder({ page }).analyze();
    expect(axe.violations.filter((v) => v.impact === "serious" || v.impact === "critical")).toEqual([]);
});

test("stopped and starting ZHA are told apart", async ({ page }) => {
    await open(page, "");
    const view = page.locator("azd-overview");
    const refresh = page.getByRole("button", { name: "Aktualisieren" });
    await page.evaluate("window.azdTest.server.zha.online = false");
    await refresh.click();
    await expect(view.locator(".band")).toContainText("ZHA läuft nicht");
    await expect(view.locator(".band")).toContainText("0/1");
    await page.evaluate("window.azdTest.server.zha.online = null");
    await refresh.click();
    await expect(view.locator(".band")).toContainText("ZHA-Zustand unbekannt");
});

test("unchecked version: a note that can be put away for this version", async ({ page }) => {
    await open(page, "", "&zhaversion=new");
    const note = page.locator("azd-overview .banner", { has: page.locator("[data-zha-version]") });
    await expect(note).toContainText("ZHA 2.9.0 ist mit AZD noch nicht geprüft");
    // The version alone is no fault.
    await expect(page.locator("azd-overview .band")).toContainText("Alles verbunden");
    await note.getByRole("button").click();
    await expect(note).toHaveCount(0);
    await open(page, "", "&zhaversion=new");
    await expect(note).toHaveCount(0);
    const stored = await page.evaluate(() => Object.values({ ...localStorage }).join(" "));
    expect(stored).toContain(`${ID}:2.9.0`);
});

test("parts that cannot be read: a warning that stays and names them", async ({ page }) => {
    await open(page, "", "&zhamissing=neighbors,routes");
    const warning = page.locator("azd-overview .banner.warn");
    await expect(warning).toContainText("AZD kann ZHA 2.5.2 nicht vollständig lesen");
    await expect(warning).toContainText("Netzwerkkarte und Parent, Routing Tables");
    await expect(warning.getByRole("button")).toHaveCount(0);
    await expect(page.locator("azd-overview .band")).toContainText("Nicht alle Daten kommen an");
});

test("without the extended diagnosis the way to it is named and nothing is guessed", async ({ page }) => {
    await page.goto("/azd/?mode=ha&zha=basic");
    const view = page.locator("azd-overview");
    await expect(view.locator("[data-zha-basic]")).toContainText("Zahnrad (Konfigurieren) → ZHA-Diagnose");
    // Types are unknown: no "0 Router".
    await expect(view.locator(".stats")).toContainText("10");
    await expect(view.locator(".stats")).not.toContainText("Router");
    await page.goto(`/azd/devices/${ID}/${SENSOR}?mode=ha&zha=basic`);
    await expect(page.locator("azd-device [data-zha-basic]")).toBeVisible();
    await expect(page.locator("azd-device azd-device-route")).toHaveCount(0);
    await page.goto("/azd/map?mode=ha&zha=basic");
    await expect(page.locator("[data-passive]")).toContainText("braucht AZD die erweiterte ZHA-Diagnose");
});

test("device: signal values instead of answers, no actions", async ({ page }) => {
    await open(page, `devices/${ID}/${SENSOR}`);
    const metrics = page.locator("azd-metric-device");
    await expect(metrics.locator('[data-metric="link_quality"]')).toContainText(/\d+ LQI/);
    await expect(metrics.locator('[data-metric="signal_strength"]')).toContainText(/-\d+ dBm/);
    await expect(metrics.locator('[data-metric="response_time"]')).toHaveCount(0);
    await expect(page.locator("azd-device-route")).toContainText("Steckdose Küche");
    await open(page, `devices/${ID}/${SENSOR}/manage`);
    await expect(page.locator("azd-device azd-device-actions")).toHaveCount(0);
    await expect(page.locator("azd-device")).not.toContainText("Bindings");
    expect((await calls(page))[1]["stats/series"]).toBeUndefined();
});

test("map: tables of ZHA with their age, no scan", async ({ page }) => {
    await open(page, `map/${ID}/0x00124b0000000102`);
    const map = page.locator("azd-network-map");
    await expect(map.locator("[data-passive]")).toContainText("oder früher");
    await expect(map.locator(".scanbar button")).toHaveCount(0);
    await expect(map.locator(".detail")).toContainText("Lampe Flur");
    await expect(map.locator(".detail")).toContainText("von ZHA gelesen");
    await expect(map.locator(".detail")).toContainText("oder früher");
});

test("ZHA beside Zigbee2MQTT: every instance with its own words and functions", async ({ page }) => {
    await page.goto("/azd/?mode=ha&zha=mixed");
    const view = page.locator("azd-overview");
    await expect(view.locator(".band")).toContainText("· ZHA läuft");
    await expect(view.locator(".band")).toContainText("3/3");
    await expect(page.locator("aside").getByRole("link", { name: "Performance" })).toBeVisible();
    await expect(view.locator("azd-metric-overview")).toHaveCount(2);
    // The choice offers only instances the page works for.
    await page.goto("/azd/performance?mode=ha&zha=mixed");
    await expect(page.getByLabel("Instanz", { exact: true }).locator("option")).toHaveText([
        "Alle Instanzen",
        "Zuhause",
        "Garage",
    ]);
    await expect(page.locator("azd-performance [data-instance]")).toHaveCount(2);
    await page.goto("/azd/diagnosis/coordinator?mode=ha&zha=mixed");
    await expect(page.locator("azd-coordinator azd-coordinator")).toHaveCount(3);
    const own = page.locator("azd-coordinator azd-coordinator").nth(2);
    await expect(own).toContainText("ZHA 2.5.2");
    await expect(own).not.toContainText("Zigbee2MQTT");
    await expect(page.locator("azd-coordinator azd-coordinator").first()).toContainText("Zigbee2MQTT 2.14.4");
});

test("history: parent and neighbours from the tables of ZHA", async ({ page }) => {
    await open(page, `devices/${ID}/${SENSOR}/history`);
    const history = page.locator("azd-device-history");
    const parent = history.locator('[data-kind="parent_changed"]').first();
    await expect(parent).toContainText("Vorher Lampe Flur, jetzt Steckdose Küche");
    await expect(parent).toContainText("spätestens zu dieser Zeit");
    await open(page, `devices/${ID}/0x00124b0000000102/history`);
    const tables = history.locator('[data-kind="tables_changed"]').first();
    await expect(tables).toContainText("Neighbor Table geändert");
    await expect(tables).toContainText("Nicht mehr: Temperatur Schlafzimmer");
});

test("routers: the End Devices attached instead of a usage nobody measured", async ({ page }) => {
    await open(page, "diagnosis/routers");
    const router = page.locator('azd-routers details[data-ieee="0x00124b0000000103"]');
    await expect(router.locator("summary")).toContainText("2 End Devices hängen daran");
    await router.locator("summary").click();
    await expect(router.locator("[data-children]")).toContainText("Temperatur Schlafzimmer");
    await expect(router.locator("[data-children]")).toContainText("Taster Wohnzimmer");
});

test("export: the kinds of data ZHA has", async ({ page }) => {
    await open(page, "settings/export");
    const kinds = page.locator("azd-export .kinds label");
    await expect(kinds).toHaveCount(7);
    await expect(kinds.filter({ hasText: /Gruppen|Replay/ })).toHaveCount(0);
    await page.getByRole("button", { name: "Vorschau erstellen" }).click();
    await expect.poll(async () => (await calls(page))[1]["export/create"]).toBe(1);
    await page.goto("/azd/settings/export?mode=ha&zha=mixed");
    await expect(kinds).toHaveCount(9);
});

test("every page is accessible and fits on a phone", async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 390, height: 844 });
    for (const path of PAGES) {
        await open(page, path);
        const axe = await new AxeBuilder({ page }).analyze();
        const found = axe.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
        expect(
            found.map((v) => `${v.id}: ${v.nodes[0]?.html}`),
            path,
        ).toEqual([]);
        const wide = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(wide, path).toBeLessThanOrEqual(0);
    }
});
