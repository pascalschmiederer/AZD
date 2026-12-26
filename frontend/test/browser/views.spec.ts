// Follow-up tests of the shared criteria 3 and 5-7 for every view: one parametrized
// test over all navigation targets instead of one per view. HA under a dark and a user-defined theme, prefers-reduced-motion, keyboard
// and focus, safe area with and without a padded container. No fixed waiting.

import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

const SHOTS = "../tmp/t006a/screens";
const HOME = "11111111-1111-4111-8111-111111111111";
const DEVICE = "0x00158d0000000004";

/** Every navigation target below the base path. */
const VIEWS: ReadonlyArray<{ path: string; name: string }> = [
    { path: "/", name: "uebersicht" },
    { path: "/devices", name: "geraete" },
    { path: "/devices/groups", name: "gruppen" },
    { path: "/devices/bindings", name: "bindings" },
    { path: `/devices/${HOME}/${DEVICE}`, name: "geraet" },
    { path: `/devices/${HOME}/${DEVICE}/manage`, name: "geraet-verwaltung" },
    { path: "/diagnosis", name: "diagnose" },
    { path: "/diagnosis/routers", name: "router" },
    { path: "/diagnosis/coordinator", name: "coordinator" },
    { path: "/diagnosis/profiles", name: "profile" },
    { path: "/performance", name: "performance" },
    { path: "/map", name: "karte" },
    { path: "/radio", name: "funk" },
    { path: "/events", name: "ereignisse" },
    { path: "/tasks", name: "aufgaben" },
    { path: "/tasks/history", name: "verlauf" },
    { path: "/tests", name: "tests" },
    { path: "/log", name: "z2m-log" },
    { path: "/settings/instances", name: "instanzen" },
    { path: "/settings/storage", name: "speicher" },
    { path: "/settings/export", name: "export" },
    { path: "/settings/system", name: "system" },
];

/** The view has rendered and nothing is loading any more. */
async function ready(page: Page): Promise<void> {
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByText("Wird geladen")).toHaveCount(0);
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
}

async function seriousFindings(page: Page): Promise<string[]> {
    const result = await new AxeBuilder({ page }).analyze();
    return result.violations
        .filter((v) => v.impact === "serious" || v.impact === "critical")
        .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
}

/** Colours the panel really uses, next to the theme's own values resolved by the browser. */
function themeColours(page: Page) {
    return page.evaluate(() => {
        const probe = document.createElement("div");
        probe.style.background = "var(--primary-background-color)";
        probe.style.color = "var(--primary-text-color)";
        document.body.append(probe);
        const expected = getComputedStyle(probe);
        const want = { background: expected.backgroundColor, text: expected.color };
        probe.remove();
        const app = document.querySelector("azd-panel")?.shadowRoot?.querySelector("azd-app");
        const heading = app?.shadowRoot?.querySelector("header h1");
        return {
            want,
            got: {
                background: app ? getComputedStyle(app).backgroundColor : "",
                text: heading ? getComputedStyle(heading).color : "",
            },
        };
    });
}

for (const view of VIEWS) {
    test(`HA dark and custom theme: ${view.name}`, async ({ page, browserName }) => {
        for (const theme of ["dark", "custom"] as const) {
            await page.goto(`/azd${view.path}?mode=ha&hatheme=${theme}`);
            await ready(page);
            const colours = await themeColours(page);
            expect(colours.got, `${theme}: the panel follows the HA theme`).toEqual(colours.want);
            expect(await seriousFindings(page), theme).toEqual([]);
            if (browserName === "chromium") {
                await page.screenshot({ path: `${SHOTS}/ha-${theme}-${view.name}.png`, fullPage: true });
            }
        }
    });
}

/** Background of the contrast-checked test themes (harness, &hatheme=system). */
const SYSTEM_BACKGROUND = { light: "rgb(245, 247, 250)", dark: "rgb(17, 20, 23)" };

for (const view of VIEWS) {
    test(`HA theme following the system setting, light and dark: ${view.name}`, async ({ page }) => {
        for (const system of ["light", "dark"] as const) {
            await page.emulateMedia({ colorScheme: system });
            await page.goto(`/azd${view.path}?mode=ha&hatheme=system`);
            await ready(page);
            const background = await page.evaluate(() => {
                const app = document.querySelector("azd-panel")?.shadowRoot?.querySelector("azd-app");
                return app ? getComputedStyle(app).backgroundColor : "";
            });
            expect(background, system).toBe(SYSTEM_BACKGROUND[system]);
            expect(await seriousFindings(page), system).toEqual([]);
        }
    });
}

