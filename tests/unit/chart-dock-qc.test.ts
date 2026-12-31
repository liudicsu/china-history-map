import './year-control-minidom';
import { createElement, act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { existsSync, readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ChartDock } from '../../src/charts/ChartDock';
import { SeriesChart } from '../../src/charts/SeriesChart';
import {
  findLocalSeriesForLabel,
  hukouPrefectureName,
  placeNameKey,
} from '../../src/charts/series-model';
import {
  labelMatchesHover,
  syncChartHoverFeatureState,
  unitsForHoverPlace,
  type FeatureStateTarget,
} from '../../src/charts/hover-broadcast';
import { AdminSelectionCard } from '../../src/map/AdminSelectionCard';
import { useChartDock } from '../../src/store/chart-dock';
import { buildEconBundle } from '../../scripts/lib/econ/load';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { miniDocument, MiniEvent, type MiniElement, type MiniNode } from './year-control-minidom';
import type { UnitIndex } from '../../src/map/unit-index';

const repo = resolve(fileURLToPath(import.meta.url), '../../..');
const core = buildEconBundle(repo).coreObservations;

describe('ChartDock local place matching 繁简 @m5', () => {
  it('normalizes traditional hukou names to the simplified selection label', () => {
    expect(placeNameKey('開封府')).toBe('开封府');
    expect(placeNameKey('臨安府')).toBe('临安府');
    expect(placeNameKey('甯國府')).toBe('宁国府');
    expect(placeNameKey('髙郵軍')).toBe('高邮军');
  });

  it('selecting 开封府（今开封市） shows its hukou cross-sections from 開封府 rows', () => {
    const local = findLocalSeriesForLabel(core, '开封府（今开封市）');
    expect(local).toHaveLength(1);
    const s = local[0]!;
    expect(s.kind).toBe('cross-section');
    expect(s.unit).toBe('户');
    expect(s.entityKey).toBe('place:开封府');
    const years = [...new Set(s.points.map((p) => p.y))].sort();
    expect(years).toEqual([1080, 1102]);
    // Values are the source values, unchanged.
    const vals1080 = s.points.filter((p) => p.y === 1080).map((p) => p.value);
    expect(vals1080).toContain(183770);
    expect(s.points.filter((p) => p.y === 1102).map((p) => p.value)).toEqual([261117]);
  });

  it('renders local hukou as marks only, no line connecting 1080 and 1102', () => {
    const s = findLocalSeriesForLabel(core, '大名府')[0]!;
    const html = renderToStaticMarkup(
      createElement(SeriesChart, { series: s, year: 1090, onYearChange: () => {} }),
    );
    const marks = html.match(/data-testid="series-cross-section-mark"/g) ?? [];
    expect(marks.length).toBe(s.points.length);
    const d = /data-testid="series-chart-path"[^>]*|d="([^"]*)"/.exec(html);
    void d;
    // cross-section segments are single points: each subpath is M x,y L x,y (zero length)
    const path = /<path[^>]*data-testid="series-chart-path"[^>]*>/.exec(html)?.[0] ?? '';
    const dAttr = / d="([^"]*)"/.exec(path)?.[1] ?? '';
    const subpaths = dAttr.split(/(?=M)/).filter(Boolean);
    expect(subpaths.length).toBe(s.points.length);
    for (const sp of subpaths) {
      const nums = sp.match(/-?[\d.]+,-?[\d.]+/g) ?? [];
      expect(nums.length).toBe(2);
      expect(nums[0]).toBe(nums[1]);
    }
  });

  it('dock shows the local series (not the empty state) when 开封府 is selected', () => {
    const html = renderToStaticMarkup(
      createElement(ChartDock, {
        year: 1102,
        onYearChange: () => {},
        selectionLabel: '开封府（今开封市）',
        coreObservations: core,
        econNcObservations: [],
        open: true,
      }),
    );
    expect(html).toContain('开封府 · 户口（断面）');
    expect(html).not.toContain('该地暂无序列数据');
  });

  it('扬州 still has no local series → 该地暂无序列数据', () => {
    expect(findLocalSeriesForLabel(core, '扬州')).toHaveLength(0);
    const html = renderToStaticMarkup(
      createElement(ChartDock, {
        year: 1102,
        onYearChange: () => {},
        selectionLabel: '扬州（今扬州市）',
        coreObservations: core,
        econNcObservations: [],
        open: true,
      }),
    );
    expect(html).toContain('该地暂无序列数据');
  });

  it('does not match by short accidental substrings or non-place labels', () => {
    expect(findLocalSeriesForLabel(core, '开封')).toHaveLength(0);
    expect(findLocalSeriesForLabel(core, '府')).toHaveLength(0);
    expect(findLocalSeriesForLabel(core, '未知')).toHaveLength(0);
    expect(findLocalSeriesForLabel(core, '临安县')).toHaveLength(0);
    const unresolved = core.filter(
      (o) => o.dataset.includes('hukou') && hukouPrefectureName(o) === null,
    );
    expect(unresolved.length).toBeGreaterThan(0);
  });
});

