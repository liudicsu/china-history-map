import { expect, test } from '@playwright/test';

test.describe('M6 6.3 快捷键与 ? 帮助浮层', () => {
  test.beforeEach(async ({ page }) => {
    // 预设已完成新手引导，聚焦测试快捷键主流程（Esc 逐级关闭测试里单独验证）
    await page.addInitScript(() => {
      window.localStorage.setItem('chm.onboarding.v1.status', 'completed');
    });
  });

  test('? 键与顶栏 ? 按钮打开/关闭快捷键帮助浮层，分组完整且不溢出视口', async ({ page }) => {
    await page.goto('./?t=1111&z=3&c=105,35');
    await expect(page.getByTestId('shortcut-help-open')).toBeVisible({ timeout: 15_000 });

    // 按 ? 打开
    await page.keyboard.press('?');
    const overlay = page.getByTestId('shortcut-help-overlay');
    await expect(overlay).toBeVisible();
    await expect(page.getByTestId('shortcut-help-group-modes')).toBeVisible();
    await expect(page.getByTestId('shortcut-help-group-timeline')).toBeVisible();
    await expect(page.getByTestId('shortcut-help-group-tools')).toBeVisible();
    await expect(page.getByTestId('shortcut-help-group-help')).toBeVisible();

    const vp = page.viewportSize()!;
    const box = await overlay.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.y).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(vp.width + 1);
    expect(box!.y + box!.height).toBeLessThanOrEqual(vp.height + 1);

    // 再次按 ? 关闭
    await page.keyboard.press('?');
    await expect(overlay).toBeHidden();

    // 点击顶栏 ? 按钮打开，再按 Esc 关闭
    await page.getByTestId('shortcut-help-open').click();
    await expect(overlay).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(overlay).toBeHidden();
  });

  test('1–5 切模式、年份步进（Alt/Shift/关键帧）、Space 播放暂停、Ctrl+K 与 T 聚焦', async ({
    page,
  }) => {
    await page.goto('./?t=1111&z=3&c=105,35');
    await expect(page.getByTestId('year-input')).toBeVisible({ timeout: 15_000 });

    // Alt+→ / Alt+←：±1 年
    await page.keyboard.press('Alt+ArrowRight');
    await expect.poll(() => new URL(page.url()).searchParams.get('t')).toBe('1112');
    await page.keyboard.press('Alt+ArrowLeft');
    await expect.poll(() => new URL(page.url()).searchParams.get('t')).toBe('1111');

    // Shift+→ / Shift+←：±10 年
    await page.keyboard.press('Shift+ArrowRight');
    await expect.poll(() => new URL(page.url()).searchParams.get('t')).toBe('1121');
    await page.keyboard.press('Shift+ArrowLeft');
    await expect.poll(() => new URL(page.url()).searchParams.get('t')).toBe('1111');

    // ← / →：政区变动年关键帧（等待 territoryIndex 加载完成）
    await page.keyboard.press('ArrowRight');
    await expect
      .poll(() => Number(new URL(page.url()).searchParams.get('t')))
      .toBeGreaterThan(1111);
    await page.keyboard.press('ArrowLeft');
    await expect
      .poll(() => Number(new URL(page.url()).searchParams.get('t')))
      .toBeLessThanOrEqual(1111);

    // Space：播放 / 暂停时间轴
    const playBtn = page.getByTestId('year-play-toggle');
    await expect(playBtn).toHaveAttribute('aria-pressed', 'false');
    await page.keyboard.press('Space');
    await expect(playBtn).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Space');
    await expect(playBtn).toHaveAttribute('aria-pressed', 'false');

    // 2 → 专题，3 → 对比，4 → 路线，5 → 课程，1 → 探索
    await page.keyboard.press('2');
    await expect(page.getByTestId('desktop-mode-story')).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('3');
    await expect(page.getByTestId('compare-shell')).toBeVisible({ timeout: 10_000 });
    await page.keyboard.press('4');
    await expect(page.getByTestId('desktop-mode-route')).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('5');
    await expect(page.getByTestId('lesson-panel')).toBeVisible({ timeout: 10_000 });
    await page.keyboard.press('1');
    await expect(page.getByTestId('desktop-mode-explore')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('lesson-panel')).toBeHidden();

    // T 聚焦年份输入
    await page.keyboard.press('t');
    await expect(page.getByTestId('year-input')).toBeFocused();

    // 负向：焦点在输入框内按单键（1 / ? / Space / G / P）不误触发
    await page.keyboard.press('?');
    await expect(page.getByTestId('shortcut-help-overlay')).toBeHidden();
    await page.keyboard.press('2');
    await expect(page.getByTestId('desktop-mode-explore')).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Space');
    await expect(playBtn).toHaveAttribute('aria-pressed', 'false');

    // 输入框内按 Ctrl+K 仍正常打开搜索框并聚焦
    await page.keyboard.press('Control+k');
    await expect(page.getByTestId('search-palette')).toBeVisible();
    await expect(page.getByTestId('search-input')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('search-palette')).toBeHidden();
    // TR-207 (P1-1): 关闭搜索框后焦点归还打开前的年份输入框，再按 Esc 失焦后 / 可打开搜索框
    await expect(page.getByTestId('year-input')).toBeFocused();
    await page.keyboard.press('Escape');

    // / 同样打开搜索框
    await page.keyboard.press('/');
    await expect(page.getByTestId('search-palette')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('search-palette')).toBeHidden();
  });

  test('Esc 严格逐级关闭：帮助浮层 → 物价卡 → 实体面板，不一次全清空', async ({ page }) => {
    await page.goto('./?t=1080&sel=unit:hvd_40079&z=6&c=120.16,30.27');
    await expect(page.getByTestId('entity-panel')).toBeVisible({ timeout: 15_000 });

    // 叠加打开物价卡与帮助浮层
    await page.getByTestId('price-card-open').click();
    await expect(page.getByTestId('price-card-panel')).toBeVisible();
    await page.getByTestId('shortcut-help-open').click();
    await expect(page.getByTestId('shortcut-help-overlay')).toBeVisible();

    // 第 1 次 Esc：只关帮助浮层
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('shortcut-help-overlay')).toBeHidden();
    await expect(page.getByTestId('price-card-panel')).toBeVisible();
    await expect(page.getByTestId('entity-panel')).toBeVisible();

    // 第 2 次 Esc：只关物价卡
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('price-card-panel')).toBeHidden();
    await expect(page.getByTestId('entity-panel')).toBeVisible();

    // 第 3 次 Esc：关实体面板
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('entity-panel')).toBeHidden();
  });
});