/** Elements that animate or would animate on a change, across all shadow roots. */
function movingElements(page: Page) {
    return page.evaluate(() => {
        const found: string[] = [];
        const seconds = (value: string) => value.split(",").some((part) => Number.parseFloat(part) > 0);
        const walk = (root: Document | ShadowRoot) => {
            for (const element of root.querySelectorAll("*")) {
                const style = getComputedStyle(element);
                const running = element.getAnimations().filter((a) => a.playState === "running");
                if (
                    running.length > 0 ||
                    (style.animationName !== "none" && seconds(style.animationDuration)) ||
                    seconds(style.transitionDuration)
                ) {
                    found.push(`${element.localName}.${element.getAttribute("class") ?? ""}`);
                }
                if (element.shadowRoot) walk(element.shadowRoot);
            }
        };
        walk(document);
        return found;
    });
}

/** Visible elements that react to a click (pointer cursor) but cannot get the keyboard focus. */
function mouseOnlyElements(page: Page) {
    return page.evaluate(() => {
        const found: string[] = [];
        const focusable = (element: Element) =>
            element.matches("a[href], button, input, select, textarea, summary, [tabindex]") &&
            !element.matches(":disabled, [tabindex='-1']");
        const parentOf = (element: Element): Element | null =>
            element.parentElement ?? ((element.getRootNode() as ShadowRoot).host as Element | undefined) ?? null;
        // The map's nodes are a pointer shortcut; the search field selects them by keyboard.
        const alternative = new Set(["azd-map-canvas"]);
        const covered = (element: Element) => {
            for (let current: Element | null = element; current; current = parentOf(current)) {
                if (focusable(current) || current.localName === "label" || alternative.has(current.localName))
                    return true;
            }
            return element.querySelector("a[href], button, input, select, [tabindex]") !== null;
        };
        const walk = (root: Document | ShadowRoot) => {
            for (const element of root.querySelectorAll("*")) {
                const rect = element.getBoundingClientRect();
                const visible = rect.width > 0 && rect.height > 0;
                const disabled = element.closest(":disabled") !== null;
                if (visible && !disabled && getComputedStyle(element).cursor === "pointer" && !covered(element)) {
                    found.push(`${element.localName}.${element.getAttribute("class") ?? ""}`);
                }
                if (element.shadowRoot) walk(element.shadowRoot);
            }
        };
        walk(document);
        return [...new Set(found)];
    });
}

/** The element that has the keyboard focus, through all shadow roots, and how it shows it. */
function focused(page: Page) {
    return page.evaluate(() => {
        let element: Element | null = document.activeElement;
        while (element?.shadowRoot?.activeElement) element = element.shadowRoot.activeElement;
        if (!element || element === document.body) return null;
        const style = getComputedStyle(element);
        const rect = element.getBoundingClientRect();
        let indicator =
            (style.outlineStyle !== "none" && Number.parseFloat(style.outlineWidth) > 0) || style.boxShadow !== "none";
        // SVG shapes (map nodes) show the focus with their stroke: compare it with the unfocused state.
        if (!indicator && element instanceof SVGElement) {
            const strokes = () =>
                [...element.querySelectorAll("*")].map((child) => {
                    const own = getComputedStyle(child);
                    return `${own.stroke} ${own.strokeWidth}`;
                });
            const withFocus = strokes();
            (element as SVGElement).blur();
            const without = strokes();
            (element as SVGElement).focus();
            indicator = withFocus.some((value, index) => value !== without[index]);
        }
        return {
            name: `${element.localName}.${element.getAttribute("class") ?? ""}`,
            indicator,
            visible: rect.width > 0 && rect.height > 0,
        };
    });
}

