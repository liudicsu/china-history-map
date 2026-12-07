import { expect, test } from '@playwright/test';

test.describe('Route UI @m4', () => {
  test('route panel shows 暂无可靠程限数据 and can pathfind', async ({ page }) => {
    await page.goto('./?m=route&t=1100');
    await page.waitForFunction(
      () => Boolean((window as Window & { __chmRouteGraph?: unknown }).__chmRouteGraph),
      undefined,
      { timeout: 120_000 },
    );
    await expect(page.getByTestId('route-panel')).toBeVisible();
    await page.getByTestId('route-from').fill('开封');
    await page.getByTestId('route-to').fill('杭州');
    await page.getByTestId('route-year').fill('1100');
    await page.getByTestId('route-traveler').selectOption('grain-barge');
    await page.getByTestId('route-submit').click();
    await expect(page.getByTestId('route-length')).toContainText('km');
    await expect(page.getByTestId('route-days')).toContainText('暂无可靠程限数据');
    // must not show a bare「约 N 天」numeric estimate
    await expect(page.getByTestId('route-days')).not.toContainText('约');
  });
});
