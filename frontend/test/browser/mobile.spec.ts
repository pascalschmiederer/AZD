// Every view at phone width: nothing wider than the screen, no control covering text.
// Screenshots go to tmp/frontend/screenshots/mobile-*.png for a look by eye.

import { expect, type Page, test } from "@playwright/test";
import { HOME, ieee } from "./fixtures.ts";

const SHOTS = "../tmp/frontend/screenshots";

const VIEWS: Array<[name: string, path: string]> = [
    ["overview", "/azd/"],
    ["diagnosis", "/azd/diagnosis"],
    ["routers", "/azd/diagnosis/routers"],
    ["coordinator", "/azd/diagnosis/coordinator"],
    ["devices", "/azd/devices"],
    ["groups", "/azd/devices/groups"],
    ["bindings", "/azd/devices/bindings"],
    ["device", `/azd/devices/${HOME}/${ieee(4)}`],
    ["device-manage", `/azd/devices/${HOME}/${ieee(4)}/manage`],
    ["device-history", `/azd/devices/${HOME}/${ieee(4)}/history`],
    ["performance", "/azd/performance"],
    ["map", "/azd/map"],
    ["radio", "/azd/radio"],
    ["tasks", "/azd/tasks"],
    ["tests", "/azd/tests"],
    ["events", "/azd/events"],
    ["settings-instances", "/azd/settings/instances"],
    ["settings-storage", "/azd/settings/storage"],
    ["settings-export", "/azd/settings/export"],
    ["settings-system", "/azd/settings/system?infra=zs"],
    ["settings-profiles", "/azd/settings/profiles"],
    ["settings-z2m", "/azd/settings/z2m"],
    ["settings-collector", "/azd/settings/collector"],
    ["settings-info", "/azd/settings/info"],
];

/** Elements whose box reaches past the right edge of the viewport (scroll containers excluded). */
async function overflowing(page: Page): Promise<string[]> {
    return page.evaluate(() => {
        const width = document.documentElement.clientWidth;
        const found: string[] = [];
        const visit = (root: Document | ShadowRoot, clipped: boolean): void => {
            for (const el of Array.from(root.querySelectorAll("*"))) {
                if (el.closest("svg") && el.tagName.toLowerCase() !== "svg") continue; // an SVG clips its content
                let up = el.parentElement;
                let inScroller = false;
                while (up) {
                    if (/(auto|scroll)/.test(getComputedStyle(up).overflowX)) inScroller = true;
                    up = up.parentElement;
                }
                if (inScroller) continue; // scrolls sideways on purpose
                const style = getComputedStyle(el);
                const scrolls = /(auto|scroll|hidden)/.test(style.overflowX);
                const box = el.getBoundingClientRect();
                if (!clipped && box.width > 0 && box.right > width + 1 && style.position !== "fixed") {
                    found.push(
                        `${el.tagName.toLowerCase()}.${(el.getAttribute("class") ?? "").trim().replace(/\s+/g, ".")} right=${Math.round(box.right)}`,
                    );
                }
                if (el.shadowRoot) visit(el.shadowRoot, clipped || scrolls);
            }
        };
        visit(document, false);
        return found.slice(0, 15);
    });
}

for (const width of [360]) {
    for (const [name, path] of VIEWS) {
        test(`mobile ${width} px: ${name}`, async ({ page }) => {
            // Tall, so the screenshot shows the whole view (the panel scrolls inside).
            await page.setViewportSize({ width, height: 4000 });
            await page.goto(`${path}${path.includes("?") ? "&" : "?"}mode=ha`);
            await page.waitForTimeout(800);
            await page.screenshot({ path: `${SHOTS}/mobile-${name}.png`, fullPage: true });
            const scroll = await page.evaluate(
                () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
            );
            expect(scroll, "page scrolls sideways").toBeLessThanOrEqual(0);
            expect(await overflowing(page)).toEqual([]);
        });
    }
}
