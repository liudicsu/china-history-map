import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_BASE_URL,
  SITE_BRAND_NAME,
  buildRegimeDeepLink,
  ERAS_ATTRIBUTION_TEXT,
  escapeHtml,
  escapeXml,
  filterRedistributable,
  generateStaticPages,
  getRegimeMapOverlap,
  normalizeRegimeSlug,
  normalizeSlug,
  selectPlaceEntries,
  parseStaticPagesArgs,
  renderPlacePageHtml,
  renderRegimePageHtml,
  renderSitemapXml,
  renderStoryPageHtml,
  serializeJsonLd,
} from '../../scripts/build/static-pages';
import { lintValue, loadTerms } from '../../scripts/validate/style-lint';
import { parseModeParam } from '../../src/map/url';
import type { UnitIndex } from '../../src/map/unit-index';
import { shouldPrecacheAsset } from '../../src/offline/precache-manifest';

const tempDirs: string[] = [];

function makeTempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    rmSync(dir, { recursive: true, force: true });
  }
});

describe('M6 6.6 — static-pages pure helpers', () => {
  it('builds regime deep links without the unsupported m=explore mode', () => {
    const link = buildRegimeDeepLink('/china-history-map/', 1111);
    expect(link).toBe('/china-history-map/?t=1111');
    expect(link).not.toContain('m=explore');
    const params = new URL(link, 'https://example.test').searchParams;
    expect(params.get('t')).toBe('1111');
    const mode = params.get('m');
    if (mode !== null) expect(parseModeParam(`?m=${mode}`)).not.toBeNull();
  });

  it('normalizes slugs deterministically and rejects unsafe/empty inputs', () => {
    expect(normalizeSlug('unit:hvd_40079')).toBe('hvd-40079');
    expect(normalizeSlug('regime:northern-song')).toBe('northern-song');
    expect(normalizeSlug('story:bian-river')).toBe('bian-river');
    expect(normalizeSlug('../evil/<script>a_b</script>')).toBe('evil-script-a-b-script');
    expect(() => normalizeSlug('')).toThrow();
    expect(() => normalizeSlug('///...')).toThrow();
  });

  it('escapes HTML and XML special characters against XSS and malformed XML', () => {
    const payload = '<script>alert("x&y")</script>\'';
    const html = escapeHtml(payload);
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('&quot;');
    expect(html).toContain('&amp;');
    expect(html).toContain('&#39;');

    const xml = escapeXml('https://example.com/?a=1&b="2"&c=\'3\'');
    expect(xml).toContain('&amp;b=&quot;2&quot;&amp;c=&apos;3&apos;');
  });

  it('filters out redistributable: false entries', () => {
    const items = [
      { id: 'ok-1' },
      { id: 'ok-2', redistributable: true },
      { id: 'blocked', redistributable: false },
    ];
    expect(filterRedistributable(items).map((x) => x.id)).toEqual(['ok-1', 'ok-2']);
  });

  it('excludes static summary pages and sitemap.xml from SW precache manifest', () => {
    expect(shouldPrecacheAsset('place/hvd-40079/index.html')).toBe(false);
    expect(shouldPrecacheAsset('regime/northern-song/index.html')).toBe(false);
    expect(shouldPrecacheAsset('story/bian-river/index.html')).toBe(false);
    expect(shouldPrecacheAsset('sitemap.xml')).toBe(false);
    expect(shouldPrecacheAsset('index.html')).toBe(true);
  });

  it('parses CLI args and rejects invalid flags', () => {
    const parsed = parseStaticPagesArgs([
      '--out-dir',
      'dist-test',
      '--base-url',
      'https://example.com/map/',
      '--site-base',
      '/map/',
      '--build-kind',
      'release',
    ]);
    expect(parsed.outDir).toBe('dist-test');
    expect(parsed.baseUrl).toBe('https://example.com/map/');
    expect(parsed.siteBase).toBe('/map/');
    expect(parsed.buildKind).toBe('release');
    expect(() => parseStaticPagesArgs(['--unknown'])).toThrow();
    expect(() => parseStaticPagesArgs(['--out-dir'])).toThrow();
    expect(() => parseStaticPagesArgs(['--build-kind', 'invalid'])).toThrow();
  });
});

