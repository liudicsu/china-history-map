/**
 * M6 6.6 — 静态摘要页与 sitemap.xml 生成器（DESIGN H3 / §16、DATA §1.2、STYLE_GUIDE）。
 *
 * 从已构建的公开数据包生成三类静态 HTML 摘要页与站点根目录 sitemap.xml：
 * - /place/<slug>/index.html（政区/地名建置沿革摘要，复用 src/a11y/table-views.ts）
 * - /regime/<slug>/index.html（政权与年号纪年摘要，年号名严格置于独立元素与 data-* 属性中）
 * - /story/<id>/index.html（历史专题摘要与章节一览）
 * - /sitemap.xml（规范 XML 站点地图）
 *
 * 许可与合规红线：
 * - 绝不读取 data-private/、data-src/fetch-frozen/ 或任何 redistributable: false 原始经济表；
 * - 年号名不与 NC 叙述正文混写在同一文本段；每页页脚注明 eras（DDBC）署名来源；
 * - 严格取真实数据，不编造任何历史沿革、年号或章节。
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { buildUnitLineageTable } from '../../src/a11y/table-views';
import type { UnitIndex, UnitIndexEntry } from '../../src/map/unit-index';
import { createLookupStore, isUsableSeat, lookupEntity } from '../../src/workers/lookup-query';
import { isMain } from '../lib/cli';
import { ROOT_DIR } from '../lib/io';
import {
  buildReviewDoubtBundle,
  type ReviewDoubtBundle,
  type ReviewDoubtItem,
} from './review-doubt';

export const DEFAULT_BASE_URL = 'https://liudicsu.github.io/china-history-map/';
export const DEFAULT_SITE_BASE = '/china-history-map/';
/** 主站与静态页统一的品牌展示名（TR-218 P2-4），与 index.html <title> 一致。 */
export const SITE_BRAND_NAME = '舆图千年 · 中国历史地图';
export const MAP_YEAR_MIN = 907;
export const MAP_YEAR_MAX = 1368;

export const ERAS_ATTRIBUTION_TEXT =
  '纪年与年号数据（eras 数据包，CC BY-SA 4.0）改编自法鼓文理学院（DILA）佛学数位典藏组「DDBC 时间规范资料库」（原许可 CC BY-SA 3.0 Unported，上游提交 ff797ea05708759c3b06c750a74fd0b5cff3fa04，已按简体与历史纪年整数改编）。';

export const FEATURED_PLACE_UNIT_IDS: readonly string[] = [
  'unit:hvd_40079', // 钱塘县（杭州，MVP S1）
  'unit:hvd_40762', // 山阴县（绍兴，MVP S5）
  'unit:hvd_44323', // 开封县（北宋开封，MVP S10）
];

/**
 * 精选核心地名今地对照兜底（TR-223 P2-1）：
 * 当 unit-index.json 中精选核心政区缺少 placeId 时，按仓内权威今地编码回查 places 映射。
 */
export const FEATURED_PLACE_MODERN_FALLBACK: Readonly<
  Record<string, { placeId: string; name: string }>
> = {
  'unit:hvd_40079': { placeId: 'place:cn-330100', name: '杭州市' },
  'unit:hvd_40762': { placeId: 'place:cn-330600', name: '绍兴市' },
  'unit:hvd_44323': { placeId: 'place:cn-410200', name: '开封市' },
};

/** 政权纪年口径补充注记（TR-223 P2-1），仅用于静态页说明，与年号表格隔离呈现。 */
export const REGIME_CHRONOLOGY_NOTES: Readonly<Record<string, string>> = {
  'regime:southern-tang':
    '纪年口径说明：南唐自建年号止于 958 年（交泰元年）。同年中主李璟去帝号、改称江南国主，此后南唐奉后周及北宋中原正朔直至 975 年灭亡，故本表自建年号仅列至 958 年。',
};

const EXCLUDED_STORY_IDS = new Set(['engine-smoke']);

export interface EraRegimeRecord {
  id: string;
  name: string;
  nameTrad?: string;
  ddbcDynastyId?: number;
  redistributable?: boolean;
}

export interface EraRulerRecord {
  id: string;
  name: string;
  regimeId?: string;
}

export interface EraEntryRecord {
  id: string;
  regimeId: string;
  rulerId?: string;
  kind?: string;
  name: string;
  startYear: number;
  endYear: number;
  firstYearNumber?: number;
  confidence?: string;
  approx?: boolean;
  redistributable?: boolean;
}

export interface ErasBundleData {
  regimes: EraRegimeRecord[];
  rulers?: EraRulerRecord[];
  eras: EraEntryRecord[];
}

export interface StoryChapterRecord {
  id: string;
  t: number;
  title: string;
  text: string;
  redistributable?: boolean;
}

export interface StoryRecord {
  id: string;
  title: string;
  aiGenerated?: boolean;
  chapters: StoryChapterRecord[];
  redistributable?: boolean;
}

export interface StoriesBundleData {
  stories: StoryRecord[];
}

export interface PlaceSelectionItem {
  unitId: string;
  slug: string;
  entry: UnitIndexEntry;
  refYear: number;
  modernName: string | null;
  disambiguator?: string | null;
}

export interface StaticPagesOptions {
  outDir: string;
  dataDir?: string;
  reviewRootDir?: string;
  doubtMap?: ReadonlyMap<string, ReviewDoubtItem>;
  baseUrl?: string;
  siteBase?: string;
  buildKind?: 'preview' | 'release';
}

export interface StaticPagesSummary {
  outDir: string;
  placeCount: number;
  regimeCount: number;
  regimeInRangeCount: number;
  regimeOutOfRangeCount: number;
  storyCount: number;
  totalPages: number;
  sitemapUrlCount: number;
  urls: string[];
}

const CONFIDENCE_LABELS: Readonly<Record<string, string>> = {
  high: '高',
  medium: '中',
  low: '低',
  none: '未评级',
};

const LEVEL_LABELS: Readonly<Record<string, string>> = {
  r1: '一级政区（路/道/省）',
  r2: '二级政区（府/州/军）',
  county: '县级政区',
  seat: '治所',
};

