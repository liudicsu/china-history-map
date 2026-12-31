import { expect, test, type Page, type Locator } from '@playwright/test';
import { waitLearnFlush } from './learn-flush';

// TR-106：仅浏览器手机视口/触控模拟，不代表真机或 Safari；交互留在既有 Playwright runner。
const LESSONS = [
  { id: 'chenqiao-960', regime: '宋', year: 960, name: '赵匡胤', target: 979 },
  { id: 'chanyuan-1004', regime: '宋', year: 1004, name: '曹利用', target: 1005 },
  { id: 'liao-song-xia-1111', regime: '辽', year: 1111, name: '贞观', target: 1114 },
  { id: 'mieliao-1125', regime: '金', year: 1125, name: '天祚', target: 1125 },
  { id: 'jingkang-1127', regime: '南宋', year: 1127, name: '楚', target: 1127 },
  { id: 'song-jin-1142', regime: '金', year: 1142, name: '淮', target: 1141 },
  { id: 'caishi-1161', regime: '南宋', year: 1161, name: '虞允文', target: 1161 },
  { id: 'longxing-1165', regime: '金', year: 1165, name: '侄', target: 1165 },
  { id: 'jiading-1208', regime: '南宋', year: 1208, name: '韩侂胄', target: 1208 },
  {
    id: 'zhongdu-1215',
    regime: '蒙古（大元）',
    year: 1215,
    name: '汴',
    target: 1215,
  },
  { id: 'xia-1227', regime: '南宋', year: 1227, name: '睍', target: 1227 },
  { id: 'caizhou-jin-1234', regime: '蒙古（大元）', year: 1234, name: '承麟', target: 1233 },
  { id: 'linan-1276', regime: '大元', year: 1276, name: '瀛国公', target: 1276 },
  { id: 'yashan-song-1279', regime: '元', year: 1279, name: '陆秀夫', target: 1276 },
] as const;

async function yearIs(page: Page, year: number) {
  await expect(page.getByTestId('map-view')).toHaveAttribute('data-year', String(year));
  await expect(page.getByRole('spinbutton', { name: '年份数字' })).toHaveValue(String(year));
  await expect(page.getByRole('slider', { name: '年份', exact: true })).toHaveAttribute(
    'aria-valuetext',
    new RegExp(`^${year}\\s*年`),
  );
  await expect(page).toHaveURL(new RegExp(`[?&]t=${year}(&|$)`));
}

async function fitsPhone(page: Page, locator: Locator) {
  const box = await locator.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.x).toBeGreaterThanOrEqual(-1);
  expect(box!.x + box!.width).toBeLessThanOrEqual(page.viewportSize()!.width + 1);
}

async function menuState(page: Page, done: readonly string[]) {
  await page.getByTestId('lesson-menu-button').tap();
  const items = page.getByTestId('lesson-menu-list').locator('button');
  // TR-169：菜单 15 课；907 章课居首，其后仍是 LESSONS 旧 14 门（每门 3 题循环，跳过新课）。
  await expect(items).toHaveCount(15);
  await expect(items.nth(0)).toHaveAttribute('data-testid', 'lesson-open-five-dynasties-to-yuan');
  await expect(items.nth(0)).toContainText('907');
  await expect(page.getByTestId('lesson-done-five-dynasties-to-yuan')).toHaveCount(
    done.includes('five-dynasties-to-yuan') ? 1 : 0,
  );
  for (const [index, lesson] of LESSONS.entries()) {
    await expect(items.nth(index + 1)).toHaveAttribute('data-testid', `lesson-open-${lesson.id}`);
    await expect(items.nth(index + 1)).toContainText(String(lesson.year));
    await expect(page.getByTestId(`lesson-done-${lesson.id}`)).toHaveCount(
      done.includes(lesson.id) ? 1 : 0,
    );
  }
}

async function feedback(page: Page, id: string, correct: boolean) {
  const result = page.getByTestId(`lesson-quiz-${id}-feedback`);
  await expect(result).toHaveAttribute('data-correct', String(correct));
  await expect(result).toContainText(correct ? '答对了' : '答错了。正确答案：');
  await expect(result.locator('p')).not.toHaveText('');
  await expect(result.locator('[data-testid^="lesson-cite-"]').first()).toBeVisible();
}

