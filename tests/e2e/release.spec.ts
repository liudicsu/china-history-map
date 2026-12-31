import { expect, test } from '@playwright/test';

// Round-2 A6: release-build smoke test. Runs only in the `release-chromium` project, whose
// webServer serves a BUILD_KIND=release build from dist-release/ on port 4174.
const AI_NOTICE_TEXT =
  '本站文字内容由 AI 生成，已按所列出处核对，仍可能有误。这是个人学习用地图，不是官方审定地图（未送审、无审图号）。疆域等主要依据谭其骧《中国历史地图集》与 CHGIS 等整理；底图署名见地图角。不能据此宣称上游许可或授权已清。现代国界仅作参考底图，不代表历史管辖范围。今界为 2017 年近似，名称为 2024 年';

test('@m0 release build has no noindex or preview banner but keeps AI labels', async ({ page }) => {
  const consoleErrors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });

  await page.goto('./');

  await expect(page.getByTestId('ai-notice')).toContainText(AI_NOTICE_TEXT);
  await expect(page.getByTestId('ai-notice-attribution-link')).toHaveAttribute(
    'href',
    /data\/ATTRIBUTION\.md$/,
  );
  await expect(page.getByTestId('preview-banner')).toHaveCount(0);
  await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
  await expect(page.locator('meta[name="ai-generated"]')).toHaveAttribute('content', 'true');

  const info = await page.request.get('./build-info.json');
  expect(info.ok()).toBe(true);
  expect(((await info.json()) as { buildKind: string }).buildKind).toBe('release');

  expect(consoleErrors).toEqual([]);
});