const STATIC_PAGE_CSS = `
:root {
  color-scheme: light;
  --bg: #faf6ee;
  --surface: #ffffff;
  --ink: #1f1a14;
  --ink-muted: #4a4035;
  --accent: #8b2c1a;
  --accent-hover: #6d2012;
  --border: #d6cbb8;
  --table-head: #f2eadc;
  --table-stripe: #fcfaf5;
}
* { box-sizing: border-box; }
html, body {
  margin: 0;
  padding: 0;
  background: var(--bg);
  color: var(--ink);
  font-family: "Noto Serif SC", "Source Han Serif SC", "Songti SC", Georgia, serif;
  line-height: 1.65;
  -webkit-text-size-adjust: 100%;
}
a {
  color: var(--accent);
  text-underline-offset: 3px;
}
a:hover { color: var(--accent-hover); }
a:focus-visible, button:focus-visible, [tabindex]:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}
.site-header {
  border-bottom: 1px solid var(--border);
  background: var(--surface);
}
.site-header-inner, .page-main, .site-footer-inner {
  max-width: 960px;
  margin: 0 auto;
  padding: 16px 20px;
}
.site-nav {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  font-size: 0.95rem;
}
.site-brand {
  font-weight: 700;
  color: var(--ink);
  text-decoration: none;
  font-size: 1.05rem;
}
.page-main {
  padding-top: 24px;
  padding-bottom: 36px;
}
.page-badge {
  display: inline-block;
  padding: 2px 10px;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: var(--table-head);
  color: var(--ink-muted);
  font-size: 0.85rem;
  margin-bottom: 10px;
}
h1 {
  margin: 0 0 12px;
  font-size: clamp(1.5rem, 3.5vw, 2rem);
  line-height: 1.3;
  color: var(--ink);
}
h2 {
  margin: 28px 0 12px;
  font-size: 1.2rem;
  color: var(--ink);
}
.lead {
  margin: 0 0 18px;
  color: var(--ink-muted);
}
.meta-list {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 10px 16px;
  margin: 0 0 20px;
  padding: 14px 16px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 8px;
}
.meta-list dt {
  font-size: 0.82rem;
  color: var(--ink-muted);
  margin: 0;
}
.meta-list dd {
  margin: 2px 0 0;
  font-weight: 600;
  color: var(--ink);
}
.cta-row {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin: 0 0 24px;
}
.cta-link {
  display: inline-block;
  padding: 9px 16px;
  background: var(--accent);
  color: #ffffff;
  text-decoration: none;
  border-radius: 6px;
  font-weight: 600;
}
.cta-link:hover {
  background: var(--accent-hover);
  color: #ffffff;
}
.home-link {
  display: inline-block;
  padding: 8px 15px;
  background: var(--surface);
  color: var(--accent);
  border: 1px solid var(--accent);
  text-decoration: none;
  border-radius: 6px;
  font-weight: 600;
}
.home-link:hover {
  background: var(--table-head);
  color: var(--accent-hover);
}
.range-notice {
  margin: 0 0 14px;
  padding: 10px 14px;
  background: var(--table-head);
  border: 1px solid var(--border);
  border-left: 4px solid var(--ink-muted);
  border-radius: 6px;
  color: var(--ink);
  font-size: 0.94rem;
}
.doubt-notice {
  margin: 0 0 18px;
  padding: 10px 14px;
  background: #fffbeb;
  border: 1px solid #d97706;
  border-left: 4px solid #b45309;
  border-radius: 6px;
  color: #5c2808;
  font-size: 0.92rem;
}
.doubt-badge {
  display: inline-block;
  padding: 1px 7px;
  margin-right: 6px;
  border-radius: 4px;
  background: #fef3c7;
  border: 1px solid #b45309;
  color: #5c2808;
  font-weight: 700;
  font-size: 0.8rem;
  vertical-align: baseline;
}
.doubt-chapter-note {
  margin-top: 6px;
  padding: 5px 8px;
  background: #fffbeb;
  border-left: 3px solid #b45309;
  border-radius: 4px;
  color: #5c2808;
  font-size: 0.84rem;
}
.table-wrap {
  width: 100%;
  overflow-x: auto;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 8px;
}
table {
  width: 100%;
  border-collapse: collapse;
  min-width: 520px;
  font-size: 0.94rem;
}
caption {
  caption-side: top;
  text-align: left;
  padding: 12px 14px;
  font-weight: 700;
  color: var(--ink);
  border-bottom: 1px solid var(--border);
  background: var(--table-head);
}
th, td {
  padding: 10px 12px;
  border-bottom: 1px solid var(--border);
  text-align: left;
  vertical-align: top;
}
thead th {
  background: var(--table-head);
  color: var(--ink);
  font-weight: 700;
  white-space: nowrap;
}
tbody tr:nth-child(even) {
  background: var(--table-stripe);
}
tbody th[scope="row"] {
  font-weight: 600;
  color: var(--ink);
}
.era-name {
  font-weight: 600;
  color: var(--ink);
}
.related-links {
  margin-top: 2rem;
  padding-top: 1.25rem;
  border-top: 1px solid #d6cfc2;
}
.related-group {
  margin-top: 0.85rem;
}
.related-group h3 {
  margin: 0 0 0.45rem;
  font-size: 0.92rem;
  color: #44403c;
}
.related-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-wrap: wrap;
  gap: 0.45rem;
}
.related-list a {
  display: inline-block;
  padding: 0.25rem 0.65rem;
  border: 1px solid #c7c0b3;
  border-radius: 999px;
  background: #f5f2eb;
  color: #1f3a60;
  text-decoration: none;
  font-size: 0.86rem;
}
.related-list a:hover,
.related-list a:focus-visible {
  background: #e9e3d5;
  text-decoration: underline;
}
.site-footer {
  border-top: 1px solid var(--border);
  background: var(--surface);
  color: var(--ink-muted);
  font-size: 0.85rem;
}
.site-footer p {
  margin: 0 0 8px;
}
.site-footer p:last-child {
  margin-bottom: 0;
}
`.trim();

/**
 * 规范化 URL 安全 slug（仅保留小写 ASCII 字母、数字与连字符，杜绝路径穿越与特殊字符）。
 */
