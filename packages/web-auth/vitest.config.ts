import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    // Execute server-only modules in the isolated server test environment.
    server: { deps: { inline: ['server-only'] } },
  },
});
