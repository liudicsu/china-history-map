/**
 * TASKS 验收 M2 — 县级 LOD 点击任意县 → 选择卡 ≤ 100 ms；再单击 → 选中上级州府.
 * Skip when admin tiles / unit-index / basemap are absent (CI without products).
 *
 * Camera: 盐官县 unit:hvd_40114 @ 120.60,30.44, t=1100, z=8 (county LOD).
 * Sourced face + parents: tests/unit/lookup-pmtiles-faces.test.ts
 *   lookupPoint → 盐官县 / 杭州(unit:hvd_32336) / 两浙路;
 * unit-index parents for hvd_40114 include hvd_32336 for [907,1129).
 * Old camera c=120.6,31.3 (苏州附近) has no county dissolve face @1100 (TR-153 residual).
 */
import { existsSync } from 'node:fs';
import { expect, test, type Page, type TestInfo } from '@playwright/test';

const HAS_UNITS = existsSync('public/data/admin/units.pmtiles');
const HAS_INDEX = existsSync('public/data/admin/unit-index.json');
const HAS_BASEMAP = existsSync('public/data/core/basemap.pmtiles');

/** DESIGN / TASKS: selection card after county click ≤ 100 ms. Do not loosen. */
const MAX_SELECTION_CARD_MS = 100;

const COUNTY_UNIT_ID = 'unit:hvd_40114';
const COUNTY_NAME = '盐官';
const R2_UNIT_ID = 'unit:hvd_32336';
const R2_NAME = '杭州';

/** Centered on 盐官 PIP point; z=8 → county auto-LOD (≥ 7.5). */
const CAMERA_URL = './?t=1100&z=8&c=120.60,30.44';

type SelPerf = {
  armed: boolean;
  t0: number | null;
  ms: number | null;
};

async function waitForCountyLod(page: Page): Promise<void> {
  await page.waitForFunction(
    () => {
      const map = window.__chmMaps?.main;
      return Boolean(map && map.isStyleLoaded() && map.getLayer('admin-county-fill'));
    },
    { timeout: 60_000 },
  );
  await page.waitForFunction(
    () => {
      const map = window.__chmMaps?.main;
      if (!map) return false;
      return map.getLayoutProperty('admin-county-fill', 'visibility') === 'visible';
    },
    { timeout: 15_000 },
  );
}

/** Arm page-local timer: performance.now from map pointerdown → selection label. */
async function armSelectionCardTimer(page: Page): Promise<void> {
  await page.evaluate(() => {
    const w = window as unknown as { __chmSelPerf?: SelPerf; __chmSelPerfCleanup?: () => void };
    w.__chmSelPerfCleanup?.();
    const state: SelPerf = { armed: true, t0: null, ms: null };
    w.__chmSelPerf = state;

    const markIfReady = () => {
      if (!state.armed || state.t0 == null || state.ms != null) return;
      const label = document.querySelector('[data-testid="admin-selection-label"]');
      const text = label?.textContent?.trim() ?? '';
      if (!text) return;
      state.ms = performance.now() - state.t0;
      state.armed = false;
      cleanup();
    };

    const onPointerDown = () => {
      if (state.t0 != null) return;
      state.t0 = performance.now();
      requestAnimationFrame(function tick() {
        markIfReady();
        if (state.armed) requestAnimationFrame(tick);
      });
    };

    const root =
      document.querySelector('.maplibregl-canvas') ??
      document.querySelector('[data-testid="map-canvas"]');
    root?.addEventListener('pointerdown', onPointerDown, true);
    const obs = new MutationObserver(markIfReady);
    obs.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
    });

    const cleanup = () => {
      root?.removeEventListener('pointerdown', onPointerDown, true);
      obs.disconnect();
    };
    w.__chmSelPerfCleanup = cleanup;
  });
}

async function readSelectionCardMs(page: Page): Promise<number | null> {
  return page.evaluate(() => {
    const w = window as unknown as { __chmSelPerf?: SelPerf };
    return w.__chmSelPerf?.ms ?? null;
  });
}

function selectionMeta(page: Page) {
  return page.getByTestId('admin-selection-meta');
}

test.describe('M2 2.6 admin units selection', () => {
  test.skip(
    !HAS_UNITS || !HAS_INDEX || !HAS_BASEMAP,
    'needs local units.pmtiles + unit-index + basemap',
  );

  test('@m2 county LOD click shows selection card ≤ 100 ms; re-click rolls up to 州府', async ({
    page,
  }, testInfo: TestInfo) => {
    await page.goto(CAMERA_URL);
    await expect(page.getByTestId('map-view')).toBeVisible();
    const canvas = page.getByTestId('map-canvas');
    await expect(canvas).toBeVisible();
    await waitForCountyLod(page);

    const box = await canvas.boundingBox();
    expect(box, 'map-canvas has no box').toBeTruthy();
    const x = box!.x + box!.width / 2;
    const y = box!.y + box!.height / 2;

    await armSelectionCardTimer(page);
    await page.mouse.click(x, y);

    const card = page.getByTestId('admin-selection-card');
    const label = page.getByTestId('admin-selection-label');
    // Playwright wait is only for readiness; the ≤100 ms gate uses page-local ms below.
    await expect(label).toBeVisible({ timeout: 10_000 });
    await expect(label).not.toHaveText('');

    await expect.poll(async () => readSelectionCardMs(page), { timeout: 5_000 }).not.toBeNull();
    const ms = (await readSelectionCardMs(page)) as number;
    const timingLine =
      `admin-selection-card-ms: ${ms.toFixed(3)} threshold=${MAX_SELECTION_CARD_MS} ` +
      `camera=${CAMERA_URL} county=${COUNTY_UNIT_ID} browser=${testInfo.project.name}`;
    console.log(timingLine);
    await testInfo.attach('admin-selection-card-ms', {
      body: timingLine,
      contentType: 'text/plain',
    });
    expect(
      ms,
      `${timingLine} — honest fail if click→card > ${MAX_SELECTION_CARD_MS} ms; do not loosen`,
    ).toBeLessThanOrEqual(MAX_SELECTION_CARD_MS);

    const meta = selectionMeta(page);
    await expect(meta.locator('[data-level="county"]')).toBeVisible();
    await expect(meta.locator('.admin-selection-id')).toHaveAttribute(
      'data-unit-id',
      COUNTY_UNIT_ID,
    );
    await expect(meta).not.toContainText('unit:');
    await expect(label).toContainText(COUNTY_NAME);

    // Re-click same spot → roll up to sourced r2 parent (杭州 unit:hvd_32336 @1100).
    await page.mouse.click(x, y);
    await expect(meta.locator('[data-level="r2"]')).toBeVisible({ timeout: 10_000 });
    await expect(meta.locator('.admin-selection-id')).toHaveAttribute('data-unit-id', R2_UNIT_ID);
    await expect(label).toContainText(R2_NAME);
    await expect(card).toBeVisible();
  });
});
