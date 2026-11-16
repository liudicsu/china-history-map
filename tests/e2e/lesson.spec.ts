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
