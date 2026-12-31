/**
 * DESIGN S5 — 今政区树 浙江省/绍兴市/越城区 → ParentStairs ≥3.
 * Skip when products absent.
 */
import { expect, test } from '@playwright/test';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const hasProduct =
  existsSync(join(process.cwd(), 'public/data/admin/unit-index.json')) &&
  existsSync(join(process.cwd(), 'public/data/admin/units.pmtiles'));

test.describe('E2E S5 今政区树 越城区', () => {
  test.skip(!hasProduct, 'admin unit-index / units.pmtiles absent');

  test('@m2 tree 浙江省/绍兴市/越城区 → parent-stairs ≥3', async ({ page }) => {
    await page.goto('/?t=1100');
    await page.getByTestId('place-tree').waitFor({ state: 'visible' });
    // Default open state targets Zhejiang / Shaoxing in PlaceTreePanel.
    await page.getByTestId('place-county-330602').click();
    await page.getByTestId('entity-panel').waitFor({ state: 'visible', timeout: 15000 });
    await page.getByTestId('entity-tab-affiliation').click();
    const stairs = page.getByTestId('parent-stairs');
    await expect(stairs).toBeVisible();
    const now = page.getByTestId('parent-stairs-now');
    await expect(now).toBeVisible();
    const text = await now.innerText();
    // 山阴 › 越州 › 两浙路 (or similar ≥3 names)
    const parts = text
      .split('›')
      .map((s) => s.trim())
      .filter(Boolean);
    expect(parts.length).toBeGreaterThanOrEqual(3);
  });
});
