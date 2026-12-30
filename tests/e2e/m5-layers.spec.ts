import { expect, test } from '@playwright/test';

test.describe('M5 5.3 Hukou & Bian River Caoyun layers', () => {
  test('hukou layer shows snapshot badge 1080 at t=1090 (no interpolation) and 1102 quality warning', async ({
    page,
  }) => {
    await page.goto('./?t=1090&hukou=1&e2e=1');
    const badge = page.getByTestId('hukou-snapshot-badge');
    await expect(badge).toBeVisible();
    await expect(badge).toContainText('1080');

    await page.goto('./?t=1102&hukou=1&e2e=1');
    await expect(page.getByTestId('hukou-snapshot-badge')).toContainText('1102');
    await page.getByTestId('hukou-mode-toggle').click();
    await expect(page.getByTestId('hukou-quality-warning')).toBeVisible();
    await expect(page.getByTestId('hukou-quality-warning')).toContainText('男口说');

    await page.goto('./?t=1000&hukou=1&e2e=1');
    await expect(page.getByTestId('hukou-no-data')).toBeVisible();
  });

  test('caoyun layer shows dual-unit legend, schematic speed notice, detail panel, and missing-year label', async ({
    page,
  }) => {
    await page.goto('./?t=995&caoyun=1&e2e=1');
    await expect(page.getByTestId('caoyun-panel')).toBeVisible();
    await expect(page.getByTestId('caoyun-data-year-badge')).toContainText('995');
    await expect(page.getByTestId('caoyun-legend')).toContainText('万石');
    await expect(page.getByTestId('caoyun-legend')).toContainText('万公吨');
    await expect(page.getByTestId('caoyun-speed-notice')).toContainText('示意');

    await page.getByTestId('caoyun-detail-toggle').click();
    await expect(page.getByTestId('caoyun-series-table')).toBeVisible();
    await expect(page.getByTestId('caoyun-hubs-list')).toContainText('开封');
    await expect(page.getByTestId('caoyun-hubs-list')).toContainText('泗州');

    await page.goto('./?t=1100&caoyun=1&e2e=1');
    await expect(page.getByTestId('caoyun-data-year-badge')).toContainText('1008–1016');
  });
});
