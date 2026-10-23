import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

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

test('@m1 inset visible on mobile at z=2.8 c=105,35', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile-iphone13', 'mobile-only inset case');
  const consoleErrors = collectConsoleErrors(page);

  await loadView(page, './?z=2.8&c=105,35');

  const inset = page.getByTestId('scs-inset');
  await expect(inset).toBeVisible();
  await expectInsetBottomRight(page);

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

  await loadView(page, './?z=2.8&c=105,35');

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
