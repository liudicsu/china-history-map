import { expect, test, type Locator, type Page, type TestInfo } from '@playwright/test';
import {
  missingRegimeIds,
  paintedRegimes,
  regimesWithoutTerritory,
  type TerritoryIndex,
} from '../../src/map/territory';
import { allBorrowRules, borrowDonors, donorShownIn } from '../../scripts/lib/territory-borrow';
import { loadTerritoryPieces } from '../../scripts/lib/regimes';
import { YEAR_RANGE } from '../../src/map/url';

// Read-only source audit, not geometry generation or browser-state injection.
const root = process.cwd();
const pieces = loadTerritoryPieces(root).items.map((item) => item.value);
const rules = allBorrowRules(root).rules;
const jin1200Donors = [
  ...new Set(
    rules
      .filter(
        (rule) =>
          rule.regimeIds.includes('regime:jin') &&
          (rule.windows ?? []).some((window) => window.from <= 1200 && 1200 <= window.to),
      )
      .flatMap((rule) =>
        borrowDonors(pieces, 'regime:jin', rule)
          .filter((piece) => donorShownIn(rule, piece, 1200))
          .map((piece) => String(piece.props.id)),
      ),
  ),
];

async function activate(locator: Locator, touch: boolean) {
  if (touch) await locator.tap();
  else await locator.click();
}
async function changeYear(page: Page, year: number) {
  // Keyboard editing of the real control, not a claim of touch dragging.
  const input = page.getByRole('spinbutton', { name: '年份数字' });
  const slider = page.getByRole('slider', { name: '年份', exact: true });
  if (year === YEAR_RANGE[1]) await slider.press('End');
  else {
    await input.fill(String(year));
    await input.press('Enter');
  }
  await expect(page.getByTestId('map-view')).toHaveAttribute('data-year', String(year));
  await expect(input).toHaveValue(String(year));
  await expect(slider).toHaveValue(String(year - YEAR_RANGE[0]));
  await expect(slider).toHaveAttribute('aria-valuetext', new RegExp(`^${year}\\s*年`));
  await expect(page.getByTestId('territory-legend')).toContainText(`${year} 年`);
}
async function reachable(locator: Locator) {
  // Native runner scrolling; no synthetic DOM scrollTop writes.
  await locator.scrollIntoViewIfNeeded();
  const result = await locator.evaluate((el) => {
    const rect = el.getBoundingClientRect();
    const hits = [0.1, 0.5, 0.9].map((f) => {
      const hit = document.elementFromPoint(rect.x + rect.width * f, rect.y + rect.height / 2);
      return hit !== null && el.contains(hit);
    });
    const legend = el.closest<HTMLElement>('[data-testid="territory-legend"]');
    const box = legend?.getBoundingClientRect();
    return {
      rect: rect.toJSON(),
      hits,
      viewport: { width: innerWidth, height: innerHeight },
      legend:
        legend && box
          ? {
              rect: box.toJSON(),
              scrollTop: legend.scrollTop,
              scrollHeight: legend.scrollHeight,
              clientHeight: legend.clientHeight,
              overflowY: getComputedStyle(legend).overflowY,
            }
          : null,
    };
  });
  expect(result.rect.x).toBeGreaterThanOrEqual(-1);
  expect(result.rect.y).toBeGreaterThanOrEqual(-1);
  expect(result.rect.x + result.rect.width).toBeLessThanOrEqual(result.viewport.width + 1);
  expect(result.rect.y + result.rect.height).toBeLessThanOrEqual(result.viewport.height + 1);
  expect(result.hits).toEqual([true, true, true]);
  if (result.legend) {
    expect(result.rect.y).toBeGreaterThanOrEqual(result.legend.rect.y - 1);
    expect(result.rect.y + result.rect.height).toBeLessThanOrEqual(
      result.legend.rect.y + result.legend.rect.height + 1,
    );
  }
  return result;
}
async function evidence(page: Page, info: TestInfo, label: string, data: unknown) {
  await info.attach(`${label}-metrics`, {
    body: JSON.stringify(data, null, 2),
    contentType: 'application/json',
  });
  await info.attach(label, { body: await page.screenshot(), contentType: 'image/png' });
}

test.beforeEach(async ({ page }, info) => {
  await page.addInitScript(() => {
    window.localStorage.setItem('chm.onboarding.v1.status', 'completed');
  });
  if (process.env.TR110_EXPECT_HEAD) {
    const response = await page.request.get('build-info.json');
    expect(response.ok()).toBe(true);
    const buildInfo = await response.json();
    expect(buildInfo).toMatchObject({
      commit: process.env.TR110_EXPECT_HEAD,
      buildKind: 'release',
    });
    await info.attach('bound-release-build-info', {
      body: JSON.stringify({ url: response.url(), status: response.status(), buildInfo }),
      contentType: 'application/json',
    });
  }
});

