/**
 * TR-219：外围读者可见内部术语清理 + 全仓 src/ 读者文案防回归扫描。
 */
import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';
import ts from 'typescript';

import { CHONGNING_KOU_QUALITY_CLAIM } from '@/map/hukou/model';
import { CAOYUN_SPEED_NOTICE } from '@/map/caoyun/model';
import { localMvpDemSource } from '@/map/terrain/sources';
import { buildCopyCitationText, LessonPanel } from '@/learn/LessonPanel';
import { HISTORICAL_PRICE_PRESETS } from '@/lib/price/presets';
import { DEFAULT_MODERN_ANCHORS, MADDISON_EXACT_SNAPSHOTS } from '@/lib/price/anchors';
import { ChangeEventList } from '@/panels/ChangeEventList';
import { derivedFromLabel, sourcesFromEntity } from '@/panels/panel-sources';
import type { Lesson } from '../../schema/lesson';
import type { DerivedChange, EntityLookupResult } from '@/workers/lookup-types';
import { checkLesson, defaultLessonContext } from '../../scripts/lib/lessons';
import { findReaderJargon } from '../../scripts/lib/reader-jargon';

const ROOT = resolve(fileURLToPath(import.meta.url), '../../..');

const INTERNAL_TERMS =
  /DATA\s*§|DESIGN\s*§|OPEN_ISSUES|本库|本票|白名单|MVP\s*走廊|\bMVP\b|维基文库冻结|已冻结的维基文库|冻结史料|speed-song\.yaml|data-src\/|docs\/research\/|public\/data\/|redistributable|seat-lineage-abut|parent-link-boundary|unit-index|UnitVersion|UnitChange|dissolve|placeId|\bderived\b|\bdataset\b/;

describe('TR-219 指定 6 处读者可见内部术语已清理', () => {
  it('户口面板：保留史料边界说明，不含内部规范与文件名', () => {
    expect(CHONGNING_KOU_QUALITY_CLAIM).toContain('男口说');
    expect(CHONGNING_KOU_QUALITY_CLAIM).toContain('按《宋史·地理志》原貌如实呈现');
    expect(CHONGNING_KOU_QUALITY_CLAIM).toContain('不作现代人口推算或校正');
    expect(CHONGNING_KOU_QUALITY_CLAIM).not.toMatch(INTERNAL_TERMS);
  });

  it('漕运速度提示：不含 speed-song.yaml 与「冻结史料」', () => {
    expect(CAOYUN_SPEED_NOTICE).toContain('宋代程限');
    expect(CAOYUN_SPEED_NOTICE).toContain('《唐六典》');
    expect(CAOYUN_SPEED_NOTICE).not.toMatch(INTERNAL_TERMS);
  });

  it('LessonPanel 引文版本与复制引用说明使用面向读者的表述', () => {
    const lesson = parseYaml(
      readFileSync(join(ROOT, 'data-src/lessons/longxing-1165.yaml'), 'utf8'),
    ) as Lesson;
    const html = renderToStaticMarkup(
      createElement(LessonPanel, { lesson, onClose: () => undefined }),
    );
    // 引文卡默认折叠，版本标注直接核对组件源码中的渲染文本
    const panelSource = readFileSync(join(ROOT, 'src/learn/LessonPanel.tsx'), 'utf8');
    expect(panelSource).toContain('维基文库收录版本 revid');
    expect(panelSource).not.toContain('冻结');
    expect(html).not.toContain('冻结');
    const copy = buildCopyCitationText(lesson, null, '');
    expect(copy).toContain('引文逐字照录维基文库整理底本');
    expect(copy).not.toContain('冻结');
    // sources.note 会进入复制引用文本
    expect(copy).toContain('范围内全部府州面');
    expect(copy).not.toContain('白名单');
  });

  it('地形署名不含「MVP 走廊」', () => {
    const attribution = localMvpDemSource('https://example.org', '/china-history-map/').attribution;
    expect(attribution).toBe('© Copernicus DEM（同源兜底 · 主要展示区域）');
  });

  it('物价出处与说明不含 DATA §9.5 等内部出处标记', () => {
    const texts: string[] = [];
    const walk = (value: unknown): void => {
      if (typeof value === 'string') texts.push(value);
      else if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') Object.values(value).forEach(walk);
    };
    walk(HISTORICAL_PRICE_PRESETS);
    walk(DEFAULT_MODERN_ANCHORS);
    for (const snap of MADDISON_EXACT_SNAPSHOTS.values()) walk(snap.source);
    expect(texts.length).toBeGreaterThan(20);
    const hits = texts.filter((t) =>
      /DATA\s*§|C_economy_prices|data-src\/|docs\/research\/|public\/data\/|redistributable|\bderived g_|本库/.test(
        t,
      ),
    );
    expect(hits).toEqual([]);
    // 数值与来源名保持不变
    expect(texts.some((t) => t.includes('唐大升 594–600 ml'))).toBe(true);
    expect(texts.some((t) => t.includes('仅供引用，不可再分发'))).toBe(true);
  });

  it('longxing-1165 mapNote 与 sources.note 不含「白名单」，且保留借图近似说明', () => {
    const lesson = parseYaml(
      readFileSync(join(ROOT, 'data-src/lessons/longxing-1165.yaml'), 'utf8'),
    ) as Lesson & { sources: { note?: string }[] };
    expect(lesson.mapNote).toContain('南宋恢复借图范围内的全部 183 面');
    expect(lesson.mapNote).toContain('金恢复借图范围内的全部 119 面');
    expect(lesson.mapNote).toContain('不是 1165 年的实测图幅');
    expect(lesson.mapNote).not.toContain('白名单');
    for (const s of lesson.sources) expect(s.note ?? '').not.toContain('白名单');
  });
});

