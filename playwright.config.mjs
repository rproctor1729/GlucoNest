import { defineConfig, devices } from '@playwright/test';

const localBrowser = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE;
const chromium = {
  browserName: 'chromium',
  ...(localBrowser ? { launchOptions: { executablePath: localBrowser } } : {}),
};
const origin = 'http://127.0.0.1:3094';
const releaseSpecs = ['**/release.spec.mjs', '**/chart.spec.mjs'];

export default defineConfig({
  testDir: './tests/browser',
  timeout: 60_000,
  expect: { timeout: 12_000 },
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  reporter: 'list',
  outputDir: 'test-results',
  use: {
    baseURL: origin,
    colorScheme: 'light',
    reducedMotion: 'reduce',
    acceptDownloads: true,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...chromium, viewport: { width: 1280, height: 800 } } },
    { name: 'mobile', use: { ...chromium, viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } },
    { name: 'tablet', testMatch: '**/accessibility.spec.mjs', use: { ...chromium, viewport: { width: 768, height: 900 }, hasTouch: true } },
    { name: 'firefox', testMatch: releaseSpecs, use: { browserName: 'firefox', viewport: { width: 1280, height: 800 } } },
    { name: 'webkit-mobile', testMatch: releaseSpecs, use: { ...devices['iPhone 13'], browserName: 'webkit' } },
  ],
  webServer: {
    command: 'npm run preview:worker -- --local --ip 127.0.0.1 --port 3094 --inspector-ip 127.0.0.1 --inspector-port 3095',
    url: origin,
    reuseExistingServer: false,
    timeout: 90_000,
    env: { WRANGLER_SEND_METRICS: 'false' },
  },
});
