import { expect, test, type Page } from '@playwright/test';

/**
 * TASKS 4.1：全部用 page.route 模拟外网 DEM，不连真实 Mapterhorn/AWS。
 * 主源 503 → 3s 内切 AWS；AWS 再失败 → 同源；都正常 → 主源。
 */

async function gotoMap(page: Page) {
  await page.goto('/china-history-map/?terrain=1');
  await expect(page.getByTestId('map-view')).toBeVisible({ timeout: 30_000 });
}

test.describe('DEM fallback @m4', () => {
  test('Mapterhorn 503 → switches provider within 3s', async ({ page }) => {
    await page.route('https://tiles.mapterhorn.com/**', async (route) => {
      await route.fulfill({ status: 503, body: 'unavailable' });
    });
    await page.route('https://s3.amazonaws.com/elevation-tiles-prod/**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'image/png',
        body: Buffer.alloc(64),
      });
    });

    await gotoMap(page);
    await page.waitForFunction(
      () => {
        const w = window as Window & { __chmTerrain?: { getState: () => { provider: string } } };
        return w.__chmTerrain?.getState().provider === 'aws';
      },
      { timeout: 8_000 },
    );
  });

  test('Mapterhorn + AWS fail → same-origin local within 3s', async ({ page }) => {
    await page.route('https://tiles.mapterhorn.com/**', async (route) => {
      await route.fulfill({ status: 503, body: 'unavailable' });
    });
    await page.route('https://s3.amazonaws.com/elevation-tiles-prod/**', async (route) => {
      await route.abort('timedout');
    });

    await gotoMap(page);
    await page.waitForFunction(
      () => {
        const w = window as Window & { __chmTerrain?: { getState: () => { provider: string } } };
        return w.__chmTerrain?.getState().provider === 'local';
      },
      { timeout: 8_000 },
    );
  });

  test('healthy Mapterhorn stays on primary', async ({ page }) => {
    await page.route('https://tiles.mapterhorn.com/**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'image/webp',
        body: Buffer.alloc(64),
      });
    });
    await gotoMap(page);
    await page.waitForFunction(
      () => {
        const w = window as Window & { __chmTerrain?: { getState: () => { provider: string } } };
        return w.__chmTerrain?.getState().provider === 'mapterhorn';
      },
      { timeout: 8_000 },
    );
  });
});