test.beforeEach(async ({ page, isMobile }) => {
  test.skip(!isMobile, 'TR106 手机视口专测；不以桌面结果替代');
  if (process.env.TR106_EXPECT_HEAD) {
    const response = await page.request.get('build-info.json');
    expect(response.ok()).toBe(true);
    expect(await response.json()).toMatchObject({ commit: process.env.TR106_EXPECT_HEAD });
  }
});

test('TR106 mobile environment, narrow controls and legend fit the viewport', async ({
  page,
  browser,
  isMobile,
}, testInfo) => {
  await page.goto('./?t=1111&z=2.8&c=105,35');
  await expect(page.getByTestId('territory-legend')).toBeVisible();
  const actual = await page.evaluate(() => ({
    ua: navigator.userAgent,
    dpr: devicePixelRatio,
    innerWidth,
    innerHeight,
    screen: { width: screen.width, height: screen.height },
    maxTouchPoints: navigator.maxTouchPoints,
    documentWidth: document.documentElement.scrollWidth,
    visualWidth: window.visualViewport?.width,
  }));
  await testInfo.attach('actual-mobile-environment', {
    body: JSON.stringify(
      {
        ...actual,
        browser: browser.version(),
        viewport: page.viewportSize(),
        isMobile,
        hasTouch: testInfo.project.use.hasTouch,
        project: testInfo.project.name,
      },
      null,
      2,
    ),
    contentType: 'application/json',
  });
  expect(isMobile).toBe(true);
  // Project must advertise touch; functional fitsPhone/tap checks below still run on every engine.
  expect(testInfo.project.use.hasTouch).toBe(true);
  // Chromium mobile emulation exposes maxTouchPoints > 0. Linux Playwright WebKit often
  // reports 0 even with hasTouch (TR-135); do not treat that engine quirk as a product failure,
  // and do not weaken the Chromium assertion.
  const browserName = testInfo.project.use.browserName ?? 'chromium';
  if (browserName !== 'webkit') {
    expect(actual.maxTouchPoints).toBeGreaterThan(0);
  }
  expect(actual.documentWidth).toBeLessThanOrEqual(page.viewportSize()!.width + 1);
  await fitsPhone(page, page.getByTestId('year-control'));
  await fitsPhone(page, page.getByTestId('territory-legend'));
  await page.getByTestId('lesson-menu-button').tap();
  await fitsPhone(page, page.getByTestId('lesson-menu-list'));
  await testInfo.attach('mobile-menu-legend', {
    body: await page.screenshot(),
    contentType: 'image/png',
  });
});