export function normalizeSlug(raw: string): string {
  const stripped = raw
    .trim()
    .replace(/^(?:unit|regime|story|place):/i, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (!stripped) {
    throw new Error(`无法从 "${raw}" 生成有效的 URL slug`);
  }
  return stripped;
}

/**
 * 规范化政权公开 URL slug：在 normalizeSlug 基础上剥离内部待归属前缀 `pending-`（TR-223 P2-1）。
 */
export function normalizeRegimeSlug(raw: string): string {
  const base = normalizeSlug(raw);
  const cleaned = base.replace(/^pending(?:-|$)/, '');
  if (!cleaned) {
    throw new Error(`无法从 "${raw}" 生成有效的政权 URL slug`);
  }
  return cleaned;
}

export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function escapeXml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function normalizeBaseUrl(baseUrl: string): string {
  const trimmed = baseUrl.trim();
  return trimmed.endsWith('/') ? trimmed : `${trimmed}/`;
}

export function normalizeSiteBase(siteBase: string): string {
  const trimmed = siteBase.trim();
  const withLeading = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return withLeading.endsWith('/') ? withLeading : `${withLeading}/`;
}

/**
 * 许可与再分发门禁：过滤任何显式标为 redistributable: false 的条目，绝不倾倒进静态摘要页。
 */
export function filterRedistributable<T extends { redistributable?: boolean }>(
  items: readonly T[],
): T[] {
  return items.filter((item) => item.redistributable !== false);
}

export function formatHistoricalYear(year: number): string {
  if (year < 0) return `前 ${Math.abs(year)} 年`;
  return `${year} 年`;
}

export function formatYearRange(
  start: number | null | undefined,
  end: number | null | undefined,
): string {
  if (start == null && end == null) return '—';
  const a = start != null ? formatHistoricalYear(start) : '起年不详';
  const b = end != null ? formatHistoricalYear(end) : '迄年不详';
  return start === end && start != null ? a : `${a} – ${b}`;
}

export function pickReferenceYear(
  vf: number | null | undefined,
  vt: number | null | undefined,
): number {
  const start = vf ?? 955;
  const end = vt ?? start + 1;
  if (start <= 1111 && 1111 < end) return 1111;
  if (start <= 955 && 955 < end) return 955;
  if (start <= 1070 && 1070 < end) return 1070;
  return start;
}

export function buildPlaceDeepLink(
  siteBase: string,
  unitId: string,
  year: number,
  seat?: { lng: number; lat: number } | null,
): string {
  const base = normalizeSiteBase(siteBase);
  const params = new URLSearchParams({
    m: 'place',
    t: String(year),
    entity: unitId,
  });
  if (isUsableSeat(seat)) {
    params.set('c', `${seat.lng.toFixed(5)},${seat.lat.toFixed(5)}`);
    params.set('z', '8.2');
  }
  return `${base}?${params.toString()}`;
}

export function buildRegimeDeepLink(siteBase: string, year: number): string {
  const base = normalizeSiteBase(siteBase);
  // `m` only accepts place/period/story/route/compare (src/map/url.ts parseModeParam);
  // the default explore view is the absence of `m`, so only the year is passed.
  const params = new URLSearchParams({
    t: String(year),
  });
  return `${base}?${params.toString()}`;
}

export function buildStoryDeepLink(
  siteBase: string,
  storyId: string,
  chapterOneBased: number = 1,
): string {
  const base = normalizeSiteBase(siteBase);
  const params = new URLSearchParams({
    m: 'story',
    story: storyId,
    ch: String(Math.max(1, Math.floor(chapterOneBased))),
  });
  return `${base}?${params.toString()}`;
}

/**
 * 从公开发布的 unit-index.json 选取稳定、可复现的政区摘要集合：
 * 1) 始终包含 MVP 核心示例地名（钱塘/杭州、山阴/绍兴、开封）；
 * 2) 每个具有今地对应（placeId）且含已核验隶属链（parents）的现代政区选取 1 个代表性历史政区；
 * 绝不把全部原始 TGAZ 节点倾倒到静态页。
 */
export function selectPlaceEntries(unitIndex: UnitIndex): PlaceSelectionItem[] {
  const selected = new Map<string, PlaceSelectionItem>();
  const usedSlugs = new Set<string>();

  const addUnit = (unitId: string, entry: UnitIndexEntry) => {
    if (selected.has(unitId)) return;
    const slug = normalizeSlug(unitId);
    if (usedSlugs.has(slug)) return;
    usedSlugs.add(slug);
    const fallback = FEATURED_PLACE_MODERN_FALLBACK[unitId];
    const resolvedPlaceId = entry.placeId ?? fallback?.placeId ?? null;
    const modernName =
      resolvedPlaceId && unitIndex.places[resolvedPlaceId]
        ? unitIndex.places[resolvedPlaceId]!.name
        : (fallback?.name ?? null);
    selected.set(unitId, {
      unitId,
      slug,
      entry,
      refYear: pickReferenceYear(entry.vf, entry.vt),
      modernName,
      disambiguator: null,
    });
  };

  for (const featuredId of FEATURED_PLACE_UNIT_IDS) {
    const entry = unitIndex.units[featuredId];
    if (entry && entry.name) {
      addUnit(featuredId, entry);
    }
  }

  // Group eligible units by placeId and pick the most informative representative per modern place.
  const byPlaceId = new Map<string, Array<{ unitId: string; entry: UnitIndexEntry }>>();
  for (const [unitId, entry] of Object.entries(unitIndex.units)) {
    if (!entry || !entry.name || !entry.placeId) continue;
    if (!unitIndex.places[entry.placeId]) continue;
    if (!Array.isArray(entry.parents) || entry.parents.length === 0) continue;
    const list = byPlaceId.get(entry.placeId) ?? [];
    list.push({ unitId, entry });
    byPlaceId.set(entry.placeId, list);
  }

  const sortedPlaceIds = Array.from(byPlaceId.keys()).sort((a, b) => a.localeCompare(b));
  for (const placeId of sortedPlaceIds) {
    const candidates = byPlaceId.get(placeId)!;
    candidates.sort((a, b) => {
      const aMvp = (a.entry.vf ?? 9999) <= 1279 && (a.entry.vt ?? -9999) >= 907 ? 1 : 0;
      const bMvp = (b.entry.vf ?? 9999) <= 1279 && (b.entry.vt ?? -9999) >= 907 ? 1 : 0;
      if (aMvp !== bMvp) return bMvp - aMvp;
      const aParents = a.entry.parents?.length ?? 0;
      const bParents = b.entry.parents?.length ?? 0;
      if (aParents !== bParents) return bParents - aParents;
      return a.unitId.localeCompare(b.unitId);
    });
    const best = candidates[0];
    if (best) {
      addUnit(best.unitId, best.entry);
    }
  }

  const items = Array.from(selected.values()).sort((a, b) => a.slug.localeCompare(b.slug));
  const nameCounts = new Map<string, number>();
  for (const item of items) {
    nameCounts.set(item.entry.name, (nameCounts.get(item.entry.name) ?? 0) + 1);
  }
  const byNameAndDisambig = new Map<string, PlaceSelectionItem[]>();
  for (const item of items) {
    if ((nameCounts.get(item.entry.name) ?? 0) <= 1) continue;
    const baseDisambig = item.modernName
      ? `今${item.modernName}`
      : formatYearRange(item.entry.vf, item.entry.vt);
    item.disambiguator = baseDisambig;
    const key = `${item.entry.name}::${baseDisambig}`;
    const list = byNameAndDisambig.get(key) ?? [];
    list.push(item);
    byNameAndDisambig.set(key, list);
  }
  for (const list of byNameAndDisambig.values()) {
    if (list.length <= 1) continue;
    for (const item of list) {
      item.disambiguator = `${item.disambiguator} · ${formatYearRange(item.entry.vf, item.entry.vt)}`;
    }
  }
  return items;
}

export interface RelatedLinkItem {
  href: string;
  label: string;
  kind: 'place' | 'regime' | 'story';
}

export interface RelatedLinkGroup {
  heading: string;
  items: RelatedLinkItem[];
}

export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026');
}

function renderRelatedLinksHtml(groups: readonly RelatedLinkGroup[]): string {
  const nonEmpty = groups.filter((g) => g.items.length > 0);
  if (nonEmpty.length === 0) return '';
  const groupsHtml = nonEmpty
    .map((group) => {
      const itemsHtml = group.items
        .map(
          (item) =>
            `            <li><a data-related-kind="${item.kind}" href="${escapeHtml(item.href)}">${escapeHtml(item.label)}</a></li>`,
        )
        .join('\n');
      return `        <div class="related-group">
          <h3>${escapeHtml(group.heading)}</h3>
          <ul class="related-list">
${itemsHtml}
          </ul>
        </div>`;
    })
    .join('\n');
  return `\n      <section class="related-links" data-testid="related-links" aria-labelledby="related-heading">
        <h2 id="related-heading">相关历史摘要</h2>
${groupsHtml}
      </section>`;
}

function renderHtmlDocument(params: {
  title: string;
  description: string;
  canonicalUrl: string;
  baseUrl: string;
  siteBase: string;
  ogType: 'website' | 'article';
  jsonLdMain: Record<string, unknown>;
  badge: string;
  heading: string;
  bodyHtml: string;
  extraAttribution: string;
  buildKind: 'preview' | 'release';
}): string {
  const siteBase = normalizeSiteBase(params.siteBase);
  const baseUrl = normalizeBaseUrl(params.baseUrl);
  const fullTitle = `${params.title} · ${SITE_BRAND_NAME}`;
  const robotsMeta =
    params.buildKind === 'release' ? '' : '\n    <meta name="robots" content="noindex" />';
  const jsonLdPayload = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          {
            '@type': 'ListItem',
            position: 1,
            name: SITE_BRAND_NAME,
            item: baseUrl,
          },
          {
            '@type': 'ListItem',
            position: 2,
            name: params.title,
            item: params.canonicalUrl,
          },
        ],
      },
      params.jsonLdMain,
    ],
  };
  return `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(fullTitle)}</title>
    <meta name="description" content="${escapeHtml(params.description)}" />
    <meta name="ai-generated" content="true" />${robotsMeta}
    <meta property="og:title" content="${escapeHtml(fullTitle)}" />
    <meta property="og:description" content="${escapeHtml(params.description)}" />
    <meta property="og:url" content="${escapeHtml(params.canonicalUrl)}" />
    <meta property="og:type" content="${escapeHtml(params.ogType)}" />
    <meta property="og:site_name" content="${escapeHtml(SITE_BRAND_NAME)}" />
    <meta property="og:locale" content="zh_CN" />
    <link rel="canonical" href="${escapeHtml(params.canonicalUrl)}" />
    <link rel="icon" type="image/svg+xml" href="${escapeHtml(siteBase)}favicon.svg" />
    <script type="application/ld+json">${serializeJsonLd(jsonLdPayload)}</script>
    <style>${STATIC_PAGE_CSS}</style>
  </head>
  <body>
    <header class="site-header">
      <div class="site-header-inner">
        <nav class="site-nav" aria-label="站点导航">
          <a class="site-brand" href="${escapeHtml(siteBase)}">${escapeHtml(SITE_BRAND_NAME)}</a>
          <a href="${escapeHtml(siteBase)}">返回交互式主地图</a>
        </nav>
      </div>
    </header>
    <main class="page-main">
      <p class="page-badge">${escapeHtml(params.badge)}</p>
      <h1>${escapeHtml(params.heading)}</h1>
${params.bodyHtml}
    </main>
    <footer class="site-footer">
      <div class="site-footer-inner">
        <p>${escapeHtml(params.extraAttribution)}</p>
        <p data-attribution="eras">${escapeHtml(ERAS_ATTRIBUTION_TEXT)}</p>
      </div>
    </footer>
  </body>
</html>
`;
}

