import { expect, test } from '@playwright/test';

// TR-97：课程入口 → 打开第一课 → 滑杆跳到 1111 → 答题即时判对错并显示讲解。
// 依赖构建产物 public/data/core/lessons.json（npm run data:build -- --only=lessons）。
test('lesson 1111: open from 课程, jump to 1111, answer a question', async ({ page }) => {
  await page.goto('./?t=1000');
  await expect(page.getByTestId('map-view')).toHaveAttribute('data-year', '1000');

  await page.getByTestId('lesson-menu-button').click();
  await page.getByTestId('lesson-open-liao-song-xia-1111').click();

  const panel = page.getByTestId('lesson-panel');
  await expect(panel).toBeVisible();
  await expect(page.getByTestId('map-view')).toHaveAttribute('data-year', '1111');
  await expect(page).toHaveURL(/[?&]t=1111(&|$)/);
  await expect(page.getByTestId('lesson-map-note')).toContainText('图上疆域取自谭图 1111 年图幅');
  await expect(panel.getByTestId('ai-badge')).toBeVisible();

  // 引文可点开看出处。
  await page.getByTestId('lesson-paragraph-1').getByTestId('lesson-cite-liao4-nanjing').click();
  await expect(page.getByTestId('lesson-citation-liao4-nanjing')).toContainText('升幽州為南京');
  await expect(page.getByTestId('lesson-citation-liao4-nanjing')).toContainText('2325083');

  // 第 1 题：选错即判错并给正确答案与讲解。
  await page.getByTestId('lesson-quiz-q1-option-0').click();
  const feedback = page.getByTestId('lesson-quiz-q1-feedback');
  await expect(feedback).toHaveAttribute('data-correct', 'false');
  await expect(feedback).toContainText('正确答案：辽');

  // 再答一次，选对。
  await page.getByTestId('lesson-quiz-q1-retry').click();
  await page.getByTestId('lesson-quiz-q1-option-1').click();
  await expect(feedback).toHaveAttribute('data-correct', 'true');
  await expect(feedback).toContainText('答对了');
});

// TR-98：菜单按年份列出三课；第二课跳 1142、填空答「淮」；第三课跳 1234、选「蒙古（大元）」。
test('lessons 1142 / 1234: menu sorted by year, each opens at its own year', async ({ page }) => {
  await page.goto('./?t=1000');
  await expect(page.getByTestId('map-view')).toHaveAttribute('data-year', '1000');

  await page.getByTestId('lesson-menu-button').click();
  const items = page.getByTestId('lesson-menu-list').locator('button');
  // TR-103：六课按年份排序，960 在最前；已有课程仍可打开。
  await expect(items).toHaveCount(6);
  await expect(items.nth(0)).toContainText('960 陈桥兵变与北宋建立');
  await expect(items.nth(1)).toContainText('1004 澶渊之盟');
  await expect(items.nth(2)).toContainText('1111 辽宋夏并立');
  await expect(items.nth(3)).toContainText('1142 绍兴和议：宋金划淮');
  await expect(items.nth(4)).toContainText('1234 蔡州：金亡');
  await expect(items.nth(5)).toContainText('1279 崖山：宋亡');

  await page.getByTestId('lesson-open-song-jin-1142').click();
  await expect(page.getByTestId('lesson-panel')).toBeVisible();
  await expect(page.getByTestId('map-view')).toHaveAttribute('data-year', '1142');
  await expect(page).toHaveURL(/[?&]t=1142(&|$)/);
  await expect(page.getByTestId('lesson-map-note')).toContainText('不是 1142 年的实测图幅');
  await page.getByTestId('lesson-quiz-q2-input').fill('淮');
  await page.getByTestId('lesson-quiz-q2-submit').click();
  await expect(page.getByTestId('lesson-quiz-q2-feedback')).toHaveAttribute('data-correct', 'true');

  await page.getByTestId('lesson-menu-button').click();
  await page.getByTestId('lesson-open-caizhou-jin-1234').click();
  await expect(page.getByTestId('map-view')).toHaveAttribute('data-year', '1234');
  await expect(page.getByTestId('lesson-map-note')).toContainText('金已亡，本年不画金');
  await page.getByTestId('lesson-quiz-q1-option-1').click();
  await expect(page.getByTestId('lesson-quiz-q1-feedback')).toHaveAttribute('data-correct', 'true');
});

