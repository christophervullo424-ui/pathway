import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: 'http://localhost:8123',
    // If a test fails, keep a picture of the page to use in the bug report.
    screenshot: 'only-on-failure',
  },
  // Playwright starts PATHWAY on this computer before the tests, and stops it after.
  // The tests never touch the live website.
  webServer: {
    command: 'node ../tools/serve.mjs 8123',
    url: 'http://localhost:8123',
  },
});