export interface RegimeMapOverlap {
  overlaps: boolean;
  entryYear: number | null;
}

/**
 * 判断政权存续时段 [minYear, maxYear] 与本站地图覆盖范围 [907, 1368] 是否有交集。
 * 有交集时返回交集起始年（必落在 [907, 1368] 内）；无交集返回 { overlaps: false, entryYear: null }。
 */
export function getRegimeMapOverlap(minYear: number, maxYear: number): RegimeMapOverlap {
  if (!Number.isFinite(minYear) || !Number.isFinite(maxYear)) {
    return { overlaps: false, entryYear: null };
  }
  const start = Math.min(minYear, maxYear);
  const end = Math.max(minYear, maxYear);
  if (start > MAP_YEAR_MAX || end < MAP_YEAR_MIN) {
    return { overlaps: false, entryYear: null };
  }
  const entryYear = Math.max(MAP_YEAR_MIN, Math.min(MAP_YEAR_MAX, start));
  return { overlaps: true, entryYear };
}

function doubtDisplayText(item: ReviewDoubtItem): string {
  return item.userNote && item.userNote.trim() !== '' ? item.userNote.trim() : item.rationale;
}

function renderDoubtNoticeHtml(item: ReviewDoubtItem): string {
  return `      <div class="doubt-notice" role="note" data-review-status="doubt" data-entity-id="${escapeHtml(item.entityId)}">
        <span class="doubt-badge">待复核 / 存疑</span>${escapeHtml(doubtDisplayText(item))}
      </div>`;
}

function indexDoubtItems(items: readonly ReviewDoubtItem[]): Map<string, ReviewDoubtItem> {
  const map = new Map<string, ReviewDoubtItem>();
  for (const item of items) {
    if (item && typeof item.entityId === 'string' && item.entityId.trim() !== '') {
      map.set(item.entityId.trim(), item);
    }
  }
  return map;
}

/**
 * 1. 生成政区 / 地名摘要页（/place/<slug>/index.html）
 * 复用 src/a11y/table-views.ts 的 buildUnitLineageTable 纯构建函数。
 */
export function renderPlacePageHtml(params: {
  item: PlaceSelectionItem;
  unitIndex: UnitIndex;
  baseUrl: string;
  siteBase: string;
  buildKind: 'preview' | 'release';
  doubtItem?: ReviewDoubtItem | null;
  relatedLinks?: readonly RelatedLinkGroup[];
  disambiguator?: string | null;
}): string {
  const {
    item,
    unitIndex,
    baseUrl,
    siteBase,
    buildKind,
    doubtItem = null,
    relatedLinks = [],
  } = params;
  const store = createLookupStore(unitIndex, []);
  const lookupResult = lookupEntity(store, { id: item.unitId, t: item.refYear });
  const lineageTable = buildUnitLineageTable(item.unitId, item.refYear, lookupResult, unitIndex);
  const deepLink = buildPlaceDeepLink(siteBase, item.unitId, item.refYear, item.entry.seat);
  const canonicalUrl = `${normalizeBaseUrl(baseUrl)}place/${item.slug}/`;
  const levelLabel =
    (item.entry.level && LEVEL_LABELS[item.entry.level]) || item.entry.level || '政区';
  // 地名存续区间为左闭右开 [vf, vt)，展示为闭区间（右端点 vt - 1），与沿革表 formatYearSpan 一致。
  const spanLabel = formatYearRange(
    item.entry.vf,
    item.entry.vt != null ? item.entry.vt - 1 : item.entry.vt,
  );
  const description = item.modernName
    ? `${item.entry.name}（今${item.modernName}）历史建置沿革摘要，存续年代 ${spanLabel}，支持直达中国历史地图交互查看。`
    : `${item.entry.name}历史建置沿革摘要，存续年代 ${spanLabel}，支持直达中国历史地图交互查看。`;

  const rowsHtml =
    lineageTable.rows.length > 0
      ? lineageTable.rows
          .map(
            (row) => `            <tr>
              <th scope="row">${escapeHtml(row.name)}</th>
              <td>${escapeHtml(row.level)}</td>
              <td>${escapeHtml(row.span)}</td>
              <td>${escapeHtml(row.affiliation)}</td>
              <td>${escapeHtml(row.note)}</td>
            </tr>`,
          )
          .join('\n')
      : `            <tr>
              <td colspan="5">${escapeHtml(lineageTable.emptyMessage ?? '暂无可核验的建置沿革记录。')}</td>
            </tr>`;

  const doubtHtml = doubtItem ? `\n${renderDoubtNoticeHtml(doubtItem)}` : '';
  const bodyHtml = `      <p class="lead">本页展示「${escapeHtml(item.entry.name)}」在已公开政区索引中的建置沿革与参考年隶属摘要。</p>${doubtHtml}
      <dl class="meta-list">
        <div><dt>政区层级</dt><dd>${escapeHtml(levelLabel)}</dd></div>
        <div><dt>存续年代</dt><dd>${escapeHtml(spanLabel)}</dd></div>
        <div><dt>今地对应</dt><dd>${escapeHtml(item.modernName ?? '未对应单一今政区')}</dd></div>
        <div><dt>参考年份</dt><dd>${escapeHtml(formatHistoricalYear(item.refYear))}</dd></div>
      </dl>
      <div class="cta-row">
        <a class="cta-link" href="${escapeHtml(deepLink)}">在主地图中查看「${escapeHtml(item.entry.name)}」</a>
      </div>
      <section aria-labelledby="lineage-heading">
        <h2 id="lineage-heading">建置沿革表</h2>
        <div class="table-wrap" tabindex="0" role="region" aria-label="${escapeHtml(lineageTable.caption)}">
          <table>
            <caption>${escapeHtml(lineageTable.caption)}</caption>
            <thead>
              <tr>
                ${lineageTable.columns.map((col) => `<th scope="col">${escapeHtml(col)}</th>`).join('')}
              </tr>
            </thead>
            <tbody>
${rowsHtml}
            </tbody>
          </table>
        </div>
      </section>${renderRelatedLinksHtml(relatedLinks)}`;

  const disambig = params.disambiguator ?? item.disambiguator ?? null;
  const displayName = disambig ? `${item.entry.name}（${disambig}）` : item.entry.name;
  const heading = disambig
    ? `${item.entry.name}（${disambig} · 建置沿革摘要）`
    : `${item.entry.name}（建置沿革摘要）`;

  const placeJsonLd: Record<string, unknown> = {
    '@type': 'Place',
    name: displayName,
    description,
    url: canonicalUrl,
    ...(isUsableSeat(item.entry.seat)
      ? {
          geo: {
            '@type': 'GeoCoordinates',
            latitude: item.entry.seat.lat,
            longitude: item.entry.seat.lng,
          },
        }
      : {}),
  };

  return renderHtmlDocument({
    title: `${displayName}建置沿革`,
    description,
    canonicalUrl,
    baseUrl,
    siteBase,
    ogType: 'website',
    jsonLdMain: placeJsonLd,
    badge: '政区与地名摘要',
    heading,
    bodyHtml,
    extraAttribution:
      '政区名称与隶属索引来自公开发布的 admin 数据包（CC BY-NC-SA 4.0，含 TGAZ 地名志与 geoBoundaries CHN-ADM2 现代县级底图）。',
    buildKind,
  });
}

