import { defineConfig } from '@playwright/test';

export default defineConfig({
  fullyParallel: false,
  globalSetup: './e2e/global-setup.mts',
  reporter: process.env.CI
    ? [['list'], ['github'], ['html', { open: 'never' }]]
    : 'list',
  retries: process.env.CI ? 2 : 0,
  testDir: './e2e',
  timeout: 30_000,
  // WHY: Playwright ignores use.trace for _electron.launch(), so tracing is managed explicitly in e2e/fixtures.ts.
  workers: 1,
});
