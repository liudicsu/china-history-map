import { expect, test } from '@playwright/test';

test.describe('M6 6.2 新手引导与各模式空状态「试试看」示例', () => {
  test('首次访问显示 4 步轻引导气泡（非模态框、不遮挡），可走完 4 步并记住不再弹出', async ({
    page,
    isMobile,
  }) => {
    await page.goto('./?t=1111&z=3&c=105,35');
    const viewport = page.viewportSize()!;

    const bubble = page.getByTestId('onboarding-bubble');
    await expect(bubble).toBeVisible({ timeout: 15_000 });
    await expect(bubble).toHaveAttribute('data-step', 'timeline');
    await expect(page.getByTestId('onboarding-progress')).toContainText('1 / 4');

    // 非模态框：四边在视口内且不遮挡搜索按钮与时间轴
    const bb = await bubble.boundingBox();
    expect(bb).not.toBeNull();
    expect(bb!.x).toBeGreaterThanOrEqual(0);
    expect(bb!.y).toBeGreaterThanOrEqual(40);
    expect(bb!.x + bb!.width).toBeLessThanOrEqual(viewport.width + 1);
    expect(bb!.y + bb!.height).toBeLessThanOrEqual(viewport.height + 1);
    await expect(page.getByTestId('search-open')).toBeVisible();
    await expect(page.getByTestId('year-play-toggle')).toBeVisible();

    // ① 拖时间轴：演示 955
    await page.getByTestId('onboarding-demo').click();
    await expect.poll(() => new URL(page.url()).searchParams.get('t')).toBe('955');

    // 下一步 → ② 点一个县看沿革（演示杭州）
    await page.getByTestId('onboarding-next').click();
    await expect(bubble).toHaveAttribute('data-step', 'county');
    await expect(page.getByTestId('onboarding-progress')).toContainText('2 / 4');
    await page.getByTestId('onboarding-demo').click();
    await expect(page.getByTestId('entity-panel')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId('entity-panel')).toContainText('钱塘');

    // 下一步 → ③ 切换模式（演示对比模式）
    await page.getByTestId('onboarding-next').click();
    await expect(bubble).toHaveAttribute('data-step', 'mode');
    await expect(page.getByTestId('onboarding-progress')).toContainText('3 / 4');
    await page.getByTestId('onboarding-demo').click();
    await expect(page.getByTestId('compare-shell')).toBeVisible({ timeout: 15_000 });

    // 下一步 → ④ 打开一个专题（演示汴河专题）
    await page.getByTestId('onboarding-next').click();
    await expect(bubble).toHaveAttribute('data-step', 'story');
    await expect(page.getByTestId('onboarding-progress')).toContainText('4 / 4');
    await page.getByTestId('onboarding-demo').click();
    await expect(page.getByTestId('story-panel')).toBeVisible({ timeout: 15_000 });

    // 点击完成 → 气泡消失且刷新后记住不再自动弹出
    await page.getByTestId('onboarding-next').click();
    await expect(bubble).toBeHidden();

    // 在窄屏也验证无水平溢出
    if (isMobile) {
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow).toBeLessThanOrEqual(2);
    }

    await page.goto('./?t=1111&z=3&c=105,35');
    await expect(page.getByTestId('search-open')).toBeVisible();
    await expect(page.getByTestId('onboarding-bubble')).toHaveCount(0);
  });

  test('跳过轻引导后刷新不再自动弹出', async ({ page }) => {
    await page.goto('./?t=1111&z=3&c=105,35');
    const bubble = page.getByTestId('onboarding-bubble');
    await expect(bubble).toBeVisible({ timeout: 15_000 });
    await page.getByTestId('onboarding-skip').click();
    await expect(bubble).toBeHidden();

    await page.reload();
    await expect(page.getByTestId('search-open')).toBeVisible();
    await expect(page.getByTestId('onboarding-bubble')).toHaveCount(0);
  });

  test('负向：localStorage 不可用/抛 SecurityError 时页面无报错且引导可正常跳过', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        configurable: true,
        get() {
          throw new DOMException('Blocked by privacy mode', 'SecurityError');
        },
      });
    });

    await page.goto('./?t=1111&z=3&c=105,35');
    const bubble = page.getByTestId('onboarding-bubble');
    await expect(bubble).toBeVisible({ timeout: 15_000 });
    await page.getByTestId('onboarding-skip').click();
    await expect(bubble).toBeHidden();
    expect(errors).toEqual([]);
  });

  test('各模式空状态均展示 3 个「试试看」示例链接且可真正打开对应内容', async ({ page }) => {
    // 预先跳过引导，专注验证各模式空状态示例链接
    await page.addInitScript(() => {
      try {
        window.localStorage.setItem('chm.onboarding.v1.status', 'skipped');
      } catch {
        // ignore
      }
    });

    // 1. 探索模式空状态：3 个示例，点击杭州钱塘县真正打开 EntityPanel
    await page.goto('./?t=1111&z=3&c=105,35');
    const exploreBox = page.getByTestId('empty-examples-explore');
    await expect(exploreBox).toBeVisible({ timeout: 15_000 });
    await expect(exploreBox.locator('a')).toHaveCount(3);
    await page.getByTestId('try-example-explore-s1-hangzhou').click();
    await expect(page.getByTestId('entity-panel')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId('entity-panel')).toContainText('钱塘');

    // 2. 专题模式空状态：3 个示例，点击黄河夺淮真正打开 StoryPanel
    await page.goto('./?m=story');
    const storyBox = page.getByTestId('empty-examples-story');
    await expect(storyBox).toBeVisible({ timeout: 15_000 });
    await expect(storyBox.locator('a')).toHaveCount(3);
    await page.getByTestId('try-example-story-s3-huanghe').click();
    await expect(page.getByTestId('story-panel')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId('story-panel')).toContainText('黄河');

    // 3. 对比模式：3 个示例，点击 955 vs 1111 开封政区差异真正切换为 diff & 955/1111
    await page.goto('./?m=compare&t=1111&tB=1142&cmp=swipe');
    const compareBox = page.getByTestId('empty-examples-compare');
    await expect(compareBox).toBeVisible({ timeout: 15_000 });
    await expect(compareBox.locator('a')).toHaveCount(3);
    await page.getByTestId('try-example-compare-s4-kaifeng').click();
    await expect(page.getByTestId('compare-shell')).toHaveAttribute('data-cmp', 'diff');
    await expect(page.getByTestId('compare-year-a')).toHaveValue('955');
    await expect(page.getByTestId('compare-year-b')).toHaveValue('1111');

    // 4. 路线模式空状态：3 个示例，点击开封→杭州真正算出里程且显示暂无可靠程限数据
    await page.goto('./?m=route');
    await page.waitForFunction(
      () => Boolean((window as Window & { __chmRouteGraph?: unknown }).__chmRouteGraph),
      undefined,
      { timeout: 60_000 },
    );
    const routeBox = page.getByTestId('empty-examples-route');
    await expect(routeBox).toBeVisible({ timeout: 15_000 });
    await expect(routeBox.locator('a')).toHaveCount(3);
    await page.getByTestId('try-example-route-s7-kaifeng-hangzhou').click();
    await expect(page.getByTestId('route-length')).toContainText('km');
    await expect(page.getByTestId('route-days')).toContainText('暂无可靠程限数据');
  });
});
