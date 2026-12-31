import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

async function assertNoSeriousOrCriticalAxeViolations(page: Page, label: string) {
  const results = await new AxeBuilder({ page }).analyze();
  const severe = results.violations.filter(
    (v) => v.impact === 'serious' || v.impact === 'critical',
  );
  if (severe.length > 0) {
    const details = severe
      .map(
        (v) =>
          '[' +
          String(v.impact) +
          '] ' +
          v.id +
          ': ' +
          v.help +
          ' -> ' +
          v.nodes.map((n) => n.target.join(' ')).join('; '),
      )
      .join('\n');
    expect(severe, 'axe-core 发现严重/致命无障碍违规（' + label + '）：\n' + details).toEqual([]);
  }
}

test.describe('M6 6.6 — 静态摘要页与 sitemap.xml', () => {
  test('sitemap.xml 返回 200、XML 合法且包含首页与三类静态摘要页', async ({ request }) => {
    const res = await request.get('./sitemap.xml');
    expect(res.status()).toBe(200);
    const xml = await res.text();
    expect(xml).toContain('<?xml version="1.0" encoding="UTF-8"?>');
    expect(xml).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
    expect(xml).toContain('<loc>https://liudicsu.github.io/china-history-map/</loc>');

    const locs = Array.from(xml.matchAll(/<loc>([^<]+)<\/loc>/g)).map((m) => m[1]!);
    const placeUrls = locs.filter((u) => u.includes('/place/'));
    const regimeUrls = locs.filter((u) => u.includes('/regime/'));
    const storyUrls = locs.filter((u) => u.includes('/story/'));

    expect(placeUrls.length).toBeGreaterThanOrEqual(3);
    expect(regimeUrls.length).toBeGreaterThanOrEqual(10);
    expect(storyUrls.length).toBeGreaterThanOrEqual(3);
    expect(locs.some((u) => u.includes('/story/engine-smoke/'))).toBe(false);
  });

  test('抽样 12 个静态摘要页（place/regime/story）均返回 200、含唯一 h1、深链与 axe-core 0 严重违规', async ({
    page,
    request,
  }) => {
    const sitemapRes = await request.get('./sitemap.xml');
    expect(sitemapRes.status()).toBe(200);
    const xml = await sitemapRes.text();
    const locs = Array.from(xml.matchAll(/<loc>([^<]+)<\/loc>/g)).map((m) => m[1]!);

    const toRel = (absUrl: string) =>
      absUrl.replace(/^https:\/\/liudicsu\.github\.io\/china-history-map\//, './');

    const extraPlaces = locs
      .filter(
        (u) =>
          u.includes('/place/') &&
          !u.endsWith('/place/hvd-40079/') &&
          !u.endsWith('/place/hvd-40762/') &&
          !u.endsWith('/place/hvd-44323/'),
      )
      .slice(0, 2)
      .map(toRel);

    const samplePaths: Array<{ path: string; kind: 'place' | 'regime' | 'story' }> = [
      { path: './place/hvd-40079/', kind: 'place' },
      { path: './place/hvd-40762/', kind: 'place' },
      { path: './place/hvd-44323/', kind: 'place' },
      ...extraPlaces.map((p) => ({ path: p, kind: 'place' as const })),
      { path: './regime/northern-song/', kind: 'regime' },
      { path: './regime/later-zhou/', kind: 'regime' },
      { path: './regime/jin/', kind: 'regime' },
      { path: './regime/southern-song/', kind: 'regime' },
      { path: './story/bian-river/', kind: 'story' },
      { path: './story/huanghe-beiliu/', kind: 'story' },
      { path: './story/song-jin-huaiqin/', kind: 'story' },
    ];

    expect(samplePaths.length).toBeGreaterThanOrEqual(10);

    for (const sample of samplePaths) {
      const response = await page.goto(sample.path, { waitUntil: 'domcontentloaded' });
      expect(response?.status(), `${sample.path} 应返回 HTTP 200`).toBe(200);

      // Unique non-empty <h1>
      const h1 = page.locator('h1');
      await expect(h1, `${sample.path} 应有唯一 h1`).toHaveCount(1);
      const h1Text = (await h1.textContent())?.trim() ?? '';
      expect(h1Text.length).toBeGreaterThan(0);

      // SEO metadata
      const title = await page.title();
      expect(title).toContain('中国历史地图');
      const desc = await page.locator('meta[name="description"]').getAttribute('content');
      expect((desc ?? '').trim().length).toBeGreaterThan(10);
      const canonical = await page.locator('link[rel="canonical"]').getAttribute('href');
      expect(canonical).toMatch(/^https:\/\/liudicsu\.github\.io\/china-history-map\//);

      // Deep link to main map
      const ctaHref = await page.locator('a.cta-link').getAttribute('href');
      switch (sample.kind) {
        case 'regime':
          expect(ctaHref, sample.path).toMatch(/^\/china-history-map\/\?t=/);
          break;
        case 'place':
        case 'story':
          expect(ctaHref, sample.path).toMatch(/^\/china-history-map\/\?m=/);
          break;
        default: {
          const unknownKind: never = sample.kind;
          throw new Error(`未知的静态页类型：${String(unknownKind)}`);
        }
      }

      // Footer eras attribution (DDBC / CC BY-SA 4.0)
      const erasAttrib = await page.locator('[data-attribution="eras"]').textContent();
      expect(erasAttrib).toContain('DDBC');
      expect(erasAttrib).toContain('CC BY-SA 4.0');

      // DATA §1.2: regime era names isolated in dedicated elements
      if (sample.kind === 'regime') {
        const eraCount = await page.locator('span.era-name[data-era-name]').count();
        expect(eraCount).toBeGreaterThan(0);
      }

      // No horizontal document overflow on desktop or narrow mobile
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow, `${sample.path} 不应出现页面横向溢出`).toBeLessThanOrEqual(1);

      // axe-core WCAG 2.1 AA: 0 serious / 0 critical
      await assertNoSeriousOrCriticalAxeViolations(page, sample.path);
    }
  });

  test('静态摘要页深链可打开主地图且不被 Service Worker 劫持', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.addInitScript(() => {
      window.localStorage.setItem('chm.onboarding.v1.status', 'completed');
    });

    await page.goto('./place/hvd-40079/', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('h1')).toContainText('钱塘县');

    await page.locator('a.cta-link').click();
    await expect(page.getByTestId('year-control')).toBeVisible({ timeout: 20_000 });
    expect(page.url()).toContain('m=place');
    expect(page.url()).toContain('entity=unit%3Ahvd_40079');
    expect(errors).toEqual([]);
  });
});
