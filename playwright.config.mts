import { defineConfig } from '@playwright/test';

export default defineConfig({
  fullyParallel: false,
  globalSetup: './e2e/global-setup.mts',
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  retries: process.env.CI ? 2 : 0,
  testDir: './e2e',
  timeout: 30_000,
  use: {
    trace: 'on-first-retry',
  },
  workers: 1,
});
