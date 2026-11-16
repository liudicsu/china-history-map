import { expect, test, type Locator, type Page, type TestInfo } from '@playwright/test';

// Real layout/hit-test regression, not a browser driver. Mobile means Chrome emulation only.
const ids = [
  'map-view',
  'map-canvas',
  'year-control',
  'territory-legend',
  'scs-inset',
  'map-attribution',
  'lesson-panel',
  'ai-notice',
];
async function snapshot(page: Page, info: TestInfo, label: string) {
  const metrics = await page.evaluate((names) => {
    const boxes: Record<string, unknown> = {};
    for (const name of names) {
      const el = document.querySelector<HTMLElement>(`[data-testid="${name}"]`);
      if (el) {
        const r = el.getBoundingClientRect();
        const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        boxes[name] = {
          ...r.toJSON(),
          scrollTop: el.scrollTop,
          scrollHeight: el.scrollHeight,
          clientHeight: el.clientHeight,
          overflowY: getComputedStyle(el).overflowY,
          centerUnobscured: hit !== null && el.contains(hit),
        };
      }
    }
    return {
      boxes,
      innerWidth,
      innerHeight,
      scrollY,
      documentHeight: document.documentElement.scrollHeight,
      documentWidth: document.documentElement.scrollWidth,
      ua: navigator.userAgent,
      dpr: devicePixelRatio,
      maxTouchPoints: navigator.maxTouchPoints,
    };
  }, ids);
  await info.attach(`${label}-rects`, {
    body: JSON.stringify(
      {
        ...metrics,
        project: info.project.name,
        isMobile: info.project.use.isMobile,
        hasTouch: info.project.use.hasTouch,
      },
      null,
      2,
    ),
    contentType: 'application/json',
  });
  await info.attach(label, { body: await page.screenshot(), contentType: 'image/png' });
}
async function overlap(a: Locator, b: Locator) {
  const x = await a.boundingBox();
  const y = await b.boundingBox();
  expect(x).not.toBeNull();
  expect(y).not.toBeNull();
  return (
    Math.max(0, Math.min(x!.x + x!.width, y!.x + y!.width) - Math.max(x!.x, y!.x)) *
    Math.max(0, Math.min(x!.y + x!.height, y!.y + y!.height) - Math.max(x!.y, y!.y))
  );
}
async function reachable(page: Page, locator: Locator) {
  // Playwright native scrolling, not a claim of physical touchscreen dragging.
  await locator.scrollIntoViewIfNeeded();
  const result = await locator.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const points = [0.1, 0.5, 0.9].map((fraction) => {
      const hit = document.elementFromPoint(r.x + r.width * fraction, r.y + r.height / 2);
      return hit !== null && el.contains(hit);
    });
    const clippingAncestors = [];
    for (let parent = el.parentElement; parent; parent = parent.parentElement) {
      const style = getComputedStyle(parent);
      const p = parent.getBoundingClientRect();
      if (
        ['hidden', 'clip'].includes(style.overflowY) &&
        (r.top < p.top - 1 || r.bottom > p.bottom + 1)
      )
        clippingAncestors.push(parent.className);
    }
    return { rect: r.toJSON(), points, clippingAncestors };
  });
  expect(result.rect.x).toBeGreaterThanOrEqual(-1);
  expect(result.rect.right).toBeLessThanOrEqual(page.viewportSize()!.width + 1);
  expect(result.rect.y).toBeGreaterThanOrEqual(-1);
  expect(result.rect.bottom).toBeLessThanOrEqual(page.viewportSize()!.height + 1);
  expect(result.points).toEqual([true, true, true]);
  expect(result.clippingAncestors).toEqual([]);
}
async function overview(page: Page, mobile: boolean) {
  const zoom = mobile ? 2.8 + Math.log2(Math.min(page.viewportSize()!.width, 390) / 390) : 3.5;
  await page.goto(`./?t=1111&z=${zoom}&c=105,35`);
  await expect(page.getByTestId('scs-inset')).toBeVisible();
  await page.waitForLoadState('networkidle');
}
test.beforeEach(async ({ page }) => {
  const response = await page.request.get('build-info.json');
  expect(response.ok()).toBe(true);
  expect(await response.json()).toMatchObject({
    commit: process.env.TR107_EXPECT_HEAD,
    buildKind: 'preview',
  });
});

test('TR107 overview legend and visible inset never obscure each other', async ({
  page,
  isMobile,
}, info) => {
  await overview(page, isMobile);
  await snapshot(page, info, 'overview-initial');
  expect
    .soft(await overlap(page.getByTestId('territory-legend'), page.getByTestId('scs-inset')))
    .toBe(0);
  expect
    .soft(await overlap(page.getByTestId('territory-legend'), page.getByTestId('map-attribution')))
    .toBe(0);
  await reachable(page, page.getByTestId('territory-legend').locator('li').last());
  await reachable(page, page.getByTestId('scs-inset'));
  await reachable(page, page.getByTestId('map-attribution'));
  await snapshot(page, info, 'overview-reachable');
});

test('TR107 complete AI footer is scroll-reachable, not just partially in a screenshot', async ({
  page,
  isMobile,
}, info) => {
  await overview(page, isMobile);
  await snapshot(page, info, 'footer-before-scroll');
  const footer = page.getByTestId('ai-notice');
  await reachable(page, footer);
  const textFits = await footer.evaluate((el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    return [...range.getClientRects()].every((r) => r.top >= 0 && r.bottom <= innerHeight);
  });
  expect(textFits).toBe(true);
  expect(
    await page.evaluate(
      () =>
        ['hidden', 'clip'].includes(getComputedStyle(document.documentElement).overflowY) ||
        ['hidden', 'clip'].includes(getComputedStyle(document.body).overflowY),
    ),
  ).toBe(false);
  await snapshot(page, info, 'footer-after-scroll');
});

