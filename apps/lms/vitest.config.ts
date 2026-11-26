import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  cacheDir: '.tmp/vite',
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/lib/testing/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}', 'e2e/**/*.test.ts'],
    // Playwright specs are not unit tests; e2e/*.test.ts are Node-side checks of the E2E inventory (09-02).
    exclude: ['e2e/**/*.spec.ts'],
    maxWorkers: 6,
    env: { LMS_AUTH_OIDC_ENABLED: 'false', LMS_DEV_IDENTITY: 'false' },
  },
});
