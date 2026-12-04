import { expect, test, type Locator, type Page } from '@playwright/test';

// Align with lesson-recovery / mobile-learning: on narrow touch projects the lesson
// panel is max-height 70vh + overflow-y auto. After quiz feedback expands, retry /
// option controls can sit below the fold; bare .click() then hangs on Playwright's
// visible/enabled/stable actionability (TR-139 flake). Scroll first, then tap on
// touch projects and click on desktop — no force, no product change.
async function activate(locator: Locator, touch: boolean) {
  await locator.scrollIntoViewIfNeeded();
  await expect(locator).toBeVisible();
  await expect(locator).toBeEnabled();
  if (touch) await locator.tap();
  else await locator.click();
}

// TR-97：课程入口 → 打开第一课 → 滑杆跳到 1111 → 答题即时判对错并显示讲解。
// 依赖构建产物 public/data/core/lessons.json（npm run data:build -- --only=lessons）。
test('lesson 1111: open from 课程, jump to 1111, answer a question', async ({ page }, testInfo) => {
  const touch = !!testInfo.project.use.hasTouch;
  await page.goto('./?t=1000');
  await expect(page.getByTestId('map-view')).toHaveAttribute('data-year', '1000');

  await activate(page.getByTestId('lesson-menu-button'), touch);
  await activate(page.getByTestId('lesson-open-liao-song-xia-1111'), touch);

  const panel = page.getByTestId('lesson-panel');
  await expect(panel).toBeVisible();
  await expect(page.getByTestId('map-view')).toHaveAttribute('data-year', '1111');
  await expect(page).toHaveURL(/[?&]t=1111(&|$)/);
  await expect(page.getByTestId('lesson-map-note')).toContainText('图上疆域取自谭图 1111 年图幅');
  await expect(panel.getByTestId('ai-badge')).toBeVisible();

  // 引文可点开看出处。
  await activate(
    page.getByTestId('lesson-paragraph-1').getByTestId('lesson-cite-liao4-nanjing'),
    touch,
  );
  await expect(page.getByTestId('lesson-citation-liao4-nanjing')).toContainText('升幽州為南京');
  await expect(page.getByTestId('lesson-citation-liao4-nanjing')).toContainText('2325083');

  // 第 1 题：选错即判错并给正确答案与讲解。
  await activate(page.getByTestId('lesson-quiz-q1-option-0'), touch);
  const feedback = page.getByTestId('lesson-quiz-q1-feedback');
  await expect(feedback).toHaveAttribute('data-correct', 'false');
  await expect(feedback).toContainText('正确答案：辽');

  // 再答一次，选对。
  await activate(page.getByTestId('lesson-quiz-q1-retry'), touch);
  await activate(page.getByTestId('lesson-quiz-q1-option-1'), touch);
  await expect(feedback).toHaveAttribute('data-correct', 'true');
  await expect(feedback).toContainText('答对了');
});

// TR-98：菜单按年份列出三课；第二课跳 1142、填空答「淮」；第三课跳 1234、选「蒙古（大元）」。
test('lessons 1142 / 1234: menu sorted by year, each opens at its own year', async ({
  page,
}, testInfo) => {
  const touch = !!testInfo.project.use.hasTouch;
  await page.goto('./?t=1000');
  await expect(page.getByTestId('map-view')).toHaveAttribute('data-year', '1000');

  // Menu chrome is outside .lesson-panel overflow; bare click is fine here.
  await page.getByTestId('lesson-menu-button').click();
  const items = page.getByTestId('lesson-menu-list').locator('button');
  // TR-103/TR-119：十四课按年份排序，960 在最前，1215 在 1208 与 1227 之间；已有课程仍可打开。
  await expect(items).toHaveCount(14);
  await expect(items.nth(0)).toContainText('960 陈桥兵变与北宋建立');
  await expect(items.nth(1)).toContainText('1004 澶渊之盟');
  await expect(items.nth(2)).toContainText('1111 辽宋夏并立');
  await expect(items.nth(3)).toContainText('1125 灭辽：天祚被俘');
  await expect(items.nth(4)).toContainText('1127 靖康之变：开封城破与北宋灭亡');
  await expect(items.nth(5)).toContainText('1142 绍兴和议：宋金划淮');
  await expect(items.nth(6)).toContainText('1161 采石之战：完颜亮南侵失败');
  await expect(items.nth(7)).toContainText('1165 隆兴和议：叔侄之国');
  await expect(items.nth(8)).toContainText('1208 开禧北伐与嘉定和议');
  await expect(items.nth(9)).toContainText('1215 中都陷：贞祐南迁之后');
  await expect(items.nth(10)).toContainText('1227 西夏亡');
  await expect(items.nth(11)).toContainText('1234 蔡州：金亡');
  await expect(items.nth(12)).toContainText('1276 临安降');
  await expect(items.nth(13)).toContainText('1279 崖山：宋亡');

  await page.getByTestId('lesson-open-song-jin-1142').click();
  await expect(page.getByTestId('lesson-panel')).toBeVisible();
  await expect(page.getByTestId('map-view')).toHaveAttribute('data-year', '1142');
  await expect(page).toHaveURL(/[?&]t=1142(&|$)/);
  await expect(page.getByTestId('lesson-map-note')).toContainText('不是 1142 年的实测图幅');
  // Quiz controls live in overflow .lesson-panel (same TR-141 mechanism).
  await page.getByTestId('lesson-quiz-q2-input').fill('淮');
  await activate(page.getByTestId('lesson-quiz-q2-submit'), touch);
  await expect(page.getByTestId('lesson-quiz-q2-feedback')).toHaveAttribute('data-correct', 'true');

  await page.getByTestId('lesson-menu-button').click();
  await page.getByTestId('lesson-open-caizhou-jin-1234').click();
  await expect(page.getByTestId('map-view')).toHaveAttribute('data-year', '1234');
  await expect(page.getByTestId('lesson-map-note')).toContainText('金已亡，本年不画金');
  await activate(page.getByTestId('lesson-quiz-q1-option-1'), touch);
  await expect(page.getByTestId('lesson-quiz-q1-feedback')).toHaveAttribute('data-correct', 'true');
});

