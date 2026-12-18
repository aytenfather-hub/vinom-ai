import { defineConfig, devices } from '@playwright/test';

/**
 * E2E QA. Runs against a running server (default http://localhost:3000; set BASE_URL for a preview deploy).
 *   npm run test:e2e
 */
const executablePath = process.env.PW_CHROMIUM ?? '/opt/pw-browsers/chromium';
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 90_000,
  workers: Number(process.env.PW_WORKERS ?? 3),
  reporter: [['list'], ['json', { outputFile: 'test-results/e2e.json' }]],
  use: {
    baseURL: process.env.BASE_URL ?? 'http://localhost:3000',
    trace: 'off',
    launchOptions: { executablePath },
  },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1440, height: 900 } } },
    { name: 'mobile', use: { ...devices['iPhone 13'], viewport: { width: 390, height: 844 }, browserName: 'chromium' } },
  ],
});
