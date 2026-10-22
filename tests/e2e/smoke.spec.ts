import { expect, test } from '@playwright/test';

const AI_NOTICE_TEXT =
  '本站文字内容由 AI 生成，已按所列出处核对，仍可能有误。';

test('@m0 app shell shows AI notice and preview banner', async ({ page }) => {
  const consoleErrors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') {
      consoleErrors.push(message.text());
    }
  });

  await page.goto('./');

  const notice = page.getByTestId('ai-notice');
  await expect(notice).toBeVisible();
  await expect(notice).toHaveText(AI_NOTICE_TEXT);

  await expect(page.getByTestId('preview-banner')).toBeVisible();
  await expect(page.getByTestId('preview-banner')).toContainText('开发预览');

  await expect(page.locator('meta[name="ai-generated"]')).toHaveAttribute(
    'content',
    'true',
  );

  expect(consoleErrors).toEqual([]);
});
