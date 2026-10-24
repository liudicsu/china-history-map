import { expect, test, type Page } from '@playwright/test';
import { TERRITORY_LAYER_IDS } from '../../src/map/territory';

// map-instance 断言依赖 window.__chmMaps；release 构建不暴露该全局。
function collectConsoleErrors(page: Page): string[] {
  const consoleErrors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  return consoleErrors;
}

async function loadView(page: Page, path: string): Promise<void> {
  await page.goto(path);
  await expect(page.getByTestId('map-view')).toBeVisible();
  await page.waitForLoadState('networkidle');
}

test('@m1 territory layers are wired into the main map', async ({ page }) => {
  test.skip(process.env.BUILD_KIND === 'release', '地图实例仅供测试，release 构建不暴露 __chmMaps');
  const consoleErrors = collectConsoleErrors(page);

  await loadView(page, './?t=920');

  // window.__chmMaps 只在浏览器里存在，断言必须经 page.waitForFunction / page.evaluate。
  await page.waitForFunction(
    (layerIds: string[]) => {
      const main = window.__chmMaps?.main;
      if (!main || !main.loaded() || !main.isStyleLoaded()) return false;
      const style = main.getStyle();
      if (!style) return false;
      const ids = style.layers.map((layer) => layer.id);
      return layerIds.every((id) => ids.includes(id));
    },
    [...TERRITORY_LAYER_IDS],
    { timeout: 15_000 },
  );

  await expect
    .poll(
      async () =>
        page.evaluate(() => {
          const main = window.__chmMaps?.main;
          if (!main || !main.loaded() || !main.isStyleLoaded()) return 0;
          try {
            return (
              main.querySourceFeatures('territory', { sourceLayer: 'capital' }).length +
              main.querySourceFeatures('territory', { sourceLayer: 'missing' }).length
            );
          } catch {
            return 0;
          }
        }),
      { timeout: 15_000 },
    )
    .toBeGreaterThan(0);

  const legend = page.getByTestId('territory-legend');
  await expect(legend).toBeVisible();
  await expect(legend).toContainText('部族地区（无政权数据）');

  expect(consoleErrors).toEqual([]);
});

test('@m1 subYear badge shows 本年内存续约 n 个月', async ({ page }) => {
  const consoleErrors = collectConsoleErrors(page);

  await loadView(page, './?t=1127');
  await expect(page.getByTestId('subyear-badges')).toContainText('本年内存续约 1 个月');

  await loadView(page, './?t=960');
  // 角标在 index 加载前同样不存在；先等图例出现（index 已加载）再断言没有角标。
  await expect(page.getByTestId('territory-legend')).toBeVisible();
  await expect(page.getByTestId('subyear-badges')).toHaveCount(0);

  expect(consoleErrors).toEqual([]);
});

test('@m1 default year is 907', async ({ page }) => {
  const consoleErrors = collectConsoleErrors(page);

  await loadView(page, './');

  await expect(page.getByTestId('map-view')).toHaveAttribute('data-year', '907');

  expect(consoleErrors).toEqual([]);
});

test('@m1 t=907 shows 唐 至四月 and 后梁 四月起 badges', async ({ page }) => {
  const consoleErrors = collectConsoleErrors(page);

  await loadView(page, './?t=907');
  await expect(page.getByTestId('territory-legend')).toBeVisible();
  const badges = page.getByTestId('subyear-badges');
  await expect(badges).toContainText('至四月');
  await expect(badges).toContainText('四月起');

  expect(consoleErrors).toEqual([]);
});
