import { expect, test, type Page } from '@playwright/test';

async function openPriceCard(page: Page, isMobile: boolean): Promise<void> {
  if (isMobile) {
    const menuToggle = page.getByTestId('mobile-menu-toggle');
    await expect(menuToggle).toBeVisible();
    await menuToggle.click();
    const menuPrice = page.getByTestId('mobile-menu-price');
    await expect(menuPrice).toBeVisible();
    await menuPrice.click();
  } else {
    const openBtn = page.getByTestId('price-card-open');
    await expect(openBtn).toBeVisible();
    await openBtn.click();
  }
}

test.describe('M5 5.4 Price card & currency converter', () => {
  test('opens from topbar ¥ button (or mobile ≡ menu), shows strict intervals, missing wage/GDP notice, and converter steps', async ({
    page,
    isMobile,
  }) => {
    await page.goto('./?t=1075&e2e=1');

    await openPriceCard(page, isMobile);

    const panel = page.getByTestId('price-card-panel');
    await expect(panel).toBeVisible();
    await expect(page.getByTestId('price-quote')).toContainText('0.551');

    // Rice interval strictly has a range separator (no single value)
    const riceRmb = page.getByTestId('price-rmb-rice');
    await expect(riceRmb).toContainText('–');
    await expect(riceRmb).toContainText('元');
    await expect(page.getByTestId('price-usd-rice')).toContainText('名义汇率');

    // Song wage & GDP share missing -> shows 无可靠数据
    await expect(page.getByTestId('price-method-wage')).toContainText('无可靠数据');
    await expect(page.getByTestId('price-method-gdp_share')).toContainText('无可靠数据');
    // Silver method is reference-only
    await expect(page.getByTestId('price-method-silver')).toContainText('仅作参考');

    // Switch to Tang Kaiyuan 725 -> both rice and wage intervals present
    await page.getByTestId('price-preset-select').selectOption('tang-kaiyuan-725');
    await expect(page.getByTestId('price-rmb-rice')).toContainText('–');
    await expect(page.getByTestId('price-rmb-wage')).toContainText('–');

    // Switch to Converter tab and test Song 熙宁 documented conversion (两银 -> 文, marked 待核对)
    await page.getByTestId('price-preset-select').selectOption('song-xining-1071');
    await page.getByTestId('price-tab-converter').click();

    await page.getByTestId('converter-qty').fill('2');
    await page.getByTestId('converter-from-unit').selectOption('liang_silver');
    await page.getByTestId('converter-to-unit').selectOption('wen');

    const targetRes = page.getByTestId('converter-target-result');
    await expect(targetRes).toContainText('–');
    const steps = page.getByTestId('converter-steps');
    await expect(steps).toContainText('待核对');
    await expect(steps).toContainText('年份：');
    await expect(steps).toContainText('来源：');

    const modernRes = page.getByTestId('converter-modern-results');
    await expect(modernRes).toContainText('元');
    await expect(modernRes).toContainText('名义汇率');

    // Negative check: unverified unit (交子 -> 文) must show 无可靠数据
    await page.getByTestId('converter-from-unit').selectOption('jiaozi');
    await expect(page.getByTestId('converter-target-result')).toContainText('无可靠数据');
  });

  test('shows 无可靠数据 for out-of-era year without extrapolating and labels unit in EntityPanel 经济 tab', async ({
    page,
    isMobile,
  }) => {
    // Year 1005 has no documented price preset -> must show 无可靠数据
    await page.goto('./?t=1005&e2e=1');
    await openPriceCard(page, isMobile);
    await expect(page.getByTestId('price-no-data')).toBeVisible();
    await expect(page.getByTestId('price-no-data')).toContainText('无可靠数据');

    // EntityPanel 经济 tab at t=1075 (苏州 unit:hvd_32071) MUST label unit (1 两银 ≈)
    await page.goto('./?t=1075&entity=unit:hvd_32071&e2e=1');
    const entityPanel = page.getByTestId('entity-panel');
    await expect(entityPanel).toBeVisible();

    const econTab = entityPanel.getByTestId('entity-tab-econ');
    await expect(econTab).toBeEnabled();
    await econTab.click();

    await expect(entityPanel.getByTestId('entity-econ-tab')).toBeVisible();
    await expect(entityPanel.getByTestId('entity-econ-rice')).toContainText('1 两银 ≈');
    await entityPanel.getByTestId('entity-econ-open-price').click();

    await expect(page.getByTestId('price-card-panel')).toBeVisible();
  });
});