test('TR110 release normal year controls disclose Ming 1368 and every Liao 1122–1125 gap', async ({
  page,
}, info) => {
  await page.goto('./');
  const response = await page.request.get('data/core/territory-hand.json');
  expect(response.ok()).toBe(true);
  const index = (await response.json()) as TerritoryIndex;
  for (const year of [1368, 1122, 1123, 1124, 1125]) {
    const id = year === 1368 ? 'regime:ming' : 'regime:khitan-liao';
    const name = year === 1368 ? '明' : '契丹-辽';
    await changeYear(page, year);
    const group = page.getByTestId('territory-legend-no-territory');
    await expect(group).toContainText('本年无疆域数据');
    await expect(group).toContainText('不是没有政权');
    const item = group.locator(`li[data-regime-id="${id}"]`);
    await expect(item).toContainText(name);
    const reach = await reachable(item);
    // Pair real UI classification with exactly the production runtime selectors.
    // Release deliberately exposes no debug map handle: do not hide layers or inject geometry.
    expect(paintedRegimes(index, year).filter((regime) => regime.regimeId === id)).toEqual([]);
    expect(
      index.pieces.filter((piece) => piece.regimeId === id && piece.vf <= year && year <= piece.vt),
    ).toEqual([]);
    expect(missingRegimeIds(index, year)).toContain(id);
    expect(regimesWithoutTerritory(index, year).map((regime) => regime.regimeId)).toContain(id);
    await expect(
      page.locator(`[data-testid="territory-legend-measured"][data-regime-id="${id}"]`),
    ).toHaveCount(0);
    await expect(
      page.locator(`[data-testid="territory-legend-borrow"][data-regime-id="${id}"]`),
    ).toHaveCount(0);
    await evidence(page, info, `gap-${year}`, {
      year,
      id,
      reach,
      missing: index.missing.filter(
        (mark) => mark.regimeId === id && mark.from <= year && year <= mark.to,
      ),
      noPaintedRegime: true,
      noOwnPieces: true,
    });
  }
});

test('TR110 Jin 1200 is partial borrowed geometry, never mislabeled wholly missing or measured', async ({
  page,
}, info) => {
  await page.goto('./');
  await changeYear(page, 1200);
  const response = await page.request.get('data/core/territory-hand.json');
  const index = (await response.json()) as TerritoryIndex;
  const item = page.locator('[data-testid="territory-legend-borrow"][data-regime-id="regime:jin"]');
  await expect(item).toContainText('金');
  await expect(item).toContainText('借 1111 谭图（非本年实测）');
  const reach = await reachable(item);
  expect(
    paintedRegimes(index, 1200).find((regime) => regime.regimeId === 'regime:jin'),
  ).toMatchObject({ kind: 'borrowed' });
  expect(missingRegimeIds(index, 1200)).not.toContain('regime:jin');
  await expect(
    page.getByTestId('territory-legend-no-territory').locator('[data-regime-id="regime:jin"]'),
  ).toHaveCount(0);
  expect(jin1200Donors).toHaveLength(123);
  expect(jin1200Donors.filter((id) => id.startsWith('piece:khitan-liao-'))).toHaveLength(4);
  expect(jin1200Donors.filter((id) => !id.startsWith('piece:khitan-liao-'))).toHaveLength(119);
  // Existing conservative rule omits the other former-Liao faces; not a full Jin boundary.
  const omittedLiao = pieces
    .filter(
      (piece) =>
        piece.props.regimeId === 'regime:khitan-liao' &&
        piece.props.vf === 1111 &&
        piece.props.vt === 1111 &&
        !jin1200Donors.includes(String(piece.props.id)),
    )
    .map((piece) => String(piece.props.id));
  expect(omittedLiao.length).toBeGreaterThan(0);
  await evidence(page, info, 'jin-1200-partial-borrow', {
    reach,
    selectedDonorCount: 123,
    donorIds: jin1200Donors,
    omittedLiao,
    classification:
      'partial borrowed 1111 faces; no own-year 1200 measured geometry; not wholly missing',
  });
});

