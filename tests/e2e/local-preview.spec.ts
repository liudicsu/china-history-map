import { expect, test } from '@playwright/test';

test('TR108 cached local preview serves final HEAD release and fifteen nonempty lessons', async ({
  page,
}) => {
  test.skip(
    !process.env.TR108_EXPECT_HEAD,
    'Dedicated local:preview integration; requires its explicitly bound HEAD/server',
  );
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('./');
  const info = await page.request.get('build-info.json');
  expect(info.ok()).toBe(true);
  expect(await info.json()).toMatchObject({
    commit: process.env.TR108_EXPECT_HEAD,
    buildKind: 'release',
  });
  await expect(page.getByTestId('preview-banner')).toHaveCount(0);
  await expect(page.getByTestId('ai-notice')).toContainText('仍可能有误');
  await page.getByTestId('lesson-menu-button').click();
  const lessons = page.getByTestId('lesson-menu-list').locator('button');
  // TR-169：15 课；907 居首。打开陈桥用稳定 testid，不再假定 first() 是陈桥。
  await expect(lessons).toHaveCount(15);
  for (const [i, year] of [
    907, 960, 1004, 1111, 1125, 1127, 1142, 1161, 1165, 1208, 1215, 1227, 1234, 1276, 1279,
  ].entries())
    await expect(lessons.nth(i)).toContainText(String(year));
  await page.getByTestId('lesson-open-chenqiao-960').click();
  await expect(page.getByTestId('lesson-panel').locator('h2')).toContainText('陈桥兵变');
  await expect(page.locator('.lesson-quiz-list > li')).toHaveCount(3);
  await expect(page.getByTestId('map-view')).toHaveAttribute('data-year', '960');
  expect(errors).toEqual([]);
});
