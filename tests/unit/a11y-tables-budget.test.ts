import { describe, expect, it } from 'vitest';
import type { YearLabel } from '../../schema/types';
import {
  buildRegimeChronologyTable,
  buildRouteSegmentsTable,
  buildUnitLineageTable,
  formatTimelineAriaValueText,
} from '@/a11y/table-views';
import { shouldPrecacheAsset } from '@/offline/precache-manifest';
import { EMPTY_ESC_STACK, resolveNextEscClose, resolveShortcut } from '@/shortcuts/model';
import type { EntityLookupResult } from '@/workers/lookup-types';
import type { RouteResult } from '@/routes/pathfind';
import {
  collectInitialEntryJsFiles,
  evaluateBundleBudget,
  MAX_INITIAL_DATA_GZIP_BYTES,
  MAX_INITIAL_JS_GZIP_BYTES,
  type ViteManifest,
} from '../../scripts/validate/bundle';

const YEAR_955_LABEL: YearLabel = {
  y: 955,
  yLabel: '955年',
  ganzhi: '乙卯',
  approx: false,
  entries: [
    {
      regimeId: 'regime:later-zhou',
      regime: '后周',
      ruler: '世宗',
      era: '显德',
      ordinal: 2,
      label: '显德二年',
      startDate: '0955-01-27',
      endDate: '0956-02-14',
      primary: true,
      confidence: 'high',
      source: 'ddbc-time',
    },
    {
      regimeId: 'regime:southern-tang',
      regime: '南唐',
      ruler: '元宗',
      era: '保大',
      ordinal: 13,
      label: '保大十三年',
      startDate: '0955-01-27',
      endDate: '0956-02-14',
      primary: false,
      confidence: 'high',
      source: 'ddbc-time',
    },
  ],
};

describe('M6 6.5 — 时间轴 aria-valuetext 格式化', () => {
  it('955 年有年号时格式化为 "955年 后周显德二年"', () => {
    expect(formatTimelineAriaValueText(955, YEAR_955_LABEL)).toBe('955年 后周显德二年');
  });

  it('无 primary 标记时取第一条并立纪年', () => {
    const noPrimary: YearLabel = {
      ...YEAR_955_LABEL,
      entries: YEAR_955_LABEL.entries.map((e) => ({ ...e, primary: false })),
    };
    expect(formatTimelineAriaValueText(955, noPrimary)).toBe('955年 后周显德二年');
  });

  it('无年号数据时退回 "955 年"', () => {
    expect(formatTimelineAriaValueText(955, null)).toBe('955 年');
    expect(
      formatTimelineAriaValueText(955, {
        y: 955,
        yLabel: '955年',
        ganzhi: '乙卯',
        approx: false,
        entries: [],
      }),
    ).toBe('955 年');
  });
});

