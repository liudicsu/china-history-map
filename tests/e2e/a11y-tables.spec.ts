import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

async function assertNoSeriousOrCriticalAxeViolations(page: Page, label: string) {
  const results = await new AxeBuilder({ page }).analyze();
  const severe = results.violations.filter(
    (v) => v.impact === 'serious' || v.impact === 'critical',
  );
  if (severe.length > 0) {
    const details = severe
      .map(
        (v) =>
          '[' +
          String(v.impact) +
          '] ' +
          v.id +
          ': ' +
          v.help +
          ' -> ' +
          v.nodes.map((n) => n.target.join(' ')).join('; '),
      )
      .join('\n');
    expect(severe, 'axe-core 发现严重/致命无障碍违规（' + label + '）：\n' + details).toEqual([]);
  }
}

test.describe('M6 6.5 — 表格替代视图、无障碍与 axe-core', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem('chm.onboarding.v1.status', 'completed');
    });
  });

  test('时间轴滑块具备 role="slider" 与含真实年号的 aria-valuetext（955 年）', async ({ page }) => {
    await page.goto('./?t=955&z=4&c=114,34');
    const slider = page.getByTestId('year-slider');
    await expect(slider).toBeVisible({ timeout: 15_000 });
    await expect(slider).toHaveAttribute('role', 'slider');
    await expect(slider).toHaveAttribute('aria-valuenow', '955');
    await expect(slider).toHaveAttribute('aria-valuetext', '955年 后周显德二年', {
      timeout: 15_000,
    });
  });

  test('三类语义化表格替代视图可展开、切换、按 Esc 关闭且含真实数据与空状态', async ({ page }) => {
    const vp = page.viewportSize()!;
    const isMobile = vp.width < 768;

    await page.goto('./?t=955&z=4&c=114,34');
    await expect(page.getByTestId('year-control')).toBeVisible({ timeout: 15_000 });

    await assertNoSeriousOrCriticalAxeViolations(page, isMobile ? 'mobile-main' : 'desktop-main');

    if (isMobile) {
      await page.getByTestId('mobile-menu-toggle').click();
      await page.getByTestId('mobile-menu-table-views').click();
    } else {
      await page.getByTestId('table-views-open').click();
    }

    const panel = page.getByTestId('table-views-panel');
    await expect(panel).toBeVisible({ timeout: 10_000 });

    const regimesTable = page.getByTestId('table-regimes');
    await expect(regimesTable).toBeVisible({ timeout: 10_000 });
    await expect(regimesTable.locator('caption')).toContainText('955 年');
    await expect(regimesTable.locator('thead th[scope="col"]')).toHaveCount(5);
    await expect(regimesTable).toContainText('后周');
    await expect(regimesTable).toContainText('显德二年');

    const panelBox = await panel.boundingBox();
    const yearBox = await page.getByTestId('year-control').boundingBox();
    expect(panelBox).not.toBeNull();
    expect(yearBox).not.toBeNull();
    const overlapsYear =
      panelBox!.x < yearBox!.x + yearBox!.width &&
      panelBox!.x + panelBox!.width > yearBox!.x &&
      panelBox!.y < yearBox!.y + yearBox!.height &&
      panelBox!.y + panelBox!.height > yearBox!.y;
    expect(overlapsYear, '表格替代视图不应遮挡时间轴').toBe(false);

    await assertNoSeriousOrCriticalAxeViolations(
      page,
      isMobile ? 'mobile-table-regimes' : 'desktop-table-regimes',
    );

    await page.getByTestId('table-view-tab-lineage').click();
    await expect(page.getByTestId('table-lineage-empty')).toBeVisible();
    await expect(page.getByTestId('table-lineage-empty')).toContainText('尚未选中');

    await page.getByTestId('table-view-tab-route').click();
    await expect(page.getByTestId('table-route-empty')).toBeVisible();
    await expect(page.getByTestId('table-route-empty')).toContainText('未计算路线');

    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
  });

  test('快捷键帮助浮层焦点圈定、关闭还回焦点、打开期间屏蔽背后单键且 axe-core 0 严重违规', async ({
    page,
  }) => {
    const vp = page.viewportSize()!;
    test.skip(vp.width < 768, '快捷键焦点圈定与单键屏蔽主要面向桌面键盘用户');

    await page.goto('./?t=1111&z=4&c=114,34');
    const helpBtn = page.getByTestId('shortcut-help-open');
    await expect(helpBtn).toBeVisible({ timeout: 15_000 });

    await helpBtn.focus();
    await helpBtn.click();

    const overlay = page.getByTestId('shortcut-help-overlay');
    await expect(overlay).toBeVisible({ timeout: 10_000 });

    const closeBtn = page.getByTestId('shortcut-help-close');
    await expect(closeBtn).toBeFocused();

    await page.keyboard.press('Tab');
    const focusInsideAfterTab = await page.evaluate(() => {
      const dialog = document.querySelector('[data-testid="shortcut-help-overlay"]');
      return Boolean(dialog && dialog.contains(document.activeElement));
    });
    expect(focusInsideAfterTab).toBe(true);

    await page.keyboard.press('Shift+Tab');
    const focusInsideAfterShiftTab = await page.evaluate(() => {
      const dialog = document.querySelector('[data-testid="shortcut-help-overlay"]');
      return Boolean(dialog && dialog.contains(document.activeElement));
    });
    expect(focusInsideAfterShiftTab).toBe(true);

    await page.keyboard.press('4');
    await page.keyboard.press('Alt+ArrowRight');
    expect(new URL(page.url()).searchParams.get('mode')).toBeNull();
    expect(new URL(page.url()).searchParams.get('t')).toBe('1111');

    await assertNoSeriousOrCriticalAxeViolations(page, 'desktop-shortcut-help');

    await page.keyboard.press('Escape');
    await expect(overlay).toBeHidden();
    await expect(helpBtn).toBeFocused();
  });
  test('路线模式下计算路线后，路线分段表展示真实分段且 axe-core 0 严重违规', async ({ page }) => {
    const vp = page.viewportSize()!;
    const isMobile = vp.width < 768;

    await page.goto('./?m=route&t=1100&z=4&c=114,34');
    const submitBtn = page.getByTestId('route-submit');
    await expect(submitBtn).toBeEnabled({ timeout: 15_000 });
    await submitBtn.click();
    await expect(page.getByTestId('route-length')).toBeVisible({ timeout: 15_000 });

    if (isMobile) {
      await page.getByTestId('mobile-menu-toggle').click();
      await page.getByTestId('mobile-menu-table-views').click();
    } else {
      await page.getByTestId('table-views-open').click();
    }

    await expect(page.getByTestId('table-views-panel')).toBeVisible({ timeout: 10_000 });
    await page.getByTestId('table-view-tab-route').click();

    const routeTable = page.getByTestId('table-route');
    await expect(routeTable).toBeVisible({ timeout: 10_000 });
    await expect(routeTable.locator('caption')).toContainText('路线分段表');
    await expect(routeTable.locator('thead th[scope="col"]')).toHaveCount(7);
    await expect(routeTable.locator('tbody tr').first()).toBeVisible();
    await expect(routeTable).toContainText('暂无可靠程限数据');

    await assertNoSeriousOrCriticalAxeViolations(
      page,
      isMobile ? 'mobile-table-route' : 'desktop-table-route',
    );
  });
});