test('TR107 expanded lesson keeps map controls, legend, inset and sources reachable', async ({
  page,
  isMobile,
}, info) => {
  await overview(page, isMobile);
  const menu = page.getByTestId('lesson-menu-button');
  if (isMobile) await menu.tap();
  else await menu.click();
  const lesson = page.getByTestId('lesson-open-chenqiao-960');
  if (isMobile) await lesson.tap();
  else await lesson.click();
  await expect(page.getByTestId('lesson-panel')).toBeVisible();
  await page.waitForFunction(
    () =>
      !(
        window as unknown as { __chmMaps: { main: { isMoving(): boolean } } }
      ).__chmMaps.main.isMoving(),
  );
  // Actual built-in MapLibre keyboard zoom, explicitly not a touchscreen pinch.
  const canvas = page.locator('[data-testid="map-canvas"] canvas.maplibregl-canvas');
  for (let n = 0; n < 8 && (await page.getByTestId('scs-inset').count()) === 0; n++) {
    await canvas.focus();
    await canvas.press('-');
    await page.waitForFunction(
      () =>
        !(
          window as unknown as { __chmMaps: { main: { isMoving(): boolean } } }
        ).__chmMaps.main.isMoving(),
    );
  }
  await expect(page.getByTestId('scs-inset')).toBeVisible();
  await snapshot(page, info, 'lesson-expanded');
  for (const id of ['year-control', 'territory-legend', 'scs-inset', 'map-attribution']) {
    expect
      .soft(
        await overlap(page.getByTestId(id), page.getByTestId('lesson-panel')),
        `${id} must not cover the lesson`,
      )
      .toBe(0);
  }
  expect
    .soft(await overlap(page.getByTestId('territory-legend'), page.getByTestId('scs-inset')))
    .toBe(0);
  await reachable(page, page.getByRole('spinbutton', { name: '年份数字' }));
  await reachable(page, page.getByTestId('territory-legend').locator('li').last());
  await reachable(page, page.getByTestId('scs-inset'));
  await reachable(page, page.getByTestId('map-attribution'));
  await reachable(page, page.getByTestId('lesson-quiz-q3-submit'));
  await reachable(page, page.getByTestId('ai-notice'));
  await snapshot(page, info, 'lesson-footer-reachable');
});

test('TR107 907 long legend scrolls internally to its unobscured final entry', async ({
  page,
  isMobile,
}, info) => {
  const zoom = isMobile ? 2.8 + Math.log2(Math.min(page.viewportSize()!.width, 390) / 390) : 3.5;
  await page.goto(`./?t=907&z=${zoom}&c=105,35`);
  const legend = page.getByTestId('territory-legend');
  await expect(legend).toContainText('907 年');
  await expect(page.getByTestId('scs-inset')).toBeVisible();
  await page.waitForLoadState('networkidle');
  await snapshot(page, info, '907-before-scroll');
  if (isMobile) {
    const scrollable = await legend.evaluate((el) => ({
      overflowY: getComputedStyle(el).overflowY,
      scrollHeight: el.scrollHeight,
      clientHeight: el.clientHeight,
    }));
    expect.soft(scrollable.overflowY).toBe('auto');
    expect.soft(scrollable.scrollHeight).toBeGreaterThan(scrollable.clientHeight);
  }
  expect.soft(await overlap(legend, page.getByTestId('scs-inset'))).toBe(0);
  expect.soft(await overlap(legend, page.getByTestId('map-attribution'))).toBe(0);
  await reachable(page, legend.locator('li').last());
  if (isMobile) expect(await legend.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
  await snapshot(page, info, '907-final-entry-reachable');
});

test('TR107 lesson title occupies a readable full row on mobile', async ({
  page,
  isMobile,
}, info) => {
  await overview(page, isMobile);
  if (isMobile) {
    await page.getByTestId('lesson-menu-button').tap();
    await page.getByTestId('lesson-open-chenqiao-960').tap();
  } else {
    await page.getByTestId('lesson-menu-button').click();
    await page.getByTestId('lesson-open-chenqiao-960').click();
  }
  const heading = page.getByTestId('lesson-panel').locator('h2');
  await expect(heading).toHaveText('960 陈桥兵变与北宋建立');
  await snapshot(page, info, 'title-initial');
  const metrics = await heading.evaluate((el) => ({
    width: el.getBoundingClientRect().width,
    height: el.getBoundingClientRect().height,
    lineHeight: parseFloat(getComputedStyle(el).lineHeight),
    scrollWidth: el.scrollWidth,
    clientWidth: el.clientWidth,
  }));
  await info.attach('title-readability', {
    body: JSON.stringify(metrics),
    contentType: 'application/json',
  });
  if (isMobile) {
    expect.soft(metrics.width).toBeGreaterThanOrEqual(page.viewportSize()!.width - 40);
    expect.soft(metrics.height).toBeLessThanOrEqual(metrics.lineHeight * 2 + 1);
    expect.soft(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1);
  }
  expect.soft(await overlap(heading, page.getByTestId('year-control'))).toBe(0);
  await reachable(page, heading);
});
