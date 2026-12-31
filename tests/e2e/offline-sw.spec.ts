import { expect, test, type Route } from '@playwright/test';

type Box = { x: number; y: number; width: number; height: number };

function rectsOverlap(a: Box, b: Box): boolean {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

type TerrainApi = {
  getState: () => {
    provider: string;
    enabled: boolean;
    disable3d: boolean;
    hillshadeOnly: boolean;
    disableReason: string | null;
  };
  hasTerrain: () => boolean;
};

test.describe('M6 6.4 Service Worker & Offline fallback', () => {
  test('registers scoped SW, caches PMTiles Range as 200->206, survives offline reload with app shell + eras + unit index + 3D downgrade', async ({
    page,
    context,
    isMobile,
  }) => {
    test.skip(isMobile, 'desktop SW & offline reload case');

    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.addInitScript(() => {
      try {
        window.localStorage.setItem('chm:onboarding:v1', 'done');
      } catch {
        // ignore
      }
    });

    await page.goto('./');
    await expect(page.getByTestId('map-view')).toBeVisible({ timeout: 30_000 });
    await page.waitForLoadState('networkidle');

    // 1. Service Worker registered and active under /china-history-map/ scope
    const swInfo = await page.evaluate(async () => {
      if (!('serviceWorker' in navigator)) return null;
      const reg = await navigator.serviceWorker.ready;
      return {
        scope: reg.scope,
        scriptURL: reg.active?.scriptURL ?? null,
        state: reg.active?.state ?? null,
      };
    });
    expect(swInfo).not.toBeNull();
    expect(swInfo!.scope.endsWith('/china-history-map/')).toBe(true);
    expect(swInfo!.scriptURL?.endsWith('/china-history-map/sw.js')).toBe(true);
    expect(swInfo!.state).toBe('activated');

    // 2. Verify precache contains app shell, eras.json, unit-index.json
    const cachedAssets = await page.evaluate(async () => {
      const names = await caches.keys();
      const precacheName = names.find((n) => n.startsWith('chm-precache-'));
      if (!precacheName) return { precacheName: null, urls: [] as string[] };
      const cache = await caches.open(precacheName);
      const keys = await cache.keys();
      return { precacheName, urls: keys.map((k) => k.url) };
    });
    expect(cachedAssets.precacheName).not.toBeNull();
    expect(cachedAssets.urls.some((u) => u.endsWith('/index.html'))).toBe(true);
    expect(cachedAssets.urls.some((u) => u.endsWith('/data/eras/eras.json'))).toBe(true);
    expect(cachedAssets.urls.some((u) => u.endsWith('/data/admin/unit-index.json'))).toBe(true);

    // Ensure controller is attached before warming PMTiles Range & going offline
    await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller), {
      timeout: 15_000,
    });

    // Warm lazy SearchPalette chunk through the active SW so runtime cache covers previously used panels
    await page.getByTestId('search-open').click();
    await expect(page.getByTestId('search-input')).toBeVisible({ timeout: 10_000 });
    await page.keyboard.press('Escape');

    // Warm a PMTiles Range request through the active SW so it enters chm-pmtiles-v1 as 200-wrapped
    const onlineRange = await page.evaluate(async () => {
      const res = await fetch('data/core/basemap.pmtiles', {
        headers: { Range: 'bytes=0-1023' },
      });
      const buf = await res.arrayBuffer();
      return {
        status: res.status,
        byteLength: buf.byteLength,
        contentRange: res.headers.get('content-range'),
      };
    });
    expect(onlineRange.status).toBe(206);
    expect(onlineRange.byteLength).toBe(1024);

    // Wait briefly for async LRU put to settle and confirm versioned PMTiles Cache Storage stores 200 (never 206)
    await page.waitForFunction(
      async () => {
        const names = await caches.keys();
        const pmtilesName = names.find(
          (n) => n.startsWith('chm-pmtiles-') && !n.startsWith('chm-pmtiles-meta-'),
        );
        if (!pmtilesName || pmtilesName === 'chm-pmtiles-v1') return false;
        const cache = await caches.open(pmtilesName);
        const keys = await cache.keys();
        return keys.some(
          (k) => k.url.includes('basemap.pmtiles') && k.url.includes('__chm_range=0-1023'),
        );
      },
      null,
      { timeout: 10_000 },
    );

    const storedInfo = await page.evaluate(async () => {
      const names = await caches.keys();
      const pmtilesName = names.find(
        (n) => n.startsWith('chm-pmtiles-') && !n.startsWith('chm-pmtiles-meta-'),
      );
      if (!pmtilesName) return { pmtilesName: null, status: null };
      const cache = await caches.open(pmtilesName);
      const keys = await cache.keys();
      const target = keys.find(
        (k) => k.url.includes('basemap.pmtiles') && k.url.includes('__chm_range=0-1023'),
      );
      if (!target) return { pmtilesName, status: null };
      const res = await cache.match(target);
      return { pmtilesName, status: res?.status ?? null };
    });
    expect(storedInfo.pmtilesName).toMatch(/^chm-pmtiles-chm-v1-/);
    expect(storedInfo.status).toBe(200);

    // 3. Go offline and reload page
    await context.setOffline(true);
    try {
      await page.reload({ waitUntil: 'domcontentloaded' });
      await expect(page.getByTestId('map-view')).toBeVisible({ timeout: 30_000 });

      const banner = page.getByTestId('offline-banner');
      await expect(banner).toBeVisible();
      await expect(banner).toContainText('离线模式');

      // Banner must not overlap header or timeline
      const headerBox = await page.locator('.app-header').boundingBox();
      const bannerBox = await banner.boundingBox();
      const timelineBox = await page.getByTestId('year-control').boundingBox();
      expect(headerBox).not.toBeNull();
      expect(bannerBox).not.toBeNull();
      expect(timelineBox).not.toBeNull();
      expect(rectsOverlap(bannerBox!, headerBox!)).toBe(false);
      expect(rectsOverlap(bannerBox!, timelineBox!)).toBe(false);

      // Era table (data/eras/eras.json) serves from SW cache offline
      const eraOffline = await page.evaluate(async () => {
        const res = await fetch('data/eras/eras.json');
        const text = await res.text();
        return { ok: res.ok, status: res.status, hasJianlong: text.includes('建隆') };
      });
      expect(eraOffline.ok).toBe(true);
      expect(eraOffline.status).toBe(200);
      expect(eraOffline.hasJianlong).toBe(true);

      // Core JSON runtime data (data/core/territory-hand.json) serves from SW cache offline
      const coreOffline = await page.evaluate(async () => {
        const res = await fetch('data/core/territory-hand.json');
        const text = await res.text();
        return { ok: res.ok, status: res.status, nonEmpty: text.length > 10 };
      });
      expect(coreOffline.ok).toBe(true);
      expect(coreOffline.status).toBe(200);
      expect(coreOffline.nonEmpty).toBe(true);

      // Cached PMTiles Range request serves valid 206 Partial Content offline
      const pmtilesOffline = await page.evaluate(async () => {
        const res = await fetch('data/core/basemap.pmtiles', {
          headers: { Range: 'bytes=0-1023' },
        });
        const buf = await res.arrayBuffer();
        return {
          status: res.status,
          byteLength: buf.byteLength,
          contentRange: res.headers.get('content-range'),
          contentLength: res.headers.get('content-length'),
          acceptRanges: res.headers.get('accept-ranges'),
        };
      });
      expect(pmtilesOffline.status).toBe(206);
      expect(pmtilesOffline.byteLength).toBe(1024);
      expect(pmtilesOffline.contentRange).toMatch(/^bytes 0-1023\/\d+$/);
      expect(pmtilesOffline.contentLength).toBe('1024');
      expect(pmtilesOffline.acceptRanges).toBe('bytes');

      // Unit index works offline (search opens and finds 杭州)
      await page.getByTestId('search-open').click();
      const searchInput = page.getByTestId('search-input');
      await expect(searchInput).toBeVisible();
      await searchInput.fill('杭州');
      await expect(page.getByTestId('search-groups')).toContainText('杭州', { timeout: 10_000 });
      await page.keyboard.press('Escape');

      // Unvisited lazy chunk (PriceCardPanel) fails gracefully into ErrorBoundary offline (no white screen)
      await page.getByTestId('price-card-open').click();
      await expect(page.getByTestId('error-boundary-fallback')).toBeVisible({ timeout: 10_000 });
      await expect(page.getByTestId('error-boundary-retry')).toBeVisible();
      await page.keyboard.press('Escape');

      // Terrain auto-downgrades offline to local DEM / 2D hillshade-only
      await page.waitForFunction(() => {
        const w = window as Window & { __chmTerrain?: TerrainApi };
        return Boolean(w.__chmTerrain);
      });
      const terrainState = await page.evaluate(() => {
        const w = window as Window & { __chmTerrain?: TerrainApi };
        return {
          state: w.__chmTerrain!.getState(),
          hasTerrain: w.__chmTerrain!.hasTerrain(),
        };
      });
      expect(terrainState.state.provider).toBe('local');
      expect(terrainState.state.disable3d).toBe(true);
      expect(terrainState.state.hillshadeOnly).toBe(true);
      expect(terrainState.hasTerrain).toBe(false);

      expect(pageErrors).toEqual([]);
    } finally {
      await context.setOffline(false);
    }

    // Banner disappears once back online
    await expect(page.getByTestId('offline-banner')).toHaveCount(0);
  });

  test('narrow mobile offline banner does not obstruct header, timeline, year badge, or onboarding bubble', async ({
    page,
    context,
    isMobile,
  }) => {
    test.skip(!isMobile, 'narrow mobile offline banner layout case');

    await page.goto('./');
    await expect(page.getByTestId('map-view')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId('onboarding-bubble')).toBeVisible({ timeout: 15_000 });

    await context.setOffline(true);
    try {
      const banner = page.getByTestId('offline-banner');
      await expect(banner).toBeVisible();

      const viewport = page.viewportSize()!;
      const bannerBox = await banner.boundingBox();
      const headerBox = await page.locator('.app-header').boundingBox();
      const timelineBox = await page.getByTestId('year-control').boundingBox();
      const badgeBox = await page.getByTestId('mobile-year-badge').boundingBox();
      const bubbleBox = await page.getByTestId('onboarding-bubble').boundingBox();

      expect(bannerBox).not.toBeNull();
      expect(headerBox).not.toBeNull();
      expect(timelineBox).not.toBeNull();
      expect(badgeBox).not.toBeNull();
      expect(bubbleBox).not.toBeNull();

      // Within viewport
      expect(bannerBox!.x).toBeGreaterThanOrEqual(0);
      expect(bannerBox!.y).toBeGreaterThanOrEqual(0);
      expect(bannerBox!.x + bannerBox!.width).toBeLessThanOrEqual(viewport.width + 1);
      expect(bannerBox!.y + bannerBox!.height).toBeLessThanOrEqual(viewport.height + 1);

      // Zero overlap with critical controls
      expect(rectsOverlap(bannerBox!, headerBox!)).toBe(false);
      expect(rectsOverlap(bannerBox!, timelineBox!)).toBe(false);
      expect(rectsOverlap(bannerBox!, badgeBox!)).toBe(false);
      expect(rectsOverlap(bannerBox!, bubbleBox!)).toBe(false);
    } finally {
      await context.setOffline(false);
    }
  });
  for (const controlledBySw of [false, true]) {
    test.describe(
      controlledBySw
        ? 'lazy retry with active Service Worker'
        : 'lazy retry without Service Worker',
      () => {
        test.use({ serviceWorkers: controlledBySw ? 'allow' : 'block' });

        test('retried PriceCardPanel chunk loads successfully after blocking and restoring network', async ({
          page,
          context,
          isMobile,
        }) => {
          test.skip(isMobile, 'desktop lazy chunk retry case');
          const pageErrors: string[] = [];
          page.on('pageerror', (err) => pageErrors.push(err.message));
          await page.addInitScript(() => {
            window.localStorage.setItem('chm:onboarding:v1', 'done');
          });

          await page.goto('./');
          await expect(page.getByTestId('map-view')).toBeVisible({ timeout: 30_000 });
          if (controlledBySw) {
            await page.evaluate(async () => {
              await navigator.serviceWorker.ready;
            });
            await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller), {
              timeout: 15_000,
            });
          }
          await page.waitForLoadState('networkidle');

          const chunkPattern = /\/assets\/PriceCardPanel-[^/?]+\.js(?:\?.*)?$/;
          let blockedRequests = 0;
          const blockRoute = async (route: Route) => {
            blockedRequests += 1;
            await route.abort('internetdisconnected');
          };

          try {
            if (controlledBySw) {
              await context.setOffline(true);
            } else {
              await page.route(chunkPattern, blockRoute);
            }

            await page.getByTestId('price-card-open').click();
            const fallback = page.getByTestId('error-boundary-fallback');
            await expect(fallback).toBeVisible({ timeout: 10_000 });
            await expect(fallback).toContainText('物价换算面板加载失败');
            await expect(page.getByTestId('price-card-panel')).toHaveCount(0);
            if (!controlledBySw) expect(blockedRequests).toBeGreaterThan(0);

            if (controlledBySw) {
              await context.setOffline(false);
            } else {
              await page.unroute(chunkPattern, blockRoute);
            }

            await page.evaluate(() => {
              (window as Window & { __chmRetryMarker?: boolean }).__chmRetryMarker = true;
            });
            const recoveredResponse = context.waitForEvent('response', {
              predicate: (res) => chunkPattern.test(new URL(res.url()).pathname) && res.ok(),
              timeout: 15_000,
            });
            await page.getByTestId('error-boundary-retry').click();
            await recoveredResponse;
            await expect(page.getByTestId('price-card-panel')).toBeVisible({ timeout: 15_000 });
            await expect(fallback).toHaveCount(0);
            expect(
              await page.evaluate(
                () => (window as Window & { __chmRetryMarker?: boolean }).__chmRetryMarker,
              ),
            ).toBe(true);
            await expect
              .poll(() =>
                page.evaluate(() =>
                  Array.from(
                    document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]'),
                  ).some(
                    (link) =>
                      /\/assets\/PriceCardPanel-[^/]+\.css$/.test(link.href) &&
                      link.sheet !== null &&
                      link.sheet.cssRules.length > 0,
                  ),
                ),
              )
              .toBe(true);
            expect(pageErrors).toEqual([]);
          } finally {
            await context.setOffline(false);
          }
        });
      },
    );
  }
});
