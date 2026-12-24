// Screenshots for README.md (English) and README.de.md (German) from the test harness (made-up data only).
// Not part of the test run; started by scripts/readme-bilder.sh.
import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
    testDir: ".",
    testMatch: "*.spec.ts",
    outputDir: "../../../tmp/frontend/readme-results",
    workers: 2,
    retries: 0,
    reporter: [["list"]],
    use: { ...devices["Desktop Chrome"], baseURL: "http://127.0.0.1:4311", trace: "off", colorScheme: "light" },
    webServer: {
        command: "node ../browser/serve.mjs",
        url: "http://127.0.0.1:4311/",
        reuseExistingServer: false,
        env: { AZD_HARNESS_PORT: "4311" },
    },
});