// TR-99：第四课跳 1279、地图说明不画南宋面，选「元」、填空答「陆秀夫」。
test('lesson 1279: opens at 1279 and grades the 崖山 questions', async ({ page }, testInfo) => {
  const touch = !!testInfo.project.use.hasTouch;
  await page.goto('./?t=1000');
  await expect(page.getByTestId('map-view')).toHaveAttribute('data-year', '1000');

  await page.getByTestId('lesson-menu-button').click();
  await page.getByTestId('lesson-open-yashan-song-1279').click();
  await expect(page.getByTestId('lesson-panel')).toBeVisible();
  await expect(page.getByTestId('map-view')).toHaveAttribute('data-year', '1279');
  await expect(page).toHaveURL(/[?&]t=1279(&|$)/);
  await expect(page.getByTestId('lesson-map-note')).toContainText('不是 1279 年的实测图幅');
  await activate(page.getByTestId('lesson-quiz-q1-option-1'), touch);
  await expect(page.getByTestId('lesson-quiz-q1-feedback')).toHaveAttribute('data-correct', 'true');
  await page.getByTestId('lesson-quiz-q2-input').fill('陆秀夫');
  await activate(page.getByTestId('lesson-quiz-q2-submit'), touch);
  await expect(page.getByTestId('lesson-quiz-q2-feedback')).toHaveAttribute('data-correct', 'true');
});

// TR-102：第五课跳 1004、地图说明不标澶州点，选「宋」、填空答「曹利用」、拖到 1005。
test('lesson 1004: opens at 1004 and grades the 澶渊 questions', async ({ page }, testInfo) => {
  const touch = !!testInfo.project.use.hasTouch;
  await page.goto('./?t=1100');
  await expect(page.getByTestId('map-view')).toHaveAttribute('data-year', '1100');

  await page.getByTestId('lesson-menu-button').click();
  await page.getByTestId('lesson-open-chanyuan-1004').click();
  await expect(page.getByTestId('lesson-panel')).toBeVisible();
  await expect(page.getByTestId('map-view')).toHaveAttribute('data-year', '1004');
  await expect(page).toHaveURL(/[?&]t=1004(&|$)/);
  await expect(page.getByTestId('lesson-map-note')).toContainText('不是 1004 年的实测图幅');
  await expect(page.getByTestId('lesson-map-note')).toContainText('图上没有标点');
  await activate(page.getByTestId('lesson-quiz-q1-option-1'), touch);
  await expect(page.getByTestId('lesson-quiz-q1-feedback')).toHaveAttribute('data-correct', 'true');
  await page.getByTestId('lesson-quiz-q2-input').fill('曹利用');
  await activate(page.getByTestId('lesson-quiz-q2-submit'), touch);
  await expect(page.getByTestId('lesson-quiz-q2-feedback')).toHaveAttribute('data-correct', 'true');
});