/**
 * 2. 生成政权摘要页（/regime/<slug>/index.html）
 * 严格遵循 DATA §1.2 许可隔离：所有年号名放在独立 <span class="era-name" data-era-name="..."> 元素中，
 * 不与 NC 叙述正文混写在同一文本段。
 */
export function renderRegimePageHtml(params: {
  regime: EraRegimeRecord;
  slug: string;
  regimeEras: readonly EraEntryRecord[];
  rulerMap: ReadonlyMap<string, string>;
  baseUrl: string;
  siteBase: string;
  buildKind: 'preview' | 'release';
  doubtItem?: ReviewDoubtItem | null;
  relatedLinks?: readonly RelatedLinkGroup[];
  disambiguator?: string | null;
}): string {
  const {
    regime,
    slug,
    regimeEras,
    rulerMap,
    baseUrl,
    siteBase,
    buildKind,
    doubtItem = null,
    relatedLinks = [],
  } = params;
  const sortedEras = [...regimeEras].sort(
    (a, b) => a.startYear - b.startYear || a.id.localeCompare(b.id),
  );
  const minYear = sortedEras[0]?.startYear ?? 955;
  const maxYear = sortedEras.reduce((acc, e) => Math.max(acc, e.endYear), minYear);
  const overlap = getRegimeMapOverlap(minYear, maxYear);
  const canonicalUrl = `${normalizeBaseUrl(baseUrl)}regime/${slug}/`;
  const spanLabel = formatYearRange(minYear, maxYear);
  const description = overlap.overlaps
    ? `${regime.name}政权年号与纪年摘要表，收录 ${sortedEras.length} 条真实纪年记录（${spanLabel}），可直达中国历史地图对应年份。`
    : `${regime.name}政权年号与纪年摘要表，收录 ${sortedEras.length} 条真实纪年记录（${spanLabel}）；该政权存续时段超出本站 ${MAP_YEAR_MIN}–${MAP_YEAR_MAX} 地图覆盖范围，本页仅提供纪年摘要。`;

  const rowsHtml = sortedEras
    .map((era) => {
      const rulerName = (era.rulerId && rulerMap.get(era.rulerId)) || '—';
      const firstNo = era.firstYearNumber != null ? `第 ${era.firstYearNumber} 年起` : '元年起';
      const conf = (era.confidence && CONFIDENCE_LABELS[era.confidence]) || '—';
      return `            <tr>
              <th scope="row"><span class="era-name" data-era-id="${escapeHtml(era.id)}" data-era-name="${escapeHtml(era.name)}">${escapeHtml(era.name)}</span></th>
              <td>${escapeHtml(rulerName)}</td>
              <td>${escapeHtml(formatYearRange(era.startYear, era.endYear))}</td>
              <td>${escapeHtml(firstNo)}</td>
              <td>${escapeHtml(conf)}</td>
            </tr>`;
    })
    .join('\n');

  const doubtHtml = doubtItem ? `\n${renderDoubtNoticeHtml(doubtItem)}` : '';
  const chronologyNote = REGIME_CHRONOLOGY_NOTES[regime.id] ?? null;
  const chronologyNoteHtml = chronologyNote
    ? `\n      <p class="range-notice" data-regime-chronology-note="true">${escapeHtml(chronologyNote)}</p>`
    : '';
  const mapEntryMetaHtml =
    overlap.overlaps && overlap.entryYear !== null
      ? `<div><dt>地图入口年份</dt><dd>${escapeHtml(formatHistoricalYear(overlap.entryYear))}</dd></div>`
      : `<div><dt>地图覆盖范围</dt><dd>超出 ${MAP_YEAR_MIN}–${MAP_YEAR_MAX} 范围</dd></div>`;
  const ctaSectionHtml =
    overlap.overlaps && overlap.entryYear !== null
      ? `      <div class="cta-row">
        <a class="cta-link" href="${escapeHtml(buildRegimeDeepLink(siteBase, overlap.entryYear))}">在互动地图中打开 ${escapeHtml(formatHistoricalYear(overlap.entryYear))}</a>
      </div>`
      : `      <p class="range-notice" data-range-out-of-bounds="true">该政权存续时段（${escapeHtml(spanLabel)}）超出本站 ${MAP_YEAR_MIN}–${MAP_YEAR_MAX} 地图覆盖范围，本页仅提供纪年摘要。</p>
      <div class="cta-row">
        <a class="home-link" href="${escapeHtml(normalizeSiteBase(siteBase))}">返回地图首页（${MAP_YEAR_MIN}–${MAP_YEAR_MAX}）</a>
      </div>`;

  const bodyHtml = `      <p class="lead">本页汇总「${escapeHtml(regime.name)}」在公开纪年数据包中的年号与公元起止对照，共收录 ${sortedEras.length} 条记录。</p>${doubtHtml}
      <dl class="meta-list">
        <div><dt>政权名称</dt><dd>${escapeHtml(regime.name)}</dd></div>
        <div><dt>纪年跨度</dt><dd>${escapeHtml(spanLabel)}</dd></div>
        <div><dt>收录年号/纪年条目</dt><dd>${sortedEras.length} 条</dd></div>
        ${mapEntryMetaHtml}
      </dl>${chronologyNoteHtml}
${ctaSectionHtml}
      <section aria-labelledby="regime-eras-heading">
        <h2 id="regime-eras-heading">年号与纪年对照表</h2>
        <div class="table-wrap" tabindex="0" role="region" aria-label="${escapeHtml(regime.name)}年号纪年表">
          <table>
            <caption>${escapeHtml(regime.name)}年号纪年表（${escapeHtml(spanLabel)}）</caption>
            <thead>
              <tr>
                <th scope="col">年号 / 纪年</th>
                <th scope="col">君主</th>
                <th scope="col">起止公元年</th>
                <th scope="col">起始年序</th>
                <th scope="col">置信度</th>
              </tr>
            </thead>
            <tbody>
${rowsHtml}
            </tbody>
          </table>
        </div>
      </section>${renderRelatedLinksHtml(relatedLinks)}`;

  const disambig = params.disambiguator ?? null;
  const displayName = disambig ? `${regime.name}（${disambig}）` : regime.name;
  const heading = disambig
    ? `${regime.name}（${disambig} · 政权与年号纪年摘要）`
    : `${regime.name}（政权与年号纪年摘要）`;

  const regimeJsonLd: Record<string, unknown> = {
    '@type': 'Article',
    headline: heading,
    description,
    url: canonicalUrl,
    inLanguage: 'zh-CN',
    about: {
      '@type': 'Thing',
      name: displayName,
    },
  };

  return renderHtmlDocument({
    title: `${displayName}年号纪年`,
    description,
    canonicalUrl,
    baseUrl,
    siteBase,
    ogType: 'article',
    jsonLdMain: regimeJsonLd,
    badge: '政权与纪年摘要',
    heading,
    bodyHtml,
    extraAttribution:
      '本页政权纪年表格独立呈现 eras 数据包（CC BY-SA 4.0）条目，与 NC 叙述正文隔离展示。',
    buildKind,
  });
}

/**
 * 3. 生成专题故事摘要页（/story/<id>/index.html）
 */