for (const view of VIEWS) {
    test(`keyboard, focus and reduced motion: ${view.name}`, async ({ page }) => {
        await page.emulateMedia({ reducedMotion: "reduce" });
        await page.goto(`/azd${view.path}?mode=ha&hatheme=system`);
        await ready(page);
        expect(await mouseOnlyElements(page), "everything clickable is reachable with the keyboard").toEqual([]);
        // Every stop of the tab order is visible and shows where the focus is.
        const stops: string[] = [];
        for (let step = 0; step < 25; step++) {
            await page.keyboard.press("Tab");
            const now = await focused(page);
            if (!now) break;
            expect(now.visible, `${now.name} is visible`).toBe(true);
            expect(now.indicator, `${now.name} shows the focus`).toBe(true);
            stops.push(now.name);
        }
        expect(stops.length, "the view can be reached with Tab").toBeGreaterThan(0);
        // Reduced motion: nothing moves, also not while the data is being refreshed.
        await page.getByRole("button", { name: "Aktualisieren" }).first().click();
        expect(await movingElements(page)).toEqual([]);
        await ready(page);
        expect(await movingElements(page)).toEqual([]);
    });
}

test("the refresh button triggers exactly once with Enter and with Space (F-511)", async ({ page }) => {
    await page.goto("/azd/?mode=ha");
    await ready(page);
    const calls = () =>
        page.evaluate(
            () =>
                (window as unknown as { azdTest: { server: { calls: Record<string, number> } } }).azdTest.server.calls[
                    "system/status"
                ] ?? 0,
        );
    const button = page.getByRole("button", { name: "Aktualisieren" }).first();
    for (const key of ["Enter", "Space"]) {
        const before = await calls();
        await button.focus();
        await page.keyboard.press(key);
        await expect.poll(calls).toBe(before + 1);
        await ready(page);
        expect(await calls()).toBe(before + 1);
    }
});

/** Distance of the header's content from the top and of the content's end (phones: of the bottom bar) from the bottom. */
function insets(page: Page) {
    return page.evaluate(() => {
        const host = document.querySelector("azd-panel");
        const app = host?.shadowRoot?.querySelector("azd-app");
        const header = app?.shadowRoot?.querySelector("header");
        const content = app?.shadowRoot?.querySelector(".content");
        if (!header || !content) return null;
        const top = header.getBoundingClientRect().top + Number.parseFloat(getComputedStyle(header).paddingTop);
        // Phones: the bottom bar carries the bottom inset and sits flush at the bottom.
        const bar = app?.shadowRoot?.querySelector<HTMLElement>(".bottom-nav");
        const barShown = bar && getComputedStyle(bar).display !== "none";
        const bottom = barShown
            ? window.innerHeight -
              bar.getBoundingClientRect().bottom +
              Number.parseFloat(getComputedStyle(bar).paddingBottom) +
              Number.parseFloat(getComputedStyle(content).paddingBottom)
            : window.innerHeight -
              content.getBoundingClientRect().bottom +
              Number.parseFloat(getComputedStyle(content).paddingBottom);
        // Whole pixels: layout engines round sub-pixel positions differently.
        return {
            top: Math.round(top),
            bottom: Math.round(bottom),
            overflow: document.documentElement.scrollHeight - document.documentElement.clientHeight,
        };
    });
}

for (const width of [390, 1440]) {
    for (const setup of [
        { name: "HA, padded container", url: "/azd/?mode=ha&container=padded" },
        { name: "HA, container padded later", url: "/azd/?mode=ha&container=late" },
        { name: "HA, container padded by a style sheet", url: "/azd/?mode=ha&container=sheet" },
        { name: "HA, plain container", url: "/azd/?mode=ha" },
    ]) {
        test(`safe area applied exactly once at ${width} px: ${setup.name} (K-048)`, async ({ page }) => {
            await page.setViewportSize({ width, height: 800 });
            for (const safe of [0, 40]) {
                await page.goto(`${setup.url}&safe=${safe}`);
                await ready(page);
                if (setup.url.includes("container=")) {
                    // Late or style-sheet padding: measure only once HA's container is padded.
                    await expect
                        .poll(() =>
                            page.evaluate(() => {
                                const c = document.getElementById("ha-container");
                                return c ? getComputedStyle(c).paddingTop : "";
                            }),
                        )
                        .toBe(`${safe}px`);
                }
                // Header padding 8 px plus the top inset; content padding 24 px plus the bottom inset.
                await expect.poll(() => insets(page)).toEqual({ top: 8 + safe, bottom: 24 + safe / 2, overflow: 0 });
            }
        });
    }
}
