/**
 * DESIGN S1 — search 杭州 → select → swimlane ≥2 州府 name blocks.
 * Also: drag YearControl to 1200 → map label 临安府; EntityPanel shows AiBadge + SourceList.
 * Skip when admin tiles / unit-index are absent (CI without products).
 */
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const hasProduct =
  existsSync(join(process.cwd(), 'public/data/admin/unit-index.json')) &&
  existsSync(join(process.cwd(), 'public/data/admin/units.pmtiles'));

const TARGET_YEAR = 1200;
const LINAN_UNIT_ID = 'unit:hvd_32344';

/** DESIGN §4.1 / lodLevelForZoom: r2 auto-LOD is 6 ≤ zoom < 7.5. */
const R2_LOD_MIN_ZOOM = 6;
const R2_LOD_MAX_ZOOM = 7.5;
const R2_LOD_TARGET_ZOOM = 6.5;

type MainMap = {
  getZoom: () => number;
  isMoving: () => boolean;
  isStyleLoaded: () => boolean;
  easeTo: (opts: { zoom: number; duration?: number }) => void;
};

function parseYearText(raw: string | null): number | null {
  if (!raw) return null;
  const labeled = raw.match(/(-?\d+)\s*年/);
  if (labeled) return Number(labeled[1]);
  const trimmed = raw.trim();
  if (/^-?\d+$/.test(trimmed)) return Number(trimmed);
  return null;
}

/** Prefer range aria-valuetext, then .year-control-label, then URL t=. */
async function readTimelineYear(page: Page): Promise<number | null> {
  const slider = page.getByTestId('year-control').locator('input[type="range"]');
  const fromAria = parseYearText(await slider.getAttribute('aria-valuetext'));
  if (fromAria != null) return fromAria;
  const fromLabel = parseYearText(await page.locator('.year-control-label').textContent());
  if (fromLabel != null) return fromLabel;
  const t = new URL(page.url()).searchParams.get('t');
  return parseYearText(t);
}

/** Prefer exposed preview map getZoom(); release builds fall back to URL z=. */
async function readMapZoom(page: Page): Promise<number | null> {
  const fromMap = await page.evaluate(() => {
    const map = (window as unknown as { __chmMaps?: { main?: MainMap } }).__chmMaps?.main;
    return map ? map.getZoom() : null;
  });
  if (fromMap != null && Number.isFinite(fromMap)) return fromMap;
  const z = new URL(page.url()).searchParams.get('z');
  if (z == null || z.trim() === '') return null;
  const n = Number(z);
  return Number.isFinite(n) ? n : null;
}

function isR2AutoLodZoom(zoom: number | null): zoom is number {
  return zoom != null && zoom >= R2_LOD_MIN_ZOOM && zoom < R2_LOD_MAX_ZOOM;
}

async function waitForMapIdle(page: Page): Promise<void> {
  await page.waitForFunction(() => {
    const map = (window as unknown as { __chmMaps?: { main?: MainMap } }).__chmMaps?.main;
    if (!map) return true;
    return !map.isMoving() && map.isStyleLoaded();
  });
}

/**
 * User/test camera into the existing r2 auto-LOD window. Does not change
 * lodLevelForZoom or force adminLevel. Keeps the current center.
 */
async function zoomToR2LodWindow(page: Page): Promise<void> {
  await waitForMapIdle(page);
  const usedHook = await page.evaluate((target) => {
    const map = (window as unknown as { __chmMaps?: { main?: MainMap } }).__chmMaps?.main;
    if (!map) return false;
    map.easeTo({ zoom: target, duration: 400 });
    return true;
  }, R2_LOD_TARGET_ZOOM);
  if (!usedHook) {
    // Release builds do not expose __chmMaps; reuse the existing popstate jumpTo path.
    await page.evaluate((target) => {
      const url = new URL(window.location.href);
      url.searchParams.set('z', String(target));
      window.history.pushState(null, '', `${url.pathname}${url.search}${url.hash}`);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }, R2_LOD_TARGET_ZOOM);
  }
  await expect
    .poll(async () => isR2AutoLodZoom(await readMapZoom(page)), { timeout: 15_000 })
    .toBeTruthy();
  await waitForMapIdle(page);
  await page.getByTestId('admin-unit-labels').waitFor({ state: 'attached' });
  // Labels refresh after lodInfo changes; do not fail here if r2 names are honestly absent.
  await page
    .locator('[data-testid="admin-unit-label"][data-level="r2"]')
    .first()
    .waitFor({ state: 'attached', timeout: 10_000 })
    .catch(() => undefined);
  const zoom = await readMapZoom(page);
  expect(
    isR2AutoLodZoom(zoom),
    `camera is not in the r2 auto-LOD window 6 ≤ z < 7.5 after zoom (zoom=${zoom}); do not assert 临安府 at county zoom`,
  ).toBe(true);
}

async function searchAndSelectHangzhou(page: Page): Promise<void> {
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
}

/**
 * Real YearControl pointer scrub to an exact year (not goto /?t=).
 * The range input is index-based (min/max/value are offsets). Start on the
 * current thumb; nudge with arrow keys only if pixel rounding misses the year.
 */
