/**
 * DESIGN S1 — search 杭州 → select → swimlane ≥2 州府 name blocks.
 * Skip when admin tiles / unit-index are absent (CI without products).
 */
import { expect, test } from '@playwright/test';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const hasProduct =
  existsSync(join(process.cwd(), 'public/data/admin/unit-index.json')) &&
  existsSync(join(process.cwd(), 'public/data/admin/units.pmtiles'));

test.describe('E2E S1 search 杭州', () => {
  test.skip(!hasProduct, 'admin unit-index / units.pmtiles absent');

  test('@m2 search 杭州 opens EntityPanel swimlane with ≥2 name blocks', async ({ page }) => {
    await page.goto('/?t=1100');
    await page.getByTestId('map-view').waitFor({ state: 'visible' });
    await page.getByTestId('search-open').click();
    await page.getByTestId('search-input').fill('杭州');
    await page.getByTestId('search-groups').waitFor({ state: 'visible' });
    // Prefer exact r2 杭州, not 杭州路 / 杭州府.
    const hit = page.locator('[data-testid="search-hit-unit:hvd_32336"]');
    if (await hit.count()) {
      await hit.first().click();
    } else {
      await page
        .locator('.search-hit')
        .filter({ has: page.locator('.search-hit-name', { hasText: /^杭州$/ }) })
        .filter({ has: page.locator('.search-hit-meta', { hasText: /r2/ }) })
        .first()
        .click();
    }
    await page.getByTestId('entity-panel').waitFor({ state: 'visible' });
    const swim = page.getByTestId('name-lineage-swimlane');
    await expect(swim).toBeVisible();
    const blocks = swim.locator('[data-name]');
    expect(await blocks.count()).toBeGreaterThanOrEqual(2);
    await expect(swim.locator('[data-name="杭州"]')).toHaveCount(1);
    await expect(swim.locator('[data-name="临安府"]')).toHaveCount(1);
  });
});
