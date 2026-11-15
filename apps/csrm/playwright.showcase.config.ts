import { defineConfig, devices } from '@playwright/test';
import { contextOptions, resolveTarget } from './e2e/showcase/lib/targets';

process.env.PLAYWRIGHT_NO_COPY_PROMPT = '1';

/*
 * The Showcase scenarios (docker/README.md, "Showcase scenarios"). They run against a running stack chosen by
 * SHOWCASE_TARGET and start no server of their own. Run them through `node docker/showcase/showcase.mjs scenarios`,
 * which supplies the secrets; `--headed` makes the run a live walkthrough, slowed by SHOWCASE_SLOW_MO milliseconds.
 * One worker in file order, so a walkthrough tells one story.
 */
const target = resolveTarget(process.env);

export default defineConfig({
  testDir: './e2e/showcase',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 300_000,
  expect: { timeout: 15_000 },
  reporter: 'list',
  outputDir: './test-results/showcase',
  use: {
    ...contextOptions(target),
    // A walkthrough step that cannot act fails within a minute, not at the test's whole budget.
    actionTimeout: 30_000,
    // A trace records typed passwords and the set-password link, so it is kept only when asked for.
    trace: process.env.SHOWCASE_TRACE === '1' ? 'retain-on-failure' : 'off',
    launchOptions: { slowMo: Number(process.env.SHOWCASE_SLOW_MO ?? 0) },
  },
  projects: [
    // Pure logic, with no browser and no stack.
    { name: 'logic', testMatch: /lib[\\/].*\.test\.ts$/ },
    { name: 'showcase', testMatch: /\.spec\.ts$/, use: { ...devices['Desktop Chrome'], ...contextOptions(target) } },
  ],
});
