import { defineConfig, devices, type PlaywrightTestConfig } from '@playwright/test';

// Default server: whatever BUILD_KIND the environment asks for (preview unless BUILD_KIND=release).
// Release server (round-2 A6): always a BUILD_KIND=release build in dist-release/, port 4174,
// used only by the `release-chromium` project (tests/e2e/release.spec.ts).
const RELEASE_PORT = 4174;

// Optional official-matrix override (npm run e2e:official-*): bind a release local:preview.
// Callers (or README) set CHM_PREVIEW_PORT / CHM_PREVIEW_OUTDIR; the npm scripts do not.
// Unset keeps the default servers.
const previewPort = Number(process.env.CHM_PREVIEW_PORT || 4173);
const previewHost = process.env.CHM_PREVIEW_HOST || '127.0.0.1';
const previewOutDir = process.env.CHM_PREVIEW_OUTDIR;
const officialPreview = Boolean(previewOutDir);
const baseURL = `http://${previewHost}:${previewPort}/china-history-map/`;

// MapLibre on headless Chrome in CI/box often needs SwiftShader.
const chromeSwiftShader = {
  args: [
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--disable-dev-shm-usage',
  ],
};

/**
 * Official 46/6 learning/capital matrix projects (TR-135/136/139).
 * desktop 1280×720; narrow 360×740 Pixel-7-like UA.
 *
 * desktop-webkit / narrow-mobile-webkit use Playwright's WebKit build on Linux.
 * That is NOT Safari and NOT a real device; do not claim Safari/device acceptance.
 */
const officialChromiumDesktop = {
  name: 'desktop-chromium',
  testIgnore: /release\.spec\.ts/,
  use: {
    ...devices['Desktop Chrome'],
    channel: 'chrome' as const,
    viewport: { width: 1280, height: 720 },
    launchOptions: chromeSwiftShader,
  },
};

const officialChromiumNarrow = {
  name: 'narrow-mobile-chromium',
  testIgnore: /release\.spec\.ts/,
  use: {
    ...devices['Pixel 7'],
    channel: 'chrome' as const,
    viewport: { width: 360, height: 740 },
    screen: { width: 360, height: 800 },
    launchOptions: chromeSwiftShader,
  },
};

const officialWebkitDesktop = {
  name: 'desktop-webkit',
  testIgnore: /release\.spec\.ts/,
  use: {
    // Playwright WebKit-on-Linux (not Safari / not a real device).
    ...devices['Desktop Safari'],
  },
};

const officialWebkitNarrow = {
  name: 'narrow-mobile-webkit',
  testIgnore: /release\.spec\.ts/,
  use: {
    // Playwright WebKit-on-Linux narrow layout aligned with Chromium narrow
    // (360×740, touch). Not Safari and not a real device.
    ...devices['iPhone 13'],
    browserName: 'webkit' as const,
    viewport: { width: 360, height: 740 },
    screen: { width: 360, height: 800 },
    isMobile: true,
    hasTouch: true,
  },
};

const defaultWebServers: PlaywrightTestConfig['webServer'] = [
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
];

const officialWebServer: PlaywrightTestConfig['webServer'] = {
  command: `npm run local:preview -- --port ${previewPort} --outDir ${previewOutDir}`,
  url: baseURL,
  reuseExistingServer: false,
  timeout: 180_000,
};

export default defineConfig({
  testDir: './tests/e2e',
  // Default 30s is also the hook budget; Playwright 1.64 trace fixture resets to project.timeout,
  // so body-only test.setTimeout is too late if hooks already exhausted 30s. 120s covers hooks;
  // long tests still raise further in the test body.
  timeout: 120_000,
  fullyParallel: !officialPreview,
  forbidOnly: !!process.env.CI,
  // Official matrix scripts pass --retries=0 --workers=1; keep CI default retries for smoke paths.
  retries: process.env.CI && !officialPreview ? 2 : 0,
  workers: process.env.CI || officialPreview ? 1 : undefined,
  reporter: process.env.CI || officialPreview ? [['list'], ['html', { open: 'never' }]] : 'html',
  use: {
    baseURL: officialPreview ? baseURL : 'http://localhost:4173/china-history-map/',
    trace: officialPreview ? 'retain-on-failure' : 'on-first-retry',
    screenshot: officialPreview ? 'only-on-failure' : undefined,
  },
  projects: [
    // Default / CI Chromium smoke (ci.yml: --project=chromium --project=release-chromium).
    {
      name: 'chromium',
      testIgnore: /release\.spec\.ts/,
      use: { ...devices['Desktop Chrome'] },
    },
    // CI browsers-extra still uses this Desktop Safari device profile name.
    // Same engine family as desktop-webkit; still Playwright WebKit-on-Linux, not Safari.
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
    // Official 46/6 matrix is opt-in only: registered when CHM_PREVIEW_OUTDIR is set
    // (npm run e2e:official-chromium / e2e:official-webkit). Default `npm run e2e`,
    // pages.yml, and unfiltered accept:* greps keep the four projects above so the
    // default matrix does not double.
    ...(officialPreview
      ? [
          officialChromiumDesktop,
          officialChromiumNarrow,
          officialWebkitDesktop,
          officialWebkitNarrow,
        ]
      : []),
  ],
  webServer: officialPreview ? officialWebServer : defaultWebServers,
});
