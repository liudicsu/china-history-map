import { existsSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import type { Map as MapLibreMap } from 'maplibre-gl';

const HAS_DATA =
  existsSync('public/data/admin/units.pmtiles') &&
  existsSync('public/data/admin/unit-index.json') &&
  existsSync('public/data/core/basemap.pmtiles');

const VISIBLE = ['visible', 'visible', 'visible'];
const NONE = ['none', 'none', 'none'];

type Action = 'read' | 'zoomOut' | 'countRenders';

// Release 构建不暴露 __chmMaps；与 compare.spec.ts 一样从 React fiber 读取主地图，
// 使该回归测试在默认 CI 与桌面 release 预览中都能真实执行。
async function inspect(page: Page, action: Action = 'read') {
  return page.evaluate(async (act) => {
    const root = document.querySelector('[data-testid="admin-unit-labels"]');
    let map: MapLibreMap | undefined = window.__chmMaps?.main;
    if (!map && root) {
      const key = Object.getOwnPropertyNames(root).find((k) => k.startsWith('__reactFiber'));
      let fiber = key ? (root as unknown as Record<string, unknown>)[key] : null;
      while (fiber && !map) {
        const node = fiber as {
          memoizedProps?: { map?: MapLibreMap };
          return?: unknown;
        };
        const candidate = node.memoizedProps?.map;
        if (candidate && typeof candidate.getLayoutProperty === 'function') map = candidate;
        fiber = node.return ?? null;
      }
    }
    if (!map) return null;

    if (act === 'zoomOut') {
      const m = map;
      await new Promise<void>((resolve) => {
        const timer = window.setTimeout(resolve, 10_000);
        m.once('idle', () => {
          window.clearTimeout(timer);
          resolve();
        });
        m.jumpTo({ center: [120.6, 30.44], zoom: 3.5 });
      });
    }

    let renders = 0;
    if (act === 'countRenders') {
      const m = map;
      const onRender = () => {
        renders += 1;
      };
      m.on('render', onRender);
      await new Promise((resolve) => window.setTimeout(resolve, 1500));
      m.off('render', onRender);
    }

    const m = map;
    const center = m.getCenter();
    return {
      zoom: m.getZoom(),
      center: [center.lng, center.lat],
      fills: ['admin-r1-fill', 'admin-r2-fill', 'admin-county-fill'].map((id) =>
        m.getLayer(id) ? String(m.getLayoutProperty(id, 'visibility') ?? 'visible') : null,
      ),
      renders,
    };
  }, action);
}

test.describe('锁定地区与行政层级 LOD', () => {
  test.skip(!HAS_DATA, 'needs local units.pmtiles + unit-index + basemap');

  test('@m6 锁定县级后缩小到 z=3.5，原地解锁立即恢复 auto LOD，且地图保持空闲', async ({
    page,
  }) => {
    test.skip((page.viewportSize()?.width ?? 1280) < 768, '锁定地区按钮直接显示在桌面端');

    await page.addInitScript(() =>
      window.localStorage.setItem('chm.onboarding.v1.status', 'skipped'),
    );
    await page.goto('./?t=1100&z=8&c=120.60,30.44');
    await expect(page.getByTestId('map-view')).toBeVisible();

    await expect
      .poll(async () => (await inspect(page))?.fills ?? null, { timeout: 60_000 })
      .toEqual(VISIBLE);
    expect((await inspect(page))!.zoom).toBeCloseTo(8, 5);

    const lock = page.getByTestId('lock-place');
    await expect(lock).toBeVisible();
    await lock.click();
    await expect(lock).toHaveAttribute('aria-pressed', 'true');

    const zoomedOut = await inspect(page, 'zoomOut');
    expect(zoomedOut).not.toBeNull();
    expect(zoomedOut!.zoom).toBeCloseTo(3.5, 5);
    // 锁定期间保持县级层级。
    expect(zoomedOut!.fills).toEqual(VISIBLE);

    // 只点击解锁按钮，不再移动地图。
    await lock.click();
    await expect(lock).toHaveAttribute('aria-pressed', 'false');
    await expect
      .poll(async () => (await inspect(page))?.fills ?? null, { timeout: 3_000 })
      .toEqual(NONE);

    const unlocked = await inspect(page);
    expect(unlocked!.zoom).toBeCloseTo(zoomedOut!.zoom, 5);
    expect(unlocked!.center[0]).toBeCloseTo(zoomedOut!.center[0]!, 5);
    expect(unlocked!.center[1]).toBeCloseTo(zoomedOut!.center[1]!, 5);

    // 解锁后地图应停止持续重绘。
    await page.waitForTimeout(1000);
    const idle = await inspect(page, 'countRenders');
    expect(idle).not.toBeNull();
    expect(idle!.renders, '解锁后不应持续重绘').toBeLessThan(5);
    expect(idle!.fills).toEqual(NONE);
  });
});
