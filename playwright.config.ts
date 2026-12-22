import { defineConfig, devices } from '@playwright/test';

/**
 * E2E QA. Runs against a running server (default http://localhost:3000; set BASE_URL for a preview deploy).
 *   npm run test:e2e
 */
const executablePath = process.env.PW_CHROMIUM ?? '/opt/pw-browsers/chromium';
const baseURL = process.env.BASE_URL ?? 'http://localhost:3000';
// a visitor who already answered the cookie banner (essential only), so the banner never covers what a test clicks;
// the banner itself is covered by unit tests
const consented = {
  cookies: [{ name: 'vinom_consent', value: `v1.0.${Math.floor(Date.now() / 1000)}`, domain: new URL(baseURL).hostname, path: '/', expires: -1, httpOnly: false, secure: false, sameSite: 'Lax' as const }],
  origins: [],
};
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 90_000,
  workers: Number(process.env.PW_WORKERS ?? 3),
  reporter: [['list'], ['json', { outputFile: 'test-results/e2e.json' }]],
  use: {
    baseURL,
    storageState: consented,
    trace: 'off',
    launchOptions: { executablePath },
  },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1440, height: 900 } } },
    { name: 'mobile', use: { ...devices['iPhone 13'], viewport: { width: 390, height: 844 }, browserName: 'chromium' } },
  ],
});