export function renderStoryPageHtml(params: {
  story: StoryRecord;
  slug: string;
  baseUrl: string;
  siteBase: string;
  buildKind: 'preview' | 'release';
  doubtMap?: ReadonlyMap<string, ReviewDoubtItem>;
  relatedLinks?: readonly RelatedLinkGroup[];
}): string {
  const { story, slug, baseUrl, siteBase, buildKind, doubtMap, relatedLinks = [] } = params;
  const chapters = filterRedistributable(story.chapters ?? []);
  const deepLink = buildStoryDeepLink(siteBase, story.id, 1);
  const canonicalUrl = `${normalizeBaseUrl(baseUrl)}story/${slug}/`;
  const years = chapters.map((c) => c.t).filter((y) => Number.isFinite(y));
  const spanLabel =
    years.length > 0 ? formatYearRange(Math.min(...years), Math.max(...years)) : '—';
  const description = `${story.title}——中国历史地图专题摘要，共 ${chapters.length} 章（${spanLabel}），支持直达专题模式逐章阅读。`;

  const storyDoubt = doubtMap?.get(`story:${story.id}`) ?? null;
  const chapterDoubtCount = chapters.reduce(
    (acc, ch) => acc + (doubtMap?.has(`story:${story.id}:${ch.id}`) ? 1 : 0),
    0,
  );
  const storyDoubtNoticeHtml = storyDoubt
    ? `\n${renderDoubtNoticeHtml(storyDoubt)}`
    : chapterDoubtCount > 0
      ? `\n      <div class="doubt-notice" role="note" data-review-status="doubt" data-entity-id="story:${escapeHtml(story.id)}">
        <span class="doubt-badge">待复核 / 存疑</span>本专题包含 ${chapterDoubtCount} 章尚待复核的存疑内容（详见下表标注），请勿与已核验通过条目混同。
      </div>`
      : '';

  const rowsHtml =
    chapters.length > 0
      ? chapters
          .map((ch, idx) => {
            const chLink = buildStoryDeepLink(siteBase, story.id, idx + 1);
            const chDoubt = doubtMap?.get(`story:${story.id}:${ch.id}`) ?? null;
            const chDoubtHtml = chDoubt
              ? `<div class="doubt-chapter-note" data-review-status="doubt" data-entity-id="${escapeHtml(chDoubt.entityId)}"><span class="doubt-badge">待复核 / 存疑</span>${escapeHtml(doubtDisplayText(chDoubt))}</div>`
              : '';
            return `            <tr>
              <th scope="row">第 ${idx + 1} 章</th>
              <td>${escapeHtml(formatHistoricalYear(ch.t))}</td>
              <td>${escapeHtml(ch.title)}</td>
              <td>${escapeHtml(ch.text)}${chDoubtHtml}</td>
              <td><a href="${escapeHtml(chLink)}">打开本章</a></td>
            </tr>`;
          })
          .join('\n')
      : `            <tr>
              <td colspan="5">该专题暂无可公开展示的章节。</td>
            </tr>`;

  const badge = story.aiGenerated ? '历史专题摘要 · AI 生成' : '历史专题摘要';
  const bodyHtml = `      <p class="lead">本页为历史专题「${escapeHtml(story.title)}」的静态章节摘要，共 ${chapters.length} 章，涵盖 ${escapeHtml(spanLabel)}。</p>${storyDoubtNoticeHtml}
      <div class="cta-row">
        <a class="cta-link" href="${escapeHtml(deepLink)}">在主地图专题模式中阅读</a>
      </div>
      <section aria-labelledby="story-chapters-heading">
        <h2 id="story-chapters-heading">章节一览</h2>
        <div class="table-wrap" tabindex="0" role="region" aria-label="${escapeHtml(story.title)}章节一览表">
          <table>
            <caption>${escapeHtml(story.title)}章节一览</caption>
            <thead>
              <tr>
                <th scope="col">章序</th>
                <th scope="col">年份</th>
                <th scope="col">章节标题</th>
                <th scope="col">内容摘要</th>
                <th scope="col">地图入口</th>
              </tr>
            </thead>
            <tbody>
${rowsHtml}
            </tbody>
          </table>
        </div>
      </section>${renderRelatedLinksHtml(relatedLinks)}`;

  const storyJsonLd: Record<string, unknown> = {
    '@type': 'Article',
    headline: story.title,
    description,
    url: canonicalUrl,
    inLanguage: 'zh-CN',
  };

  return renderHtmlDocument({
    title: story.title,
    description,
    canonicalUrl,
    baseUrl,
    siteBase,
    ogType: 'article',
    jsonLdMain: storyJsonLd,
    badge,
    heading: story.title,
    bodyHtml,
    extraAttribution:
      '本专题摘要来自公开发布的 core 数据包（CC BY-NC 4.0）；专题正文为 AI 生成，以公开史料与研究注释为据，不与 eras 数据包合并改编。',
    buildKind,
  });
}

/**
 * 生成站点根目录 sitemap.xml（含首页与全部静态摘要页 URL）。
 */
