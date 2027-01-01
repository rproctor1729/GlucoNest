import { defineConfig, devices } from '@playwright/test';

const localBrowser = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE;
const chromium = {
  browserName: 'chromium',
  launchOptions: {
    // Chromium's service-worker loader does not inherit context-level
    // ignoreHTTPSErrors. This test browser only visits the local HTTPS Worker.
    args: ['--ignore-certificate-errors'],
    ...(localBrowser ? { executablePath: localBrowser } : {}),
  },
};
// WebKit applies the production CSP's upgrade-insecure-requests to loopback
// assets too. Test the real security policy over HTTPS, as on Cloudflare.
const origin = 'https://127.0.0.1:3094';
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
    // Accept Wrangler's ephemeral local certificate in test contexts only.
    ignoreHTTPSErrors: true,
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
    command: 'npm run preview:worker -- --local --local-protocol https --ip 127.0.0.1 --port 3094 --inspector-ip 127.0.0.1 --inspector-port 3095',
    url: origin,
    ignoreHTTPSErrors: true,
    reuseExistingServer: false,
    timeout: 90_000,
    env: { WRANGLER_SEND_METRICS: 'false' },
  },
});
