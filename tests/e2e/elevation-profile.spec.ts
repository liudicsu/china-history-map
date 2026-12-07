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

test.describe('ElevationProfile tool @m4', () => {
  test.beforeEach(async ({ page }) => {
    await installHealthyDesktop(page);
    // Block external DEM so 4.1 falls back to same-origin pmtiles; profile
    // then samples via queryTerrainElevation once terrain is live.
    await page.route('https://tiles.mapterhorn.com/**', async (route) => {
      await route.fulfill({ status: 503, body: 'unavailable' });
    });
    await page.route('https://s3.amazonaws.com/elevation-tiles-prod/**', async (route) => {
      await route.abort('connectionfailed');
    });
  });

  test('URL restores line; chart shows 示意; P/Esc work', async ({ page }) => {
    // Jianmen corridor — covered by dem-mvp-z10 same-origin fallback.
    const profile = encodeURIComponent('105.52000,32.20000;105.58000,32.15000');
    await page.goto(`/china-history-map/?terrain=1&profile=${profile}`);
    await expect(page.getByTestId('map-view')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId('profile-control')).toBeVisible();
    await expect(page.getByTestId('profile-tool-btn')).toHaveAttribute('aria-pressed', 'true');
    expect(page.url()).toMatch(/profile=/);

    // Must prove a restored sample chart — hint alone is not success.
    await expect(page.getByTestId('elevation-profile')).toBeVisible({ timeout: 45_000 });
    await expect(page.getByTestId('elevation-profile-caption')).toContainText('示意');

    await page.keyboard.press('Escape');
    await expect(page.getByTestId('profile-tool-btn')).toHaveAttribute('aria-pressed', 'false');
    await expect.poll(() => page.url()).not.toMatch(/profile=/);
    await expect(page.getByTestId('elevation-profile')).toHaveCount(0);

    await page.keyboard.press('p');
    await expect(page.getByTestId('profile-tool-btn')).toHaveAttribute('aria-pressed', 'true');
  });
});
