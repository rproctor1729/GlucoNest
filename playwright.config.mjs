import { defineConfig } from '@playwright/test';

const localBrowser = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE;
const origin = 'http://127.0.0.1:3094';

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
    browserName: 'chromium',
    colorScheme: 'light',
    reducedMotion: 'reduce',
    acceptDownloads: true,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    ...(localBrowser ? { launchOptions: { executablePath: localBrowser } } : {}),
  },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1280, height: 800 } } },
    { name: 'mobile', use: { viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } },
  ],
  webServer: {
    command: 'npm run preview:worker -- --local --ip 127.0.0.1 --port 3094 --inspector-ip 127.0.0.1 --inspector-port 3095',
    url: origin,
    reuseExistingServer: false,
    timeout: 90_000,
    env: { WRANGLER_SEND_METRICS: 'false' },
  },
});