// TR-103：960 课开启在 960，区分后周与宋；存储独立性和 979 答案另有单测。
test('lesson 960: opens at its year, rejects 后周 and grades 赵匡胤', async ({
  page,
}, testInfo) => {
  const touch = !!testInfo.project.use.hasTouch;
  await page.goto('./?t=1000');
  await activate(page.getByTestId('lesson-menu-button'), touch);
  await activate(page.getByTestId('lesson-open-chenqiao-960'), touch);
  await expect(page.getByTestId('map-view')).toHaveAttribute('data-year', '960');
  await expect(page).toHaveURL(/[?&]t=960(&|$)/);
  await expect(page.getByTestId('lesson-panel')).toContainText('建国不等于统一');
  await expect(page.getByTestId('lesson-map-note')).toContainText('图上没有新增标点');
  await activate(page.getByTestId('lesson-quiz-q1-option-0'), touch);
  await expect(page.getByTestId('lesson-quiz-q1-feedback')).toHaveAttribute(
    'data-correct',
    'false',
  );
  await activate(page.getByTestId('lesson-quiz-q1-retry'), touch);
  await activate(page.getByTestId('lesson-quiz-q1-option-1'), touch);
  await expect(page.getByTestId('lesson-quiz-q1-feedback')).toHaveAttribute('data-correct', 'true');
  await page.getByTestId('lesson-quiz-q2-input').fill('赵匡胤');
  await activate(page.getByTestId('lesson-quiz-q2-submit'), touch);
  await expect(page.getByTestId('lesson-quiz-q2-feedback')).toHaveAttribute('data-correct', 'true');
});

// TR-105：独立于运行时答案表的 UI 验收夹具；不预填 localStorage、不直接调用 grade/progress。
const RELEASE_LESSONS = [
  { id: 'chenqiao-960', year: 960, title: '960 陈桥兵变与北宋建立', name: '赵匡胤', target: 979 },
  { id: 'chanyuan-1004', year: 1004, title: '1004 澶渊之盟', name: '曹利用', target: 1005 },
  { id: 'liao-song-xia-1111', year: 1111, title: '1111 辽宋夏并立', name: '贞观', target: 1114 },
  { id: 'mieliao-1125', year: 1125, title: '1125 灭辽：天祚被俘', name: '天祚', target: 1125 },
  {
    id: 'jingkang-1127',
    year: 1127,
    title: '1127 靖康之变：开封城破与北宋灭亡',
    name: '楚',
    target: 1127,
  },
  { id: 'song-jin-1142', year: 1142, title: '1142 绍兴和议：宋金划淮', name: '淮', target: 1141 },
  {
    id: 'caishi-1161',
    year: 1161,
    title: '1161 采石之战：完颜亮南侵失败',
    name: '虞允文',
    target: 1161,
  },
  {
    id: 'longxing-1165',
    year: 1165,
    title: '1165 隆兴和议：叔侄之国',
    name: '侄',
    target: 1165,
  },
  {
    id: 'jiading-1208',
    year: 1208,
    title: '1208 开禧北伐与嘉定和议',
    name: '韩侂胄',
    target: 1208,
  },
  {
    id: 'zhongdu-1215',
    year: 1215,
    title: '1215 中都陷：贞祐南迁之后',
    name: '汴',
    target: 1215,
  },
  { id: 'xia-1227', year: 1227, title: '1227 西夏亡', name: '睍', target: 1227 },
  { id: 'caizhou-jin-1234', year: 1234, title: '1234 蔡州：金亡', name: '承麟', target: 1233 },
  { id: 'linan-1276', year: 1276, title: '1276 临安降', name: '瀛国公', target: 1276 },
  { id: 'yashan-song-1279', year: 1279, title: '1279 崖山：宋亡', name: '陆秀夫', target: 1276 },
] as const;

async function expectLessonYear(page: Page, year: number) {
  await expect(page.getByTestId('map-view')).toHaveAttribute('data-year', String(year));
  await expect(page.getByRole('spinbutton', { name: '年份数字' })).toHaveValue(String(year));
  await expect(page.getByRole('slider', { name: '年份', exact: true })).toHaveAttribute(
    'aria-valuetext',
    `${year} 年`,
  );
  await expect(page).toHaveURL(new RegExp(`[?&]t=${year}(&|$)`));
}

async function expectCompletedMenu(page: Page, completed: readonly string[], touch: boolean) {
  await activate(page.getByTestId('lesson-menu-button'), touch);
  const items = page.getByTestId('lesson-menu-list').locator('button');
  await expect(items).toHaveCount(14);
  for (const [index, lesson] of RELEASE_LESSONS.entries()) {
    await expect(items.nth(index)).toContainText(lesson.title);
    await expect(page.getByTestId(`lesson-done-${lesson.id}`)).toHaveCount(
      completed.includes(lesson.id) ? 1 : 0,
    );
  }
}

