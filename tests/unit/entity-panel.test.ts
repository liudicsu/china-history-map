import './year-control-minidom';
import { act } from 'react';
import { afterEach, beforeEach, vi } from 'vitest';
import type { Root } from 'react-dom/client';
import { RoutePanel } from '../../src/modes/route/RoutePanel';
import { createRoot } from 'react-dom/client';
import {
  findByTestId,
  MiniEvent,
  miniDocument,
  miniWindow,
  setNativeValue,
  type MiniElement,
  type MiniNode,
} from './year-control-minidom';
import { SearchPalette } from '../../src/search/SearchPalette';
/**
 * M2 2.8 — EntityPanel + lookup wiring (no search / 2.9).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import type { UnitIndex } from '../../src/map/unit-index';
import { EntityPanel } from '../../src/panels/EntityPanel';
import { HomonymPanel } from '../../src/panels/HomonymPanel';
import { connectorBetween, NameLineageSwimlane } from '../../src/panels/NameLineageSwimlane';
import { claimsFromEntity, sourcesFromEntity } from '../../src/panels/panel-sources';
import { lookupStoreFromIndex } from '../../src/panels/load-lookup-store';
import { createLookupStore, lookupEntity } from '../../src/workers/lookup-query';
import { levelLabel, confidenceLabel } from '../../src/lib/level-label';
import { buildRouteGraphBundle } from '../../scripts/lib/routes/load';
import { AdminSelectionCard } from '../../src/map/AdminSelectionCard';
import { MobileBottomDrawer } from '../../src/mobile/MobileBottomDrawer';
import { useMobileUi } from '../../src/store/mobile-ui';
import { CampaignPanel } from '../../src/map/campaigns/panel';

type ExpectFile = {
  entries: Array<{
    tgazId: string;
    name: string;
    from: number;
    to: number;
    level: string;
    unitId?: string;
    sources: Array<{ id: string; locator: string }>;
  }>;
};

const expectFile = JSON.parse(
  readFileSync(join(process.cwd(), 'tests/fixtures/units-expect.json'), 'utf8'),
) as ExpectFile;

function entry(name: string, tgazId?: string) {
  const hit = expectFile.entries.find(
    (e) => e.name === name && (tgazId ? e.tgazId === tgazId : true),
  );
  if (!hit) throw new Error(`missing fixture ${name}`);
  expect(hit.sources.length).toBeGreaterThan(0);
  return hit;
}

function loadRealIndex(): UnitIndex | null {
  try {
    return JSON.parse(
      readFileSync(join(process.cwd(), 'public/data/admin/unit-index.json'), 'utf8'),
    ) as UnitIndex;
  } catch {
    return null;
  }
}

describe('EntityPanel with fixture store', () => {
  const hang = entry('杭州', 'hvd_32336');
  const linan = entry('临安府', 'hvd_32344');
  const INDEX: UnitIndex = {
    schema: 'unit-index/1',
    units: {
      [hang.unitId ?? `unit:${hang.tgazId}`]: {
        name: hang.name,
        level: hang.level,
        vf: hang.from,
        vt: hang.to,
        seat: { lng: 120.16862, lat: 30.29412 },
        parents: [{ id: 'unit:circuit', from: hang.from, to: hang.to }],
      },
      [linan.unitId ?? `unit:${linan.tgazId}`]: {
        name: linan.name,
        level: linan.level,
        vf: linan.from,
        vt: linan.to,
        seat: { lng: 120.16862, lat: 30.29412 },
        parents: [{ id: 'unit:circuit', from: linan.from, to: linan.to }],
      },
      'unit:circuit': {
        name: '两浙路',
        level: 'r1',
        vf: 907,
        vt: 1278,
        seat: { lng: 120.2, lat: 30.3 },
        parents: [],
      },
      'unit:shanyin-zj': {
        name: '山阴县',
        level: 'county',
        vf: 907,
        vt: 1369,
        seat: { lng: 120.57826, lat: 30.00451 },
        parents: [],
      },
      'unit:kuaiji': {
        name: '会稽县',
        level: 'county',
        vf: 907,
        vt: 1369,
        seat: { lng: 120.57826, lat: 30.00451 },
        parents: [],
      },
      'unit:shanyin-sx': {
        name: '山阴县',
        level: 'county',
        vf: 1167,
        vt: 1214,
        placeId: 'place:cn-140621',
        seat: { lng: 112.94273, lat: 39.44044 },
        parents: [],
      },
    },
    places: { 'place:cn-140621': { name: '山阴县' } },
  };
  const store = createLookupStore(INDEX, []);

  it('@m1 Hangzhou swimlane has ≥2 州府 blocks; t=1200 shows 临安府', () => {
    const id = hang.unitId ?? `unit:${hang.tgazId}`;
    const result = lookupEntity(store, { id, t: 1200 });
    expect(result.lineage.length).toBeGreaterThanOrEqual(2);
    expect(result.lineage.map((s) => s.name)).toEqual(expect.arrayContaining(['杭州', '临安府']));
    const at1200 = result.lineage.find(
      (s) => s.vf != null && s.vt != null && s.vf <= 1200 && 1200 < s.vt,
    );
    expect(at1200?.name).toBe('临安府');
    expect(at1200?.vf).toBe(linan.from);
    const html = renderToStaticMarkup(
      createElement(EntityPanel, {
        entityId: id,
        year: 1200,
        store,
        onClose: () => undefined,
      }),
    );
    expect(html).toContain('data-testid="name-lineage-swimlane"');
    expect(html).toContain('data-name="临安府"');
    expect(html).toContain('data-testid="ai-badge"');
    expect(html).toContain('data-testid="source-list"');
    expect(html).toContain('data-testid="claims-chip"');
  });

  it('@m1 HomonymPanel lists Shanxi 山阴 when inside MVP', () => {
    const result = lookupEntity(store, { id: 'unit:shanyin-zj', t: 1100 });
    expect(result.homonyms.map((h) => h.unitId)).toContain('unit:shanyin-sx');
    expect(result.samePlaceDifferentNames.map((s) => s.name)).toContain('会稽县');
    expect(result.lineage.map((s) => s.name)).toEqual(['山阴县']);
    const html = renderToStaticMarkup(
      createElement(HomonymPanel, {
        name: '山阴县',
        homonyms: result.homonyms,
        samePlace: result.samePlaceDifferentNames,
      }),
    );
    expect(html).toContain('data-testid="homonym-in-range"');
    expect(html).toContain('unit:shanyin-sx');
  });

  it('@m1 grey tabs stay present but disabled when empty', () => {
    const id = hang.unitId ?? `unit:${hang.tgazId}`;
    const html = renderToStaticMarkup(
      createElement(EntityPanel, {
        entityId: id,
        year: 1100,
        store,
        onClose: () => undefined,
      }),
    );
    expect(html).toContain('data-testid="entity-tab-geo"');
    expect(html).toMatch(/data-testid="entity-tab-geo"[^>]*data-enabled="false"/);
    // M5（TR-182，f663378）起经济页签展示当前年份的物价与货币参照，实体存在时启用；
    // 仍无数据的地理、军事页签保持置灰禁用。
    expect(html).toContain('data-testid="entity-tab-econ"');
    expect(html).toMatch(/data-testid="entity-tab-econ"[^>]*data-enabled="true"/);
    expect(html).toContain('data-testid="entity-tab-military"');
    expect(html).toMatch(/data-testid="entity-tab-military"[^>]*data-enabled="false"/);
  });

  it('@m1 sources and claims derive from TGAZ id without inventing quotes', () => {
    const id = hang.unitId ?? `unit:${hang.tgazId}`;
    const result = lookupEntity(store, { id, t: 1100 });
    const sources = sourcesFromEntity(result);
    expect(sources.some((s) => s.id === 'tgaz' && s.locator === hang.tgazId)).toBe(true);
    expect(claimsFromEntity(result).some((c) => c.id === 'tgaz')).toBe(true);
  });
});

describe('HomonymPanel empty vs 区间外', () => {
  it('@m1 no homonyms: only empty, no 区间外 hint (杭州-style)', () => {
    const html = renderToStaticMarkup(
      createElement(HomonymPanel, { name: '杭州', homonyms: [], samePlace: [] }),
    );
    expect(html).toContain('data-testid="homonym-empty"');
    expect(html).toContain('未发现同名异地实体');
    expect(html).not.toContain('homonym-outside-hint');
    expect(html).not.toContain('区间外');
  });

  it('@m1 all homonyms outside MVP_RANGE: only 区间外 hint, no empty', () => {
    const html = renderToStaticMarkup(
      createElement(HomonymPanel, {
        name: '示例县',
        homonyms: [
          {
            unitId: 'unit:outside',
            name: '示例县',
            level: 'county',
            vf: 700,
            vt: 800,
            seatDistanceM: 1_000_000,
          },
        ],
        samePlace: [],
      }),
    );
    expect(html).toContain('data-testid="homonym-outside-hint"');
    expect(html).toContain('区间外');
    expect(html).not.toContain('homonym-empty');
    expect(html).not.toContain('未发现同名异地实体');
    expect(html).not.toContain('homonym-in-range');
  });
});

describe('swimlane connectors', () => {
  const a = { unitId: 'unit:hang', name: '杭州', level: 'r2', vf: 907, vt: 1129 };
  const b = { unitId: 'unit:linan', name: '临安府', level: 'r2', vf: 1129, vt: 1278 };

  it('@m1 rename involving the pair uses │', () => {
    expect(
      connectorBetween(a, b, [
        {
          id: 'chg:rename',
          kind: 'rename',
          year: 1129,
          from: ['unit:hang'],
          to: ['unit:linan'],
          derivedFrom: 'seat-lineage-abut',
        },
      ]),
    ).toBe('│');
  });

  it('@m1 unrelated reparent at the abut year does not paint ⇢', () => {
    expect(
      connectorBetween(a, b, [
        {
          id: 'chg:reparent-other',
          kind: 'reparent',
          year: 1129,
          from: ['unit:old-parent'],
          to: ['unit:new-parent'],
          derivedFrom: 'parent-link-boundary',
        },
      ]),
    ).toBeNull();
  });

  it('@m1 reparent involving the two lineage ids uses ⇢', () => {
    expect(
      connectorBetween(a, b, [
        {
          id: 'chg:reparent-pair',
          kind: 'reparent',
          year: 1129,
          from: ['unit:hang'],
          to: ['unit:linan'],
          derivedFrom: 'parent-link-boundary',
        },
      ]),
    ).toBe('⇢');
  });
});

describe('EntityPanel real unit-index (when present)', () => {
  const index = loadRealIndex();
  const itMaybe = index ? it : it.skip;

  itMaybe('@m1 real 杭州 lineage ≥2; 1200 → 临安府; no 杭州路 in r2 lineage', () => {
    const store = lookupStoreFromIndex(index!);
    const hang = entry('杭州', 'hvd_32336');
    const linan = entry('临安府', 'hvd_32344');
    const id = hang.unitId ?? `unit:${hang.tgazId}`;
    const result = lookupEntity(store, { id, t: 1200 });
    expect(result.lineage.length).toBeGreaterThanOrEqual(2);
    expect(result.lineage.every((s) => s.level === 'r2')).toBe(true);
    expect(result.lineage.map((s) => s.name)).not.toContain('杭州路');
    const at1200 = result.lineage.find(
      (s) => s.vf != null && s.vt != null && s.vf <= 1200 && 1200 < s.vt,
    );
    expect(at1200?.name).toBe(linan.name);
    expect(at1200?.vf).toBe(linan.from);
    const html = renderToStaticMarkup(
      createElement(NameLineageSwimlane, {
        lineage: result.lineage,
        changes: result.changes,
        year: 1200,
      }),
    );
    expect(html).toContain('data-name="临安府"');
  });

  itMaybe('@m1 real 越州→绍兴府 rename@1131 from worker', () => {
    const store = lookupStoreFromIndex(index!);
    const yue = entry('越州', 'hvd_32188');
    const shao = entry('绍兴府', 'hvd_32187');
    const result = lookupEntity(store, { id: yue.unitId ?? `unit:${yue.tgazId}` });
    const rename = result.changes.find(
      (c) => c.kind === 'rename' && c.year === shao.from && c.note?.includes('越州→绍兴府'),
    );
    expect(rename).toBeTruthy();
  });

  itMaybe('@m1 real HomonymPanel 山阴 includes Shanxi ids from fixture years', () => {
    const store = lookupStoreFromIndex(index!);
    const zj = entry('山阴县', 'hvd_40762');
    const sx = entry('山阴县', 'hvd_95058');
    const result = lookupEntity(store, { id: zj.unitId ?? `unit:${zj.tgazId}`, t: 1180 });
    expect(result.homonyms.map((h) => h.unitId)).toContain(sx.unitId ?? `unit:${sx.tgazId}`);
    expect(result.lineage.map((s) => s.name)).toEqual(['山阴县']);
    expect(result.samePlaceDifferentNames.map((s) => s.name)).toContain('会稽县');
  });

  itMaybe('@m1 roster cities resolve in unit-index', () => {
    const names = ['杭州', '开封县', '扬州', '成都县', '越州', '山阴县'];
    for (const name of names) {
      const hits = Object.values(index!.units).filter((u) => u.name === name);
      expect(hits.length, name).toBeGreaterThan(0);
    }
    // 南京 area: 上元/江宁 / 建康府
    expect(Object.values(index!.units).some((u) => u.name === '上元县')).toBe(true);
    expect(Object.values(index!.units).some((u) => u.name === '江宁县')).toBe(true);
    expect(Object.values(index!.units).some((u) => u.name === '建康府')).toBe(true);
  });
});

describe('TR-224 读者可见层级与内部 ID 清理', () => {
  const hang = entry('杭州', 'hvd_32336');
  const hangId = hang.unitId ?? 'unit:' + hang.tgazId;
  const INDEX: UnitIndex = {
    schema: 'unit-index/1',
    units: {
      [hangId]: {
        name: hang.name,
        level: 'r2',
        vf: hang.from,
        vt: hang.to,
        seat: { lng: 120.16862, lat: 30.29412 },
        parents: [],
      },
      'unit:shanyin-zj': {
        name: '山阴县',
        level: 'county',
        vf: 907,
        vt: 1369,
        placeId: 'place:cn-140621',
        seat: { lng: 120.57826, lat: 30.00451 },
        parents: [],
      },
      'unit:circuit': { name: '两浙路', level: 'r1', vf: 907, vt: 1278, parents: [] },
      'unit:direct': { name: '京师', level: 'regime-direct', vf: 907, vt: 960, parents: [] },
    },
    places: { 'place:cn-140621': { name: '山阴县' } },
  };
  const store = createLookupStore(INDEX, []);

  function subText(html: string): string {
    const m = /<div class="entity-panel-sub"[^>]*>(.*?)<\/div>/.exec(html);
    expect(m, 'entity-panel-sub missing').toBeTruthy();
    return m![1]!.replace(/<[^>]+>/g, '');
  }

  it('levelLabel 将全部层级枚举映射为中文，未知 ASCII 枚举不回显', () => {
    expect(levelLabel('county')).toBe('县');
    expect(levelLabel('r2')).toBe('州府');
    expect(levelLabel('r1')).toBe('路省');
    expect(levelLabel('regime-direct')).toBe('直辖');
    expect(levelLabel('sub')).toBe('基层');
    expect(levelLabel('seat')).toBe('治所');
    expect(levelLabel('unknown')).toBe('政区');
    expect(levelLabel(undefined)).toBe('');
    expect(confidenceLabel('medium')).toBe('中');
    expect(confidenceLabel('low')).toBe('低');
  });

  it('confidenceLabel 将未知纯 ASCII 枚举兜底为「未评级」', () => {
    expect(confidenceLabel('uncertain')).toBe('未评级');
    expect(confidenceLabel('toString')).toBe('未评级');
    expect(confidenceLabel('待核实')).toBe('待核实');
    expect(confidenceLabel('')).toBe('');
  });

  it('EntityPanel 副标题展示中文层级与年份，不含英文枚举与 unit: 内部 ID，data-entity 保留', () => {
    for (const [id, label] of [
      [hangId, '州府'],
      ['unit:shanyin-zj', '县'],
      ['unit:circuit', '路省'],
      ['unit:direct', '直辖'],
    ] as const) {
      const html = renderToStaticMarkup(
        createElement(EntityPanel, { entityId: id, year: 950, store, onClose: () => undefined }),
      );
      const sub = subText(html);
      expect(sub.startsWith(label), sub).toBe(true);
      expect(sub).not.toMatch(/unit:|\bcounty\b|\br1\b|\br2\b|regime-direct/);
      expect(html).toContain('data-entity="' + id + '"');
    }
    const html = renderToStaticMarkup(
      createElement(EntityPanel, {
        entityId: 'unit:shanyin-zj',
        year: 1100,
        store,
        onClose: () => undefined,
      }),
    );
    expect(subText(html)).toBe('县 · 907–1368');
  });

  it('EntityPanel 未找到实体时不向读者回显内部 id', () => {
    const html = renderToStaticMarkup(
      createElement(EntityPanel, {
        entityId: 'unit:hvd_99999999',
        year: 1100,
        store,
        onClose: () => undefined,
      }),
    );
    expect(html).toContain('未找到实体');
    expect(html).not.toContain('unit:hvd_99999999</p>');
    expect(html).toContain('data-entity="unit:hvd_99999999"');
  });

  it('EntityPanel 来源列表不展示 place: 内部 ID', () => {
    const html = renderToStaticMarkup(
      createElement(EntityPanel, {
        entityId: 'unit:shanyin-zj',
        year: 1100,
        store,
        onClose: () => undefined,
      }),
    );
    const list = /<ul class="source-list"[\s\S]*?<\/ul>/.exec(html)?.[0] ?? '';
    expect(list).toContain('今政区对照');
    expect(list.replace(/data-testid="[^"]*"/g, '')).not.toContain('place:cn-');
  });

  it('AdminSelectionCard 元信息只显示中文层级，unit id 仅在 data-unit-id', () => {
    const html = renderToStaticMarkup(
      createElement(AdminSelectionCard, {
        selection: {
          items: [{ unitId: 'unit:hvd_40079', fid: 1, level: 'county', label: '钱塘县' }],
          activeIndex: 0,
        },
        legendHint: null,
        onPickIndex: () => undefined,
        onClear: () => undefined,
      }),
    );
    const meta = /<div class="admin-selection-meta"[\s\S]*?<\/div>/.exec(html)?.[0] ?? '';
    expect(meta).toContain('县');
    expect(meta).toContain('data-unit-id="unit:hvd_40079"');
    expect(meta.replace(/data-unit-id="[^"]*"/g, '')).not.toContain('unit:');
    expect(meta).not.toContain('county<');
  });

  it('MobileBottomDrawer 收起态摘要显示中文层级', () => {
    useMobileUi.setState({
      selectedSummary: {
        unitId: 'unit:hvd_40079',
        label: '钱塘县',
        level: 'county',
        lifespan: '907–1129',
        overlapCount: 1,
      },
      drawerSnap: 'collapsed',
    });
    const host = miniDocument.createElement('div');
    miniDocument.body.appendChild(host);
    const root = createRoot(host as unknown as Element);
    act(() => {
      root.render(
        createElement(MobileBottomDrawer, {
          entityOpen: false,
          entityTitle: null,
          onOpenDetail: () => undefined,
          onCloseAll: () => undefined,
        }),
      );
    });
    const texts: string[] = [];
    const walk = (n: MiniNode, inSub: boolean) => {
      const el = n as MiniElement;
      const sub = inSub || el.attrs?.class === 'mobile-drawer-sub';
      if (sub && n.nodeType === 3) texts.push(n.textContent);
      for (const c of n.childNodes) walk(c, sub);
    };
    walk(host as unknown as MiniNode, false);
    act(() => root.unmount());
    expect(texts.join('')).toBe('县 · 907–1129');
    useMobileUi.setState({ selectedSummary: null });
  });

  it('SearchPalette 搜索结果副信息显示中文层级，不含英文枚举', () => {
    const host = miniDocument.createElement('div');
    miniDocument.body.appendChild(host);
    const root = createRoot(host as unknown as Element);
    act(() => {
      root.render(
        createElement(SearchPalette, {
          open: true,
          index: INDEX,
          onClose: () => undefined,
          onSelect: () => undefined,
        }),
      );
    });
    const input = findByTestId(host as unknown as MiniNode, 'search-input');
    act(() => {
      setNativeValue(input, '山阴县');
      input.dispatchEvent(new MiniEvent('input', { bubbles: true }));
    });
    const texts: string[] = [];
    const levels: string[] = [];
    const walk = (n: MiniNode, inMeta: boolean) => {
      const el = n as MiniElement;
      const meta = inMeta || (el.attrs?.class ?? '').split(' ').includes('search-hit-meta');
      if (meta && el.attrs?.['data-level']) levels.push(el.attrs['data-level']!);
      if (meta && n.nodeType === 3) texts.push(n.textContent);
      for (const c of n.childNodes) walk(c, meta);
    };
    walk(host as unknown as MiniNode, false);
    act(() => root.unmount());
    expect(levels).toContain('county');
    expect(texts.join('|')).toContain('县');
    expect(texts.join('|')).not.toMatch(/county|\br[12]\b/);
  });

  it('CampaignPanel 副标题与双方政权显示中文，不含 regime: 与英文类型', () => {
    const campaign = {
      id: 'event:caishi-1161',
      type: 'event' as const,
      kind: 'battle',
      name: '采石之战',
      date: { y: 1161 },
      sides: [{ regime: 'regime:southern-song' }, { regime: 'regime:jin' }],
      steps: [],
      confidence: 'medium',
    };
    const html = renderToStaticMarkup(
      createElement(CampaignPanel, {
        campaign,
        onClose: () => undefined,
        regimeNames: new Map([
          ['regime:southern-song', '南宋'],
          ['regime:jin', '金'],
        ]),
      }),
    );
    expect(html).toContain('战役 · 1161');
    expect(html).toContain('>南宋<');
    expect(html).toContain('>金<');
    const visible = html.replace(/data-[a-z-]+="[^"]*"/g, '');
    expect(visible).not.toMatch(/regime:|battle/);
    expect(html).toContain('data-campaign="event:caishi-1161"');
  });
});

function setLocationSearch(search: string) {
  (miniWindow as unknown as { location: { search: string } }).location = { search };
}

describe('TR-224 RoutePanel 寻路结果不暴露 node: 内部 ID 与英文置信度', () => {
  const roots2: Root[] = [];
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        const u = String(url);
        if (u.includes('route-graph.json')) {
          // 干净 checkout 中没有 public/data 构建产物，直接用仓内已跟踪的 data-src 源数据构建。
          const data = buildRouteGraphBundle(process.cwd());
          return { ok: true, status: 200, json: async () => data };
        }
        return { ok: false, status: 404, json: async () => ({}) };
      }),
    );
  });
  afterEach(() => {
    while (roots2.length) {
      const r = roots2.pop()!;
      act(() => r.unmount());
    }
    vi.unstubAllGlobals();
    setLocationSearch('');
  });

  function textOf(n: MiniNode): string {
    if (n.childNodes.length === 0) return n.textContent;
    return n.childNodes.map(textOf).join('');
  }
  function collect(root: MiniNode, testId: string): MiniElement[] {
    const out: MiniElement[] = [];
    const walk = (n: MiniNode) => {
      const el = n as MiniElement;
      if (el.attrs?.['data-testid'] === testId) out.push(el);
      for (const c of n.childNodes) walk(c);
    };
    walk(root);
    return out;
  }

  async function runRoute(search: string): Promise<MiniNode> {
    setLocationSearch(search);
    const host = miniDocument.createElement('div');
    miniDocument.body.appendChild(host);
    const root = createRoot(host as unknown as Element);
    roots2.push(root);
    act(() => {
      root.render(createElement(RoutePanel, {}));
    });
    for (let i = 0; i < 6; i += 1) {
      await act(async () => {
        await new Promise((r) => setTimeout(r, 0));
      });
    }
    return host as unknown as MiniNode;
  }

  it('深链自动寻路：节点列表显示中文地名，置信度显示中文', async () => {
    const host = await runRoute('?m=route&rf=kaifeng&rt=hangzhou&ry=1100,1135');
    const nodes = collect(host, 'route-nodes');
    expect(nodes.length).toBe(1);
    const nodeText = textOf(nodes[0]!);
    expect(nodeText).toContain('开封');
    expect(nodeText).toContain('杭州');
    expect(nodeText).not.toContain('node:');
    const conf = textOf(collect(host, 'route-confidence')[0]!);
    expect(conf).toMatch(/^置信：[高中低]$|未评级/);
    expect(conf).toBe('置信：中');
    expect(conf).not.toMatch(/high|medium|low|none/);
    const blocked = collect(host, 'route-blocked');
    expect(blocked.length).toBe(1);
    expect(blocked[0]!.attrs['placeholder']).toBe('例如：剑门关、泗州');
    const edgesB = collect(host, 'route-edges-b');
    if (edgesB.length) expect(textOf(edgesB[0]!)).not.toMatch(/edge:|node:/);
    const all = textOf(host).replace(/\s+/g, ' ');
    expect(all).not.toMatch(/\bnode:[a-z]/);
  });

  it('跨宋金边界路线的过境提示显示中文地名与规则名', async () => {
    const host = await runRoute('?m=route&rf=linan&rt=zhongdu&ry=1160,1135&rmode=post');
    const cross = collect(host, 'route-crossings');
    expect(cross.length, textOf(host)).toBe(1);
    const t = textOf(cross[0]!);
    expect(t).toContain('宋金边界');
    expect(t).toMatch(/盱眙|泗州/);
    expect(t).not.toMatch(/node:|border:/);
    const routeText = collect(host, 'route-nodes')
      .map((n) => textOf(n))
      .join('');
    expect(routeText).toContain('临安');
    expect(textOf(collect(host, 'route-nodes')[0]!)).not.toContain('node:');
  });

  it('未知地名时的错误提示为中文，不回显 unknown node', async () => {
    const host = await runRoute('?m=route&rf=不存在的地名xyz&rt=hangzhou&ry=1100,1135');
    const empty = collect(host, 'route-empty');
    expect(empty.length).toBe(1);
    expect(textOf(empty[0]!)).toBe('未找到起点或终点地名，请换用历史地名或今地名重试。');
  });
});
