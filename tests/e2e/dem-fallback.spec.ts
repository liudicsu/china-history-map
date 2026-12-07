import { expect, test, type Page } from '@playwright/test';

/**
 * TASKS 4.1：全部用 page.route 模拟外网 DEM，不连真实 Mapterhorn/AWS。
 * 主源失败后 3 s 内切同源兜底；健康桌面不得误降级 3D。
 */

type TerrainApi = {
  getState: () => {
    provider: string;
    enabled: boolean;
    disable3d: boolean;
    hillshadeOnly: boolean;
  };
  getProbeElapsedMs: () => number | null;
  hasTerrain: () => boolean;
  enable: () => Promise<void>;
};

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

async function gotoMap(page: Page) {
  await page.goto('/china-history-map/?terrain=1');
  await expect(page.getByTestId('map-view')).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => {
    const w = window as Window & { __chmTerrain?: TerrainApi };
    return Boolean(w.__chmTerrain);
  });
}

async function waitProviderWithinProbeBudget(page: Page, provider: string) {
  // Allow page boot; the 3 s budget is the DEM probe itself (DESIGN §10).
  await page.waitForFunction(
    (want) => {
      const w = window as Window & { __chmTerrain?: TerrainApi };
      const terrain = w.__chmTerrain;
      if (!terrain) return false;
      if (terrain.getState().provider !== want) return false;
      const elapsed = terrain.getProbeElapsedMs();
      return elapsed !== null && elapsed <= 3000;
    },
    provider,
    { timeout: 30_000 },
  );
  const elapsed = await page.evaluate(() => {
    const w = window as Window & { __chmTerrain?: TerrainApi };
    return w.__chmTerrain?.getProbeElapsedMs() ?? null;
  });
  expect(elapsed, `probe elapsed for ${provider}`).not.toBeNull();
  expect(elapsed!, `probe elapsed for ${provider}`).toBeLessThanOrEqual(3000);
}

test.describe('DEM fallback @m4', () => {
  test.beforeEach(async ({ page }) => {
    await installHealthyDesktop(page);
  });

  test('Mapterhorn 503 → switches provider within 3s probe budget', async ({ page }) => {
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
    await waitProviderWithinProbeBudget(page, 'aws');
    const state = await page.evaluate(() => {
      const w = window as Window & { __chmTerrain?: TerrainApi };
      return w.__chmTerrain!.getState();
    });
    expect(state.disable3d).toBe(false);
    expect(state.hillshadeOnly).toBe(false);
  });

  test('Mapterhorn + AWS fail → same-origin local within 3s probe budget', async ({ page }) => {
    await page.route('https://tiles.mapterhorn.com/**', async (route) => {
      await route.fulfill({ status: 503, body: 'unavailable' });
    });
    await page.route('https://s3.amazonaws.com/elevation-tiles-prod/**', async (route) => {
      await route.abort('connectionfailed');
    });

    await gotoMap(page);
    await waitProviderWithinProbeBudget(page, 'local');
    const state = await page.evaluate(() => {
      const w = window as Window & { __chmTerrain?: TerrainApi };
      return w.__chmTerrain!.getState();
    });
    expect(state.disable3d).toBe(false);
    expect(state.hillshadeOnly).toBe(false);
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
    await waitProviderWithinProbeBudget(page, 'mapterhorn');
  });

  test('healthy desktop does not false-downgrade 3D', async ({ page }) => {
    await page.route('https://tiles.mapterhorn.com/**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'image/webp',
        body: Buffer.alloc(64),
      });
    });
    await gotoMap(page);
    await waitProviderWithinProbeBudget(page, 'mapterhorn');

    await page.waitForFunction(() => {
      const w = window as Window & { __chmTerrain?: TerrainApi };
      const terrain = w.__chmTerrain;
      if (!terrain) return false;
      const state = terrain.getState();
      return state.enabled && !state.disable3d && !state.hillshadeOnly && terrain.hasTerrain();
    });
    const snapshot = await page.evaluate(() => {
      const w = window as Window & { __chmTerrain?: TerrainApi };
      const terrain = w.__chmTerrain!;
      return {
        state: terrain.getState(),
        hasTerrain: terrain.hasTerrain(),
      };
    });
    expect(snapshot.state.disable3d).toBe(false);
    expect(snapshot.state.hillshadeOnly).toBe(false);
    expect(snapshot.state.enabled).toBe(true);
    expect(snapshot.hasTerrain).toBe(true);
  });
});
