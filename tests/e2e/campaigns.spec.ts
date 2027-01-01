import { expect, test } from '@playwright/test';

test.describe('Campaigns @m4', () => {
  test('sel=event:chanyuan-1004 opens panel; strength shows 暂无可靠数据', async ({ page }) => {
    await page.goto('./?year=1004&sel=event:chanyuan-1004');
    await page.waitForFunction(
      () => {
        const w = window as Window & { __chmCampaigns?: { count: number } };
        return (w.__chmCampaigns?.count ?? 0) >= 9;
      },
      undefined,
      { timeout: 120_000 },
    );

    const ok = await page.evaluate(() => {
      const w = window as Window & { __chmSelectCampaign?: (id: string) => boolean };
      return Boolean(w.__chmSelectCampaign?.('event:chanyuan-1004'));
    });
    expect(ok).toBe(true);

    await expect(page.getByTestId('campaign-panel')).toBeVisible();
    await expect(page.getByTestId('campaign-panel-title')).toContainText('澶渊');
    await expect(page.getByTestId('campaign-strength-0')).toContainText('暂无可靠数据');
    await expect(page.getByTestId('campaign-step-0')).toContainText('暂缺确切行军路线');
  });
});
