import { expect, test, type Page } from '@playwright/test';

async function installHealthyDesktop(page: Page) {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'hardwareConcurrency', {
      configurable: true,
      get: () => 8,
    });
    Object.defineProperty(navigator, 'connection', {
      configurable: true,
      get: () => ({ saveData: false, effectiveType: '4g' }),
    });
  });
}

test.describe('Pass presets @m4', () => {
  test.beforeEach(async ({ page }) => {
    await installHealthyDesktop(page);
    await page.route('https://tiles.mapterhorn.com/**', async (route) => {
      await route.fulfill({ status: 503, body: 'unavailable' });
    });
    await page.route('https://s3.amazonaws.com/elevation-tiles-prod/**', async (route) => {
      await route.abort('connectionfailed');
    });
  });

  test('sel=pass:jianmen applies camera + profile line', async ({ page }) => {
    await page.goto('/china-history-map/?sel=pass:jianmen&p=60&terrain=1');
    await expect(page.getByTestId('map-view')).toBeVisible({ timeout: 30_000 });
    await page.waitForFunction(() => {
      const w = window as Window & {
        __chmPass?: { id: string; profileCount: number };
        __chmProfile?: { vertices: { lng: number; lat: number }[] };
      };
      return w.__chmPass?.id === 'pass:jianmen' && (w.__chmProfile?.vertices.length ?? 0) >= 2;
    });
    const snap = await page.evaluate(() => {
      const w = window as Window & {
        __chmPass?: { id: string; name: string; profileCount: number };
        __chmProfile?: { vertices: { lng: number; lat: number }[] };
      };
      return { pass: w.__chmPass, verts: w.__chmProfile?.vertices.length ?? 0 };
    });
    expect(snap.pass?.name).toBe('剑门关');
    expect(snap.verts).toBeGreaterThanOrEqual(2);
    expect(page.url()).toMatch(/sel=pass:jianmen|profile=/);
  });
});