type Box = { x: number; y: number; width: number; height: number };

function boxesOverlap(a: Box, b: Box): boolean {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

async function visibleBox(page: Page, selector: string): Promise<Box | null> {
  const loc = page.locator(selector).first();
  if ((await loc.count()) === 0 || !(await loc.isVisible())) return null;
  return loc.boundingBox();
}

test.describe('M6 6.5 — 表格替代视图布局不遮挡关键控件', () => {
  test('桌面 1280×720 首次访问展开表格面板时不遮挡引导气泡、顶栏、时间轴、图例与右侧实体面板', async ({
    page,
  }) => {
    const vp = page.viewportSize()!;
    test.skip(vp.width < 768, '桌面首次访问布局');

    await page.goto('./?t=955&z=4&c=114,34');
    await expect(page.getByTestId('year-control')).toBeVisible({ timeout: 15_000 });
    const bubble = page.getByTestId('onboarding-bubble');
    await expect(bubble).toBeVisible({ timeout: 15_000 });

    await page.getByTestId('table-views-open').click();
    const panel = page.getByTestId('table-views-panel');
    await expect(panel).toBeVisible({ timeout: 10_000 });
    await expect(page.getByTestId('table-regimes')).toBeVisible({ timeout: 10_000 });
    await expect(bubble).toBeVisible();

    const panelBox = await panel.boundingBox();
    expect(panelBox).not.toBeNull();

    for (const [label, selector] of [
      ['引导气泡', '[data-testid="onboarding-bubble"]'],
      ['顶栏', '.app-header'],
      ['时间轴', '[data-testid="year-control"]'],
      ['锁定地区', '[data-testid="lock-place"]'],
      ['疆域图例', '[data-testid="territory-legend"]'],
    ] as const) {
      const other = await visibleBox(page, selector);
      expect(other, label + ' 应可见').not.toBeNull();
      expect(boxesOverlap(panelBox!, other!), '表格面板不应遮挡' + label).toBe(false);
    }

    await page.getByTestId('onboarding-bubble').getByRole('button', { name: '跳过' }).click();
    await expect(bubble).toBeHidden();
    const county = page.locator('[data-testid^="place-county-"]').first();
    await expect(county).toBeVisible({ timeout: 10_000 });
    await county.click();
    const entity = page.locator('.entity-panel').first();
    await expect(entity).toBeVisible({ timeout: 15_000 });
    await expect(panel).toBeVisible();
    const panelAfter = await panel.boundingBox();
    const entityBox = await entity.boundingBox();
    expect(panelAfter).not.toBeNull();
    expect(entityBox).not.toBeNull();
    expect(boxesOverlap(panelAfter!, entityBox!), '表格面板不应遮挡右侧实体面板').toBe(false);

    for (const [label, selector] of [
      ['顶栏', '.app-header'],
      ['时间轴', '[data-testid="year-control"]'],
      ['锁定地区', '[data-testid="lock-place"]'],
      ['疆域图例', '[data-testid="territory-legend"]'],
    ] as const) {
      const other = await visibleBox(page, selector);
      expect(other, label + ' 应可见').not.toBeNull();
      expect(boxesOverlap(panelAfter!, other!), '打开实体面板后，表格面板不应遮挡' + label).toBe(
        false,
      );
    }
  });

  test('窄屏 360×740 展开表格面板时不遮挡顶栏、时间轴、年份角标、引导气泡、图表坞、剖面按钮与抽屉手柄', async ({
    page,
  }) => {
    const vp = page.viewportSize()!;
    test.skip(vp.width >= 768, '窄屏布局');

    await page.goto('./?t=1111&z=3&c=105,35');
    await expect(page.getByTestId('year-control')).toBeVisible({ timeout: 15_000 });
    const bubble = page.getByTestId('onboarding-bubble');
    await expect(bubble).toBeVisible({ timeout: 15_000 });

    await page.getByTestId('search-open').evaluate((el) => (el as HTMLElement).click());
    const searchInput = page.getByTestId('search-input');
    await expect(searchInput).toBeVisible({ timeout: 10_000 });
    await searchInput.fill('钱塘');
    const firstHit = page.locator('[data-testid^="search-hit-"]').first();
    await expect(firstHit).toBeVisible({ timeout: 15_000 });
    await firstHit.evaluate((el) => (el as HTMLElement).click());
    await expect(page.getByTestId('mobile-drawer-handle')).toBeVisible({ timeout: 15_000 });

    await page.getByTestId('mobile-menu-toggle').evaluate((el) => (el as HTMLElement).click());
    await page.getByTestId('mobile-menu-table-views').evaluate((el) => (el as HTMLElement).click());
    const panel = page.getByTestId('table-views-panel');
    await expect(panel).toBeVisible({ timeout: 10_000 });
    await expect(page.getByTestId('table-regimes')).toBeVisible({ timeout: 10_000 });
    await expect(page.getByTestId('chart-dock-toggle')).toBeVisible({ timeout: 10_000 });
    await expect(page.getByTestId('profile-tool-btn')).toBeVisible({ timeout: 10_000 });

    const panelBox = await panel.boundingBox();
    expect(panelBox).not.toBeNull();

    for (const [label, selector] of [
      ['顶栏', '.app-header'],
      ['时间轴', '[data-testid="year-control"]'],
      ['年份角标', '.mobile-year-badge'],
      ['引导气泡', '[data-testid="onboarding-bubble"]'],
      ['底部抽屉手柄', '[data-testid="mobile-drawer-handle"]'],
      ['图表坞', '[data-testid="chart-dock-toggle"]'],
      ['剖面按钮', '[data-testid="profile-tool-btn"]'],
    ] as const) {
      const other = await visibleBox(page, selector);
      expect(other, label + ' 应可见').not.toBeNull();
      expect(boxesOverlap(panelBox!, other!), '表格面板不应遮挡' + label).toBe(false);
    }
    // 完成引导后剖面按钮位置会变化，仍不应被表格面板遮挡
    await bubble.getByRole('button', { name: '跳过' }).click();
    await expect(bubble).toBeHidden();
    const profile = page.getByTestId('profile-tool-btn');
    await expect(profile).toBeVisible();
    const panelAfter = await panel.boundingBox();
    const profileAfter = await profile.boundingBox();
    expect(panelAfter).not.toBeNull();
    expect(profileAfter).not.toBeNull();
    expect(boxesOverlap(panelAfter!, profileAfter!), '完成引导后，表格面板不应遮挡剖面按钮').toBe(
      false,
    );
  });

  test('桌面表格列保持单行可读，并可横向滚动查看全部列', async ({ page }) => {
    const vp = page.viewportSize()!;
    test.skip(vp.width < 768, '桌面表格可读性');
    await page.addInitScript(() => {
      window.localStorage.setItem('chm.onboarding.v1.status', 'completed');
    });
    await page.goto('./?t=955&z=4&c=114,34');
    await page.getByTestId('table-views-open').click();
    await expect(page.getByTestId('table-regimes')).toBeVisible({ timeout: 10_000 });

    const scroll = page.locator('.table-views-scroll');
    await expect(scroll).toHaveAttribute('tabindex', '0');
    const metrics = await scroll.evaluate((el) => {
      const table = el.querySelector('table')!;
      const cells = [
        ...table.querySelectorAll('thead th, tbody tr:first-child th, tbody tr:first-child td'),
      ];
      const wrapped = cells
        .filter((cell) => {
          const range = document.createRange();
          range.selectNodeContents(cell);
          const rects = [...range.getClientRects()].filter((r) => r.width > 0 && r.height > 0);
          return new Set(rects.map((r) => Math.round(r.top))).size > 1;
        })
        .map((cell) => cell.textContent);
      return {
        tableWidth: table.getBoundingClientRect().width,
        scrollWidth: el.scrollWidth,
        clientWidth: el.clientWidth,
        overflowX: getComputedStyle(el).overflowX,
        wrapped,
      };
    });
    expect(metrics.tableWidth).toBeGreaterThanOrEqual(360);
    expect(metrics.scrollWidth).toBeGreaterThan(metrics.clientWidth);
    expect(metrics.overflowX).toBe('auto');
    expect(metrics.wrapped).toEqual([]);

    await scroll.focus();
    await expect(scroll).toBeFocused();
    await scroll.evaluate((el) => {
      el.scrollLeft = el.scrollWidth;
    });
    await expect.poll(() => scroll.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
    await assertNoSeriousOrCriticalAxeViolations(page, 'desktop-table-horizontal-scroll');
  });
});
