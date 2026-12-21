import { defineConfig } from 'vitest/config';

// Tests for the Forge-side code in src/. The engine and the UI run their own tests.
export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node'
  }
});
