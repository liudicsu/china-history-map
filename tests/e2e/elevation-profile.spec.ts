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
      await route.fulfill({ status: 503, body: 'unavailable' });
    });
    await page.route('https://s3.amazonaws.com/elevation-tiles-prod/**', async (route) => {
      await route.abort('connectionfailed');
    });
  });

  test('P toggles profile tool; URL restores a drawn line', async ({ page }) => {
    const profile = encodeURIComponent('105.52000,32.20000;105.58000,32.15000');
    await page.goto(`/china-history-map/?terrain=1&profile=${profile}`);
    await expect(page.getByTestId('map-view')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId('profile-control')).toBeVisible();
    await expect(page.getByTestId('profile-tool-btn')).toHaveAttribute('aria-pressed', 'true');
    expect(page.url()).toMatch(/profile=/);

    // Tool chrome must be visible while sampling / after error / with chart.
    await expect(
      page
        .getByTestId('profile-hint')
        .or(page.getByTestId('profile-error'))
        .or(page.getByTestId('elevation-profile')),
    ).toBeVisible({
      timeout: 15_000,
    });

    const caption = page.getByTestId('elevation-profile-caption');
    if ((await caption.count()) > 0) {
      await expect(caption).toContainText('示意');
    }

    await page.keyboard.press('Escape');
    await expect(page.getByTestId('profile-tool-btn')).toHaveAttribute('aria-pressed', 'false');
    await expect.poll(() => page.url()).not.toMatch(/profile=/);

    await page.keyboard.press('p');
    await expect(page.getByTestId('profile-tool-btn')).toHaveAttribute('aria-pressed', 'true');
  });
});