test('TR106/TR119 mobile fifteen-menu / fourteen flat lessons: 42 real UI answers, touch retry and independent reload', async ({
  page,
}, testInfo) => {
  test.setTimeout(480_000);
  await page.goto('./?t=1111&z=2.8&c=105,35');
  const done: string[] = [];
  for (const lesson of LESSONS) {
    await test.step(`${lesson.year} all three questions via UI`, async () => {
      await menuState(page, done);
      await page.getByTestId(`lesson-open-${lesson.id}`).tap();
      await expect(page.getByTestId('lesson-panel')).toHaveAttribute('data-lesson-id', lesson.id);
      await yearIs(page, lesson.year);
      await fitsPhone(page, page.getByTestId('lesson-panel'));
      const questions = page.locator('.lesson-quiz-list > li');
      await expect(questions).toHaveCount(3);
      for (const [i, kind] of ['which-regime', 'name-at-time', 'scrub-to-year'].entries())
        await expect(questions.nth(i)).toHaveAttribute('data-kind', kind);
      await expect(page.getByTestId('lesson-completed')).toHaveCount(0);
      const options = page.locator('[data-testid^="lesson-quiz-q1-option-"]');
      const correct = options.filter({ hasText: new RegExp(`^[A-Z]\\.\\s*${lesson.regime}$`) });
      await expect(correct).toHaveCount(1);
      await options
        .filter({ hasNotText: new RegExp(`^[A-Z]\\.\\s*${lesson.regime}$`) })
        .first()
        .tap();
      await feedback(page, 'q1', false);
      await page.getByTestId('lesson-quiz-q1-retry').tap();
      await correct.tap();
      await feedback(page, 'q1', true);
      const input = page.getByTestId('lesson-quiz-q2-input');
      await input.scrollIntoViewIfNeeded();
      await fitsPhone(page, input);
      await input.tap();
      await input.fill('错误答案');
      await page.getByTestId('lesson-quiz-q2-submit').tap();
      await feedback(page, 'q2', false);
      await page.getByTestId('lesson-quiz-q2-retry').tap();
      await input.tap();
      await input.fill(lesson.name);
      await page.getByTestId('lesson-quiz-q2-submit').tap();
      await feedback(page, 'q2', true);
      await expect(page.getByTestId('lesson-completed')).toHaveCount(0);
      const number = page.getByRole('spinbutton', { name: '年份数字' });
      const slider = page.getByRole('slider', { name: '年份', exact: true });
      await number.tap();
      await number.fill(String(lesson.target - 2));
      await number.press('Enter'); // 输入提交是键盘模拟，不冒称真机软键盘。
      await slider.press('ArrowRight'); // 原生滑杆键盘操作，不冒称触摸拖动。
      await yearIs(page, lesson.target - 1);
      await page.getByTestId('lesson-quiz-q3-submit').tap();
      await feedback(page, 'q3', false);
      await expect(page.getByTestId('lesson-completed')).toHaveCount(0);
      await page.getByTestId('lesson-quiz-q3-retry').tap();
      await slider.press('ArrowRight');
      await yearIs(page, lesson.target);
      await page.getByTestId('lesson-quiz-q3-submit').tap();
      await feedback(page, 'q3', true);
      await expect(page.getByTestId('lesson-completed')).toBeVisible();
      done.push(lesson.id);
    });
    await waitLearnFlush(page);
    await page.reload();
    await menuState(page, done);
    await page.getByTestId(`lesson-open-${lesson.id}`).tap();
    await expect(page.getByTestId('lesson-completed')).toBeVisible();
    await page.getByTestId('lesson-completed').scrollIntoViewIfNeeded();
    await testInfo.attach(`mobile-${lesson.year}-completed-reload`, {
      body: await page.screenshot(),
      contentType: 'image/png',
    });
    await page.getByRole('button', { name: '关闭课程' }).tap();
  }
});

test('TR106 mobile slider boundaries and touch year buttons', async ({ page }) => {
  await page.goto('./?t=1111&z=2.8&c=105,35');
  const slider = page.getByRole('slider', { name: '年份', exact: true });
  // 键盘 Home/End/Arrow 用于原生 slider；按钮采用 tap，未冒称触摸拖动。
  await slider.press('Home');
  await yearIs(page, 907);
  await expect(page.getByRole('button', { name: '上一年' })).toBeDisabled();
  await slider.press('ArrowLeft');
  await yearIs(page, 907);
  await page.getByRole('button', { name: '下一年' }).tap();
  await yearIs(page, 908);
  await slider.press('End');
  await yearIs(page, 1368);
  await expect(page.getByRole('button', { name: '下一年' })).toBeDisabled();
  await slider.press('ArrowRight');
  await yearIs(page, 1368);
  await page.getByRole('button', { name: '上一年' }).tap();
  await yearIs(page, 1367);
  await waitLearnFlush(page);
  await page.reload();
  await yearIs(page, 1367);
});

test('TR106 mobile numeric Enter followed by editing without blur', async ({ page }) => {
  await page.goto('./?t=1111&z=2.8&c=105,35');
  const number = page.getByRole('spinbutton', { name: '年份数字' });
  await number.tap();
  await number.fill('1004');
  await number.press('Enter');
  await yearIs(page, 1004);
  await number.fill('1006');
  await number.press('Enter');
  await yearIs(page, 1006);
});

test('TR106 mobile borrowed legend is explicit and reachable by touch', async ({
  page,
}, testInfo) => {
  await page.goto('./?t=908&z=2.8&c=105,35');
  await expect(
    page.getByTestId('territory-legend-borrow').filter({ hasText: '吴越' }),
  ).toContainText('借 907 CHGIS（非本年实测）');
  await fitsPhone(page, page.getByTestId('territory-legend'));
  await page.getByRole('button', { name: '上一年' }).tap();
  await yearIs(page, 907);
  await expect(
    page.getByTestId('territory-legend-measured').filter({ hasText: '吴越' }),
  ).toHaveCount(1);
  await expect(page.getByTestId('territory-legend-borrow').filter({ hasText: '吴越' })).toHaveCount(
    0,
  );
  await testInfo.attach('mobile-own-vs-borrowed', {
    body: await page.screenshot(),
    contentType: 'image/png',
  });
});