function findByTestId(root: MiniNode, id: string): MiniElement | null {
  const walk = (node: MiniNode): MiniElement | null => {
    const el = node as MiniElement & { getAttribute?: (n: string) => string | null };
    if (typeof el.getAttribute === 'function' && el.getAttribute('data-testid') === id) return el;
    for (const child of node.childNodes) {
      const hit = walk(child);
      if (hit) return hit;
    }
    return null;
  };
  return walk(root);
}

const roots: Root[] = [];
afterEach(() => {
  for (const root of roots.splice(0)) {
    act(() => root.unmount());
  }
  miniDocument.body.childNodes.splice(0);
});

describe('ChartDock hover broadcast → other views @m5', () => {
  beforeEach(() => {
    useChartDock.setState({ open: true, pinnedSeriesIds: [], hoverEntityId: null });
  });

  it('hovering a local place series broadcasts place:<地名>; leaving clears it', () => {
    const s = findLocalSeriesForLabel(core, '开封府')[0]!;
    const host = miniDocument.createElement('div');
    miniDocument.body.appendChild(host);
    const root = createRoot(host as unknown as Element);
    roots.push(root);
    act(() => {
      root.render(
        createElement(ChartDock, {
          year: 1102,
          onYearChange: () => {},
          selectionLabel: '开封府（今开封市）',
          coreObservations: core,
          econNcObservations: [],
          open: true,
        }),
      );
    });
    const chart = findByTestId(host, 'series-chart');
    expect(chart).not.toBeNull();
    expect((chart as MiniElement).getAttribute('data-hover-id')).toBe('place:开封府');
    expect(s.entityKey).toBe('place:开封府');
    act(() => {
      (chart as MiniElement).dispatchEvent(new MiniEvent('mouseover', { bubbles: true }));
    });
    expect(useChartDock.getState().hoverEntityId).toBe('place:开封府');
    act(() => {
      (chart as MiniElement).dispatchEvent(new MiniEvent('mouseout', { bubbles: true }));
    });
    expect(useChartDock.getState().hoverEntityId).toBeNull();
  });

  it('selection card lightly highlights the same place and ignores global series ids', async () => {
    const selection = {
      items: [
        {
          unitId: 'unit:kaifeng',
          fid: 1,
          level: 'r2',
          label: '开封府（今开封市）',
        },
      ],
      activeIndex: 0,
    };
    const renderCard = async (hoverBroadcastId: string | null) => {
      const host = miniDocument.createElement('div');
      miniDocument.body.appendChild(host);
      const root = createRoot(host as unknown as Element);
      roots.push(root);
      await act(async () => {
        root.render(
          createElement(AdminSelectionCard, {
            selection,
            legendHint: null,
            onPickIndex: () => {},
            onClear: () => {},
            hoverBroadcastId,
          }),
        );
        await Promise.resolve();
        await Promise.resolve();
      });
      return findByTestId(host, 'admin-selection-label');
    };

    const on = await renderCard('place:开封府');
    expect(on).not.toBeNull();
    expect(on!.getAttribute('data-chart-hover')).toBe('1');
    expect(on!.getAttribute('class') ?? '').toContain('is-chart-hover');

    const other = await renderCard('place:大名府');
    expect(other).not.toBeNull();
    expect(other!.getAttribute('data-chart-hover')).toBe('0');
    expect(other!.getAttribute('class') ?? '').not.toContain('is-chart-hover');

    const global = await renderCard('series:caoyun');
    expect(global).not.toBeNull();
    expect(global!.getAttribute('data-chart-hover')).toBe('0');
    expect(labelMatchesHover('开封府', 'series:ge-temp-pls')).toBe(false);
  });

  it('map consumer resolves broadcast place to unit ids active at t (繁简-normalized)', () => {
    const units: UnitIndex['units'] = {
      'unit:daming-song': { name: '大名府', level: 'r2', vf: 948, vt: 1229, parents: [] },
      'unit:daming-ming': { name: '大名府', level: 'r2', vf: 1368, vt: 1369, parents: [] },
      'unit:daming-xian': { name: '大名县', level: 'county', vf: 948, vt: 1073, parents: [] },
      'unit:trad': { name: '開封府', level: 'r2', vf: 960, vt: 1127, parents: [] },
    };
    expect(unitsForHoverPlace(units, 'place:大名府', 1102).map((m) => m.unitId)).toEqual([
      'unit:daming-song',
    ]);
    expect(unitsForHoverPlace(units, 'place:开封府', 1102).map((m) => m.unitId)).toEqual([
      'unit:trad',
    ]);
    expect(unitsForHoverPlace(units, 'series:caoyun', 1102)).toEqual([]);
    expect(unitsForHoverPlace(units, null, 1102)).toEqual([]);
  });

  it('map highlight path sets chartHover feature-state and clears only its own targets', () => {
    const calls: Array<[FeatureStateTarget, Record<string, unknown>]> = [];
    const map = {
      setFeatureState: (t: FeatureStateTarget, s: Record<string, unknown>) => {
        calls.push([t, s]);
      },
    };
    const a: FeatureStateTarget = { source: 'admin-units', sourceLayer: 'r2', id: 7 };
    let active = syncChartHoverFeatureState(map, [], [a]);
    expect(calls).toEqual([[a, { chartHover: true }]]);
    active = syncChartHoverFeatureState(map, active, []);
    expect(calls[1]).toEqual([a, { chartHover: false }]);
    expect(active).toEqual([]);
    // never touches the pointer hover state
    expect(calls.every(([, s]) => !('hover' in s))).toBe(true);
  });

  it('real unit index (in-repo build product): 大名府 resolves at 1102', () => {
    // In-repo build product of scripts/build/unit-index.ts (gitignored; produced by
    // data:build --only=units/places/blocks/unit-index). Missing file fails, never skips.
    const p = resolve(repo, 'public/data/admin/unit-index.json');
    expect(existsSync(p), 'missing ' + p + '; run data:build --only=unit-index').toBe(true);
    const idx = JSON.parse(readFileSync(p, 'utf8')) as UnitIndex;
    const hits = unitsForHoverPlace(idx.units, 'place:大名府', 1102);
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.every((h) => h.level === 'r2')).toBe(true);
  });

  it('開封府 keeps 主户 / 客户 / 总户 individually identifiable (values unchanged)', () => {
    const local = findLocalSeriesForLabel(core, '开封府（今开封市）');
    expect(local).toHaveLength(1);
    const s = local[0]!;
    const pick = (definition: string) =>
      s.points
        .filter((p) => p.definition === definition)
        .map((p) => [p.y, p.value, p.definitionLabel]);
    expect(pick('zhuhu')).toEqual([[1080, 183770, '主户']]);
    expect(pick('kehu')).toEqual([[1080, 51829, '客户']]);
    expect(pick('registered')).toEqual([[1102, 261117, '总户']]);
    expect(s.points).toHaveLength(3);
    // No summed 主+客 value is introduced.
    expect(s.points.map((p) => p.value)).not.toContain(183770 + 51829);
    expect(s.definitionLegend).toEqual([
      { definition: 'zhuhu', label: '主户' },
      { definition: 'kehu', label: '客户' },
      { definition: 'registered', label: '总户' },
    ]);
  });

  it('開封府 marks carry definition attributes and labels; legend names each definition', () => {
    const s = findLocalSeriesForLabel(core, '开封府（今开封市）')[0]!;
    const html = renderToStaticMarkup(
      createElement(SeriesChart, { series: s, year: 1100, onYearChange: () => {} }),
    );
    const marks =
      html.match(/<(?:circle|rect|path)[^>]*data-testid="series-cross-section-mark"[^>]*>/g) ?? [];
    expect(marks).toHaveLength(3);
    const attr = (m: string, name: string) => new RegExp(' ' + name + '="([^"]*)"').exec(m)?.[1];
    const byDef = new Map(marks.map((m) => [attr(m, 'data-definition'), m]));
    expect([...byDef.keys()].sort()).toEqual(['kehu', 'registered', 'zhuhu']);
    expect(attr(byDef.get('zhuhu')!, 'data-year')).toBe('1080');
    expect(attr(byDef.get('zhuhu')!, 'data-value')).toBe('183770');
    expect(attr(byDef.get('kehu')!, 'data-year')).toBe('1080');
    expect(attr(byDef.get('kehu')!, 'data-value')).toBe('51829');
    expect(attr(byDef.get('registered')!, 'data-year')).toBe('1102');
    expect(attr(byDef.get('registered')!, 'data-value')).toBe('261117');
    const labels = html.match(/data-testid="series-definition-label"[^>]*>[^<]*/g) ?? [];
    expect(labels.map((l) => l.split('>')[1])).toEqual([
      '主户 183770',
      '客户 51829',
      '总户 261117',
    ]);
    const legend = /data-testid="series-definition-legend"[\s\S]*?<\/div>/.exec(html)?.[0] ?? '';
    expect(legend).toContain('主户');
    expect(legend).toContain('客户');
    expect(legend).toContain('总户');
    // Still marks only: three zero-length subpaths, nothing connecting them.
    expect(html).toContain('data-subpaths="3"');
  });

  it('same-year cross-section points render without duplicate React keys', async () => {
    const s = findLocalSeriesForLabel(core, '开封府（今开封市）')[0]!;
    expect(s.points.filter((p) => p.y === 1080)).toHaveLength(2);
    const errors: string[] = [];
    const original = console.error;
    console.error = (...args: unknown[]) => {
      errors.push(args.map(String).join(' '));
    };
    const host = miniDocument.createElement('div');
    miniDocument.body.appendChild(host);
    const root: Root = createRoot(host as unknown as Element);
    try {
      await act(async () => {
        root.render(createElement(SeriesChart, { series: s, year: 1100, onYearChange: () => {} }));
      });
    } finally {
      console.error = original;
      await act(async () => {
        root.unmount();
      });
    }
    expect(errors.filter((e) => e.includes('same key'))).toEqual([]);
  });
});
