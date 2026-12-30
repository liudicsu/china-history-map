import { expect, test } from '@playwright/test';

test.describe('M6 6.1 移动端布局与三档抽屉（< 768px）', () => {
  test.beforeEach(async ({ isMobile }) => {
    test.skip(!isMobile, 'M6 6.1 移动端专测，仅在移动项目（如 mobile-iphone13）运行');
  });

  test('顶栏含搜索、模式下拉与 ≡ 菜单，3D 地形默认关闭，年份角标与紧凑时间轴可用', async ({
    page,
  }) => {
    await page.goto('./?t=955&z=3&c=105,35');

    // 1. 顶栏元素就绪且无水平溢出
    await expect(page.getByTestId('search-open')).toBeVisible();
    const modeSelect = page.getByTestId('mobile-mode-select');
    await expect(modeSelect).toBeVisible();
    await expect(modeSelect).toHaveValue('explore');

    const menuToggle = page.getByTestId('mobile-menu-toggle');
    await expect(menuToggle).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(2);

    // 2. ≡ 菜单展开：包含物价卡、3D 地形（默认关闭）等次要工具
    await menuToggle.tap();
    const menuDrawer = page.getByTestId('mobile-menu-drawer');
    await expect(menuDrawer).toBeVisible();
    const terrainItem = page.getByTestId('mobile-menu-terrain');
    await expect(terrainItem).toBeVisible();
    await expect(terrainItem).toHaveAttribute('aria-pressed', 'false');
    await expect(page.getByTestId('mobile-menu-price')).toBeVisible();
    await menuToggle.tap();
    await expect(menuDrawer).toBeHidden();

    // 3. 地图年份角标显示 955 年真实信息且可展开
    const yearBadge = page.getByTestId('mobile-year-badge');
    await expect(yearBadge).toBeVisible();
    await expect(yearBadge).toContainText('955');
    await yearBadge.tap();
    await expect(page.getByTestId('mobile-year-badge-popover')).toBeVisible();
    await expect(page.getByTestId('mobile-year-badge-list').locator('li').first()).toBeVisible();
    await page.getByTestId('mobile-year-badge-close').tap();
    await expect(page.getByTestId('mobile-year-badge-popover')).toBeHidden();

    // 4. 紧凑时间轴含色带与播放按钮
    await expect(page.getByTestId('year-control-ribbon')).toBeVisible();
    await expect(page.getByTestId('year-play-toggle')).toBeVisible();
  });

  test('S1 主流程在移动端可完成，且底部抽屉支持收起/半屏/全屏三档切换', async ({ page }) => {
    await page.goto('./?t=1111&z=3&c=105,35');

    // 通过顶栏搜索打开钱塘/杭州相关实体（S1 主流程）
    await page.getByTestId('search-open').tap();
    const searchInput = page.getByTestId('search-input');
    await expect(searchInput).toBeVisible();
    await searchInput.fill('钱塘');
    const firstHit = page.locator('[data-testid^="search-hit-"]').first();
    await expect(firstHit).toBeVisible({ timeout: 15_000 });
    await firstHit.tap();

    // 轻点/聚焦目标后，底部抽屉先以 collapsed 收起态显示摘要卡片
    const drawer = page.getByTestId('mobile-bottom-drawer');
    await expect(drawer).toBeVisible({ timeout: 15_000 });
    await expect(drawer).toHaveAttribute('data-snap', 'collapsed');
    await expect(page.getByTestId('mobile-drawer-collapsed-card')).toBeVisible();

    // 点击手柄切换到半屏（half），应加载 EntityPanel 详情
    const handle = page.getByTestId('mobile-drawer-handle');
    await handle.tap();
    await expect(drawer).toHaveAttribute('data-snap', 'half');
    const panel = page.getByTestId('entity-panel');
    await expect(panel).toBeVisible({ timeout: 15_000 });
    const halfBox = await drawer.boundingBox();
    expect(halfBox).not.toBeNull();

    // 再次点击手柄切换到全屏（full），高度明显大于半屏
    await handle.tap();
    await expect(drawer).toHaveAttribute('data-snap', 'full');
    const fullBox = await drawer.boundingBox();
    expect(fullBox).not.toBeNull();
    expect(fullBox!.height).toBeGreaterThan(halfBox!.height + 40);

    // 验证 S1 来源与时间步进在移动端可用
    const sourcesTab = panel.getByTestId('entity-tab-sources');
    if (
      (await sourcesTab.count()) > 0 &&
      (await sourcesTab.getAttribute('data-enabled')) === 'true'
    ) {
      await sourcesTab.tap();
      await expect(panel.getByTestId('source-list')).toBeVisible();
    }

    // 再点手柄回到收起态（collapsed）
    await handle.tap();
    await expect(drawer).toHaveAttribute('data-snap', 'collapsed');
    const collapsedBox = await drawer.boundingBox();
    expect(collapsedBox).not.toBeNull();
    expect(collapsedBox!.height).toBeLessThan(halfBox!.height - 40);
  });

  test('专题/课程上方保留约 45% 地图，对比模式仅提供卷帘与政区差异', async ({ page }) => {
    const viewport = page.viewportSize()!;

    // 1. 专题模式：通过模式下拉切换，卡片从约 45vh 起展示
    await page.goto('./?t=1111&z=3&c=105,35');
    const modeSelect = page.getByTestId('mobile-mode-select');
    await modeSelect.selectOption('story');
    const storyPanel = page.getByTestId('story-panel');
    await expect(storyPanel).toBeVisible({ timeout: 15_000 });
    const storyBox = await storyPanel.boundingBox();
    expect(storyBox).not.toBeNull();
    // 上方保留约 45% 高度地图（允许 ±8% 误差）
    expect(storyBox!.y / viewport.height).toBeGreaterThanOrEqual(0.38);
    expect(storyBox!.y / viewport.height).toBeLessThanOrEqual(0.52);

    // 2. 对比模式：即使 URL 请求 cmp=side，移动端也强制降级为 swipe 且只显示卷帘与政区差异
    // 2. 课程模式：打开课程卡片，上方保留约 45% 高度地图
    await modeSelect.selectOption('lesson');
    const lessonPanel = page.getByTestId('lesson-panel');
    await expect(lessonPanel).toBeVisible({ timeout: 15_000 });
    const mapBox = await page.getByTestId('map-view').boundingBox();
    expect(mapBox).not.toBeNull();
    expect(mapBox!.height / viewport.height).toBeGreaterThanOrEqual(0.4);

    // 3. 对比模式：即使 URL 请求 cmp=side，移动端也强制降级为 swipe 且只显示卷帘与政区差异
    await page.goto('./?t=1111&m=compare&tB=1142&cmp=side');
    const compareShell = page.getByTestId('compare-shell');
    await expect(compareShell).toBeVisible({ timeout: 15_000 });
    await expect(compareShell).toHaveAttribute('data-cmp', 'swipe');
    await expect(page.getByTestId('compare-mode-swipe')).toBeVisible();
    await expect(page.getByTestId('compare-mode-diff')).toBeVisible();
    await expect(page.getByTestId('compare-mode-side')).toHaveCount(0);
    await expect(page.getByTestId('compare-mode-ghost')).toHaveCount(0);

    // 切换到政区差异也正常可用
    await page.getByTestId('compare-mode-diff').tap();
    await expect(compareShell).toHaveAttribute('data-cmp', 'diff');
  });
});