describe('M6 6.5 — 三类表格替代视图纯数据构建函数', () => {
  it('1. 政权纪年表：真实年号数据输出完整行，无年号时支持疆域兜底与空状态', () => {
    const table = buildRegimeChronologyTable(955, YEAR_955_LABEL);
    expect(table.caption).toContain('955 年');
    expect(table.caption).toContain('乙卯');
    expect(table.rows).toHaveLength(2);
    expect(table.rows[0]!.regime).toBe('后周');
    expect(table.rows[0]!.eraLabel).toBe('显德二年');
    expect(table.rows[0]!.note).toContain('主纪年');
    expect(table.rows[1]!.regime).toBe('南唐');
    expect(table.rows[1]!.note).toContain('并立');
    expect(table.emptyMessage).toBeNull();

    const fallback = buildRegimeChronologyTable(955, null, [
      { id: 'regime:later-zhou', name: '后周' },
    ]);
    expect(fallback.rows).toHaveLength(1);
    expect(fallback.rows[0]!.eraLabel).toBe('—');

    const empty = buildRegimeChronologyTable(-9999, null, []);
    expect(empty.rows).toHaveLength(0);
    expect(empty.emptyMessage).toContain('暂无');
  });

  it('2. 政区沿革表：未选中/查无实体返回明确空状态；有效实体返回真实沿革段', () => {
    const emptyUnselected = buildUnitLineageTable(null, 1111, null);
    expect(emptyUnselected.rows).toHaveLength(0);
    expect(emptyUnselected.emptyMessage).toContain('尚未选中');

    const emptyMissing = buildUnitLineageTable('unit:missing', 1111, {
      id: 'unit:missing',
      found: false,
      entry: null,
      lineage: [],
      parentChainAtT: null,
      parentLinks: [],
      changes: [],
      homonyms: [],
      samePlaceDifferentNames: [],
    });
    expect(emptyMissing.rows).toHaveLength(0);
    expect(emptyMissing.emptyMessage).toContain('未在已载入的政区索引中查到');

    const lookup: EntityLookupResult = {
      id: 'unit:hangzhou',
      found: true,
      entry: {
        name: '杭州',
        level: 'r2',
        vf: 589,
        vt: 1129,
        parents: [],
        placeId: 'place:cn-330100',
      },
      lineage: [
        {
          unitId: 'unit:hangzhou',
          name: '杭州',
          level: 'r2',
          vf: 589,
          vt: 1129,
          modernName: '杭州市',
        },
        {
          unitId: 'unit:linan',
          name: '临安府',
          level: 'r2',
          vf: 1129,
          vt: 1276,
          modernName: '杭州市',
        },
      ],
      parentChainAtT: [
        { unitId: 'unit:hangzhou', name: '杭州', level: 'r2' },
        { unitId: 'unit:liangzhe', name: '两浙路', level: 'r1' },
      ],
      parentLinks: [],
      changes: [
        {
          id: 'chg:1129',
          kind: 'rename',
          year: 1129,
          from: ['杭州'],
          to: ['临安府'],
          derivedFrom: 'seat-lineage-abut',
        },
      ],
      homonyms: [],
      samePlaceDifferentNames: [],
    };
    const valid = buildUnitLineageTable('unit:hangzhou', 1111, lookup);
    expect(valid.rows).toHaveLength(2);
    expect(valid.rows[0]!.name).toBe('杭州');
    expect(valid.rows[0]!.isActiveAtYear).toBe(true);
    expect(valid.rows[0]!.affiliation).toContain('两浙路');
    expect(valid.rows[0]!.note).toContain('1129 年改名');
    expect(valid.rows[1]!.name).toBe('临安府');
    expect(valid.rows[1]!.isActiveAtYear).toBe(false);
  });

  it('3. 路线分段表：无路线/失败路线返回明确空状态；有效路线输出分段且不编造天数', () => {
    const empty = buildRouteSegmentsTable(null);
    expect(empty.rows).toHaveLength(0);
    expect(empty.emptyMessage).toContain('未计算路线');

    const failedResult: RouteResult = {
      ok: false,
      nodes: [],
      segments: [],
      lengthKm: 0,
      cost: 0,
      confidence: 'none',
      crossings: [],
      edgeIds: [],
      message: '过境封锁导致无通路',
    };
    const failed = buildRouteSegmentsTable({
      fromLabel: '开封',
      toLabel: '杭州',
      year: 1135,
      travelerLabel: '官差',
      result: failedResult,
    });
    expect(failed.rows).toHaveLength(0);
    expect(failed.emptyMessage).toBe('过境封锁导致无通路');

    const okResult: RouteResult = {
      ok: true,
      nodes: ['node:kaifeng', 'node:yangzhou', 'node:hangzhou'],
      segments: [
        {
          edgeId: 'e1',
          from: 'node:kaifeng',
          to: 'node:yangzhou',
          mode: 'canal',
          lengthKm: 612.4,
          cost: 612.4,
          confidence: 'high',
        },
        {
          edgeId: 'e2',
          from: 'node:yangzhou',
          to: 'node:hangzhou',
          mode: 'canal',
          lengthKm: 325.1,
          cost: 325.1,
          confidence: 'medium',
        },
      ],
      lengthKm: 937.5,
      cost: 937.5,
      confidence: 'medium',
      crossings: [],
      edgeIds: ['e1', 'e2'],
    };
    const table = buildRouteSegmentsTable({
      fromLabel: '开封',
      toLabel: '杭州',
      year: 1100,
      travelerLabel: '漕运',
      result: okResult,
      nodeNames: {
        'node:kaifeng': '开封',
        'node:yangzhou': '扬州',
        'node:hangzhou': '杭州',
      },
      hasLiveSpeedRules: false,
    });
    expect(table.rows).toHaveLength(2);
    expect(table.rows[0]!.from).toBe('开封');
    expect(table.rows[0]!.to).toBe('扬州');
    expect(table.rows[0]!.mode).toBe('运河漕运');
    expect(table.rows[0]!.lengthKm).toBe('612.4');
    expect(table.rows[0]!.daysLabel).toBe('暂无可靠程限数据');
    expect(table.summary).toContain('共 2 段');
  });
});

