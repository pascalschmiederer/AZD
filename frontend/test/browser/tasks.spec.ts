// Browser tests of the page "Aufgaben" with the tab "Verlauf", the task chip on every
// page, cancel, filters, readers, replay, reconnect, a failing focus(), accessibility and
// layout. The fake server answers task/* like the core (tasks-fake.ts). No fixed waits.

import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

const SHOTS = "../tmp/frontend/screenshots";
const HOME = "11111111-1111-4111-8111-111111111111";
const ROUTER = `0x00158d${(3).toString(16).padStart(10, "0")}`;

interface Sent {
    command: string;
    params: Record<string, unknown>;
}
interface TasksApi {
    server: {
        sent: Sent[];
        tasks: { holdReads: boolean; active: Array<{ id: string }>; finish(id: string, state: string): void };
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

const view = (page: Page) => page.locator("azd-tasks");
const headline = (page: Page) => page.getByRole("heading", { level: 1 });

test("running, waiting with reasons, radio, recovered and recent tasks; chip on every page", async ({ page }) => {
    const errors = errorsOf(page);
    await page.goto("/azd/tasks?mode=ha&tasks=demo");
    await expect(headline(page)).toHaveText("Aufgaben");
    await expect(page.getByRole("link", { name: /Laufend und wartend \(3\)/ })).toHaveAttribute("aria-current", "page");
    const v = view(page);
    await expect(v.getByText(/Funk belegt durch „Vom Gerät abrufen“/)).toBeVisible();
    await expect(v.getByText(/2 von 3/)).toBeVisible();
    await expect(v.getByRole("progressbar")).toHaveJSProperty("value", 2);
    await expect(v.getByText(/wartet auf freien Funk · Grund: „Vom Gerät abrufen“ läuft · Platz 1/)).toBeVisible();
    await expect(v.getByText(/wartet auf Aufwachen des Geräts · belegt keinen Funk/)).toBeVisible();
    await expect(v.getByText(/1 Aufgabe wurde durch einen Neustart von AZD abgebrochen/)).toBeVisible();
    await expect(v.getByText(/beantwortet/).first()).toBeVisible();
    // The chip in the header shows the running task and leads here from any page.
    await page
        .getByRole("link", { name: /Übersicht/ })
        .first()
        .click();
    await expect(headline(page)).toHaveText("Übersicht");
    const chip = page.getByRole("link", { name: /Laufende Aufgabe: Vom Gerät abrufen 2\/3 \+2/ });
    await expect(chip).toBeVisible();
    await chip.click();
    await expect(headline(page)).toHaveText("Aufgaben");
    await expect(page).toHaveURL(/\/azd\/tasks(\?|$)/);
    // The navigation shows how many tasks run or wait.
    await expect(page.locator("aside").getByLabel("3 laufend oder wartend")).toBeVisible();
    expect(errors).toEqual([]);
});

test("a read started on the device page runs as a task and lands in the history", async ({ page }) => {
    const errors = errorsOf(page);
    // focus() throws everywhere, also on freshly created buttons; the task still ends.
    await page.addInitScript(() => {
        HTMLElement.prototype.focus = () => {
            throw new Error("focus failed");
        };
    });
    await page.goto(`/azd/devices/${HOME}/${ROUTER}/manage?mode=ha`);
    await page.evaluate(() => {
        (window as unknown as { azdTest: TasksApi }).azdTest.server.tasks.holdReads = true;
    });
    await page.getByRole("button", { name: /Vom Gerät abrufen/ }).click();
    const chip = page.getByRole("link", { name: /Laufende Aufgabe: Vom Gerät abrufen 0\/3/ });
    await expect(chip).toBeVisible();
    await chip.click();
    await expect(
        view(page)
            .getByText(/Vom Gerät abrufen · /)
            .first(),
    ).toBeVisible();
    await page.evaluate(() => {
        const tasks = (window as unknown as { azdTest: TasksApi }).azdTest.server.tasks;
        for (const t of tasks.active) tasks.finish(t.id, "succeeded");
    });
    await expect(chip).toHaveCount(0);
    await expect(view(page).getByText("Gerade läuft keine Aufgabe.", { exact: false })).toBeVisible();
    await view(page).getByRole("link", { name: "Ganzer Verlauf" }).click();
    await expect(page).toHaveURL(/\/azd\/tasks\/history/);
    await expect(view(page).getByText("3/3 beantwortet").first()).toBeVisible();
    await view(page)
        .getByRole("link", { name: /Details zu Vom Gerät abrufen/ })
        .first()
        .click();
    await expect(page).toHaveURL(new RegExp(`/azd/devices/${HOME}/${ROUTER}`));
    expect(errors.filter((e) => !e.includes("focus failed"))).toEqual([]);
});

test("cancel sends once, even on a double click; readers and replay see no cancel", async ({ page }) => {
    await page.goto("/azd/tasks?mode=ha&tasks=demo");
    const cancel = view(page)
        .getByRole("button", { name: /Vom Gerät abrufen .* abbrechen/ })
        .first();
    await cancel.dblclick();
    await expect(view(page).getByText(/abgebrochen \(von Hand\)/)).toBeVisible();
    const sent = await page.evaluate(() => (window as unknown as { azdTest: TasksApi }).azdTest.server.sent);
    expect(sent.filter((s) => s.command === "task/cancel")).toHaveLength(1);
    for (const extra of ["&write=0", "&replay=1"]) {
        await page.goto(`/azd/tasks?mode=ha&tasks=demo${extra}`);
        await expect(view(page).getByText(/2 von 3/)).toBeVisible();
        await expect(view(page).getByRole("button", { name: /abbrechen/ })).toHaveCount(0);
    }
    await expect(
        view(page)
            .getByText(/Replay/)
            .first(),
    ).toBeVisible();
});

test("history: observed Z2M actions hidden by default; filters for errors and kind", async ({ page }) => {
    await page.goto("/azd/tasks/history?mode=ha&tasks=demo");
    const v = view(page);
    await expect(v.getByText("abgebrochen (Neustart)")).toBeVisible();
    await expect(v.getByText(/Coordinator kennt keinen Weg zum Gerät · zstack:0xcd/)).toBeVisible();
    await expect(v.getByText(/Warten auf Funk 5 s/)).toBeVisible();
    await expect(v.getByText(/nur beobachtet/)).toHaveCount(0);
    await v.getByRole("button", { name: "auch Z2M-Oberfläche" }).click();
    await expect(v.getByText(/Z2M-Oberfläche · nur beobachtet · Zeit = Ende/)).toBeVisible();
    await expect(v.getByText("89 Geräte · 483 Verbindungen")).toBeVisible();
    await v.getByRole("button", { name: "nur mit Fehlern" }).click();
    await expect(v.getByText("89 Geräte · 483 Verbindungen")).toHaveCount(0);
    await expect(v.getByText(/Coordinator kennt keinen Weg/)).toBeVisible();
    await v.getByRole("button", { name: "nur mit Fehlern" }).click();
    await v.getByRole("button", { name: "Netzwerkkarte" }).click();
    await expect(v.getByText(/Coordinator kennt keinen Weg/)).toHaveCount(0);
    await expect(v.getByText("89 Geräte · 483 Verbindungen")).toBeVisible();
    await v.getByRole("button", { name: "Alle" }).click();
});

test("after a lost connection the task page is current again without reloading", async ({ page }) => {
    await page.goto("/azd/tasks?mode=ha&tasks=demo");
    await expect(view(page).getByText(/2 von 3/)).toBeVisible();
    await page.evaluate(() => (window as unknown as { azdTest: TasksApi }).azdTest.drop());
    await expect(page.locator("azd-tasks .stale").first()).toBeVisible();
    // Meanwhile the running read ends on the server (its push is lost with the link).
    await page.evaluate(() => {
        const { server } = (window as unknown as { azdTest: TasksApi }).azdTest;
        const running = server.tasks.active[0];
        if (running) server.tasks.finish(running.id, "succeeded");
    });
    await page.evaluate(() => (window as unknown as { azdTest: TasksApi }).azdTest.restore());
    await expect(page.locator("azd-tasks .stale")).toHaveCount(0);
    await expect(page.getByRole("link", { name: /Laufend und wartend \(2\)/ })).toBeVisible();
});

test("HA panel shows the tasks page", async ({ page }) => {
    await page.goto("/azd/tasks?mode=ha&tasks=demo");
    await expect(headline(page)).toHaveText("Aufgaben");
    await expect(view(page).getByText(/2 von 3/)).toBeVisible();
});

for (const scheme of ["light", "dark"] as const) {
    test(`tasks: no serious accessibility findings (${scheme})`, async ({ page }) => {
        await page.emulateMedia({ colorScheme: scheme });
        for (const path of ["/azd/tasks", "/azd/tasks/history"]) {
            await page.goto(`${path}?mode=ha&hatheme=system&tasks=demo`);
            await expect(view(page).locator("azd-card").first()).toBeVisible();
            const result = await new AxeBuilder({ page }).analyze();
            const serious = result.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
            expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
        }
    });
}

for (const width of [360, 390, 768, 1440]) {
    test(`tasks layout at ${width} px: nothing overflows`, async ({ page, browserName }) => {
        await page.setViewportSize({ width, height: 900 });
        for (const scheme of ["light", "dark"] as const) {
            await page.emulateMedia({ colorScheme: scheme });
            for (const [path, name] of [
                ["/azd/tasks", "aufgaben"],
                ["/azd/tasks/history", "verlauf"],
            ]) {
                await page.goto(`${path}?mode=ha&hatheme=system&tasks=demo`);
                await expect(view(page).locator("azd-card").first()).toBeVisible();
                await expect(page.getByText("Wird geladen")).toHaveCount(0);
                const overflow = await page.evaluate(() => {
                    const root = document.querySelector("azd-panel")?.shadowRoot?.querySelector("azd-app")?.shadowRoot;
                    const content = root?.querySelector(".content") as HTMLElement | null;
                    return {
                        page: document.documentElement.scrollWidth - document.documentElement.clientWidth,
                        content: content ? content.scrollWidth - content.clientWidth : 0,
                    };
                });
                expect(overflow.page, `${name} page`).toBeLessThanOrEqual(0);
                expect(overflow.content, `${name} content`).toBeLessThanOrEqual(0);
                await expect(page.getByRole("button", { name: "Aktualisieren" })).toBeInViewport();
                if (browserName === "chromium") {
                    await page.screenshot({ path: `${SHOTS}/${name}-${width}-${scheme}.png`, fullPage: true });
                }
            }
        }
    });
}