export function renderSitemapXml(baseUrl: string, relativePaths: readonly string[]): string {
  const normalizedBase = normalizeBaseUrl(baseUrl);
  const uniquePaths = Array.from(
    new Set(
      relativePaths.map((p) => {
        const clean = p.replace(/^\/+/, '');
        return clean === '' ? '' : clean.endsWith('/') ? clean : `${clean}/`;
      }),
    ),
  ).sort((a, b) => {
    if (a === '') return -1;
    if (b === '') return 1;
    return a.localeCompare(b);
  });

  const urlNodes = uniquePaths
    .map((rel) => {
      const loc = `${normalizedBase}${rel}`;
      return `  <url>\n    <loc>${escapeXml(loc)}</loc>\n  </url>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urlNodes}
</urlset>
`;
}

function readJsonIfExists<T>(filePath: string): T | null {
  if (!existsSync(filePath)) return null;
  try {
    return JSON.parse(readFileSync(filePath, 'utf8')) as T;
  } catch {
    return null;
  }
}

function writePageFile(filePath: string, html: string): void {
  mkdirSync(resolve(filePath, '..'), { recursive: true });
  writeFileSync(filePath, html, 'utf8');
}

export function generateStaticPages(options: StaticPagesOptions): StaticPagesSummary {
  const outDir = resolve(options.outDir);
  const dataDir = resolve(options.dataDir ?? 'public/data');
  const baseUrl = normalizeBaseUrl(options.baseUrl ?? DEFAULT_BASE_URL);
  const siteBase = normalizeSiteBase(options.siteBase ?? DEFAULT_SITE_BASE);
  const buildKind =
    options.buildKind ?? (process.env.BUILD_KIND === 'release' ? 'release' : 'preview');

  mkdirSync(outDir, { recursive: true });

  const doubtBundleFromData = readJsonIfExists<ReviewDoubtBundle>(
    join(dataDir, 'core', 'review-doubt.json'),
  );
  const resolvedReviewRootDir = options.reviewRootDir ?? ROOT_DIR;
  const doubtMap: ReadonlyMap<string, ReviewDoubtItem> =
    options.doubtMap ??
    (doubtBundleFromData && Array.isArray(doubtBundleFromData.items)
      ? indexDoubtItems(doubtBundleFromData.items)
      : indexDoubtItems(buildReviewDoubtBundle(resolvedReviewRootDir).items));

  const relativeUrls: string[] = [''];
  // Pass 1: collect all actually-generated place, regime, and story records so cross-links
  // strictly reference generated pages (guaranteed 0 dead links).
  const unitIndex = readJsonIfExists<UnitIndex>(join(dataDir, 'admin', 'unit-index.json'));
  const selectedPlaces: PlaceSelectionItem[] =
    unitIndex && unitIndex.units && unitIndex.places ? selectPlaceEntries(unitIndex) : [];

  const erasBundle = readJsonIfExists<ErasBundleData>(join(dataDir, 'eras', 'eras.json'));
  const rulerMap = new Map<string, string>();
  interface PreparedRegime {
    regime: EraRegimeRecord;
    slug: string;
    regimeEras: EraEntryRecord[];
    minYear: number;
    maxYear: number;
    overlap: RegimeMapOverlap;
    disambiguator: string | null;
  }
  const preparedRegimes: PreparedRegime[] = [];
  if (erasBundle && Array.isArray(erasBundle.regimes) && Array.isArray(erasBundle.eras)) {
    for (const ruler of erasBundle.rulers ?? []) {
      if (ruler && ruler.id && ruler.name) {
        rulerMap.set(ruler.id, ruler.name);
      }
    }
    const redistributableEras = filterRedistributable(erasBundle.eras);
    const erasByRegime = new Map<string, EraEntryRecord[]>();
    for (const era of redistributableEras) {
      if (!era || !era.regimeId || !era.name) continue;
      const list = erasByRegime.get(era.regimeId) ?? [];
      list.push(era);
      erasByRegime.set(era.regimeId, list);
    }

    const usedRegimeSlugs = new Set<string>();
    const regimes = filterRedistributable(erasBundle.regimes).sort((a, b) =>
      a.id.localeCompare(b.id),
    );
    for (const regime of regimes) {
      if (!regime || !regime.id || !regime.name) continue;
      const regimeEras = erasByRegime.get(regime.id);
      if (!regimeEras || regimeEras.length === 0) continue;
      const slug = normalizeRegimeSlug(regime.id);
      if (usedRegimeSlugs.has(slug)) continue;
      usedRegimeSlugs.add(slug);
      const sortedEras = [...regimeEras].sort(
        (a, b) => a.startYear - b.startYear || a.id.localeCompare(b.id),
      );
      const minYear = sortedEras[0]?.startYear ?? 955;
      const maxYear = sortedEras.reduce((acc, e) => Math.max(acc, e.endYear), minYear);
      const overlap = getRegimeMapOverlap(minYear, maxYear);
      preparedRegimes.push({
        regime,
        slug,
        regimeEras,
        minYear,
        maxYear,
        overlap,
        disambiguator: null,
      });
    }
    const regimeNameCounts = new Map<string, number>();
    for (const pr of preparedRegimes) {
      regimeNameCounts.set(pr.regime.name, (regimeNameCounts.get(pr.regime.name) ?? 0) + 1);
    }
    for (const pr of preparedRegimes) {
      if ((regimeNameCounts.get(pr.regime.name) ?? 0) > 1) {
        pr.disambiguator = formatYearRange(pr.minYear, pr.maxYear);
      }
    }
  }

  const storiesBundle = readJsonIfExists<StoriesBundleData>(join(dataDir, 'core', 'stories.json'));
  interface PreparedStory {
    story: StoryRecord;
    slug: string;
    minYear: number;
    maxYear: number;
    searchText: string;
  }
  const preparedStories: PreparedStory[] = [];
  if (storiesBundle && Array.isArray(storiesBundle.stories)) {
    const stories = filterRedistributable(storiesBundle.stories)
      .filter((s) => s && s.id && s.title && !EXCLUDED_STORY_IDS.has(s.id))
      .sort((a, b) => a.id.localeCompare(b.id));
    const usedStorySlugs = new Set<string>();
    for (const story of stories) {
      const slug = normalizeSlug(story.id);
      if (usedStorySlugs.has(slug)) continue;
      usedStorySlugs.add(slug);
      const chapters = filterRedistributable(story.chapters ?? []);
      const years = chapters.map((c) => c.t).filter((y) => Number.isFinite(y));
      const minYear = years.length > 0 ? Math.min(...years) : MAP_YEAR_MIN;
      const maxYear = years.length > 0 ? Math.max(...years) : MAP_YEAR_MAX;
      const searchText = [story.title, ...chapters.map((c) => `${c.title} ${c.text}`)].join(' ');
      preparedStories.push({ story, slug, minYear, maxYear, searchText });
    }
  }

  const featuredPlaceSet = new Set(FEATURED_PLACE_UNIT_IDS);
  const rangesOverlap = (aStart: number, aEnd: number, bStart: number, bEnd: number): boolean =>
    Math.min(aStart, aEnd) <= Math.max(bStart, bEnd) &&
    Math.max(aStart, aEnd) >= Math.min(bStart, bEnd);
  const placeStem = (name: string): string => name.replace(/(县|州|府|军|监|路|省|道)$/, '').trim();

  const buildPlaceRelatedLinks = (item: PlaceSelectionItem): RelatedLinkGroup[] => {
    const pStart = item.entry.vf ?? item.refYear;
    const pEnd = item.entry.vt ?? item.refYear;
    const stem = placeStem(item.entry.name);
    const matchedRegimes = preparedRegimes
      .filter((r) => rangesOverlap(pStart, pEnd, r.minYear, r.maxYear))
      .sort((a, b) => {
        const aContainsRef = a.minYear <= item.refYear && item.refYear <= a.maxYear ? 1 : 0;
        const bContainsRef = b.minYear <= item.refYear && item.refYear <= b.maxYear ? 1 : 0;
        if (bContainsRef !== aContainsRef) return bContainsRef - aContainsRef;
        if (a.overlap.overlaps !== b.overlap.overlaps) return a.overlap.overlaps ? -1 : 1;
        return a.minYear - b.minYear || a.slug.localeCompare(b.slug);
      })
      .slice(0, 6)
      .map((r): RelatedLinkItem => ({
        href: `${siteBase}regime/${r.slug}/`,
        label: r.regime.name,
        kind: 'regime',
      }));

    const matchedStories = preparedStories
      .filter(
        (s) =>
          rangesOverlap(pStart, pEnd, s.minYear, s.maxYear) ||
          s.searchText.includes(item.entry.name) ||
          (stem.length >= 2 && s.searchText.includes(stem)),
      )
      .sort((a, b) => {
        const aMention =
          a.searchText.includes(item.entry.name) ||
          (stem.length >= 2 && a.searchText.includes(stem))
            ? 1
            : 0;
        const bMention =
          b.searchText.includes(item.entry.name) ||
          (stem.length >= 2 && b.searchText.includes(stem))
            ? 1
            : 0;
        if (bMention !== aMention) return bMention - aMention;
        return a.slug.localeCompare(b.slug);
      })
      .slice(0, 3)
      .map((s): RelatedLinkItem => ({
        href: `${siteBase}story/${s.slug}/`,
        label: s.story.title,
        kind: 'story',
      }));

    const groups: RelatedLinkGroup[] = [];
    if (matchedRegimes.length > 0) groups.push({ heading: '同期政权纪年', items: matchedRegimes });
    if (matchedStories.length > 0) groups.push({ heading: '相关历史专题', items: matchedStories });
    return groups;
  };

  const buildRegimeRelatedLinks = (pr: PreparedRegime): RelatedLinkGroup[] => {
    const matchedPlaces = selectedPlaces
      .filter((p) => {
        const pStart = p.entry.vf ?? p.refYear;
        const pEnd = p.entry.vt ?? p.refYear;
        return rangesOverlap(pStart, pEnd, pr.minYear, pr.maxYear);
      })
      .sort((a, b) => {
        const aFeat = featuredPlaceSet.has(a.unitId) ? 1 : 0;
        const bFeat = featuredPlaceSet.has(b.unitId) ? 1 : 0;
        if (bFeat !== aFeat) return bFeat - aFeat;
        const aDist = Math.abs(a.refYear - pr.minYear);
        const bDist = Math.abs(b.refYear - pr.minYear);
        if (aDist !== bDist) return aDist - bDist;
        return a.slug.localeCompare(b.slug);
      })
      .slice(0, 6)
      .map((p): RelatedLinkItem => ({
        href: `${siteBase}place/${p.slug}/`,
        label: p.entry.name,
        kind: 'place',
      }));

    const matchedStories = preparedStories
      .filter(
        (s) =>
          rangesOverlap(pr.minYear, pr.maxYear, s.minYear, s.maxYear) ||
          (pr.regime.name.length >= 2 && s.searchText.includes(pr.regime.name)),
      )
      .sort((a, b) => {
        const aMention =
          pr.regime.name.length >= 2 && a.searchText.includes(pr.regime.name) ? 1 : 0;
        const bMention =
          pr.regime.name.length >= 2 && b.searchText.includes(pr.regime.name) ? 1 : 0;
        if (bMention !== aMention) return bMention - aMention;
        return a.slug.localeCompare(b.slug);
      })
      .slice(0, 3)
      .map((s): RelatedLinkItem => ({
        href: `${siteBase}story/${s.slug}/`,
        label: s.story.title,
        kind: 'story',
      }));

    const groups: RelatedLinkGroup[] = [];
    if (matchedPlaces.length > 0) groups.push({ heading: '同期政区沿革', items: matchedPlaces });
    if (matchedStories.length > 0) groups.push({ heading: '相关历史专题', items: matchedStories });
    return groups;
  };

  const buildStoryRelatedLinks = (ps: PreparedStory): RelatedLinkGroup[] => {
    const matchedRegimes = preparedRegimes
      .filter(
        (r) =>
          rangesOverlap(r.minYear, r.maxYear, ps.minYear, ps.maxYear) ||
          (r.regime.name.length >= 2 && ps.searchText.includes(r.regime.name)),
      )
      .sort((a, b) => {
        const aMention = a.regime.name.length >= 2 && ps.searchText.includes(a.regime.name) ? 1 : 0;
        const bMention = b.regime.name.length >= 2 && ps.searchText.includes(b.regime.name) ? 1 : 0;
        if (bMention !== aMention) return bMention - aMention;
        if (a.overlap.overlaps !== b.overlap.overlaps) return a.overlap.overlaps ? -1 : 1;
        return a.minYear - b.minYear || a.slug.localeCompare(b.slug);
      })
      .slice(0, 6)
      .map((r): RelatedLinkItem => ({
        href: `${siteBase}regime/${r.slug}/`,
        label: r.regime.name,
        kind: 'regime',
      }));

    const matchedPlaces = selectedPlaces
      .filter((p) => {
        const pStart = p.entry.vf ?? p.refYear;
        const pEnd = p.entry.vt ?? p.refYear;
        const stem = placeStem(p.entry.name);
        return (
          ps.searchText.includes(p.entry.name) ||
          (stem.length >= 2 && ps.searchText.includes(stem)) ||
          rangesOverlap(pStart, pEnd, ps.minYear, ps.maxYear)
        );
      })
      .sort((a, b) => {
        const aStem = placeStem(a.entry.name);
        const bStem = placeStem(b.entry.name);
        const aMention =
          ps.searchText.includes(a.entry.name) ||
          (aStem.length >= 2 && ps.searchText.includes(aStem))
            ? 1
            : 0;
        const bMention =
          ps.searchText.includes(b.entry.name) ||
          (bStem.length >= 2 && ps.searchText.includes(bStem))
            ? 1
            : 0;
        if (bMention !== aMention) return bMention - aMention;
        const aFeat = featuredPlaceSet.has(a.unitId) ? 1 : 0;
        const bFeat = featuredPlaceSet.has(b.unitId) ? 1 : 0;
        if (bFeat !== aFeat) return bFeat - aFeat;
        return a.slug.localeCompare(b.slug);
      })
      .slice(0, 6)
      .map((p): RelatedLinkItem => ({
        href: `${siteBase}place/${p.slug}/`,
        label: p.entry.name,
        kind: 'place',
      }));

    const groups: RelatedLinkGroup[] = [];
    if (matchedRegimes.length > 0) groups.push({ heading: '相关政权纪年', items: matchedRegimes });
    if (matchedPlaces.length > 0) groups.push({ heading: '相关政区沿革', items: matchedPlaces });
    return groups;
  };

  // Pass 2: render HTML pages with verified zero-dead-link cross-references.
  let placeCount = 0;
  let regimeCount = 0;
  let regimeInRangeCount = 0;
  let regimeOutOfRangeCount = 0;
  let storyCount = 0;

  // 1. /place/<slug>/index.html
  if (unitIndex && unitIndex.units && unitIndex.places) {
    for (const item of selectedPlaces) {
      const html = renderPlacePageHtml({
        item,
        unitIndex,
        baseUrl,
        siteBase,
        buildKind,
        doubtItem: doubtMap.get(item.unitId) ?? null,
        relatedLinks: buildPlaceRelatedLinks(item),
      });
      writePageFile(join(outDir, 'place', item.slug, 'index.html'), html);
      relativeUrls.push(`place/${item.slug}/`);
      placeCount += 1;
    }
  }

  // 2. /regime/<slug>/index.html
  for (const pr of preparedRegimes) {
    if (pr.overlap.overlaps) regimeInRangeCount += 1;
    else regimeOutOfRangeCount += 1;
    const html = renderRegimePageHtml({
      regime: pr.regime,
      slug: pr.slug,
      regimeEras: pr.regimeEras,
      rulerMap,
      baseUrl,
      siteBase,
      buildKind,
      doubtItem: doubtMap.get(pr.regime.id) ?? null,
      relatedLinks: buildRegimeRelatedLinks(pr),
      disambiguator: pr.disambiguator,
    });
    writePageFile(join(outDir, 'regime', pr.slug, 'index.html'), html);
    relativeUrls.push(`regime/${pr.slug}/`);
    regimeCount += 1;
  }

  // 3. /story/<id>/index.html
  for (const ps of preparedStories) {
    const html = renderStoryPageHtml({
      story: ps.story,
      slug: ps.slug,
      baseUrl,
      siteBase,
      buildKind,
      doubtMap,
      relatedLinks: buildStoryRelatedLinks(ps),
    });
    writePageFile(join(outDir, 'story', ps.slug, 'index.html'), html);
    relativeUrls.push(`story/${ps.slug}/`);
    storyCount += 1;
  }
  // 4. sitemap.xml
  const sitemapXml = renderSitemapXml(baseUrl, relativeUrls);
  writeFileSync(join(outDir, 'sitemap.xml'), sitemapXml, 'utf8');

  const urls = Array.from(new Set(relativeUrls)).map((rel) => `${baseUrl}${rel}`);
  return {
    outDir,
    placeCount,
    regimeCount,
    regimeInRangeCount,
    regimeOutOfRangeCount,
    storyCount,
    totalPages: placeCount + regimeCount + storyCount,
    sitemapUrlCount: urls.length,
    urls,
  };
}

export function parseStaticPagesArgs(argv: readonly string[]): StaticPagesOptions {
  const options: StaticPagesOptions = {
    outDir: 'dist',
    dataDir: 'public/data',
    reviewRootDir: ROOT_DIR,
    baseUrl: DEFAULT_BASE_URL,
    siteBase: DEFAULT_SITE_BASE,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    const next = argv[i + 1];
    if (flag === '--out-dir' || flag === '--outDir') {
      if (!next || next.startsWith('--')) throw new Error(`${flag} 缺少目录值`);
      options.outDir = next;
      i += 1;
    } else if (flag === '--data-dir') {
      if (!next || next.startsWith('--')) throw new Error('--data-dir 缺少目录值');
      options.dataDir = next;
      i += 1;
    } else if (flag === '--review-root') {
      if (!next || next.startsWith('--')) throw new Error('--review-root 缺少目录值');
      options.reviewRootDir = next;
      i += 1;
    } else if (flag === '--base-url') {
      if (!next || next.startsWith('--')) throw new Error('--base-url 缺少 URL 值');
      options.baseUrl = next;
      i += 1;
    } else if (flag === '--site-base') {
      if (!next || next.startsWith('--')) throw new Error('--site-base 缺少路径值');
      options.siteBase = next;
      i += 1;
    } else if (flag === '--build-kind') {
      if (next !== 'preview' && next !== 'release') {
        throw new Error('--build-kind 仅支持 preview 或 release');
      }
      options.buildKind = next;
      i += 1;
    } else {
      throw new Error(`不支持的参数：${flag}`);
    }
  }
  return options;
}

if (isMain(import.meta.url)) {
  try {
    const options = parseStaticPagesArgs(process.argv.slice(2));
    const summary = generateStaticPages(options);
    console.log(
      `[static-pages] 生成完成（${summary.outDir}）：place=${summary.placeCount}，regime=${summary.regimeCount}，story=${summary.storyCount}，合计=${summary.totalPages} 页，sitemap.xml=${summary.sitemapUrlCount} 条 URL。`,
    );
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