async function dragYearControlTo(page: Page, targetYear: number): Promise<void> {
  const slider = page.getByTestId('year-control').locator('input[type="range"]');
  await slider.waitFor({ state: 'visible' });
  const box = await slider.boundingBox();
  expect(box, 'year-control range has no box').toBeTruthy();
  const yearBefore = await readTimelineYear(page);
  expect(yearBefore, 'could not read timeline year before drag').not.toBeNull();

  const min = Number(await slider.getAttribute('min'));
  const max = Number(await slider.getAttribute('max'));
  const value = Number(await slider.inputValue());
  const targetValue = value + (targetYear - (yearBefore as number));
  const frac0 = max > min ? (value - min) / (max - min) : 0;
  const frac1 = max > min ? (targetValue - min) / (max - min) : 0;
  const y = box!.y + box!.height / 2;
  const x0 = box!.x + Math.min(Math.max(frac0, 0), 1) * box!.width;
  const x1 = box!.x + Math.min(Math.max(frac1, 0), 1) * box!.width;

  await page.mouse.move(x0, y);
  await page.mouse.down();
  const steps = 40;
  for (let i = 1; i <= steps; i += 1) {
    const x = x0 + ((x1 - x0) * i) / steps;
    await page.mouse.move(x, y, { steps: 1 });
  }
  await page.mouse.up();

  await slider.focus();
  for (let i = 0; i < 40; i += 1) {
    const year = await readTimelineYear(page);
    if (year === targetYear) break;
    expect(year, 'could not read timeline year while nudging after scrub').not.toBeNull();
    if ((year as number) < targetYear) await slider.press('ArrowRight');
    else await slider.press('ArrowLeft');
  }

  const yearAfter = await readTimelineYear(page);
  expect(
    yearAfter,
    `YearControl scrub did not land on ${targetYear} (before=${yearBefore}, after=${yearAfter}); opening /?t=${targetYear} is not a drag`,
  ).toBe(targetYear);
}

async function revealSourceList(page: Page): Promise<void> {
  const panel = page.getByTestId('entity-panel');
  const tab = panel.getByTestId('entity-tab-sources');
  const tabEnabled =
    (await tab.count()) > 0 &&
    (await tab.getAttribute('data-enabled')) === 'true' &&
    !(await tab.isDisabled());
  if (tabEnabled) {
    await tab.click();
    await expect(panel.getByTestId('entity-panel-body').getByTestId('source-list')).toBeVisible();
    return;
  }
  const peek = panel.getByTestId('entity-sources-peek');
  await expect(
    peek,
    'EntityPanel has no enabled sources tab and no entity-sources-peek (SourceList not rendered)',
  ).toBeVisible();
  await peek.locator('summary').click();
  await expect(peek.getByTestId('source-list')).toBeVisible();
}

async function attachLinanLabelDiag(page: Page, testInfo: TestInfo): Promise<string> {
  const year = await readTimelineYear(page);
  const mapYear = await page.getByTestId('map-view').getAttribute('data-year');
  const zoom = await readMapZoom(page);
  const hint = (await page.getByTestId('admin-legend-hint').count())
    ? (await page.getByTestId('admin-legend-hint').innerText()).trim()
    : '';
  const selection = (await page.getByTestId('admin-selection-label').count())
    ? (await page.getByTestId('admin-selection-label').innerText()).trim()
    : '';
  const labels = await page.locator('[data-testid="admin-unit-label"]').evaluateAll((els) =>
    els.map((el) => ({
      unitId: el.getAttribute('data-unit-id'),
      level: el.getAttribute('data-level'),
      hist: el.querySelector('.admin-unit-label-hist')?.textContent?.trim() ?? '',
      hasSeatDot: Boolean(el.querySelector('.admin-unit-label-dot')),
    })),
  );
  const labelLevels = [...new Set(labels.map((l) => l.level).filter(Boolean))];
  const line =
    `s1-1200-linan: year=${year} mapYear=${mapYear} zoom=${zoom} ` +
    `r2Window=${R2_LOD_MIN_ZOOM}<=z<${R2_LOD_MAX_ZOOM} inR2Window=${isR2AutoLodZoom(zoom)} ` +
    `lodFromLabels=${labelLevels.join(',') || 'none'} ` +
    `legendHint=${JSON.stringify(hint)} selection=${JSON.stringify(selection)} ` +
    `url=${page.url()} labelCount=${labels.length} labels=${JSON.stringify(labels)}`;
  console.log(line);
  await testInfo.attach('s1-1200-linan', { body: line, contentType: 'text/plain' });
  return line;
}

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

  test('@m2 search 杭州 EntityPanel shows AiBadge and SourceList', async ({ page }) => {
    await searchAndSelectHangzhou(page);
    await expect(page.getByTestId('entity-panel').getByTestId('ai-badge')).toBeVisible();
    await expect(page.getByTestId('ai-badge')).toHaveText('AI 生成');
    await revealSourceList(page);
    await expect(page.getByTestId('source-list')).toBeVisible();
  });

  test('@m2 after selecting 杭州, drag YearControl to 1200, map label shows 临安府', async ({
    page,
  }, testInfo) => {
    await searchAndSelectHangzhou(page);
    await dragYearControlTo(page, TARGET_YEAR);
    await expect(page.getByTestId('map-view')).toHaveAttribute('data-year', String(TARGET_YEAR));
    await zoomToR2LodWindow(page);
    const diag = await attachLinanLabelDiag(page, testInfo);
    const linan = page.locator(`[data-testid="admin-unit-label"][data-unit-id="${LINAN_UNIT_ID}"]`);
    await expect(
      linan,
      `${diag} — expected visible map label 临安府 (${LINAN_UNIT_ID}) after scrub to ${TARGET_YEAR} and zoom into r2 window ${R2_LOD_MIN_ZOOM}≤z<${R2_LOD_MAX_ZOOM}; do not invent a label or change LOD`,
    ).toBeVisible({ timeout: 15_000 });
    await expect(linan.locator('.admin-unit-label-hist')).toHaveText('临安府');
  });
});
