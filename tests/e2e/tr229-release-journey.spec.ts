/**
 * TR-229：TR-222 至 TR-227 发布版全链路 E2E 回归补强。
 * 在 release 产物（CHM_PREVIEW_OUTDIR）下，于 desktop-chromium（1280px）与
 * narrow-mobile-chromium（360px）真实覆盖跨模式关键流程：
 * 拼音搜索边界与历史多音字 → 实体面板 → 对比模式前进/后退/关闭 →
 * 路线规划与分享链接恢复 → 课程与专题故事 → 离线刷新与 360px 核心顶栏。
 */
import { expect, test, type Locator, type Page, type TestInfo } from '@playwright/test';

const INTERNAL_ID_RE = /\b(?:unit|node|chg|event|story|lesson|regime):[A-Za-z0-9_:-]+/;
const ENGLISH_LEVEL_RE =
  /(?:^|[\s·（(])(?:county|r1|r2|regime-direct|sub|seat|prefecture)(?:$|[\s·）)])/;
const ENGLISH_CONFIDENCE_RE = /置信[:：]\s*(?:high|medium|low|none)\b/i;

function isNarrow(info: TestInfo): boolean {
  return (info.project.use.viewport?.width ?? 1280) < 768;
}

async function activate(locator: Locator, narrow: boolean) {
  await locator.scrollIntoViewIfNeeded();
  await expect(locator).toBeVisible();
  if (narrow) await locator.tap();
  else await locator.click();
}

async function skipOnboarding(page: Page) {
  await page.addInitScript(() => {
    try {
      window.localStorage.setItem('chm.onboarding.v1.status', 'completed');
    } catch {
      // ignore
    }
  });
}

async function openApp(page: Page, query = './?t=1100') {
  await skipOnboarding(page);
  await page.goto(query);
  await expect(page.getByTestId('map-view')).toBeVisible({ timeout: 30_000 });
}

async function openSearch(page: Page, narrow: boolean) {
  const input = page.getByTestId('search-input');
  if (!(await input.isVisible().catch(() => false))) {
    await activate(page.getByTestId('search-open'), narrow);
  }
  await expect(input).toBeVisible({ timeout: 15_000 });
  return input;
}

type Hit = { id: string; name: string; meta: string; text: string };

async function searchHits(page: Page, narrow: boolean, query: string): Promise<Hit[]> {
  const input = await openSearch(page, narrow);
  await input.fill('');
  await input.fill(query);
  const hits = page.locator('[data-testid^="search-hit-"]');
  await expect
    .poll(async () => hits.count(), { timeout: 20_000, message: '搜索「' + query + '」应有结果' })
    .toBeGreaterThan(0);
  // 等待懒加载拼音索引稳定：结果数量连续两次一致
  let prev = -1;
  await expect
    .poll(
      async () => {
        const n = await hits.count();
        const stable = n === prev && n > 0;
        prev = n;
        return stable;
      },
      { timeout: 15_000, intervals: [400, 400, 600, 800] },
    )
    .toBe(true);
  return hits.evaluateAll((els) =>
    els.map((el) => ({
      id: el.getAttribute('data-testid') ?? '',
      name: el.querySelector('.search-hit-name')?.textContent?.trim() ?? '',
      meta: el.querySelector('.search-hit-meta')?.textContent?.trim() ?? '',
      text: (el.textContent ?? '').trim(),
    })),
  );
}

async function closeSearch(page: Page) {
  const close = page.getByTestId('search-close');
  if (await close.isVisible().catch(() => false)) await close.click();
  else await page.keyboard.press('Escape');
  await expect(page.getByTestId('search-palette')).toBeHidden({ timeout: 10_000 });
}

async function switchMode(
  page: Page,
  narrow: boolean,
  mode: 'explore' | 'story' | 'compare' | 'route',
) {
  if (narrow) {
    await page.getByTestId('mobile-mode-select').selectOption(mode);
  } else {
    await page.getByTestId('desktop-mode-' + mode).click();
  }
}

