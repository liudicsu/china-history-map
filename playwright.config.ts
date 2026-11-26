import { defineConfig, devices } from '@playwright/test';

// Default server: whatever BUILD_KIND the environment asks for (preview unless BUILD_KIND=release).
// Release server (round-2 A6): always a BUILD_KIND=release build in dist-release/, port 4174,
// used only by the `release-chromium` project (tests/e2e/release.spec.ts).
const RELEASE_PORT = 4174;

export default defineConfig({
  testDir: './tests/e2e',
  // Default 30s is also the hook budget; Playwright 1.64 trace fixture resets to project.timeout,
  // so body-only test.setTimeout is too late if hooks already exhausted 30s. 120s covers hooks;
  // long tests still raise further in the test body.
  timeout: 120_000,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'html',
  use: {
    baseURL: 'http://localhost:4173/china-history-map/',
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'chromium',
      testIgnore: /release\.spec\.ts/,
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'webkit',
      testIgnore: /release\.spec\.ts/,
      use: { ...devices['Desktop Safari'] },
    },
    {
      name: 'mobile-iphone13',
      testIgnore: /release\.spec\.ts/,
      use: { ...devices['iPhone 13'] },
    },
    {
      name: 'release-chromium',
      testMatch: /release\.spec\.ts/,
      use: {
        ...devices['Desktop Chrome'],
        baseURL: `http://localhost:${RELEASE_PORT}/china-history-map/`,
      },
    },
  ],
  webServer: [
    {
      command: 'npm run build && npm run preview',
      url: 'http://localhost:4173/china-history-map/',
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
    {
      command: `npx vite build --outDir dist-release && npx vite preview --outDir dist-release --port ${RELEASE_PORT} --strictPort`,
      url: `http://localhost:${RELEASE_PORT}/china-history-map/`,
      env: { BUILD_KIND: 'release' },
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
  ],
});