describe('TR-219 实体面板来源与变更列表不展示内部标识', () => {
  const changes: DerivedChange[] = [
    {
      id: 'chg:rename:unit:hang:unit:linan:1129',
      kind: 'rename',
      year: 1129,
      from: ['unit:hang'],
      to: ['unit:linan'],
      note: '杭州→临安府',
      derivedFrom: 'seat-lineage-abut',
    },
    {
      id: 'chg:reparent:unit:hang:a:b:1129',
      kind: 'reparent',
      year: 1129,
      from: ['a'],
      to: ['b'],
      note: '改隶 甲→乙',
      derivedFrom: 'parent-link-boundary',
    },
  ];

  it('ChangeEventList 渲染中文推导依据', () => {
    const html = renderToStaticMarkup(createElement(ChangeEventList, { changes }));
    expect(html).toContain('据治所谱系前后相接推导');
    expect(html).toContain('据上级隶属关系的变更推导');
    expect(html).not.toContain('seat-lineage-abut');
    expect(html).not.toContain('parent-link-boundary');
  });

  it('sourcesFromEntity 的 kind 与 note 为中文说明', () => {
    const result = {
      found: true,
      id: 'unit:hvd_32336',
      entry: { placeId: 'place:330100' },
      changes,
    } as unknown as EntityLookupResult;
    const sources = sourcesFromEntity(result);
    expect(sources.length).toBe(4);
    for (const s of sources) {
      expect(s.kind).toMatch(/^(数据集|推导)$/);
      expect(`${s.label} ${s.note ?? ''}`).not.toMatch(INTERNAL_TERMS);
    }
    expect(sources.find((s) => s.id.startsWith('change:'))?.note).toContain('杭州→临安府');
    expect(derivedFromLabel('seat-lineage-abut')).toBe('据治所谱系前后相接推导');
  });
});

describe('TR-219 课程校验器覆盖 sources.note 与新增术语', () => {
  it('sources.note 中的「白名单」会被拒绝，quote 中的同样文字不受影响', async () => {
    const raw = parseYaml(
      readFileSync(join(ROOT, 'data-src/lessons/longxing-1165.yaml'), 'utf8'),
    ) as Record<string, unknown>;
    expect(findReaderJargon('整份白名单')).toBe('白名单');
    const bad = structuredClone(raw) as { sources: { note?: string }[] };
    const idx = bad.sources.findIndex((s) => typeof s.note === 'string');
    bad.sources[idx]!.note = '按既有借图窗（整份白名单）绘制';
    const issues = checkLesson(
      bad,
      'data-src/lessons/longxing-1165.yaml',
      defaultLessonContext(ROOT).context,
    );
    expect(
      issues.some((i) => i.path === `$.sources[${idx}].note` && i.message.includes('内部工程术语')),
    ).toBe(true);
  });
});

/** 开发者/构建期字符串（不渲染给读者），逐条列出以免误报。 */
const NON_READER_STRINGS = new Set<string>([
  '" 的 tiles 必须全部以 DEM 白名单前缀开头',
  '" 必须提供同源 pmtiles:// url 或白名单 tiles',
  'Invalid modern-anchors.yaml structure',
  'settlement:kaifeng places.yaml Q208471#P625',
  // 内部枚举值 / 比较用标识，不直接渲染（渲染处已映射为中文说明）
  'seat-lineage-abut',
  'parent-link-boundary',
]);

function listSourceFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) {
      if (name === '__tests__' || name === 'node_modules') continue;
      listSourceFiles(p, out);
    } else if (/\.(ts|tsx)$/.test(name) && !/\.(test|spec)\.(ts|tsx)$/.test(name)) {
      out.push(p);
    }
  }
  return out;
}

const SCAN_PATTERN =
  /DATA\s*§|DESIGN\s*§|OPEN_ISSUES|本库|本票|白名单|MVP\s*走廊|维基文库冻结|已冻结的维基文库|冻结史料|speed-song\.yaml|data-src\/|docs\/research\/|redistributable\s*:|seat-lineage-abut|parent-link-boundary|dissolve placeId|UnitVersion|UnitChange|[\u4e00-\u9fff][^\n]*\.(?:yaml|md)\b|\.(?:yaml|md)\b[^\n]*[\u4e00-\u9fff]/;

/** TR-223 P2-4：面向读者的 JSX 文本及 placeholder/aria-label/title 属性绝不得暴露内部实体/节点 ID。 */
const READER_JSX_ATTRS = new Set(['placeholder', 'aria-label', 'title']);
const INTERNAL_ID_PATTERN = /\b(?:unit|node|pass|piece|regime|story|lesson):[a-z0-9_-]+/i;

function isInsideReaderJsxAttr(node: ts.Node): boolean {
  let cur: ts.Node | undefined = node.parent;
  while (cur) {
    if (ts.isJsxAttribute(cur)) {
      const attrName = ts.isIdentifier(cur.name) ? cur.name.text : cur.name.getText();
      return READER_JSX_ATTRS.has(attrName);
    }
    if (ts.isJsxElement(cur) || ts.isJsxSelfClosingElement(cur) || ts.isStatement(cur)) {
      return false;
    }
    cur = cur.parent;
  }
  return false;
}

export function scanReaderStrings(file: string, source: string): string[] {
  const sf = ts.createSourceFile(
    file,
    source,
    ts.ScriptTarget.Latest,
    true,
    file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const hits: string[] = [];
  const visit = (node: ts.Node): void => {
    // import / export ... from '...' 与动态 import() 的模块路径不是读者文案
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier) {
      return;
    }
    if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      return;
    }
    let text: string | null = null;
    let checkInternalId = false;
    if (
      ts.isStringLiteral(node) ||
      ts.isNoSubstitutionTemplateLiteral(node) ||
      ts.isTemplateHead(node) ||
      ts.isTemplateMiddle(node) ||
      ts.isTemplateTail(node)
    ) {
      text = node.text;
      checkInternalId = isInsideReaderJsxAttr(node);
    } else if (ts.isJsxText(node)) {
      text = node.text;
      checkInternalId = true;
    }
    if (
      text !== null &&
      !NON_READER_STRINGS.has(text) &&
      (SCAN_PATTERN.test(text) || (checkInternalId && INTERNAL_ID_PATTERN.test(text)))
    ) {
      const { line } = sf.getLineAndCharacterOfPosition(node.getStart());
      hits.push(`${relative(ROOT, file)}:${line + 1}: ${text.trim().slice(0, 120)}`);
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return hits;
}

describe('TR-219 全仓 src/ 读者文案防回归扫描', () => {
  it('src/ 非测试源码的字符串与 JSX 文本不含内部工程术语（注释、import 路径不在扫描范围）', () => {
    const files = listSourceFiles(join(ROOT, 'src'));
    expect(files.length).toBeGreaterThan(50);
    const hits = files.flatMap((f) => scanReaderStrings(f, readFileSync(f, 'utf8')));
    expect(hits).toEqual([]);
  });

  it('扫描器能识别回流的术语，并忽略注释与纯数据路径', () => {
    const sample = [
      '// 注释里的 DATA §9.3 与 OPEN_ISSUES 不算',
      "import x from './data-src/foo.yaml';",
      "const a = 'data/core/lessons.json';",
      "const b = '详见 DATA §9.5';",
      "const c = '冻结史料，见 speed-song.yaml';",
      'const d = <p title="MVP 走廊">本库白名单</p>;',
      'const e = <input placeholder="node:jianmen" aria-label="unit:hvd_40079" title="regime:southern-tang" />;',
      "const internalMap = { 剑门关: 'node:jianmen' };",
    ].join('\n');
    const hits = scanReaderStrings(join(ROOT, 'src/sample.tsx'), sample);
    expect(hits.map((h) => h.split(': ')[1])).toEqual([
      '详见 DATA §9.5',
      '冻结史料，见 speed-song.yaml',
      'MVP 走廊',
      '本库白名单',
      'node:jianmen',
      'unit:hvd_40079',
      'regime:southern-tang',
    ]);
  });
});