/**
 * 地图初始化或 popstate 触发 moveend 时，会把默认相机 c=105,35&z=3.5 写回地址栏。
 * 这里只分离这两个相机参数，其余地址信息（含重复查询参数）保持原样参与完整比较。
 */
function withoutCamera(href: string) {
  const url = new URL(href);
  const params = [...url.searchParams.entries()].filter(([key]) => key !== 'c' && key !== 'z');
  return { origin: url.origin, pathname: url.pathname, hash: url.hash, params };
}

const DEFAULT_COMPARE_PARAMS = { t: '955', m: 'compare', tB: '1111', cmp: 'swipe', pos: '0.5' };

function coreCompareParams(page: Page) {
  const params = new URL(page.url()).searchParams;
  return Object.fromEntries(
    Object.keys(DEFAULT_COMPARE_PARAMS).map((key) => [key, params.getAll(key)]),
  );
}

async function expectDefaultCompare(page: Page) {
  const expected = Object.fromEntries(
    Object.entries(DEFAULT_COMPARE_PARAMS).map(([key, value]) => [key, [value]]),
  );
  await expect.poll(() => coreCompareParams(page)).toEqual(expected);
  const params = new URL(page.url()).searchParams;
  const camera = [...params.entries()].filter(([key]) => key === 'c' || key === 'z');
  // 相机尚未写回时两项都不存在；写回后必须是该用例的默认视口，且不得重复。
  expect([
    [],
    [
      ['c', '105,35'],
      ['z', '3.5'],
    ],
  ]).toContainEqual(camera);
}

function modeParam(page: Page): string | null {
  return new URL(page.url()).searchParams.get('m');
}

async function expectNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => {
    const doc = document.documentElement;
    return {
      scrollWidth: Math.max(doc.scrollWidth, document.body.scrollWidth),
      clientWidth: doc.clientWidth,
    };
  });
  expect(overflow.scrollWidth, JSON.stringify(overflow)).toBeLessThanOrEqual(
    overflow.clientWidth + 1,
  );
}

