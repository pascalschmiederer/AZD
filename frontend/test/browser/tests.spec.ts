// Browser tests of the page "Tests" (start, refusals, results, wake-up queue,
// background switch, failure codes), "Test starten" on the device page, readers and
// replay, reconnect, a failing focus(), accessibility and layout. The fake server answers
// test/* like the core (tests-fake.ts). No fixed waits.

import AxeBuilder from "@axe-core/playwright";
import { expect, type Locator, type Page, test } from "@playwright/test";

const SHOTS = "../tmp/frontend/screenshots";
const HOME = "11111111-1111-4111-8111-111111111111";
const id = (i: number) => `0x00158d${i.toString(16).padStart(10, "0")}`;

interface TestsApi {
    server: {
        activeTests: {
            sent: Array<{ command: string; params: Record<string, unknown> }>;
            hold: boolean;
            retryAt: number | null;
            waited: number;
            noValue: string[];
            collector: boolean;
            readChannel: boolean;
            channelLost: boolean;
            end(id: string): void;
        };
        tasks: { active: Array<{ id: string; type: string }> };
    };
    drop(): void;
    restore(): void;
}

function errorsOf(page: Page): string[] {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
        if (message.type() === "error") errors.push(message.text());
    });
    return errors;
}

const view = (page: Page) => page.locator("azd-tests");
const headline = (page: Page) => page.getByRole("heading", { level: 1 });
const api = (page: Page) =>
    page.evaluate(() => (window as unknown as { azdTest: TestsApi }).azdTest.server.activeTests.sent);

/** Pick one device in the list of the start card. */
const choose = (v: Locator, ieee: string) => v.locator(`azd-device-picker li[data-ieee="${ieee}"] input`).check();

test("router test result: answers, codes, probably offline, failure counts; navigation entry", async ({ page }) => {
    const errors = errorsOf(page);
    await page.goto("/azd/overview?mode=ha&tests=demo");
    await page.locator("aside").getByRole("link", { name: "Tests" }).click();
    await expect(headline(page)).toHaveText("Tests");
    const v = view(page);
    await expect(v.getByRole("heading", { name: /Ergebnis · Routertest · alle Router/ })).toBeVisible();
    await expect(v.getByText("12/15").first()).toBeVisible();
    await expect(
        v.getByText(/NWK_NO_ROUTE \(0xcd\) · Der Coordinator kennt keinen Weg zum Gerät · vermutlich offline/),
    ).toBeVisible();
    await expect(v.getByRole("heading", { name: "Fehlercodes der letzten 7 Tage" })).toBeVisible();
    await expect(v.getByText("NWK_NO_ROUTE (0xcd) × 3")).toBeVisible();
    // A coordinator status AZD does not know: named by its stack, explained as such.
    const unknown = v.getByText("Z-Stack (0xc2) × 1");
    await expect(unknown).toBeVisible();
    await expect(unknown).toHaveAttribute("title", "Status des Coordinators, den AZD nicht kennt (Code in Klammern)");
    await expect(v.getByText("Funk frei")).toBeVisible();
    // An older result opens by its link; the URL carries the task.
    await v.getByRole("listitem").filter({ hasText: "Gerätetest" }).getByRole("link").click();
    await expect(page).toHaveURL(/\/azd\/tests\/t\d+/);
    await expect(v.getByRole("heading", { name: /Ergebnis · Gerätetest/ })).toBeVisible();
    await expect(v.locator("p").filter({ hasText: "Ergebnis 3/3" })).toContainText(/Median 84/);
    expect(errors).toEqual([]);
});

