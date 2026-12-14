import { defineConfig, devices } from '@playwright/test';
import { mkdirSync, realpathSync, lstatSync } from 'node:fs';
import { join } from 'node:path';
import { isolatedAuthEnvironment } from './e2e/harness';

// Every child, including browser profiles, inherits this repository-owned temporary root.
// Playwright loads this config as CommonJS, so __dirname is the app root.
const appRoot = __dirname;
const runtimeRoot = join(appRoot, '.tmp', 'playwright-runtime');
for (const directory of [appRoot, join(appRoot, '.tmp'), runtimeRoot]) {
  mkdirSync(directory, { recursive: true });
  if (lstatSync(directory).isSymbolicLink() || realpathSync(directory) !== directory.replace(/\/$/, '')) {
    throw new Error('LMS browser artifacts require repository-contained non-symlink directories.');
  }
}
for (const name of ['TMPDIR', 'TMP', 'TEMP']) process.env[name] = runtimeRoot;
process.env.pnpm_config_verify_deps_before_run = 'false';
const authMode = process.env.LMS_E2E_AUTH_MODE;
if (authMode !== undefined && authMode !== 'oidc' && authMode !== 'development') throw new Error('Invalid LMS_E2E_AUTH_MODE.');
const authEnv: Record<string, string> = authMode ? (process.env.LMS_E2E_GENERATED_ENV ? JSON.parse(process.env.LMS_E2E_GENERATED_ENV) : isolatedAuthEnvironment(appRoot, runtimeRoot, authMode)) : {};
if (authMode) Object.assign(process.env, authEnv, { LMS_E2E_GENERATED_ENV: JSON.stringify(authEnv) });
const realBackend = process.env.LMS_E2E_REAL_BACKEND === '1';
if (realBackend && (authMode !== 'oidc' || process.env.LMS_E2E_JOURNEY_FIXTURE === '1')) throw new Error('Real backend requires exclusive OIDC mode.');
if (realBackend) { authEnv.LMS_API_BASE_URL = 'http://127.0.0.1:3903/api'; process.env.LMS_API_BASE_URL = authEnv.LMS_API_BASE_URL; }
const studentJourney = authMode === 'oidc' && process.env.LMS_E2E_JOURNEY_FIXTURE === '1';
if (studentJourney) {
  authEnv.LMS_API_BASE_URL = process.env.LMS_API_BASE_URL ?? 'http://127.0.0.1:3902/api';
  process.env.LMS_API_BASE_URL = authEnv.LMS_API_BASE_URL;
}
const theme = process.env.IDAMBOX_LMS_THEME ?? 'edbright';

// Default production smoke; explicit auth modes use isolated protocol/actor fixtures.
export default defineConfig({
  testDir: './e2e',
  testMatch: realBackend ? ['**/student-real-backend.spec.ts', '**/tutor-real-backend.spec.ts', '**/private-media.spec.ts', '**/exam-link.spec.ts', '**/milestone-journey.spec.ts', '**/performance.spec.ts', '**/admin-enrolment-decisions.spec.ts', '**/admin-enrolment-lifecycle.spec.ts', '**/admin-people-family.spec.ts', '**/admin-classes.spec.ts', '**/admin-timetable.spec.ts', '**/admin-placement.spec.ts', '**/admin-import-preview.spec.ts', '**/admin-import-commit.spec.ts', '**/admin-audit.spec.ts', '**/admin-exports.spec.ts', '**/admin-export-production.spec.ts'] : undefined,
  // e2e/*.test.ts are Vitest checks of the E2E inventory (09-02), never Playwright tests.
  testIgnore: realBackend ? ['**/*.test.ts'] : ['**/*.test.ts', '**/student-real-backend.spec.ts', '**/tutor-real-backend.spec.ts', '**/milestone-journey.spec.ts', '**/performance.spec.ts', '**/admin-enrolment-decisions.spec.ts', '**/admin-enrolment-lifecycle.spec.ts', '**/admin-people-family.spec.ts', '**/admin-classes.spec.ts', '**/admin-timetable.spec.ts', '**/admin-placement.spec.ts', '**/admin-import-preview.spec.ts', '**/admin-import-commit.spec.ts', '**/admin-audit.spec.ts', '**/admin-exports.spec.ts', '**/admin-export-production.spec.ts'],
  globalSetup: authMode === 'oidc' && !realBackend ? './e2e/harness.ts' : undefined,
  outputDir: '.tmp/test-results',
  workers: 1,
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  reporter: [['list'], ['html', { outputFolder: '.tmp/playwright-report', open: 'never' }]],
  // Next normalizes loopback hosts to localhost in request URLs, so the browser, LMS_AUTH_URL and cookies all use localhost.
  // A fixed browser zone keeps local-time copy (P14-04) deterministic; one spec overrides it to prove the zone is the viewer's.
  use: { baseURL: 'http://localhost:3001', trace: 'retain-on-failure', timezoneId: 'UTC' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    { name: 'mobile', use: { ...devices['Desktop Chrome'], viewport: { width: 375, height: 812 } } },
  ],
  webServer: {
    command: 'pnpm build && pnpm start --hostname 127.0.0.1',
    url: 'http://127.0.0.1:3001',
    reuseExistingServer: false,
    timeout: 300_000,
    env: { LMS_NEXT_DIST_DIR: studentJourney || realBackend ? `.tmp/e2e-${theme}${realBackend ? '-real' : ''}` : '.tmp/e2e-build', LMS_AUTH_OIDC_ENABLED: 'false', LMS_DEV_IDENTITY: 'false', ...authEnv },
  },
});
