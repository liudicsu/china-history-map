/**
 * TASKS 验收 M2 👁 — six test cities × years 950/1050/1150/1250 county-LOD PNGs.
 * Visual delivery only: writes gitignored reports/m2-accept-shots/*.png.
 * Not a pixel golden gate; do not wire into accept:m2 as a hard fail.
 *
 * Camera centers are sourced (unit-index / modern-place-seats / lookup fixtures).
 * Requires a running preview (default http://127.0.0.1:4185/china-history-map/)
 * with units.pmtiles + unit-index.json + basemap.pmtiles present under public/data.
 *
 * Usage:
 *   CHM_SHOT_BASE_URL=http://127.0.0.1:4185/china-history-map/ \
 *     npx tsx scripts/m2-accept-shots.ts
 */
import { chromium, type Page } from '@playwright/test';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();
const OUT_DIR = process.env.CHM_SHOT_OUT ?? join(ROOT, 'reports/m2-accept-shots');
const BASE_URL = (
  process.env.CHM_SHOT_BASE_URL ?? 'http://127.0.0.1:4185/china-history-map/'
).replace(/\/?$/, '/');
const ZOOM = 8; // county auto-LOD (lodLevelForZoom: z ≥ 7.5)

type City = {
  id: string;
  name: string;
  lng: number;
  lat: number;
  source: string;
};

/** Sourced seats — do not invent coordinates or use lng:0 ghost points. */
const CITIES: City[] = [
  {
    id: 'hangzhou',
    name: '杭州',
    lng: 120.16862,
    lat: 30.29412,
    source:
      'modern-place-seats.json 上城区; unit:hvd_40079 钱塘县 / unit:hvd_32336 杭州 seat; lookup-pmtiles-faces Hangzhou urban seat',
  },
  {
    id: 'nanjing',
    name: '南京',
    lng: 118.76899,
    lat: 32.05256,
    source: 'unit-index unit:hvd_40545 上元县 / unit:hvd_40548 江宁县 seat (not 1356 transient)',
  },
  {
    id: 'kaifeng',
    name: '开封',
    lng: 114.34333,
    lat: 34.78548,
    source: 'unit-index unit:hvd_44323 开封县 seat',
  },
  {
    id: 'yangzhou',
    name: '扬州',
    lng: 119.43719,
    lat: 32.39127,
    source: 'unit-index unit:hvd_33345 扬州 / unit:hvd_42683 江都县 seat',
  },
  {
    id: 'chengdu',
    name: '成都',
    lng: 104.078,
    lat: 30.65038,
    source: 'unit-index unit:hvd_44394 成都县 seat (not 成都府 30.65039)',
  },
  {
    id: 'shaoxing',
    name: '绍兴',
    lng: 120.57826,
    lat: 30.00451,
    source: 'modern-place-seats.json 越城区; unit:hvd_40762 山阴县 (not Shanxi 山阴 112.94,39.44)',
  },
];

const YEARS = [950, 1050, 1150, 1250] as const;

const PRODUCT_PATHS = [
  'public/data/admin/units.pmtiles',
  'public/data/admin/unit-index.json',
  'public/data/core/basemap.pmtiles',
] as const;

function requireProducts(): void {
  const missing = PRODUCT_PATHS.filter((p) => !existsSync(join(ROOT, p)));
  if (missing.length) {
    console.error(`m2-accept-shots: missing products (honest stop):\n  ${missing.join('\n  ')}`);
    process.exit(2);
  }
}

function shotName(cityId: string, year: number): string {
  return `${cityId}-${String(year).padStart(4, '0')}.png`;
}

async function waitForCountyMap(page: Page): Promise<{ countyFill: boolean; zoom: number | null }> {
  await page.getByTestId('map-view').waitFor({ state: 'visible', timeout: 60_000 });
  await page.waitForFunction(
    () => {
      const map = (window as unknown as { __chmMaps?: { main?: { isStyleLoaded(): boolean } } })
        .__chmMaps?.main;
      return Boolean(map && map.isStyleLoaded());
    },
    { timeout: 90_000 },
  );
  // Prefer county fill visible; if absent for this year/place, still shoot the real frame.
  const countyFill = await page
    .waitForFunction(
      () => {
        const map = (
          window as unknown as {
            __chmMaps?: {
              main?: {
                getLayer(id: string): unknown;
                getLayoutProperty(id: string, prop: string): unknown;
              };
            };
          }
        ).__chmMaps?.main;
        if (!map || !map.getLayer('admin-county-fill')) return false;
        return map.getLayoutProperty('admin-county-fill', 'visibility') === 'visible';
      },
      { timeout: 20_000 },
    )
    .then(() => true)
    .catch(() => false);
  await page
    .waitForFunction(
      () => {
        const map = (window as unknown as { __chmMaps?: { main?: { isMoving(): boolean } } })
          .__chmMaps?.main;
        return map ? !map.isMoving() : true;
      },
      { timeout: 15_000 },
    )
    .catch(() => undefined);
  // Let labels / last tile present (WebKit note; Chromium still benefits from a beat).
  await page.waitForTimeout(400);
  const zoom = await page.evaluate(() => {
    const map = (window as unknown as { __chmMaps?: { main?: { getZoom(): number } } }).__chmMaps
      ?.main;
    return map ? map.getZoom() : null;
  });
  return { countyFill, zoom };
}

async function main(): Promise<void> {
  requireProducts();
  mkdirSync(OUT_DIR, { recursive: true });

  console.log(`m2-accept-shots: base=${BASE_URL} out=${OUT_DIR} z=${ZOOM}`);
  for (const city of CITIES) {
    console.log(`  camera ${city.id} ${city.lng},${city.lat} — ${city.source}`);
  }

  // Prefer system Chrome (Playwright Chromium build is often absent on this box).
  // Headless Chrome here is SwiftShader — not a real GPU / not Safari.
  const browser = await chromium.launch({
    channel: 'chrome',
    args: [
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--disable-dev-shm-usage',
    ],
  });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();

  const manifest: Array<{
    file: string;
    city: string;
    year: number;
    url: string;
    countyFill: boolean;
    zoom: number | null;
  }> = [];

  try {
    for (const city of CITIES) {
      for (const year of YEARS) {
        const path = `?t=${year}&z=${ZOOM}&c=${city.lng},${city.lat}`;
        const url = `${BASE_URL}${path}`;
        const file = shotName(city.id, year);
        const abs = join(OUT_DIR, file);
        console.log(`→ ${file} ${url}`);
        await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60_000 });
        const { countyFill, zoom } = await waitForCountyMap(page);
        const map = page.getByTestId('map-view');
        const buf = await map.screenshot({ type: 'png' });
        writeFileSync(abs, buf);
        manifest.push({
          file: abs,
          city: city.id,
          year,
          url,
          countyFill,
          zoom,
        });
        console.log(`  wrote ${abs} bytes=${buf.byteLength} countyFill=${countyFill} zoom=${zoom}`);
      }
    }
  } finally {
    await browser.close();
  }

  const manifestPath = join(OUT_DIR, 'manifest.json');
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`m2-accept-shots: done ${manifest.length} shots; manifest ${manifestPath}`);
  if (manifest.length !== CITIES.length * YEARS.length) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
