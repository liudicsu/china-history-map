import { expect, test } from '@playwright/test';

const AI_NOTICE_TEXT =
  '本站文字内容由 AI 生成，已按所列出处核对，仍可能有误。这是个人学习用地图，不是官方审定地图（未送审、无审图号）。疆域等主要依据谭其骧《中国历史地图集》与 CHGIS 等整理；底图署名见地图角。不能据此宣称上游许可或授权已清。现代国界仅作参考底图，不代表历史管辖范围。今界为 2017 年近似，名称为 2024 年';

// The default server builds with the ambient BUILD_KIND (pages.yml runs e2e with BUILD_KIND=release
// for v* tags), so the banner/noindex expectation follows it. release.spec.ts always covers release.
const IS_RELEASE = process.env.BUILD_KIND === 'release';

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
  await expect(notice).toContainText(AI_NOTICE_TEXT);
  await expect(page.getByTestId('ai-notice-attribution-link')).toHaveAttribute(
    'href',
    /data\/ATTRIBUTION\.md$/,
  );

  if (IS_RELEASE) {
    await expect(page.getByTestId('preview-banner')).toHaveCount(0);
    await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
  } else {
    await expect(page.getByTestId('preview-banner')).toBeVisible();
    await expect(page.getByTestId('preview-banner')).toContainText('开发预览');
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
  }

  await expect(page.locator('meta[name="ai-generated"]')).toHaveAttribute('content', 'true');

  expect(consoleErrors).toEqual([]);
});
