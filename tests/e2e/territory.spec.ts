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

  // 此处不隔离历史层：正向确认真实历史面仍画在主图上。
  await expect
    .poll(() =>
      page.evaluate(() => {
        const map = window.__chmMaps?.main;
        return (
          map?.queryRenderedFeatures({
            layers: ['territory-piece-fill', 'territory-borrow-fill'],
          }).length ?? 0
        );
      }),
    )
    .toBeGreaterThan(0);

  const legend = page.getByTestId('territory-legend');
  await expect(legend).toBeVisible();
  // TR-84 已改为周边 / 缺数据两组；旧标签不再属于现行产品。
  await expect(page.getByTestId('territory-legend-neighbors')).toContainText('周边');
  await expect(page.getByTestId('territory-legend-no-territory')).toContainText(
    '本年无疆域数据（不是没有政权）',
  );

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

test('@m1 default year is 1111 (TR-84)', async ({ page }) => {
  const consoleErrors = collectConsoleErrors(page);

  await loadView(page, './');

  await expect(page.getByTestId('map-view')).toHaveAttribute('data-year', '1111');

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

// TR-105：真实时间轴操作：原生 range 的键盘行为、按钮边界、数字控件和 URL 联动。
test('TR105 year slider: boundaries, buttons, numeric input and reload stay in sync', async ({
  page,
}) => {
  await loadView(page, './?t=1111');
  const slider = page.getByRole('slider', { name: '年份', exact: true });
  const number = page.getByRole('spinbutton', { name: '年份数字' });
  const year = async (expected: number) => {
    await expect(page.getByTestId('map-view')).toHaveAttribute('data-year', String(expected));
    await expect(number).toHaveValue(String(expected));
    await expect(slider).toHaveAttribute('aria-valuetext', new RegExp(`^${expected}\\s*年`));
    await expect(page).toHaveURL(new RegExp(`[?&]t=${expected}(&|$)`));
  };
  await slider.press('Home');
  await year(907);
  await expect(page.getByRole('button', { name: '上一年' })).toBeDisabled();
  await slider.press('ArrowLeft');
  await year(907);
  await page.getByRole('button', { name: '下一年' }).click();
  await year(908);
  await slider.press('End');
  await year(1368);
  await expect(page.getByRole('button', { name: '下一年' })).toBeDisabled();
  await slider.press('ArrowRight');
  await year(1368);
  await page.getByRole('button', { name: '上一年' }).click();
  await year(1367);
  await number.fill('1004');
  await number.press('Enter');
  await year(1004);
  // Enter 后输入框仍聚焦：下一次编辑必须生效，不能被旧 year 受控值吞掉。
  await number.fill('1006');
  await number.press('Enter');
  await year(1006);
  await slider.press('ArrowLeft');
  await year(1005);
  await page.reload();
  await year(1005);
});

test('TR105 borrow legend: Wuyue 907 own face, 908–952 borrowed CHGIS, gap at 953', async ({
  page,
}, testInfo) => {
  await loadView(page, './?t=907');
  const borrowed = page.getByTestId('territory-legend-borrow').filter({ hasText: '吴越' });
  const measured = page.getByTestId('territory-legend-measured').filter({ hasText: '吴越' });
  await expect(measured).toHaveCount(1);
  await expect(borrowed).toHaveCount(0);
  const number = page.getByRole('spinbutton', { name: '年份数字' });
  for (const year of [908, 938, 952]) {
    await number.fill(String(year));
    await number.press('Enter');
    await expect(page.getByTestId('map-view')).toHaveAttribute('data-year', String(year));
    await expect(borrowed).toContainText('借 907 CHGIS（非本年实测）');
    await expect(borrowed).toContainText('908–952');
    await expect(measured).toHaveCount(0);
    await expect(page.getByTestId('territory-legend-key')).toContainText('非本年实测');
  }
  await testInfo.attach('wuyue-borrow-952', {
    body: await page.screenshot(),
    contentType: 'image/png',
  });
  await number.fill('953');
  await number.press('Enter');
  await expect(page.getByTestId('map-view')).toHaveAttribute('data-year', '953');
  await expect(borrowed).toHaveCount(0);
  await expect(measured).toHaveCount(0);
  await expect(page.getByTestId('territory-legend-no-territory')).toContainText('吴越');
  await number.fill('1111');
  await number.press('Enter');
  await expect(
    page.getByTestId('territory-legend-measured').filter({ hasText: '北宋' }),
  ).toHaveCount(1);
  await expect(page.getByTestId('territory-legend-borrow').filter({ hasText: '北宋' })).toHaveCount(
    0,
  );
});

test('TR105 real capital point hover and click show contemporary name and approximate modern site', async ({
  page,
}, testInfo) => {
  await loadView(page, './?t=1111&c=114.34028,34.79361&z=7');
  await page.waitForFunction(() => {
    const map = window.__chmMaps?.main;
    if (!map || !map.loaded() || !map.isStyleLoaded()) return false;
    return map
      .queryRenderedFeatures({ layers: ['territory-capital'] })
      .some((feature) => feature.properties?.id === 'capital:northern-song-bianliang');
  });
  // 只读取投影以定位真实地图点；不调用事件 handler、map.fire 或向页面注入事件。
  const position = await page.evaluate(() => {
    const map = window.__chmMaps!.main!;
    const point = map.project([114.34028, 34.79361]);
    const rect = map.getCanvas().getBoundingClientRect();
    return { x: rect.left + point.x, y: rect.top + point.y };
  });
  await page.mouse.move(position.x, position.y);
  const popup = page.getByTestId('capital-popup');
  await expect(popup).toHaveAttribute('data-capital-id', 'capital:northern-song-bianliang');
  await expect(popup).toContainText('开封府（东京）');
  await expect(popup).toContainText('今址近似');
  await expect(popup).toContainText('今河南开封市');
  await page.mouse.move(position.x + 100, position.y + 100);
  await expect(popup).toHaveCount(0);
  await page.mouse.click(position.x, position.y);
  await expect(popup).toContainText('今址近似');
  await testInfo.attach('capital-real-point-popup', {
    body: await page.screenshot(),
    contentType: 'image/png',
  });
});
