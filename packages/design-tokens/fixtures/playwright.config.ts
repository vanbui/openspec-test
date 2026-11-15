import { defineConfig } from "@playwright/test";
import { mkdirSync, mkdtempSync } from "node:fs";
import { resolve } from "node:path";

const evidenceRoot = resolve(import.meta.dirname, "../test-results");
// All generated evidence stays under the repository's ignored test-results directory.
mkdirSync(evidenceRoot, { recursive: true });
const run = mkdtempSync(`${evidenceRoot}/themes-`);

export default defineConfig({
  testDir: import.meta.dirname,
  testMatch: "theme.spec.ts",
  forbidOnly: true,
  workers: 1,
  retries: 0,
  outputDir: resolve(run, "artifacts"),
  reporter: [["list"], ["json", { outputFile: resolve(run, "results.json") }]],
  use: {
    browserName: "chromium",
    baseURL: "http://127.0.0.1:3419",
    deviceScaleFactor: 1,
    colorScheme: "light",
    contextOptions: { reducedMotion: "reduce" },
    viewport: { width: 1440, height: 900 },
    locale: "en-AU",
    timezoneId: "UTC",
    serviceWorkers: "block",
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  webServer: {
    command: "node fixtures/serve.mjs",
    cwd: resolve(import.meta.dirname, ".."),
    url: "http://127.0.0.1:3419/themes.html",
    reuseExistingServer: false,
    timeout: 10_000,
  },
});