describe('M6 6.5 — 帮助浮层打开期间单键快捷键屏蔽与 Esc 栈', () => {
  it('helpOpen=true 时仅响应 Escape 与 ?，屏蔽 1-5 / Space / T / L / G / P / Ctrl+K / 方向键', () => {
    expect(resolveShortcut({ key: 'Escape' }, { helpOpen: true })).toEqual({ type: 'escape' });
    expect(resolveShortcut({ key: '?' }, { helpOpen: true })).toEqual({ type: 'toggle-help' });
    expect(resolveShortcut({ key: '/', shiftKey: true }, { helpOpen: true })).toEqual({
      type: 'toggle-help',
    });

    for (const ev of [
      { key: '1' },
      { key: '4' },
      { key: ' ' },
      { key: 'ArrowRight' },
      { key: 'ArrowRight', altKey: true },
      { key: 'ArrowLeft', shiftKey: true },
      { key: 't' },
      { key: 'l' },
      { key: 'g' },
      { key: 'p' },
      { key: '/' },
      { key: 'k', ctrlKey: true },
    ]) {
      expect(resolveShortcut(ev, { helpOpen: true })).toBeNull();
    }
  });

  it('Esc 关闭栈支持逐级关闭表格替代视图', () => {
    expect(resolveNextEscClose({ ...EMPTY_ESC_STACK, tableViewsOpen: true })).toBe('table-views');
    expect(resolveNextEscClose({ ...EMPTY_ESC_STACK, helpOpen: true, tableViewsOpen: true })).toBe(
      'help-overlay',
    );
  });
});

describe('M6 6.5 — DESIGN §15.4 性能预算门禁纯函数与预缓存过滤', () => {
  it('collectInitialEntryJsFiles 仅收集静态 imports 闭包，不含 dynamicImports', () => {
    const manifest: ViteManifest = {
      'index.html': {
        file: 'assets/index.js',
        isEntry: true,
        imports: ['_vendor.js'],
        dynamicImports: ['src/search/SearchPalette.tsx'],
      },
      '_vendor.js': {
        file: 'assets/vendor.js',
        imports: ['_shared.js'],
      },
      '_shared.js': {
        file: 'assets/shared.js',
      },
      'src/search/SearchPalette.tsx': {
        file: 'assets/SearchPalette.js',
      },
    };
    expect(collectInitialEntryJsFiles(manifest)).toEqual([
      'assets/index.js',
      'assets/shared.js',
      'assets/vendor.js',
    ]);
  });

  it('<= 400 KB JS gzip 且 <= 1 MB 数据 gzip 时通过；超限时报错', () => {
    const pass = evaluateBundleBudget({
      jsChunks: [
        { file: 'assets/index.js', rawBytes: 900_000, gzipBytes: MAX_INITIAL_JS_GZIP_BYTES },
      ],
      dataFiles: [
        {
          file: 'data/eras/eras.json',
          rawBytes: 1_500_000,
          gzipBytes: MAX_INITIAL_DATA_GZIP_BYTES,
        },
      ],
    });
    expect(pass.ok).toBe(true);
    expect(pass.errors).toEqual([]);

    const failJs = evaluateBundleBudget({
      jsChunks: [
        { file: 'assets/index.js', rawBytes: 1_500_000, gzipBytes: MAX_INITIAL_JS_GZIP_BYTES + 1 },
      ],
      dataFiles: [{ file: 'data/eras/eras.json', rawBytes: 500_000, gzipBytes: 100_000 }],
    });
    expect(failJs.ok).toBe(false);
    expect(failJs.errors[0]).toContain('首屏入口 JS gzip 超出预算');

    const failData = evaluateBundleBudget({
      jsChunks: [{ file: 'assets/index.js', rawBytes: 500_000, gzipBytes: 200_000 }],
      dataFiles: [
        { file: 'data/huge.json', rawBytes: 5_000_000, gzipBytes: MAX_INITIAL_DATA_GZIP_BYTES + 1 },
      ],
    });
    expect(failData.ok).toBe(false);
    expect(failData.errors[0]).toContain('首屏初始数据 gzip 超出预算');
  });

  it('sw-precache 排除 .vite/manifest.json 但保留业务懒加载 chunk', () => {
    expect(shouldPrecacheAsset('.vite/manifest.json')).toBe(false);
    expect(shouldPrecacheAsset('assets/TableViewsPanel-abc123.js')).toBe(true);
  });
});