test('TR110 cached npm entry serves release HTTP inputs and fifteen lessons without external requests', async ({
  page,
}, info) => {
  const requests: { url: string; method: string; range?: string; status?: number }[] = [];
  page.on('request', (request) =>
    requests.push({ url: request.url(), method: request.method(), range: request.headers().range }),
  );
  page.on('response', (response) => {
    const row = [...requests]
      .reverse()
      .find((request) => request.url === response.url() && request.status === undefined);
    if (row) row.status = response.status();
  });
  await page.goto('./');
  await expect(page.getByTestId('territory-legend')).toBeVisible();
  await page.waitForLoadState('networkidle');
  await expect(page.getByTestId('preview-banner')).toHaveCount(0);
  const infoResponse = await page.request.get('build-info.json');
  expect(infoResponse.ok()).toBe(true);
  const buildInfo = await infoResponse.json();
  expect(buildInfo.buildKind).toBe('release');
  if (process.env.TR110_EXPECT_HEAD) expect(buildInfo.commit).toBe(process.env.TR110_EXPECT_HEAD);
  for (const file of ['territory-hand.json', 'lessons.json']) {
    const response = await page.request.get(`data/core/${file}`);
    expect(response.status()).toBe(200);
  }
  expect(
    requests.some(
      (request) =>
        request.url.includes('territory-hand.pmtiles') && request.status === 206 && request.range,
    ),
  ).toBe(true);
  expect(
    requests.some(
      (request) =>
        request.url.includes('basemap.pmtiles') && request.status === 206 && request.range,
    ),
  ).toBe(true);
  expect(
    requests.every((request) => new URL(request.url).origin === new URL(page.url()).origin),
  ).toBe(true);
  await activate(page.getByTestId('lesson-menu-button'), !!info.project.use.hasTouch);
  const menu = page.getByTestId('lesson-menu-list').locator('button');
  await expect(menu).toHaveCount(15);
  for (const [i, year] of [
    907, 960, 1004, 1111, 1125, 1127, 1142, 1161, 1165, 1208, 1215, 1227, 1234, 1276, 1279,
  ].entries())
    await expect(menu.nth(i)).toContainText(String(year));
  await evidence(page, info, 'cached-local-http-release', {
    buildInfo,
    requests,
    viewport: page.viewportSize(),
    userAgent: await page.evaluate(() => navigator.userAgent),
    isMobile: info.project.use.isMobile,
    hasTouch: info.project.use.hasTouch,
    dpr: await page.evaluate(() => devicePixelRatio),
  });
});

test('TR110 load-error meaning and retry remain reachable with menu open', async ({
  page,
}, info) => {
  const pattern = '**/data/core/lessons.json';
  await page.route(pattern, (route) =>
    route.fulfill({ status: 503, contentType: 'text/plain', body: 'temporary test HTTP failure' }),
  );
  await page.goto('./');
  const banner = page.getByTestId('lesson-load-error');
  await expect(banner).toContainText('课程加载失败');
  await expect(banner).toContainText('data/core/lessons.json');
  const retryWhenClosed = await reachable(page.getByTestId('lesson-load-retry'));
  await activate(page.getByTestId('lesson-menu-button'), !!info.project.use.hasTouch);
  await expect(page.getByTestId('lesson-menu-list')).toContainText(
    '课程加载失败，请使用提示中的重试按钮',
  );
  const text = await banner.locator('p').evaluate((paragraph) => {
    const node = paragraph.firstChild!;
    const chars = [...(node.textContent ?? '')].map((char, i) => {
      const range = document.createRange();
      range.setStart(node, i);
      range.setEnd(node, i + 1);
      const rect = range.getBoundingClientRect();
      const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
      return { char, rect: rect.toJSON(), unobscured: hit !== null && paragraph.contains(hit) };
    });
    return { text: paragraph.textContent, chars, rect: paragraph.getBoundingClientRect().toJSON() };
  });
  const retry = page.getByTestId('lesson-load-retry');
  // Save before asserting: partial path occlusion is disclosed, not invented as a retry failure.
  await evidence(page, info, 'error-menu-open-before-retry', {
    text,
    retryWhenClosed,
    menu: await page.getByTestId('lesson-menu-list').boundingBox(),
    retry: await retry.boundingBox(),
  });
  expect(text.chars.slice(0, '课程加载失败'.length).every((char) => char.unobscured)).toBe(true);
  const reach = await reachable(retry);
  await page.unroute(pattern);
  const recovered = page.waitForResponse(
    (response) => response.url().endsWith('/data/core/lessons.json') && response.status() === 200,
  );
  await activate(retry, !!info.project.use.hasTouch);
  await recovered;
  await expect(banner).toHaveCount(0);
  await expect(page.getByTestId('lesson-menu-list').locator('button')).toHaveCount(15);
  await evidence(page, info, 'error-menu-real-retry-recovered', {
    retryReach: reach,
    actualRetryHttpStatus: 200,
  });
});
