import { existsSync } from 'node:fs';
import { expect, test } from '@playwright/test';

const HAS_UNITS = existsSync('public/data/admin/units.pmtiles');
const HAS_INDEX = existsSync('public/data/admin/unit-index.json');
const HAS_BASEMAP = existsSync('public/data/core/basemap.pmtiles');

test.describe('M2 2.6 admin units selection', () => {
  test.skip(
    !HAS_UNITS || !HAS_INDEX || !HAS_BASEMAP,
    'needs local units.pmtiles + unit-index + basemap',
  );

  test('county LOD click shows selection card; re-click rolls up to prefecture', async ({
    page,
  }) => {
    // 苏州附近；1100 年苏州仍在；z=8 → county LOD
    await page.goto('./?t=1100&z=8&c=120.6,31.3');
    await expect(page.getByTestId('map-view')).toBeVisible();
    const canvas = page.getByTestId('map-canvas');
    await expect(canvas).toBeVisible();

    // Wait for map idle via exposed map
    await page.waitForFunction(
      () => {
        const map = window.__chmMaps?.main;
        return Boolean(map && map.isStyleLoaded() && map.getLayer('admin-county-fill'));
      },
      { timeout: 60000 },
    );

    // Ensure county fill visible at this zoom
    await page.waitForFunction(
      () => {
        const map = window.__chmMaps?.main;
        if (!map) return false;
        return map.getLayoutProperty('admin-county-fill', 'visibility') === 'visible';
      },
      { timeout: 15000 },
    );

    const box = await canvas.boundingBox();
    expect(box).toBeTruthy();
    const x = box!.x + box!.width / 2;
    const y = box!.y + box!.height / 2;

    await page.mouse.click(x, y);
    const card = page.getByTestId('admin-selection-card');
    await expect(card).toBeVisible({ timeout: 10000 });
    const label = page.getByTestId('admin-selection-label');
    await expect(label).not.toHaveText('');
    const firstLabel = (await label.textContent())?.trim() ?? '';
    const firstMeta = (await page.getByTestId('admin-selection-meta').textContent()) ?? '';

    // Re-click same spot → roll up to parent (州府 / 路)
    await page.mouse.click(x, y);
    await expect(label).toBeVisible();
    const secondLabel = (await label.textContent())?.trim() ?? '';
    const secondMeta = (await page.getByTestId('admin-selection-meta').textContent()) ?? '';
    // Either label changed or level meta changed (county → r2)
    expect(secondLabel !== firstLabel || secondMeta !== firstMeta).toBeTruthy();
  });
});
