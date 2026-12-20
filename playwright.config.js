import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './browser-tests',
  timeout: 60000,
  expect: { timeout: 12000 },
  workers: 1,
  fullyParallel: false,
  reporter: 'list',
  use: { baseURL: 'http://127.0.0.1:5176', browserName: 'chromium', headless: true },
  webServer: [
    { command: 'node scripts/e2e-server.js', url: 'http://127.0.0.1:3211/api/health', reuseExistingServer: false, timeout: 60000 },
    { command: 'node scripts/e2e-vite.js', url: 'http://127.0.0.1:5176', reuseExistingServer: false, timeout: 60000 }
  ],
  outputDir: 'test-results/playwright'
});
