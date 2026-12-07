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
    const hit = page.locator('[data-testid^="search-hit-"]').filter({ hasText: '杭州' }).first();
    await hit.click();
    await page.getByTestId('entity-panel').waitFor({ state: 'visible' });
    const swim = page.getByTestId('name-lineage-swimlane');
    await expect(swim).toBeVisible();
    const blocks = swim.locator('[data-name]');
    await expect(blocks).toHaveCount(await blocks.count());
    expect(await blocks.count()).toBeGreaterThanOrEqual(2);
  });
});
