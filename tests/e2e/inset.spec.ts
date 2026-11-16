import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  bboxCoverage,
  CHINA_BBOX,
  INSET_COVERAGE_THRESHOLD,
  viewportBounds,
} from '../../src/map/viewport';

type DatasetRegistry = Record<string, { attribution?: readonly string[] }>;

const here = dirname(fileURLToPath(import.meta.url));
const datasets = JSON.parse(
  readFileSync(resolve(here, '../../scripts/validate/datasets.json'), 'utf8'),
) as DatasetRegistry;

function attributionLine(id: string): string {
  const line = datasets[id]?.attribution?.[0];
  if (typeof line !== 'string') throw new Error(`Missing attribution line for dataset ${id}`);
  return line;
}

const NATURAL_EARTH_LINE = attributionLine('naturalearth');
const GEOBOUNDARIES_LINE = attributionLine('geoboundaries-chn-adm2');

function collectConsoleErrors(page: Page): string[] {
  const consoleErrors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  return consoleErrors;
}

async function loadView(page: Page, path: string): Promise<void> {
  await page.goto(path);
  await expect(page.getByTestId('map-view')).toBeVisible();
  await page.waitForLoadState('networkidle');
}

// TR-106：z2.8 是390px参考窗；更窄屏保持相同经度覆盖，不能假设固定zoom仍达60%。
function mobileOverviewZoom(page: Page): number {
  const width = page.viewportSize()?.width ?? 390;
  return 2.8 + Math.log2(Math.min(width, 390) / 390);
}

async function currentCoverage(page: Page, zoom: number): Promise<number> {
  const box = await page.getByTestId('map-canvas').boundingBox();
  if (!box) throw new Error('Missing main map canvas');
  return bboxCoverage(viewportBounds([105, 35], zoom, box.width, box.height), CHINA_BBOX);
}

async function expectInsetBottomRight(page: Page): Promise<void> {
  const mapBox = await page.getByTestId('map-view').boundingBox();
  const insetBox = await page.getByTestId('scs-inset').boundingBox();
  if (!mapBox || !insetBox) throw new Error('Missing map-view or inset bounding box');
  expect(insetBox.x + insetBox.width / 2).toBeGreaterThan(mapBox.x + mapBox.width / 2);
  expect(insetBox.y + insetBox.height / 2).toBeGreaterThan(mapBox.y + mapBox.height / 2);
}

async function expectAttributionClearOfInset(page: Page): Promise<void> {
  const insetBox = await page.getByTestId('scs-inset').boundingBox();
  const attributionBox = await page.getByTestId('map-attribution').boundingBox();
  if (!insetBox || !attributionBox) throw new Error('Missing inset or attribution bounding box');
  expect(insetBox.y + insetBox.height).toBeLessThanOrEqual(attributionBox.y + 1);
}

test('@m1 inset visible at z=3.5 c=105,35', async ({ page, isMobile }) => {
  test.skip(isMobile, 'desktop inset case');
  const consoleErrors = collectConsoleErrors(page);

  await loadView(page, './?z=3.5&c=105,35');

  const inset = page.getByTestId('scs-inset');
  await expect(inset).toBeVisible();
  await expectInsetBottomRight(page);

  expect(consoleErrors).toEqual([]);
});

test('@m1 inset visible on mobile overview c=105,35 (390px reference z2.8)', async ({
  page,
  isMobile,
}, testInfo) => {
  test.skip(!isMobile, 'mobile-only inset case');
  const consoleErrors = collectConsoleErrors(page);
  const width = page.viewportSize()!.width;
  if (width < 390) {
    // 初跑失败的原URL本就低于显示阈值；负向固定此契约，且出处不能随附图一起消失。
    await loadView(page, './?z=2.8&c=105,35');
    const coverage = await currentCoverage(page, 2.8);
    expect(coverage).toBeLessThan(INSET_COVERAGE_THRESHOLD);
    await expect(page.getByTestId('scs-inset')).toHaveCount(0);
    await expect(page.getByTestId('map-attribution')).toContainText(NATURAL_EARTH_LINE);
    await expect(page.getByTestId('map-attribution')).toContainText(GEOBOUNDARIES_LINE);
    await testInfo.attach('narrow-original-url-below-threshold', {
      body: await page.screenshot(),
      contentType: 'image/png',
    });
  }
  const zoom = mobileOverviewZoom(page);
  await loadView(page, `./?z=${zoom}&c=105,35`);
  const coverage = await currentCoverage(page, zoom);
  expect(coverage).toBeGreaterThanOrEqual(INSET_COVERAGE_THRESHOLD);
  await expect(page.getByTestId('scs-inset')).toBeVisible();
  await expectInsetBottomRight(page);
  await testInfo.attach('mobile-overview-coverage', {
    body: JSON.stringify({
      viewport: page.viewportSize(),
      url: page.url(),
      zoom,
      coverage,
      threshold: INSET_COVERAGE_THRESHOLD,
    }),
    contentType: 'application/json',
  });
  await testInfo.attach('mobile-overview-inset-visible', {
    body: await page.screenshot(),
    contentType: 'image/png',
  });
  expect(consoleErrors).toEqual([]);
});

test('@m1 inset hidden at z=8 c=120.16,30.27', async ({ page }) => {
  const consoleErrors = collectConsoleErrors(page);

  await loadView(page, './?z=8&c=120.16,30.27');

  await expect(page.getByTestId('map-view')).toBeVisible();
  await expect(page.getByTestId('scs-inset')).toHaveCount(0);

  expect(consoleErrors).toEqual([]);
});

test('@m1 map attribution shows Natural Earth and geoBoundaries lines', async ({ page }) => {
  const consoleErrors = collectConsoleErrors(page);

  const zoom = mobileOverviewZoom(page);
  await loadView(page, `./?z=${zoom}&c=105,35`);
  expect(await currentCoverage(page, zoom)).toBeGreaterThanOrEqual(INSET_COVERAGE_THRESHOLD);

  await expect(page.getByTestId('scs-inset')).toBeVisible();
  const attribution = page.locator('[data-testid=map-view] [data-testid=map-attribution]');
  await expect(attribution).toBeVisible();
  await expect(attribution.getByText(NATURAL_EARTH_LINE, { exact: true })).toBeVisible();
  await expect(attribution.getByText(GEOBOUNDARIES_LINE, { exact: true })).toBeVisible();
  await expectAttributionClearOfInset(page);

  expect(consoleErrors).toEqual([]);
});

test('@m1 map loads only same-origin resources', async ({ page }) => {
  const consoleErrors = collectConsoleErrors(page);
  const requestUrls: string[] = [];
  page.on('request', (request) => requestUrls.push(request.url()));

  await loadView(page, './?z=3.5&c=105,35');

  const pageOrigin = new URL(page.url()).origin;
  const httpUrls = requestUrls.filter((url) => /^https?:/i.test(url));
  for (const url of httpUrls) {
    expect(new URL(url).origin).toBe(pageOrigin);
  }
  expect(httpUrls.some((url) => new URL(url).pathname.endsWith('.pmtiles'))).toBe(true);

  expect(consoleErrors).toEqual([]);
});