// TR-99：第四课跳 1279、地图说明不画南宋面，选「元」、填空答「陆秀夫」。
test('lesson 1279: opens at 1279 and grades the 崖山 questions', async ({ page }) => {
  await page.goto('./?t=1000');
  await expect(page.getByTestId('map-view')).toHaveAttribute('data-year', '1000');

  await page.getByTestId('lesson-menu-button').click();
  await page.getByTestId('lesson-open-yashan-song-1279').click();
  await expect(page.getByTestId('lesson-panel')).toBeVisible();
  await expect(page.getByTestId('map-view')).toHaveAttribute('data-year', '1279');
  await expect(page).toHaveURL(/[?&]t=1279(&|$)/);
  await expect(page.getByTestId('lesson-map-note')).toContainText('不是 1279 年的实测图幅');
  await page.getByTestId('lesson-quiz-q1-option-1').click();
  await expect(page.getByTestId('lesson-quiz-q1-feedback')).toHaveAttribute('data-correct', 'true');
  await page.getByTestId('lesson-quiz-q2-input').fill('陆秀夫');
  await page.getByTestId('lesson-quiz-q2-submit').click();
  await expect(page.getByTestId('lesson-quiz-q2-feedback')).toHaveAttribute('data-correct', 'true');
});

// TR-102：第五课跳 1004、地图说明不标澶州点，选「宋」、填空答「曹利用」、拖到 1005。
test('lesson 1004: opens at 1004 and grades the 澶渊 questions', async ({ page }) => {
  await page.goto('./?t=1100');
  await expect(page.getByTestId('map-view')).toHaveAttribute('data-year', '1100');

  await page.getByTestId('lesson-menu-button').click();
  await page.getByTestId('lesson-open-chanyuan-1004').click();
  await expect(page.getByTestId('lesson-panel')).toBeVisible();
  await expect(page.getByTestId('map-view')).toHaveAttribute('data-year', '1004');
  await expect(page).toHaveURL(/[?&]t=1004(&|$)/);
  await expect(page.getByTestId('lesson-map-note')).toContainText('不是 1004 年的实测图幅');
  await expect(page.getByTestId('lesson-map-note')).toContainText('图上没有标点');
  await page.getByTestId('lesson-quiz-q1-option-1').click();
  await expect(page.getByTestId('lesson-quiz-q1-feedback')).toHaveAttribute('data-correct', 'true');
  await page.getByTestId('lesson-quiz-q2-input').fill('曹利用');
  await page.getByTestId('lesson-quiz-q2-submit').click();
  await expect(page.getByTestId('lesson-quiz-q2-feedback')).toHaveAttribute('data-correct', 'true');
});

// TR-103：第六课开启在 960，区分后周与宋；存储独立性和 979 答案另有单测。
test('lesson 960: opens at its year, rejects 后周 and grades 赵匡胤', async ({ page }) => {
  await page.goto('./?t=1000');
  await page.getByTestId('lesson-menu-button').click();
  await page.getByTestId('lesson-open-chenqiao-960').click();
  await expect(page.getByTestId('map-view')).toHaveAttribute('data-year', '960');
  await expect(page).toHaveURL(/[?&]t=960(&|$)/);
  await expect(page.getByTestId('lesson-panel')).toContainText('建国不等于统一');
  await expect(page.getByTestId('lesson-map-note')).toContainText('图上没有新增标点');
  await page.getByTestId('lesson-quiz-q1-option-0').click();
  await expect(page.getByTestId('lesson-quiz-q1-feedback')).toHaveAttribute(
    'data-correct',
    'false',
  );
  await page.getByTestId('lesson-quiz-q1-retry').click();
  await page.getByTestId('lesson-quiz-q1-option-1').click();
  await expect(page.getByTestId('lesson-quiz-q1-feedback')).toHaveAttribute('data-correct', 'true');
  await page.getByTestId('lesson-quiz-q2-input').fill('赵匡胤');
  await page.getByTestId('lesson-quiz-q2-submit').click();
  await expect(page.getByTestId('lesson-quiz-q2-feedback')).toHaveAttribute('data-correct', 'true');
});