describe('M6 6.6 — HTML & sitemap rendering', () => {
  it('renders place page with unique h1, semantic lineage table, deep link, and eras attribution', () => {
    const unitIndex: UnitIndex = {
      schema: 'unit-index/1',
      units: {
        'unit:hvd_40079': {
          name: '钱塘县',
          level: 'county',
          vf: 907,
          vt: 1369,
          parents: [{ id: 'unit:hvd_32336', from: 907, to: 1129 }],
          seat: { lng: 120.16862, lat: 30.29412 },
          placeId: 'place:cn-330102',
        },
        'unit:hvd_32336': {
          name: '杭州',
          level: 'r2',
          vf: 907,
          vt: 1129,
          parents: [],
        },
      },
      places: {
        'place:cn-330102': { name: '浙江省杭州市上城区' },
      },
    };
    const html = renderPlacePageHtml({
      item: {
        unitId: 'unit:hvd_40079',
        slug: 'hvd-40079',
        entry: unitIndex.units['unit:hvd_40079']!,
        refYear: 1111,
        modernName: '浙江省杭州市上城区',
      },
      unitIndex,
      baseUrl: DEFAULT_BASE_URL,
      siteBase: '/china-history-map/',
      buildKind: 'release',
    });

    expect(html).toContain('<html lang="zh-CN">');
    expect(html.match(/<h1\b/g)?.length).toBe(1);
    expect(html).toContain(
      '<link rel="canonical" href="https://liudicsu.github.io/china-history-map/place/hvd-40079/" />',
    );
    // TR-218 P2-4：静态页品牌口径与主站 index.html 统一为「舆图千年 · 中国历史地图」。
    expect(SITE_BRAND_NAME).toBe('舆图千年 · 中国历史地图');
    expect(html).toContain(`<title>钱塘县建置沿革 · ${SITE_BRAND_NAME}</title>`);
    expect(html).toContain(`<meta property="og:site_name" content="${SITE_BRAND_NAME}" />`);
    expect(html).toContain(
      `<a class="site-brand" href="/china-history-map/">${SITE_BRAND_NAME}</a>`,
    );
    expect(html).toContain(`"name":"${SITE_BRAND_NAME}"`);
    expect(html).toContain('<caption>钱塘县建置沿革表（参考年 1111 年）</caption>');
    expect(html).toContain('?m=place&amp;t=1111&amp;entity=unit%3Ahvd_40079');
    expect(html).toContain(ERAS_ATTRIBUTION_TEXT);
    expect(html).not.toContain('noindex');
  });

  it('renders regime page with isolated era-name elements (DATA §1.2) and DDBC attribution', () => {
    const html = renderRegimePageHtml({
      regime: { id: 'regime:later-zhou', name: '后周' },
      slug: 'later-zhou',
      regimeEras: [
        {
          id: 'era:ddbc-555',
          regimeId: 'regime:later-zhou',
          rulerId: 'ruler:ddbc-1',
          name: '显德',
          startYear: 954,
          endYear: 960,
          firstYearNumber: 1,
          confidence: 'high',
        },
      ],
      rulerMap: new Map([['ruler:ddbc-1', '周世宗']]),
      baseUrl: DEFAULT_BASE_URL,
      siteBase: '/china-history-map/',
      buildKind: 'release',
    });

    expect(html.match(/<h1\b/g)?.length).toBe(1);
    expect(html).toContain(
      '<span class="era-name" data-era-id="era:ddbc-555" data-era-name="显德">显德</span>',
    );
    // Narrative <p class="lead"> must not mix era names into prose
    const leadMatch = html.match(/<p class="lead">([^<]*)<\/p>/);
    expect(leadMatch).toBeTruthy();
    expect(leadMatch![1]).not.toContain('显德');
    expect(html).toContain(ERAS_ATTRIBUTION_TEXT);
    expect(html).not.toContain('m=explore');
    expect(html).toContain('href="/china-history-map/?t=954"');
    // Every `m=` value on the page must be one src/map/url.ts parseModeParam accepts.
    const modeValues = [...html.matchAll(/[?&](?:amp;)?m=([^&"#]*)/g)].map((match) => match[1]!);
    for (const mode of modeValues) {
      expect(parseModeParam(`?m=${mode}`), `unsupported mode m=${mode}`).not.toBeNull();
    }
    expect(parseModeParam('?m=explore')).toBeNull();
  });

  it('renders story page with AI-generated badge, chapters table, and deep links', () => {
    const html = renderStoryPageHtml({
      story: {
        id: 'bian-river',
        title: '汴河：北宋的命脉',
        aiGenerated: true,
        chapters: [
          { id: 'c1', t: 959, title: '后周显德与汴水', text: '测试章节摘要内容。' },
          {
            id: 'c2',
            t: 1000,
            title: '不可再分发章',
            text: '不得输出',
            redistributable: false,
          },
        ],
      },
      slug: 'bian-river',
      baseUrl: DEFAULT_BASE_URL,
      siteBase: '/china-history-map/',
      buildKind: 'preview',
    });

    expect(html.match(/<h1\b/g)?.length).toBe(1);
    expect(html).toContain('AI 生成');
    expect(html).not.toContain('人工撰写');
    expect(html).not.toContain('专家审定');
    expect(html).not.toContain('不可再分发章');
    expect(html).toContain('?m=story&amp;story=bian-river&amp;ch=1');
    expect(html).toContain('<meta name="robots" content="noindex" />');
    expect(html).toContain(ERAS_ATTRIBUTION_TEXT);
  });

  it('renders valid sitemap.xml with homepage first and sorted deduplicated URLs', () => {
    const xml = renderSitemapXml(DEFAULT_BASE_URL, [
      'story/bian-river/',
      '',
      'place/hvd-40079/',
      'place/hvd-40079',
    ]);
    expect(xml).toContain('<?xml version="1.0" encoding="UTF-8"?>');
    expect(xml).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
    const locs = Array.from(xml.matchAll(/<loc>([^<]+)<\/loc>/g)).map((m) => m[1]);
    expect(locs).toEqual([
      'https://liudicsu.github.io/china-history-map/',
      'https://liudicsu.github.io/china-history-map/place/hvd-40079/',
      'https://liudicsu.github.io/china-history-map/story/bian-river/',
    ]);
  });
});

describe('M6 6.6 — generateStaticPages integration & negative tests', () => {
  it('degrades gracefully when optional data files are missing', () => {
    const emptyData = makeTempDir('chm-empty-data-');
    const outDir = makeTempDir('chm-empty-out-');
    const summary = generateStaticPages({
      outDir,
      dataDir: emptyData,
      buildKind: 'release',
    });
    expect(summary.totalPages).toBe(0);
    expect(summary.sitemapUrlCount).toBe(1);
    expect(existsSync(join(outDir, 'sitemap.xml'))).toBe(true);
  });

  it('excludes redistributable: false entries and engine-smoke fixture', () => {
    const dataDir = makeTempDir('chm-neg-data-');
    const outDir = makeTempDir('chm-neg-out-');
    mkdirSync(join(dataDir, 'eras'), { recursive: true });
    mkdirSync(join(dataDir, 'core'), { recursive: true });

    writeFileSync(
      join(dataDir, 'eras', 'eras.json'),
      JSON.stringify({
        regimes: [
          { id: 'regime:ok', name: '北宋' },
          { id: 'regime:blocked', name: '私有政权', redistributable: false },
        ],
        eras: [
          { id: 'era:1', regimeId: 'regime:ok', name: '建隆', startYear: 960, endYear: 963 },
          {
            id: 'era:2',
            regimeId: 'regime:ok',
            name: '私有年号',
            startYear: 964,
            endYear: 965,
            redistributable: false,
          },
          { id: 'era:3', regimeId: 'regime:blocked', name: '禁用', startYear: 970, endYear: 971 },
        ],
      }),
    );

    writeFileSync(
      join(dataDir, 'core', 'stories.json'),
      JSON.stringify({
        stories: [
          {
            id: 'engine-smoke',
            title: '专题引擎接通夹具',
            chapters: [{ id: 'c1', t: 955, title: '夹具', text: '夹具' }],
          },
          {
            id: 'private-story',
            title: '不可再分发专题',
            redistributable: false,
            chapters: [{ id: 'c1', t: 955, title: '私', text: '私' }],
          },
        ],
      }),
    );

    const summary = generateStaticPages({ outDir, dataDir, buildKind: 'release' });
    expect(summary.regimeCount).toBe(1);
    expect(summary.storyCount).toBe(0);
    expect(existsSync(join(outDir, 'regime', 'blocked', 'index.html'))).toBe(false);
    expect(existsSync(join(outDir, 'story', 'engine-smoke', 'index.html'))).toBe(false);
    expect(existsSync(join(outDir, 'story', 'private-story', 'index.html'))).toBe(false);
    const okHtml = readFileSync(join(outDir, 'regime', 'ok', 'index.html'), 'utf8');
    expect(okHtml).toContain('建隆');
    expect(okHtml).not.toContain('私有年号');
  });

  it('generates real pages from public/data and passes style-lint error checks', () => {
    const publicData = join(process.cwd(), 'public', 'data');
    if (!existsSync(join(publicData, 'eras', 'eras.json'))) return;

    const outDir = makeTempDir('chm-real-out-');
    const summary = generateStaticPages({
      outDir,
      dataDir: publicData,
      buildKind: 'release',
    });

    expect(summary.placeCount).toBeGreaterThanOrEqual(3);
    expect(summary.regimeCount).toBeGreaterThanOrEqual(40);
    expect(summary.storyCount).toBeGreaterThanOrEqual(3);
    expect(summary.sitemapUrlCount).toBe(summary.totalPages + 1);

    // Sample generated HTML from each category and verify against STYLE_GUIDE terms.yaml
    const terms = loadTerms();
    const samples = [
      join(outDir, 'place', 'hvd-40079', 'index.html'),
      join(outDir, 'regime', 'northern-song', 'index.html'),
      join(outDir, 'story', 'bian-river', 'index.html'),
    ];
    for (const file of samples) {
      expect(existsSync(file)).toBe(true);
      const html = readFileSync(file, 'utf8');
      const plainText = html.replace(/<style>[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ');
      const issues = lintValue(plainText, file, terms);
      const errors = issues.filter((i) => i.level === 'error');
      expect(errors, `style-lint error in ${file}: ${JSON.stringify(errors)}`).toEqual([]);
    }
  });
});

describe('TR-198 P1-2 & P1-3 — regime overlap bounds & static-page doubt indicators', () => {
  it('computes overlap with 907–1368 and clamps intersection entry year', () => {
    expect(getRegimeMapOverlap(960, 1127)).toEqual({ overlaps: true, entryYear: 960 });
    expect(getRegimeMapOverlap(618, 907)).toEqual({ overlaps: true, entryYear: 907 });
    expect(getRegimeMapOverlap(1368, 1644)).toEqual({ overlaps: true, entryYear: 1368 });
    expect(getRegimeMapOverlap(-221, -206)).toEqual({ overlaps: false, entryYear: null });
    expect(getRegimeMapOverlap(265, 316)).toEqual({ overlaps: false, entryYear: null });
    expect(getRegimeMapOverlap(1644, 1662)).toEqual({ overlaps: false, entryYear: null });
  });

  it('hides cross-boundary ?t= CTA for out-of-range regimes and shows coverage notice + home link', () => {
    const html = renderRegimePageHtml({
      regime: { id: 'regime:ddbc-39', name: '西晋' },
      slug: 'ddbc-39',
      regimeEras: [
        {
          id: 'era:ddbc-xijin',
          regimeId: 'regime:ddbc-39',
          name: '泰始',
          startYear: 265,
          endYear: 274,
        },
      ],
      rulerMap: new Map(),
      baseUrl: DEFAULT_BASE_URL,
      siteBase: '/china-history-map/',
      buildKind: 'release',
    });

    expect(html).not.toContain('class="cta-link"');
    expect(html).not.toContain('?t=265');
    expect(html).toContain('data-range-out-of-bounds="true"');
    expect(html).toContain('超出本站 907–1368 地图覆盖范围');
    expect(html).toContain('class="home-link" href="/china-history-map/"');
  });

  it('clamps edge-overlapping regime deep link into 907–1368', () => {
    const html = renderRegimePageHtml({
      regime: { id: 'regime:tang', name: '唐' },
      slug: 'tang',
      regimeEras: [
        {
          id: 'era:ddbc-tang-1',
          regimeId: 'regime:tang',
          name: '武德',
          startYear: 618,
          endYear: 626,
        },
        {
          id: 'era:ddbc-tang-end',
          regimeId: 'regime:tang',
          name: '天祐',
          startYear: 904,
          endYear: 907,
        },
      ],
      rulerMap: new Map(),
      baseUrl: DEFAULT_BASE_URL,
      siteBase: '/china-history-map/',
      buildKind: 'release',
    });

    expect(html).toContain('class="cta-link" href="/china-history-map/?t=907"');
    expect(html).not.toContain('data-range-out-of-bounds');
  });

  it('renders doubt indicator only for matching doubt items and never for pass items', () => {
    const doubtMap = new Map([
      [
        'story:bian-river:abandoned-after-1128',
        {
          entityId: 'story:bian-river:abandoned-after-1128',
          type: 'story',
          rationale: '本章无 quote.text 可核；诚实存疑。',
        },
      ],
    ]);

    const storyWithDoubtHtml = renderStoryPageHtml({
      story: {
        id: 'bian-river',
        title: '汴河：北宋的命脉',
        aiGenerated: true,
        chapters: [
          { id: 'xiande-context', t: 959, title: '后周显德', text: '已核章节。' },
          { id: 'abandoned-after-1128', t: 1128, title: '南渡之后', text: '存疑章节。' },
        ],
      },
      slug: 'bian-river',
      baseUrl: DEFAULT_BASE_URL,
      siteBase: '/china-history-map/',
      buildKind: 'release',
      doubtMap,
    });

    expect(storyWithDoubtHtml).toContain('data-review-status="doubt"');
    expect(storyWithDoubtHtml).toContain('待复核 / 存疑');
    expect(storyWithDoubtHtml).toContain('本章无 quote.text 可核；诚实存疑。');
    // Only 1 chapter row should carry the chapter doubt note
    expect(storyWithDoubtHtml.match(/class="doubt-chapter-note"/g)?.length).toBe(1);

    // Clean pass story renders zero doubt markers
    const cleanStoryHtml = renderStoryPageHtml({
      story: {
        id: 'clean-story',
        title: '全绿专题',
        aiGenerated: true,
        chapters: [{ id: 'ch-1', t: 1000, title: '已核章', text: '全部通过。' }],
      },
      slug: 'clean-story',
      baseUrl: DEFAULT_BASE_URL,
      siteBase: '/china-history-map/',
      buildKind: 'release',
      doubtMap,
    });
    expect(cleanStoryHtml).not.toContain('data-review-status="doubt"');
    expect(cleanStoryHtml).not.toContain('待复核 / 存疑');

    // Regime with doubt vs without doubt
    const doubtRegimeHtml = renderRegimePageHtml({
      regime: { id: 'regime:guge', name: '古格' },
      slug: 'guge',
      regimeEras: [
        { id: 'e1', regimeId: 'regime:guge', name: '某年号', startYear: 1000, endYear: 1020 },
      ],
      rulerMap: new Map(),
      baseUrl: DEFAULT_BASE_URL,
      siteBase: '/china-history-map/',
      buildKind: 'release',
      doubtItem: {
        entityId: 'regime:guge',
        type: 'regime',
        rationale: '实体无可核验的冻结原文引文；诚实存疑。',
      },
    });
    expect(doubtRegimeHtml).toContain('data-review-status="doubt"');
    expect(doubtRegimeHtml).toContain('实体无可核验的冻结原文引文；诚实存疑。');
  });

  it('falls back to scanning repo review/*.json when --data-dir has no core/review-doubt.json (MUST-FIX #1)', () => {
    const parsedDefault = parseStaticPagesArgs(['--out-dir', 'dist-cli', '--data-dir', '/tmp/d']);
    expect(parsedDefault.reviewRootDir).toBeTruthy();
    const parsedOverride = parseStaticPagesArgs([
      '--out-dir',
      'dist-cli',
      '--review-root',
      '/tmp/custom-root',
    ]);
    expect(parsedOverride.reviewRootDir).toBe('/tmp/custom-root');

    const dataDir = makeTempDir('chm-no-doubt-json-');
    const outDir = makeTempDir('chm-no-doubt-out-');
    mkdirSync(join(dataDir, 'core'), { recursive: true });
    writeFileSync(
      join(dataDir, 'core', 'stories.json'),
      JSON.stringify({
        stories: [
          {
            id: 'bian-river',
            title: '汴河',
            aiGenerated: true,
            chapters: [
              { id: 'xiande-context', t: 959, title: '已核章', text: 'pass' },
              { id: 'abandoned-after-1128', t: 1128, title: '存疑章', text: 'doubt' },
            ],
          },
          {
            id: 'huanghe-beiliu',
            title: '黄河北流',
            aiGenerated: true,
            chapters: [
              { id: 'han-course-before', t: 907, title: '存疑1', text: 'd1' },
              { id: 'ergu-dongliu', t: 1060, title: '存疑2', text: 'd2' },
              { id: 'du-chong-1128', t: 1128, title: '存疑3', text: 'd3' },
            ],
          },
          {
            id: 'song-jin-huaiqin',
            title: '宋金淮秦',
            aiGenerated: true,
            chapters: [
              { id: 'jianmen-3d', t: 1131, title: '存疑4', text: 'd4' },
              { id: 'tongguan-3d', t: 1130, title: '存疑5', text: 'd5' },
            ],
          },
        ],
      }),
    );

    // Note: intentionally no dataDir/core/review-doubt.json and no explicit reviewRootDir
    generateStaticPages({
      outDir,
      dataDir,
      buildKind: 'release',
    });

    const bianHtml = readFileSync(join(outDir, 'story', 'bian-river', 'index.html'), 'utf8');
    const huangheHtml = readFileSync(join(outDir, 'story', 'huanghe-beiliu', 'index.html'), 'utf8');
    const songJinHtml = readFileSync(
      join(outDir, 'story', 'song-jin-huaiqin', 'index.html'),
      'utf8',
    );

    expect(bianHtml.match(/class="doubt-chapter-note"/g)?.length).toBe(1);
    expect(huangheHtml.match(/class="doubt-chapter-note"/g)?.length).toBe(3);
    expect(songJinHtml.match(/class="doubt-chapter-note"/g)?.length).toBe(2);
    expect(bianHtml).toContain('data-review-status="doubt"');
    expect(huangheHtml).toContain('data-review-status="doubt"');
    expect(songJinHtml).toContain('data-review-status="doubt"');
  });

  it('includes favicon.svg link in <head> for generated static pages (TR-199 P2-1)', () => {
    const html = renderStoryPageHtml({
      story: {
        id: 'favicon-check',
        title: '图标检查',
        aiGenerated: true,
        chapters: [{ id: 'ch-1', t: 1000, title: '第一章', text: '测试。' }],
      },
      slug: 'favicon-check',
      baseUrl: DEFAULT_BASE_URL,
      siteBase: '/china-history-map/',
      buildKind: 'release',
    });
    expect(html).toContain(
      '<link rel="icon" type="image/svg+xml" href="/china-history-map/favicon.svg" />',
    );
  });

  it('renders Open Graph meta tags and valid JSON-LD (BreadcrumbList + Place/Article) with safe escaping (TR-208 P2-1)', () => {
    // Escaping guard against </script> injection
    const escaped = serializeJsonLd({ note: 'foo </script><script>alert(1)</script> & bar' });
    expect(escaped).not.toContain('</script>');
    expect(escaped).not.toContain('<script>');
    expect(JSON.parse(escaped)).toEqual({ note: 'foo </script><script>alert(1)</script> & bar' });

    const outDir = makeTempDir('chm-static-p21-');
    const dataDir = makeTempDir('chm-static-p21-data-');
    mkdirSync(join(dataDir, 'admin'), { recursive: true });
    mkdirSync(join(dataDir, 'eras'), { recursive: true });
    mkdirSync(join(dataDir, 'core'), { recursive: true });

    writeFileSync(
      join(dataDir, 'admin', 'unit-index.json'),
      JSON.stringify({
        units: {
          'unit:hvd_44323': {
            name: '开封县',
            level: 'county',
            vf: 960,
            vt: 1127,
            placeId: 'place:kaifeng',
            parents: [],
            seat: { lng: 114.3, lat: 34.8 },
          },
          'unit:hvd_40079': {
            name: '钱塘县',
            level: 'county',
            vf: 960,
            vt: 1279,
            placeId: 'place:hangzhou',
            parents: [],
            seat: { lng: 120.15, lat: 30.25 },
          },
        },
        places: {
          'place:kaifeng': { modern: '河南省开封市' },
          'place:hangzhou': { modern: '浙江省杭州市' },
        },
      }),
    );
    writeFileSync(
      join(dataDir, 'eras', 'eras.json'),
      JSON.stringify({
        regimes: [
          { id: 'regime:northern-song', name: '北宋' },
          { id: 'regime:jin', name: '金' },
        ],
        rulers: [{ id: 'ruler:taizu', name: '宋太祖', regimeId: 'regime:northern-song' }],
        eras: [
          {
            id: 'era:jianlong',
            regimeId: 'regime:northern-song',
            rulerId: 'ruler:taizu',
            name: '建隆',
            startYear: 960,
            endYear: 963,
          },
          {
            id: 'era:tianhui',
            regimeId: 'regime:jin',
            name: '天会',
            startYear: 1123,
            endYear: 1137,
          },
        ],
      }),
    );
    writeFileSync(
      join(dataDir, 'core', 'stories.json'),
      JSON.stringify({
        stories: [
          {
            id: 'bian-river',
            title: '汴河：北宋的命脉',
            aiGenerated: true,
            chapters: [
              { id: 'ch-1', t: 961, title: '疏浚汴河', text: '北宋定都开封，漕运仰赖汴河。' },
            ],
          },
        ],
      }),
    );

    const summary = generateStaticPages({
      outDir,
      dataDir,
      baseUrl: DEFAULT_BASE_URL,
      siteBase: '/china-history-map/',
      buildKind: 'release',
    });

    // Collect every generated relative page path for strict 0-dead-link verification
    const generatedPaths = new Set<string>(summary.urls.map((u) => new URL(u).pathname));
    expect(summary.totalPages).toBe(5);

    const checkPage = (
      relPath: string,
      expectedOgType: 'website' | 'article',
      expectedMainType: 'Place' | 'Article',
    ) => {
      const html = readFileSync(join(outDir, relPath, 'index.html'), 'utf8');
      expect(html).toContain('<meta property="og:title"');
      expect(html).toContain('<meta property="og:description"');
      expect(html).toContain(`<meta property="og:url" content="${DEFAULT_BASE_URL}${relPath}/" />`);
      expect(html).toContain(`<meta property="og:type" content="${expectedOgType}" />`);

      const ldMatch = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
      expect(ldMatch, `missing JSON-LD in ${relPath}`).not.toBeNull();
      const parsed = JSON.parse(ldMatch![1]!) as {
        '@context': string;
        '@graph': Array<{ '@type': string }>;
      };
      expect(parsed['@context']).toBe('https://schema.org');
      const types = parsed['@graph'].map((n) => n['@type']);
      expect(types).toContain('BreadcrumbList');
      expect(types).toContain(expectedMainType);

      // Verify every related cross-link points to an actually generated static page (0 dead links)
      const relatedMatches = [
        ...html.matchAll(/data-related-kind="(?:place|regime|story)" href="([^"]+)"/g),
      ];
      expect(relatedMatches.length).toBeGreaterThan(0);
      for (const m of relatedMatches) {
        expect(generatedPaths.has(m[1]!), `dead related link ${m[1]} in ${relPath}`).toBe(true);
      }
      return html;
    };

    const placeHtml = checkPage('place/hvd-44323', 'website', 'Place');
    expect(placeHtml).toContain('href="/china-history-map/regime/northern-song/"');
    expect(placeHtml).toContain('href="/china-history-map/story/bian-river/"');

    const regimeHtml = checkPage('regime/northern-song', 'article', 'Article');
    expect(regimeHtml).toContain('href="/china-history-map/place/hvd-44323/"');
    expect(regimeHtml).toContain('href="/china-history-map/story/bian-river/"');

    const storyHtml = checkPage('story/bian-river', 'article', 'Article');
    expect(storyHtml).toContain('href="/china-history-map/regime/northern-song/"');
    expect(storyHtml).toContain('href="/china-history-map/place/hvd-44323/"');
  });
});

describe('TR-220 — BUILD_KIND=release static-pages & homepage regression guard', () => {
  function collectGeneratedHtmlRelPaths(outDir: string): string[] {
    const found: string[] = [];
    for (const category of ['place', 'regime', 'story']) {
      const catDir = join(outDir, category);
      if (!existsSync(catDir)) continue;
      for (const entry of readdirSync(catDir, { withFileTypes: true })) {
        if (!entry.isDirectory()) continue;
        const pageFile = join(catDir, entry.name, 'index.html');
        if (existsSync(pageFile)) {
          found.push(`${category}/${entry.name}`);
        }
      }
    }
    return found.sort();
  }

  function setupReleaseFixture(rootDir: string): { dataDir: string; outDir: string } {
    const dataDir = join(rootDir, 'data');
    const outDir = join(rootDir, 'dist');
    mkdirSync(join(dataDir, 'admin'), { recursive: true });
    mkdirSync(join(dataDir, 'eras'), { recursive: true });
    mkdirSync(join(dataDir, 'core'), { recursive: true });
    mkdirSync(outDir, { recursive: true });

    const unitIndex: UnitIndex = {
      schema: 'unit-index/1',
      units: {
        'unit:hvd_44323': {
          name: '祥符县',
          level: 'county',
          vf: 1009,
          vt: 1369,
          parents: [{ id: 'unit:hvd_31618', from: 1009, to: 1127 }],
          seat: { lng: 114.34, lat: 34.8 },
          placeId: 'place:cn-410200',
        },
        'unit:hvd_40079': {
          name: '钱塘县',
          level: 'county',
          vf: 907,
          vt: 1369,
          parents: [{ id: 'unit:hvd_32336', from: 907, to: 1129 }],
          seat: { lng: 120.16862, lat: 30.29412 },
          placeId: 'place:cn-330102',
        },
        'unit:hvd_31618': {
          name: '开封府',
          level: 'r2',
          vf: 907,
          vt: 1369,
          parents: [],
        },
        'unit:hvd_32336': {
          name: '杭州',
          level: 'r2',
          vf: 907,
          vt: 1129,
          parents: [],
        },
      },
      places: {
        'place:cn-410200': { name: '河南省开封市' },
        'place:cn-330102': { name: '浙江省杭州市上城区' },
      },
    };
    writeFileSync(join(dataDir, 'admin', 'unit-index.json'), JSON.stringify(unitIndex));

    const eras = {
      schema: 'eras/1',
      regimes: [
        { id: 'regime:northern-song', name: '北宋' },
        { id: 'regime:later-zhou', name: '后周' },
      ],
      eras: [
        {
          id: 'era:ddbc-555',
          regimeId: 'regime:later-zhou',
          name: '显德',
          ruler: '世宗柴荣',
          start: '954-01-01',
          end: '960-02-03',
        },
        {
          id: 'era:ddbc-600',
          regimeId: 'regime:northern-song',
          name: '政和',
          ruler: '徽宗赵佶',
          start: '1111-01-01',
          end: '1118-11-30',
        },
      ],
      years: {},
    };
    writeFileSync(join(dataDir, 'eras', 'eras.json'), JSON.stringify(eras));

    const stories = {
      schema: 'stories/1',
      stories: [
        {
          id: 'bian-river',
          title: '汴河漕运',
          subtitle: '北宋东京生命线',
          summary: '梳理北宋汴河漕运兴衰。',
          yearRange: [960, 1127],
          chapters: [
            {
              id: 'ch1',
              title: '建都开封',
              t: 1111,
              camera: { center: [114.34, 34.8], zoom: 8 },
              text: '北宋以开封为东京，仰赖汴河转输东南财赋。',
              sources: [{ work: '宋史', locator: '志第四十六·河渠三', quote: '唯汴水横亘中国。' }],
              citations: ['《宋史·河渠志》'],
              entityId: 'unit:hvd_44323',
            },
          ],
        },
      ],
    };
    writeFileSync(join(dataDir, 'core', 'stories.json'), JSON.stringify(stories));

    return { dataDir, outDir };
  }

  it('guarantees 0 noindex, full canonical/OG/JSON-LD/brand, and bidirectional sitemap parity in BUILD_KIND=release', () => {
    const tmp = makeTempDir('chm-tr220-release-guard-');
    const { dataDir, outDir } = setupReleaseFixture(tmp);

    const result = generateStaticPages({
      outDir,
      dataDir,
      baseUrl: DEFAULT_BASE_URL,
      siteBase: '/china-history-map/',
      buildKind: 'release',
    });

    expect(result.placeCount).toBeGreaterThanOrEqual(2);
    expect(result.regimeCount).toBeGreaterThanOrEqual(2);
    expect(result.storyCount).toBeGreaterThanOrEqual(1);

    const generatedRelPaths = collectGeneratedHtmlRelPaths(outDir);
    expect(generatedRelPaths.length).toBe(
      result.placeCount + result.regimeCount + result.storyCount,
    );
    expect(generatedRelPaths.some((p) => p.startsWith('place/'))).toBe(true);
    expect(generatedRelPaths.some((p) => p.startsWith('regime/'))).toBe(true);
    expect(generatedRelPaths.some((p) => p.startsWith('story/'))).toBe(true);

    for (const relPath of generatedRelPaths) {
      const html = readFileSync(join(outDir, relPath, 'index.html'), 'utf8');
      const expectedUrl = `${DEFAULT_BASE_URL}${relPath}/`;

      // 0 noindex
      expect(html, `release page ${relPath} must not contain noindex`).not.toMatch(/noindex/i);
      expect(html).not.toMatch(/<meta[^>]+name=["']robots["'][^>]*noindex/i);

      // canonical + Open Graph + unified brand
      expect(html).toContain(`<link rel="canonical" href="${expectedUrl}" />`);
      expect(html).toMatch(/<meta property="og:title" content="[^"]+" \/>/);
      expect(html).toMatch(/<meta property="og:description" content="[^"]+" \/>/);
      expect(html).toContain(`<meta property="og:url" content="${expectedUrl}" />`);
      expect(html).toMatch(/<meta property="og:type" content="(?:website|article)" \/>/);
      expect(html).toContain(`<meta property="og:site_name" content="${SITE_BRAND_NAME}" />`);
      expect(html).toContain('舆图千年 · 中国历史地图');

      // Valid JSON-LD with @context and valid @type
      const ldMatch = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
      expect(ldMatch, `missing JSON-LD in ${relPath}`).not.toBeNull();
      const ld = JSON.parse(ldMatch![1]!) as {
        '@context'?: string;
        '@type'?: string;
        '@graph'?: Array<{ '@type'?: string }>;
      };
      expect(ld['@context']).toBe('https://schema.org');
      const types = Array.isArray(ld['@graph'])
        ? ld['@graph'].map((n) => n['@type']).filter((t): t is string => Boolean(t))
        : ld['@type']
          ? [ld['@type']]
          : [];
      expect(types.length).toBeGreaterThan(0);
    }

    // Bidirectional sitemap.xml parity (0 dead links, 0 missing pages, 0 duplicates)
    const sitemapXml = readFileSync(join(outDir, 'sitemap.xml'), 'utf8');
    const locs = [...sitemapXml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]!);
    expect(new Set(locs).size).toBe(locs.length);
    expect(locs).toContain(DEFAULT_BASE_URL);

    const sitemapRelPaths: string[] = [];
    for (const loc of locs) {
      if (loc === DEFAULT_BASE_URL) continue;
      expect(loc.startsWith(DEFAULT_BASE_URL), `unexpected loc prefix: ${loc}`).toBe(true);
      const rel = loc.slice(DEFAULT_BASE_URL.length).replace(/\/$/, '');
      const targetHtml = join(outDir, rel, 'index.html');
      expect(existsSync(targetHtml), `dead sitemap link: ${loc}`).toBe(true);
      sitemapRelPaths.push(rel);
    }
    expect(sitemapRelPaths.sort()).toEqual(generatedRelPaths);
  });

  it('keeps noindex on preview builds so the release 0-noindex guard is non-vacuous', () => {
    const tmp = makeTempDir('chm-tr220-preview-guard-');
    const { dataDir, outDir } = setupReleaseFixture(tmp);

    generateStaticPages({
      outDir,
      dataDir,
      baseUrl: DEFAULT_BASE_URL,
      siteBase: '/china-history-map/',
      buildKind: 'preview',
    });

    const relPaths = collectGeneratedHtmlRelPaths(outDir);
    expect(relPaths.length).toBeGreaterThan(0);
    for (const relPath of relPaths) {
      const html = readFileSync(join(outDir, relPath, 'index.html'), 'utf8');
      expect(html).toContain('<meta name="robots" content="noindex" />');
    }
  });

  it('verifies index.html contains canonical, full Open Graph metadata, and unified title', () => {
    const indexHtmlPath = join(process.cwd(), 'index.html');
    const html = readFileSync(indexHtmlPath, 'utf8');

    expect(html).toContain(`<title>${SITE_BRAND_NAME}</title>`);
    expect(html).toContain(`<link rel="canonical" href="${DEFAULT_BASE_URL}" />`);
    expect(html).toContain(`<meta property="og:title" content="${SITE_BRAND_NAME}" />`);
    expect(html).toMatch(/<meta\s+property="og:description"\s+content="[^"]+"\s*\/>/);
    expect(html).toContain(`<meta property="og:url" content="${DEFAULT_BASE_URL}" />`);
    expect(html).toContain('<meta property="og:type" content="website" />');
    expect(html).toContain(`<meta property="og:site_name" content="${SITE_BRAND_NAME}" />`);
    expect(html).toContain('<meta property="og:locale" content="zh_CN" />');
    expect(html).not.toMatch(/noindex/i);
  });
});

describe('TR-223 P2-1 & P2-4 — 同名静态页消歧、精选今地、去 pending- 前缀与南唐注记', () => {
  it('normalizeRegimeSlug 剥离 pending- 内部前缀，避免公开 URL 泄露', () => {
    expect(normalizeRegimeSlug('regime:pending-northern-yuan')).toBe('northern-yuan');
    expect(normalizeRegimeSlug('regime:southern-tang')).toBe('southern-tang');
    expect(() => normalizeRegimeSlug('regime:pending-')).toThrow();
  });

  it('为同名地名与同名政权自动补充消歧后缀，补齐精选地名今地对照，且静态页零内部术语/ID/pending-', () => {
    const tmp = makeTempDir('chm-tr223-static-pages-');
    const dataDir = join(tmp, 'data');
    const outDir = join(tmp, 'dist');
    mkdirSync(join(dataDir, 'admin'), { recursive: true });
    mkdirSync(join(dataDir, 'eras'), { recursive: true });
    mkdirSync(join(dataDir, 'core'), { recursive: true });

    const unitIndex: UnitIndex = {
      schema: 'unit-index/1',
      units: {
        // 3 个精选核心地名均缺失 placeId，应回落到权威今地对照
        'unit:hvd_40079': {
          name: '钱塘县',
          level: 'county',
          vf: 907,
          vt: 1369,
          parents: [{ id: 'unit:hangzhou', from: 907, to: 1129 }],
          seat: { lng: 120.16862, lat: 30.29412 },
        },
        'unit:hvd_40762': {
          name: '山阴县',
          level: 'county',
          vf: 907,
          vt: 1369,
          parents: [{ id: 'unit:yuezhou', from: 907, to: 1131 }],
          seat: { lng: 120.57826, lat: 30.00451 },
        },
        'unit:hvd_44323': {
          name: '开封县',
          level: 'county',
          vf: 907,
          vt: 1368,
          parents: [{ id: 'unit:kaifengfu', from: 907, to: 1288 }],
          seat: { lng: 114.34333, lat: 34.78548 },
        },
        // 同名异地县：两个定远县
        'unit:hvd_43089': {
          name: '定远县',
          level: 'county',
          vf: 907,
          vt: 1369,
          placeId: 'place:cn-341125',
          parents: [{ id: 'unit:haozhou', from: 907, to: 1369 }],
          seat: { lng: 117.68, lat: 32.53 },
        },
        'unit:hvd_44686': {
          name: '定远县',
          level: 'county',
          vf: 1267,
          vt: 1369,
          placeId: 'place:cn-511622',
          parents: [{ id: 'unit:hezhou', from: 1267, to: 1369 }],
          seat: { lng: 106.29, lat: 30.35 },
        },
      },
      places: {
        'place:cn-330100': { name: '杭州市' },
        'place:cn-330600': { name: '绍兴市' },
        'place:cn-410200': { name: '开封市' },
        'place:cn-341125': { name: '定远县' },
        'place:cn-511622': { name: '武胜县' },
      },
    };
    writeFileSync(join(dataDir, 'admin', 'unit-index.json'), JSON.stringify(unitIndex));

    const eras = {
      regimes: [
        { id: 'regime:chu-ma', name: '楚' },
        { id: 'regime:ddbc-29', name: '楚' },
        { id: 'regime:pending-northern-yuan', name: '北元' },
        { id: 'regime:southern-tang', name: '南唐' },
      ],
      rulers: [{ id: 'ruler:li-jing', name: '李璟' }],
      eras: [
        {
          id: 'era:chu-ma-1',
          regimeId: 'regime:chu-ma',
          name: '开平',
          startYear: 907,
          endYear: 950,
          confidence: 'exact',
        },
        {
          id: 'era:ddbc-29-1',
          regimeId: 'regime:ddbc-29',
          name: '义帝',
          startYear: -208,
          endYear: -202,
          confidence: 'exact',
        },
        {
          id: 'era:ny-1',
          regimeId: 'regime:pending-northern-yuan',
          name: '至正',
          startYear: 1368,
          endYear: 1370,
          confidence: 'exact',
        },
        {
          id: 'era:st-1',
          regimeId: 'regime:southern-tang',
          rulerId: 'ruler:li-jing',
          name: '交泰',
          startYear: 958,
          endYear: 958,
          confidence: 'exact',
        },
        {
          id: 'era:st-0',
          regimeId: 'regime:southern-tang',
          name: '昇元',
          startYear: 937,
          endYear: 943,
          confidence: 'exact',
        },
      ],
    };
    writeFileSync(join(dataDir, 'eras', 'eras.json'), JSON.stringify(eras));
    writeFileSync(join(dataDir, 'core', 'stories.json'), JSON.stringify({ stories: [] }));

    // 先验证 selectPlaceEntries 为 3 个精选核心地名补齐今地名
    const selected = selectPlaceEntries(unitIndex);
    expect(selected.find((x) => x.unitId === 'unit:hvd_40079')?.modernName).toBe('杭州市');
    expect(selected.find((x) => x.unitId === 'unit:hvd_40762')?.modernName).toBe('绍兴市');
    expect(selected.find((x) => x.unitId === 'unit:hvd_44323')?.modernName).toBe('开封市');

    generateStaticPages({
      outDir,
      dataDir,
      baseUrl: DEFAULT_BASE_URL,
      siteBase: '/china-history-map/',
      buildKind: 'release',
    });

    // 北元公开路径不含 pending-
    expect(existsSync(join(outDir, 'regime', 'northern-yuan', 'index.html'))).toBe(true);
    expect(existsSync(join(outDir, 'regime', 'pending-northern-yuan', 'index.html'))).toBe(false);

    // 精选核心地名页含今地对照
    const qiantangHtml = readFileSync(join(outDir, 'place', 'hvd-40079', 'index.html'), 'utf8');
    const shanyinHtml = readFileSync(join(outDir, 'place', 'hvd-40762', 'index.html'), 'utf8');
    const kaifengHtml = readFileSync(join(outDir, 'place', 'hvd-44323', 'index.html'), 'utf8');
    expect(qiantangHtml).toContain('今杭州市');
    expect(shanyinHtml).toContain('今绍兴市');
    expect(kaifengHtml).toContain('今开封市');

    // 南唐页含 958–975 奉正朔注记
    const stHtml = readFileSync(join(outDir, 'regime', 'southern-tang', 'index.html'), 'utf8');
    expect(stHtml).toContain('data-regime-chronology-note="true"');
    expect(stHtml).toContain('958');
    expect(stHtml).toContain('975');
    expect(stHtml).toContain('江南国主');

    // 全量扫描：0 重复 <title>、0 重复 <h1>、0 pending-、0 可见内部 ID 与术语
    const relPaths: string[] = [];
    for (const section of ['place', 'regime', 'story']) {
      const dir = join(outDir, section);
      if (!existsSync(dir)) continue;
      for (const slug of readdirSync(dir)) {
        if (existsSync(join(dir, slug, 'index.html'))) relPaths.push(`${section}/${slug}`);
      }
    }
    const titles = new Map<string, string>();
    const h1s = new Map<string, string>();
    for (const rel of relPaths) {
      expect(rel).not.toContain('pending-');
      const html = readFileSync(join(outDir, rel, 'index.html'), 'utf8');
      const title = html.match(/<title>([^<]+)<\/title>/)?.[1] ?? '';
      const h1 = html.match(/<h1>([^<]+)<\/h1>/)?.[1] ?? '';
      expect(title.length).toBeGreaterThan(0);
      expect(h1.length).toBeGreaterThan(0);
      expect(
        titles.has(title),
        `duplicate <title>: ${title} (${rel} vs ${titles.get(title)})`,
      ).toBe(false);
      expect(h1s.has(h1), `duplicate <h1>: ${h1} (${rel} vs ${h1s.get(h1)})`).toBe(false);
      titles.set(title, rel);
      h1s.set(h1, rel);

      const visibleText = html
        .replace(/<script[\s\S]*?<\/script>/gi, ' ')
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<[^>]+>/g, ' ');
      expect(visibleText).not.toMatch(/\b(?:unit|node):[a-z0-9_-]+/i);
      expect(visibleText).not.toMatch(/DATA\s*§|OPEN_ISSUES|\bMVP\b|pending-/i);
    }

    const sitemapXml = readFileSync(join(outDir, 'sitemap.xml'), 'utf8');
    expect(sitemapXml).not.toContain('pending-');
    expect(sitemapXml).toContain(`${DEFAULT_BASE_URL}regime/northern-yuan/`);
  });
});