test("device test starts once, shows progress, ends with a result (focus() failing)", async ({ page }) => {
    const errors = errorsOf(page);
    await page.addInitScript(() => {
        HTMLElement.prototype.focus = () => {
            throw new Error("focus failed");
        };
    });
    await page.goto("/azd/tests?mode=ha");
    const v = view(page);
    await choose(v, id(3));
    await v.getByRole("button", { name: /Test starten/ }).click();
    await expect(page).toHaveURL(/\/azd\/tests\/t\d+/);
    await expect(v.getByRole("heading", { name: "Laufende Tests" })).toBeVisible();
    await expect(v.getByRole("button", { name: /Gerätetest .* abbrechen/ })).toBeVisible();
    // The start notice follows the task (real test 2026-12-23).
    await expect(v.locator("p.action-status")).toContainText("Test läuft");
    const sent = await api(page);
    expect(sent.filter((s) => s.command === "test/device/start")).toEqual([
        { command: "test/device/start", params: { instance_id: HOME, ieee: id(3) } },
    ]);
    await page.evaluate(() => {
        const { server } = (window as unknown as { azdTest: TestsApi }).azdTest;
        for (const t of server.tasks.active) server.activeTests.end(t.id);
    });
    await expect(v.getByRole("heading", { name: "Laufende Tests" })).toHaveCount(0);
    await expect(v.locator("p").filter({ hasText: "Ergebnis 3/3" })).toContainText(/Median 88/);
    await expect(v.locator("p.action-status")).toContainText("Test fertig");
    expect(errors.filter((e) => !e.includes("focus failed"))).toEqual([]);
});

test("device without a readable value: needs the collector, then the basic read", async ({ page }) => {
    const errors = errorsOf(page);
    await page.goto("/azd/tests?mode=ha");
    await page.evaluate((repeater) => {
        (window as unknown as { azdTest: TestsApi }).azdTest.server.activeTests.noValue = [repeater];
    }, id(6));
    const v = view(page);
    await choose(v, id(6));
    await v.getByRole("button", { name: /Test starten/ }).click();
    await expect(
        v.getByText("Das Gerät hat keinen abfragbaren Wert. Testen geht nur mit installiertem Sammler."),
    ).toBeVisible();
    await page.evaluate(() => {
        (window as unknown as { azdTest: TestsApi }).azdTest.server.activeTests.collector = true;
    });
    await v.getByRole("button", { name: /Test starten/ }).click();
    await expect(page).toHaveURL(/\/azd\/tests\/t\d+/);
    await page.evaluate(() => {
        const { server } = (window as unknown as { azdTest: TestsApi }).azdTest;
        for (const t of server.tasks.active) server.activeTests.end(t.id);
    });
    await expect(v.locator("p").filter({ hasText: "Ergebnis 3/3" })).toContainText(/Median 30/);
    await expect(v.getByText(/Grundabfrage über Zigbee2MQTT, weil das Gerät keinen anderen Wert hat/)).toBeVisible();
    expect(errors).toEqual([]);
});

test("query way is visible: the collector's read channel, otherwise the fallback", async ({ page }) => {
    const errors = errorsOf(page);
    await page.goto("/azd/tests?mode=ha");
    const v = view(page);
    const end = async () => {
        await page.waitForFunction(
            () => (window as unknown as { azdTest: TestsApi }).azdTest.server.tasks.active.length > 0,
        );
        await page.evaluate(() => {
            const { server } = (window as unknown as { azdTest: TestsApi }).azdTest;
            for (const t of server.tasks.active) server.activeTests.end(t.id);
        });
    };
    // Without the channel: /get as fallback, in the result and in the explanation.
    await expect(v.getByText(/Abfrageweg: z2m_get/)).toBeVisible();
    await choose(v, id(3));
    await v.getByRole("button", { name: /Test starten/ }).click();
    await expect(v.getByRole("heading", { name: "Laufende Tests" })).toBeVisible();
    await end();
    await expect(v.getByText(/Fallback ohne Abfragekanal: ein Wert über Zigbee2MQTT/)).toBeVisible();
    // With the channel: named as such, no fallback line.
    await page.evaluate(() => {
        (window as unknown as { azdTest: TestsApi }).azdTest.server.activeTests.readChannel = true;
    });
    await v.getByRole("button", { name: /Erneut testen/ }).click();
    await end();
    await expect(v.locator("p").filter({ hasText: "Ergebnis 3/3" })).toContainText(/Median 20/);
    await expect(v.getByText(/Abgefragt über den Abfragekanal des Sammlers/)).toBeVisible();
    await expect(v.getByText(/Abgefragt als Fallback/)).toHaveCount(0);
    await expect(v.getByText(/Abfrageweg: Sammler\./)).toBeVisible();
    // The channel falls silent: the switch to the fallback is named.
    await page.evaluate(() => {
        (window as unknown as { azdTest: TestsApi }).azdTest.server.activeTests.channelLost = true;
    });
    await v.getByRole("button", { name: /Erneut testen/ }).click();
    await end();
    await expect(v.getByText(/hat in diesem Lauf nicht geantwortet; ab da lief es über den Fallback/)).toBeVisible();
    await expect(v.getByText(/Fallback ohne Abfragekanal: ein Wert/)).toBeVisible();
    expect(errors).toEqual([]);
});

