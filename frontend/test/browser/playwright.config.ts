// Browser tests of the shared frontend (Chromium, Firefox, WebKit); everything they
// write (results, screenshots) goes to tmp/frontend.
import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
    testDir: ".",
    testMatch: "*.spec.ts",
    outputDir: "../../../tmp/frontend/pw-results",
    fullyParallel: true,
    retries: 0,
    reporter: [["list"]],
    use: { baseURL: "http://127.0.0.1:4310", trace: "off" },
    webServer: { command: "node serve.mjs", url: "http://127.0.0.1:4310/", reuseExistingServer: false },
    projects: [
        { name: "chromium", use: { ...devices["Desktop Chrome"] } },
        { name: "firefox", use: { ...devices["Desktop Firefox"] } },
        { name: "webkit", use: { ...devices["Desktop Safari"] } },
    ],
});
