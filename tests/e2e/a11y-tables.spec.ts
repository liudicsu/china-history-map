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