async function expectQuizFeedback(page: Page, id: string, correct: boolean) {
  const feedback = page.getByTestId(`lesson-quiz-${id}-feedback`);
  await expect(feedback).toHaveAttribute('data-correct', String(correct));
  await expect(feedback).toContainText(correct ? '答对了' : '答错了。正确答案：');
  // 不是只有红/绿状态：讲解及可展开出处均须存在。
  await expect(feedback.locator('p')).not.toHaveText('');
  await feedback.scrollIntoViewIfNeeded();
  await expect(feedback.locator('[data-testid^="lesson-cite-"]').first()).toBeVisible();
}

// 480s 的 test.setTimeout 只在 hooks 之后生效；playwright.config.ts 中的项目 timeout 才是 hooks 的预算。
test('TR105/TR119 fourteen lessons: all 42 UI answers, wrong/retry, independent completion and reload', async ({
  page,
}, testInfo) => {
  test.setTimeout(480_000);
  const touch = !!testInfo.project.use.hasTouch;
  await page.goto('./?t=1000');
  const completed: string[] = [];
  for (const lesson of RELEASE_LESSONS) {
    await test.step(`${lesson.year}: three question kinds, mistakes, retry and completion`, async () => {
      await expectCompletedMenu(page, completed, touch);
      await activate(page.getByTestId(`lesson-open-${lesson.id}`), touch);
      await expect(page.getByTestId('lesson-panel')).toHaveAttribute('data-lesson-id', lesson.id);
      await expectLessonYear(page, lesson.year);
      const questions = page.locator('.lesson-quiz-list > li');
      await expect(questions).toHaveCount(3);
      for (const [index, kind] of ['which-regime', 'name-at-time', 'scrub-to-year'].entries()) {
        await expect(questions.nth(index)).toHaveAttribute('data-kind', kind);
      }
      await expect(page.getByTestId('lesson-completed')).toHaveCount(0);

      await activate(page.getByTestId('lesson-quiz-q1-option-0'), touch);
      await expectQuizFeedback(page, 'q1', false);
      await activate(page.getByTestId('lesson-quiz-q1-retry'), touch);
      await activate(page.getByTestId('lesson-quiz-q1-option-1'), touch);
      await expectQuizFeedback(page, 'q1', true);

      const q2Input = page.getByTestId('lesson-quiz-q2-input');
      await q2Input.scrollIntoViewIfNeeded();
      await q2Input.fill('错误答案');
      await activate(page.getByTestId('lesson-quiz-q2-submit'), touch);
      await expectQuizFeedback(page, 'q2', false);
      await activate(page.getByTestId('lesson-quiz-q2-retry'), touch);
      await q2Input.scrollIntoViewIfNeeded();
      await q2Input.fill(lesson.name);
      await activate(page.getByTestId('lesson-quiz-q2-submit'), touch);
      await expectQuizFeedback(page, 'q2', true);
      await expect(page.getByTestId('lesson-completed')).toHaveCount(0);

      // 先用可见数字控件定位附近，再用真实 slider 键盘交互逐年移动；不注入 DOM 事件。
      const number = page.getByRole('spinbutton', { name: '年份数字' });
      const slider = page.getByRole('slider', { name: '年份', exact: true });
      await number.fill(String(lesson.target - 2));
      await number.press('Enter');
      await slider.press('ArrowRight');
      await expectLessonYear(page, lesson.target - 1);
      await activate(page.getByTestId('lesson-quiz-q3-submit'), touch);
      await expectQuizFeedback(page, 'q3', false);
      await expect(page.getByTestId('lesson-completed')).toHaveCount(0);
      await activate(page.getByTestId('lesson-quiz-q3-retry'), touch);
      await slider.press('ArrowRight');
      await expectLessonYear(page, lesson.target);
      await activate(page.getByTestId('lesson-quiz-q3-submit'), touch);
      await expectQuizFeedback(page, 'q3', true);
      await expect(page.getByTestId('lesson-completed')).toBeVisible();
      completed.push(lesson.id);
    });
    await test.step(`${lesson.year}: reload preserves only the lessons actually completed`, async () => {
      await page.reload();
      await expectCompletedMenu(page, completed, touch);
      await activate(page.getByTestId(`lesson-open-${lesson.id}`), touch);
      await expectLessonYear(page, lesson.year);
      await expect(page.getByTestId('lesson-completed')).toBeVisible();
      await page.getByTestId('lesson-completed').scrollIntoViewIfNeeded();
      await testInfo.attach(`lesson-${lesson.year}-completed-after-reload`, {
        body: await page.screenshot(),
        contentType: 'image/png',
      });
      await activate(page.getByRole('button', { name: '关闭课程' }), touch);
    });
  }
});
