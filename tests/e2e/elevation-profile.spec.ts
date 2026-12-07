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
    await page.route('https://tiles.mapterhorn.com/**', async (route) => {
      // 1x1 terrarium-ish PNG is hard; abort so queryTerrain path or empty — fulfill with tiny webp bytes
      await route.fulfill({
        status: 200,
        contentType: 'image/webp',
        body: Buffer.alloc(64),
      });
    });
  });

  test('P toggles profile tool; URL restores a drawn line', async ({ page }) => {
    // Preload a short line near central China via URL (no pass entity).
    const profile = encodeURIComponent('105.52000,32.20000;105.58000,32.15000');
    await page.goto(`/china-history-map/?terrain=1&profile=${profile}`);
    await expect(page.getByTestId('map-view')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId('profile-control')).toBeVisible();
    await expect(page.getByTestId('profile-tool-btn')).toHaveAttribute('aria-pressed', 'true');

    // Chart may or may not get elevations from bogus tiles; caption / empty state must stay honest.
    await page.waitForTimeout(1500);
    const caption = page.getByTestId('elevation-profile-caption');
    const empty = page.getByTestId('elevation-profile-empty');
    const error = page.getByTestId('profile-error');
    const any = (await caption.count()) + (await empty.count()) + (await error.count());
    expect(any).toBeGreaterThan(0);
    if ((await caption.count()) > 0) {
      await expect(caption).toContainText('示意');
    }

    // Esc clears URL profile
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('profile-tool-btn')).toHaveAttribute('aria-pressed', 'false');
    expect(page.url()).not.toMatch(/profile=/);

    // P re-enables tool
    await page.keyboard.press('p');
    await expect(page.getByTestId('profile-tool-btn')).toHaveAttribute('aria-pressed', 'true');
  });
});