test("refusals: router test too soon with time; already running", async ({ page }) => {
    await page.goto("/azd/tests?mode=ha");
    const v = view(page);
    await expect(v.getByText("Funk frei")).toBeVisible();
    // The lock is set on the server after the page loaded: the core refuses with a time.
    await page.evaluate(() => {
        (window as unknown as { azdTest: TestsApi }).azdTest.server.activeTests.retryAt = Date.now() + 120_000;
    });
    await v.getByRole("button", { name: /^Router testen/ }).click();
    await v.getByRole("button", { name: /Test starten/ }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Test starten" }).click();
    await expect(v.getByText(/Nächster Routertest ab/).first()).toBeVisible();
    await v.getByRole("button", { name: /Gerät testen/ }).click();
    await choose(v, id(6));
    await v.getByRole("button", { name: /Test starten/ }).click();
    await expect(page).toHaveURL(/\/azd\/tests\/t\d+/);
    await v.getByRole("button", { name: /Test starten/ }).click();
    await expect(v.getByText(/Läuft schon: „Gerätetest“/)).toBeVisible();
});

test("router test with chosen routers; the running query shows its waited time and the late wait", async ({ page }) => {
    await page.goto("/azd/tests?mode=ha");
    await page.evaluate(() => {
        (window as unknown as { azdTest: TestsApi }).azdTest.server.activeTests.waited = 12_000;
    });
    const v = view(page);
    await v.getByRole("button", { name: /^Router testen/ }).click();
    await expect(v.getByText("9 Router werden nacheinander abgefragt.")).toBeVisible();
    const picker = v.locator("azd-device-picker");
    const boxes = picker.getByRole("checkbox");
    // Routers only (mains powered), no end devices.
    await expect(boxes.first()).toBeVisible();
    await expect(picker.locator("li").filter({ hasText: "Router" })).toHaveCount(await boxes.count());
    await expect(picker.getByText("Endgerät")).toHaveCount(0);
    await boxes.nth(0).check();
    await boxes.nth(1).check();
    await expect(v.getByText("2 ausgewählte Router werden nacheinander abgefragt.")).toBeVisible();
    await v.getByRole("button", { name: /Test starten/ }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Test starten" }).click();
    await expect(page).toHaveURL(/\/azd\/tests\/t\d+/);
    const start = (await api(page)).filter((s) => s.command === "test/network/start");
    expect(start).toHaveLength(1);
    const ieees = start[0]?.params.ieees as string[];
    expect(ieees).toHaveLength(2);
    expect(ieees.every((i) => Number.parseInt(i.slice(-4), 16) % 3 === 0)).toBe(true);
    const line = v.locator("li").filter({ hasText: "Routertest · 2 Router" }).locator(".line").first();
    await expect(line).toContainText(
        /Abfrage 1\/3 an .* keine Antwort im Zeitlimit .* wartet seit 1\d s, noch höchstens \d+ s auf eine späte Meldung/,
    );
    // The waited time ticks without new data from the server.
    const before = await line.textContent();
    await expect(line).not.toHaveText(before ?? "", { timeout: 3000 });
    // A router reported offline before the start has no late wait.
    await page.evaluate(() => {
        const { server } = (window as unknown as { azdTest: TestsApi }).azdTest;
        for (const t of server.tasks.active) server.activeTests.end(t.id);
    });
    await v.getByRole("button", { name: /Gerät testen/ }).click();
    await choose(v, id(9));
    await v.getByRole("button", { name: /Test starten/ }).click();
    const device = v
        .locator("li")
        .filter({ hasText: /Gerätetest/ })
        .locator(".line")
        .first();
    await expect(device).toContainText(/Abfrage 1\/3 an .* wartet seit 1\d s auf Antwort \(Zeitlimit/);
    await expect(device).not.toContainText("späte Meldung");
});

test("wake-up test from the device page waits without radio and can be cancelled", async ({ page }) => {
    const errors = errorsOf(page);
    await page.goto(`/azd/devices/${HOME}/${id(1)}/manage?mode=ha`);
    // A battery device can be asked at once, too.
    await expect(page.getByRole("button", { name: /^Gerät testen\s+aktiv$/ })).toBeVisible();
    await page.getByRole("button", { name: /^Wake-up-Test\s+aktiv$/ }).click();
    await expect(page.getByText("Wake-up-Test wartet auf das Gerät …")).toBeVisible();
    await page.getByRole("link", { name: "Testergebnis" }).click();
    const v = view(page);
    await expect(v.getByText(/Probe 1\/3: wartet auf Aufwachen · belegt keinen Funk/).first()).toBeVisible();
    await expect(v.getByText(/Wartende Geräte: 1 von höchstens 5/).first()).toBeVisible();
    await page.goBack();
    await page.getByRole("button", { name: "Wake-up-Test abbrechen" }).click();
    await expect(page.getByRole("button", { name: /^Wake-up-Test\s+aktiv$/ })).toBeVisible();
    expect((await api(page)).some((s) => s.command === "test/wake/cancel")).toBe(true);
    expect(errors).toEqual([]);
});

test("background checks switch, routing tables and e2e need a click; readers and replay start nothing", async ({
    page,
}) => {
    await page.goto("/azd/tests?mode=ha");
    const v = view(page);
    await expect(v.getByText(/ausgeschaltet/)).toBeVisible();
    await v.getByRole("checkbox", { name: "Geräte im Hintergrund prüfen" }).check();
    await expect(v.getByText(/pausiert: Netz kommt nach dem Start zur Ruhe/)).toBeVisible();
    await v.getByRole("button", { name: /Routing-Tabellen abfragen/ }).click();
    await page.getByRole("button", { name: "Abbrechen" }).click();
    const sent = await api(page);
    expect(sent.map((s) => s.command)).toEqual(["operations/settings/update"]);
    for (const extra of ["&write=0", "&replay=1"]) {
        await page.goto(`/azd/tests?mode=ha&tests=demo${extra}`);
        await expect(view(page).getByText("12/15").first()).toBeVisible();
        await expect(view(page).getByRole("button", { name: /Test starten|Ende-zu-Ende|Routing/ })).toHaveCount(0);
        await expect(view(page).getByRole("checkbox")).toBeDisabled();
    }
});

test("a slow step back of the confirmation does not undo the change to the started test", async ({ page }) => {
    await page.goto("/azd/tests?mode=ha");
    await page.evaluate(() => {
        const back = history.back.bind(history);
        history.back = () => void setTimeout(back, 400);
    });
    await view(page)
        .getByRole("button", { name: /^Router testen/ })
        .click();
    await view(page)
        .getByRole("button", { name: /Test starten/ })
        .click();
    await page.getByRole("dialog").getByRole("button", { name: "Test starten" }).click();
    await expect(page).toHaveURL(/\/azd\/tests\/t\d+/);
    await page.waitForTimeout(600);
    await expect(page).toHaveURL(/\/azd\/tests\/t\d+/);
});

test("after a lost connection the tests page is current again without reloading", async ({ page }) => {
    await page.goto("/azd/tests?mode=ha");
    await choose(view(page), id(3));
    await view(page)
        .getByRole("button", { name: /Test starten/ })
        .click();
    await expect(view(page).getByRole("heading", { name: "Laufende Tests" })).toBeVisible();
    await page.evaluate(() => (window as unknown as { azdTest: TestsApi }).azdTest.drop());
    await page.evaluate(() => {
        const { server } = (window as unknown as { azdTest: TestsApi }).azdTest;
        for (const t of server.tasks.active) server.activeTests.end(t.id);
    });
    await page.evaluate(() => (window as unknown as { azdTest: TestsApi }).azdTest.restore());
    await expect(view(page).getByRole("heading", { name: "Laufende Tests" })).toHaveCount(0);
});

test("HA panel shows the tests page", async ({ page }) => {
    await page.goto("/azd/tests?mode=ha&tests=demo");
    await expect(headline(page)).toHaveText("Tests");
    await expect(view(page).getByText("12/15").first()).toBeVisible();
});

for (const scheme of ["light", "dark"] as const) {
    test(`tests: no serious accessibility findings (${scheme})`, async ({ page }) => {
        await page.emulateMedia({ colorScheme: scheme });
        await page.goto("/azd/tests?mode=ha&hatheme=system&tests=demo");
        await expect(view(page).locator("azd-card").first()).toBeVisible();
        await expect(view(page).getByText("12/15").first()).toBeVisible();
        const result = await new AxeBuilder({ page }).analyze();
        const serious = result.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
        expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
    });
}

for (const width of [360, 390, 768, 1440]) {
    test(`tests layout at ${width} px: nothing overflows`, async ({ page, browserName }) => {
        await page.setViewportSize({ width, height: 900 });
        for (const scheme of ["light", "dark"] as const) {
            await page.emulateMedia({ colorScheme: scheme });
            await page.goto("/azd/tests?mode=ha&hatheme=system&tests=demo");
            await expect(view(page).getByText("12/15").first()).toBeVisible();
            await expect(page.getByText("Wird geladen")).toHaveCount(0);
            const overflow = await page.evaluate(() => {
                const root = document.querySelector("azd-panel")?.shadowRoot?.querySelector("azd-app")?.shadowRoot;
                const content = root?.querySelector(".content") as HTMLElement | null;
                return {
                    page: document.documentElement.scrollWidth - document.documentElement.clientWidth,
                    content: content ? content.scrollWidth - content.clientWidth : 0,
                };
            });
            expect(overflow.page, "page").toBeLessThanOrEqual(0);
            expect(overflow.content, "content").toBeLessThanOrEqual(0);
            if (browserName === "chromium")
                await page.screenshot({ path: `${SHOTS}/tests-${width}-${scheme}.png`, fullPage: true });
        }
    });
}

test("the start card looks the same for every test: button in place, one list with search", async ({ page }) => {
    for (const width of [390, 1280]) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto("/azd/tests?mode=ha");
        const v = view(page);
        const button = v.getByRole("button", { name: /^Test starten/ });
        const places: Array<[number, number]> = [];
        for (const kind of [/^Gerät testen/, /^Router testen/, /^Wake-up-Test/]) {
            await v.getByRole("button", { name: kind }).first().click();
            await expect(v.locator("azd-device-picker")).toHaveCount(1);
            await expect(v.locator("azd-device-picker").getByRole("searchbox")).toBeVisible();
            const box = await button.boundingBox();
            places.push([Math.round(box?.x ?? -1), Math.round(box?.y ?? -1)]);
        }
        expect(new Set(places.map(String)).size, `button at ${width} px: ${places}`).toBe(1);
        // Nothing is chosen for the user; the device test offers battery devices too.
        await v
            .getByRole("button", { name: /^Gerät testen/ })
            .first()
            .click();
        await expect(button).toBeDisabled();
        const all = await v.locator("azd-device-picker li").count();
        await v
            .getByRole("button", { name: /^Wake-up-Test/ })
            .first()
            .click();
        const battery = await v.locator("azd-device-picker li").count();
        expect(battery).toBeGreaterThan(0);
        expect(all).toBeGreaterThan(battery);
        await v.locator("azd-device-picker input[type=radio]").first().check();
        await expect(button).toBeEnabled();
    }
});