test.describe('TR-229 release journey regression', () => {
  test('1. 拼音搜索边界与历史多音字：hangzhou / lveyang / kuaiji，结果不露英文层级', async ({
    page,
  }, info) => {
    const narrow = isNarrow(info);
    await openApp(page);

    const hang = await searchHits(page, narrow, 'hangzhou');
    expect(hang.length).toBeGreaterThan(0);
    expect(
      hang.some((h) => h.text.includes('杭州')),
      'hangzhou 结果应含杭州：' + JSON.stringify(hang),
    ).toBe(true);
    const wrong = hang.filter((h) => /常州|漳州|晋陵|龙溪/.test(h.text));
    expect(wrong, 'hangzhou 不应误命中常州/漳州：' + JSON.stringify(wrong)).toEqual([]);

    for (const q of ['Hang Zhou', 'hang-zhou']) {
      const norm = await searchHits(page, narrow, q);
      expect(
        norm.some((h) => /杭州|临安/.test(h.text)),
        q,
      ).toBe(true);
      expect(
        norm.filter((h) => /常州|漳州/.test(h.text)),
        q,
      ).toEqual([]);
    }

    const lve = await searchHits(page, narrow, 'lveyang');
    expect(
      lve.some((h) => h.text.includes('略阳')),
      'lveyang 应命中略阳：' + JSON.stringify(lve),
    ).toBe(true);

    const kuai = await searchHits(page, narrow, 'kuaiji');
    expect(
      kuai.some((h) => h.text.includes('会稽')),
      'kuaiji 应命中会稽：' + JSON.stringify(kuai),
    ).toBe(true);

    for (const h of [...hang, ...lve, ...kuai]) {
      expect(h.text, '搜索结果露出内部 ID：' + h.text).not.toMatch(INTERNAL_ID_RE);
      expect(h.meta, '搜索结果露出英文层级：' + h.meta).not.toMatch(ENGLISH_LEVEL_RE);
      expect(h.meta, '搜索结果层级应为中文：' + h.meta).toMatch(/[\u4e00-\u9fff]/);
    }
  });

  test('2. 打开实体面板：中文层级与起止年份，不露 unit:hvd_* 或英文层级', async ({
    page,
  }, info) => {
    const narrow = isNarrow(info);
    await openApp(page);
    const hang = await searchHits(page, narrow, 'hangzhou');
    const idx = hang.findIndex((h) => /^杭州$/.test(h.name));
    expect(idx, JSON.stringify(hang)).toBeGreaterThanOrEqual(0);
    const target = page.locator('[data-testid^="search-hit-"]').nth(idx >= 0 ? idx : 0);
    await activate(target, narrow);

    if (narrow) {
      const drawer = page.getByTestId('mobile-bottom-drawer');
      await expect(drawer).toBeVisible({ timeout: 15_000 });
      if ((await drawer.getAttribute('data-snap')) === 'collapsed') {
        await page.getByTestId('mobile-drawer-handle').tap();
      }
    }
    const panel = page.getByTestId('entity-panel');
    await expect(panel).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId('entity-panel-title')).toContainText(/杭州|临安/);
    const sub = panel.locator('.entity-panel-sub');
    await expect(sub).toBeVisible();
    const subText = (await sub.innerText()).trim();
    expect(subText).toMatch(/[\u4e00-\u9fff]/);
    expect(subText, '实体面板副标题应含起止年份：' + subText).toMatch(/\d+–\d+/);
    expect(subText).not.toMatch(ENGLISH_LEVEL_RE);

    const panelText = await panel.innerText();
    expect(panelText, '实体面板露出内部 ID').not.toMatch(INTERNAL_ID_RE);
    for (const line of panelText.split('\n')) {
      expect(line.trim(), '实体面板露出英文层级：' + line).not.toMatch(ENGLISH_LEVEL_RE);
    }
    if (narrow) await expectNoHorizontalOverflow(page);
  });

  test('3. 对比模式：URL 与激活态、浏览器前进/后退（popstate）、关闭后回到探索态', async ({
    page,
  }, info) => {
    const narrow = isNarrow(info);
    await openApp(page, './?t=955');
    await switchMode(page, narrow, 'compare');
    const shell = page.getByTestId('compare-shell');
    await expect(shell).toBeVisible({ timeout: 20_000 });
    await expect.poll(() => modeParam(page)).toBe('compare');
    if (!narrow) {
      await expect(page.getByTestId('desktop-mode-compare')).toHaveAttribute(
        'aria-pressed',
        'true',
      );
    } else {
      await expect(page.getByTestId('mobile-mode-select')).toHaveValue('compare');
    }
    const compareUrl = page.url();
    await expectDefaultCompare(page);

    // 通过一次新的导航压入历史，再用浏览器后退/前进触发 popstate
    await page.goto('./?m=route&t=1100');
    await expect(page.getByTestId('route-panel')).toBeVisible({ timeout: 20_000 });
    await page.goBack();
    await expect.poll(() => withoutCamera(page.url())).toEqual(withoutCamera(compareUrl));
    await expectDefaultCompare(page);
    await expect(shell).toBeVisible({ timeout: 20_000 });
    await expect.poll(() => modeParam(page)).toBe('compare');
    await expect(page.getByTestId('route-panel')).toHaveCount(0);

    await page.goForward();
    await expect.poll(() => modeParam(page)).toBe('route');
    await expect(page.getByTestId('route-panel')).toBeVisible({ timeout: 20_000 });
    await expect(shell).toHaveCount(0);

    await page.goBack();
    await expect(shell).toBeVisible({ timeout: 20_000 });
    await expect.poll(() => modeParam(page)).toBe('compare');
    await expect.poll(() => withoutCamera(page.url())).toEqual(withoutCamera(compareUrl));
    await expectDefaultCompare(page);

    // 同一文档内的历史前进/后退：确保应用内 popstate 处理生效，而不只是重新加载页面
    const base = new URL(page.url());
    await page.evaluate(() => {
      (window as Window & { __tr229Marker?: boolean }).__tr229Marker = true;
    });
    const exploreUrl = new URL(base.href);
    exploreUrl.searchParams.delete('m');
    exploreUrl.searchParams.delete('tB');
    exploreUrl.searchParams.delete('cmp');
    exploreUrl.searchParams.delete('pos');
    await page.evaluate(() => {
      const prev = window.location.href;
      // 压入一条对比历史，随后改写当前项为探索态之前先保留对比项
      window.history.pushState(null, '', prev);
    });
    await page.evaluate((u) => {
      window.history.replaceState(null, '', u);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }, exploreUrl.pathname + exploreUrl.search);
    await expect(shell).toHaveCount(0, { timeout: 10_000 });
    await expect.poll(() => modeParam(page)).toBeNull();
    for (const key of ['tB', 'cmp', 'pos']) {
      expect(new URL(page.url()).searchParams.has(key)).toBe(false);
    }
    await page.evaluate((u) => {
      window.history.pushState(null, '', u);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }, base.pathname + base.search);
    await expect(shell).toBeVisible({ timeout: 20_000 });
    await expectDefaultCompare(page);
    await page.goBack();
    await expect(shell).toHaveCount(0, { timeout: 10_000 });
    await expect.poll(() => modeParam(page)).not.toBe('compare');
    await page.goForward();
    await expect(shell).toBeVisible({ timeout: 20_000 });
    await expect.poll(() => modeParam(page)).toBe('compare');
    await expectDefaultCompare(page);
    expect(
      await page.evaluate(() => (window as Window & { __tr229Marker?: boolean }).__tr229Marker),
    ).toBe(true);

    await activate(page.getByTestId('compare-close'), narrow);
    await expect(shell).toHaveCount(0, { timeout: 10_000 });
    await expect.poll(() => modeParam(page)).not.toBe('compare');
    await expect(page.getByTestId('compare-bar')).toHaveCount(0);
    await expect(page.getByTestId('route-panel')).toHaveCount(0);
    await expect.poll(() => modeParam(page)).toBeNull();
    const closedParams = new URL(page.url()).searchParams;
    expect(closedParams.get('t')).toBe('955');
    for (const key of ['tB', 'cmp', 'pos']) {
      expect(closedParams.has(key)).toBe(false);
    }
    if (!narrow) {
      await expect(page.getByTestId('desktop-mode-explore')).toHaveAttribute(
        'aria-pressed',
        'true',
      );
    } else {
      await expect(page.getByTestId('mobile-mode-select')).toHaveValue('explore');
    }
    await expect(page.getByTestId('map-view')).toBeVisible();
    if (narrow) await expectNoHorizontalOverflow(page);
  });

  test('4. 路线规划与分享链接恢复：中文占位符，结果不露 node:* 与英文置信度', async ({ page }) => {
    await openApp(page, './?m=route&t=1100');
    const panel = page.getByTestId('route-panel');
    await expect(panel).toBeVisible({ timeout: 20_000 });
    await page.waitForFunction(
      () => Boolean((window as Window & { __chmRouteGraph?: unknown }).__chmRouteGraph),
      undefined,
      { timeout: 120_000 },
    );

    const placeholders = await panel
      .locator('input[placeholder]')
      .evaluateAll((els) => els.map((el) => el.getAttribute('placeholder') ?? ''));
    expect(placeholders.length).toBeGreaterThan(0);
    for (const p of placeholders) {
      expect(p, '路线占位符应为中文：' + p).toMatch(/[\u4e00-\u9fff]/);
      expect(p).not.toMatch(INTERNAL_ID_RE);
    }

    await page.getByTestId('route-from').fill('开封');
    await page.getByTestId('route-to').fill('杭州');
    await page.getByTestId('route-year').fill('1100');
    await page.getByTestId('route-traveler').selectOption('grain-barge');
    await page.getByTestId('route-submit').click();
    await expect(page.getByTestId('route-length')).toContainText('km', { timeout: 30_000 });

    const assertResultClean = async () => {
      const confidence = (await page.getByTestId('route-confidence').innerText()).trim();
      expect(confidence).toMatch(/^置信[:：](高|中|低)$/);
      const nodes = await page.getByTestId('route-nodes').locator('li').allInnerTexts();
      expect(nodes.length).toBeGreaterThan(1);
      for (const n of nodes) {
        expect(n, '路线节点露出内部 ID：' + n).not.toMatch(/node:/);
        expect(n.trim()).not.toBe('');
      }
      const text = await panel.innerText();
      expect(text).not.toMatch(INTERNAL_ID_RE);
      expect(text).not.toMatch(ENGLISH_CONFIDENCE_RE);
      const values = await panel
        .locator('input')
        .evaluateAll((els) => els.map((el) => (el as HTMLInputElement).value));
      for (const v of values) expect(v).not.toMatch(/node:/);
    };
    await assertResultClean();

    await expect.poll(() => new URL(page.url()).searchParams.get('rf')).toBeTruthy();
    await expect.poll(() => new URL(page.url()).searchParams.get('rt')).toBeTruthy();
    const shareUrl = page.url();
    const fromValue = await page.getByTestId('route-from').inputValue();
    const toValue = await page.getByTestId('route-to').inputValue();
    const nodesBefore = await page.getByTestId('route-nodes').locator('li').allInnerTexts();

    // 刷新分享链接
    await page.reload();
    await expect(panel).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId('route-length')).toContainText('km', { timeout: 60_000 });
    expect(await page.getByTestId('route-from').inputValue()).toBe(fromValue);
    expect(await page.getByTestId('route-to').inputValue()).toBe(toValue);
    expect(await page.getByTestId('route-nodes').locator('li').allInnerTexts()).toEqual(
      nodesBefore,
    );
    await assertResultClean();

    // 在新页面重开分享链接
    const fresh = await page.context().newPage();
    await skipOnboarding(fresh);
    await fresh.goto(shareUrl);
    await expect(fresh.getByTestId('route-panel')).toBeVisible({ timeout: 20_000 });
    await expect(fresh.getByTestId('route-length')).toContainText('km', { timeout: 60_000 });
    expect(await fresh.getByTestId('route-from').inputValue()).toBe(fromValue);
    expect(await fresh.getByTestId('route-to').inputValue()).toBe(toValue);
    expect(await fresh.getByTestId('route-nodes').locator('li').allInnerTexts()).toEqual(
      nodesBefore,
    );
    const freshText = await fresh.getByTestId('route-panel').innerText();
    expect(freshText).not.toMatch(INTERNAL_ID_RE);
    expect(freshText).not.toMatch(ENGLISH_CONFIDENCE_RE);
    await fresh.close();
  });

  test('5. 课程与专题故事：正常加载交互并可安全关闭切换', async ({ page }, info) => {
    const narrow = isNarrow(info);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await openApp(page, './?t=1000');

    if (narrow) {
      await page.getByTestId('mobile-mode-select').selectOption('lesson');
    } else {
      await activate(page.getByTestId('lesson-menu-button'), narrow);
      await activate(page.getByTestId('lesson-open-liao-song-xia-1111'), narrow);
    }
    const lesson = page.getByTestId('lesson-panel');
    await expect(lesson).toBeVisible({ timeout: 20_000 });
    await expect(lesson.locator('h2').first()).not.toHaveText('');
    expect(await lesson.innerText()).not.toMatch(INTERNAL_ID_RE);
    await activate(lesson.locator('.lesson-close'), narrow);
    await expect(lesson).toHaveCount(0, { timeout: 10_000 });

    await switchMode(page, narrow, 'story');
    const story = page.getByTestId('story-panel');
    if (!narrow) {
      // 桌面端进入专题模式先显示精选专题列表，点击其中一项打开对应故事
      const empty = page.getByTestId('story-empty-panel');
      await expect(empty).toBeVisible({ timeout: 20_000 });
      const example = empty.getByRole('link', { name: /黄河北流/ });
      await activate(example, narrow);
      await expect(empty).toHaveCount(0, { timeout: 10_000 });
      await expect(story).toContainText('黄河', { timeout: 20_000 });
    }
    await expect(story).toBeVisible({ timeout: 20_000 });
    await expect.poll(() => modeParam(page)).toBe('story');
    expect(await story.innerText()).not.toMatch(INTERNAL_ID_RE);
    const switches = story.locator('[data-testid^="story-switch-"]');
    await expect.poll(async () => switches.count(), { timeout: 15_000 }).toBeGreaterThan(1);
    const inactive = story.locator('[data-testid^="story-switch-"]:not(.is-active)').first();
    const nextId = await inactive.getAttribute('data-testid');
    expect(nextId).toBeTruthy();
    const nextTitle = (await inactive.innerText()).trim();
    await activate(inactive, narrow);
    await expect(story.locator('[data-testid="' + nextId + '"]')).toHaveAttribute(
      'aria-current',
      'true',
    );
    await expect(story.locator('.story-meta h2')).toHaveText(nextTitle);
    const storyClose = story.getByRole('button', { name: '关闭', exact: true });
    await activate(storyClose, narrow);
    await expect(story).toHaveCount(0, { timeout: 10_000 });
    await expect.poll(() => modeParam(page)).not.toBe('story');

    await switchMode(page, narrow, 'explore');
    await expect(page.getByTestId('map-view')).toBeVisible();
    await expect(lesson).toHaveCount(0);
    await expect(story).toHaveCount(0);
    expect(errors, errors.join('\n')).toEqual([]);
    if (narrow) await expectNoHorizontalOverflow(page);
  });

  test('6. 离线刷新与 360px 核心顶栏：OfflineBanner 正常展示，窄屏无横向溢出且顶栏可点', async ({
    page,
    context,
  }, info) => {
    const narrow = isNarrow(info);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await openApp(page, './');
    await page.waitForFunction(() => Boolean(navigator.serviceWorker?.controller), undefined, {
      timeout: 60_000,
    });
    // 与 offline-sw.spec.ts 一致：先在线打开一次搜索，让 SW 运行时缓存覆盖懒加载的搜索浮层 chunk
    await openSearch(page, narrow);
    await closeSearch(page);
    await page.waitForLoadState('networkidle');

    await context.setOffline(true);
    try {
      await page.reload({ waitUntil: 'domcontentloaded' });
      await expect(page.getByTestId('map-view')).toBeVisible({ timeout: 30_000 });
      const banner = page.getByTestId('offline-banner');
      await expect(banner).toBeVisible({ timeout: 15_000 });
      await expect(banner).toContainText('离线模式');
      await expect(page.getByTestId('error-boundary-fallback')).toHaveCount(0);

      const input = await openSearch(page, narrow);
      await input.fill('杭州');
      await expect(page.getByTestId('search-groups')).toContainText('杭州', { timeout: 15_000 });
      await closeSearch(page);
      await expectNoHorizontalOverflow(page);
    } finally {
      await context.setOffline(false);
    }
    await expect(page.getByTestId('offline-banner')).toHaveCount(0, { timeout: 15_000 });

    if (narrow) {
      await expectNoHorizontalOverflow(page);
      for (const id of [
        'lesson-menu-button',
        'search-open',
        'mobile-mode-select',
        'mobile-menu-toggle',
      ]) {
        const ctl = page.getByTestId(id);
        await expect(ctl).toBeVisible();
        const box = await ctl.boundingBox();
        expect(box, id).not.toBeNull();
        expect(box!.x).toBeGreaterThanOrEqual(0);
        expect(box!.x + box!.width).toBeLessThanOrEqual(360 + 1);
        const hit = await ctl.evaluate((el) => {
          const r = el.getBoundingClientRect();
          const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          return top === el || el.contains(top);
        });
        expect(hit, id + ' 中心点应命中自身').toBe(true);
      }
      await page.getByTestId('mobile-menu-toggle').tap();
      await expect(page.getByTestId('mobile-menu-drawer')).toBeVisible();
      await page.getByTestId('mobile-menu-toggle').tap();
      await expect(page.getByTestId('mobile-menu-drawer')).toHaveCount(0);
      await page.getByTestId('search-open').tap();
      await expect(page.getByTestId('search-input')).toBeVisible();
    }
    expect(errors, errors.join('\n')).toEqual([]);
  });
});
