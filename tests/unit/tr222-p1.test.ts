import './year-control-minidom';
import { createElement, act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useAppUrlSync } from '../../src/app/useAppUrlSync';
import { parseComparePosParam, withEntityParam } from '../../src/map/url';
import { buildUnitLineageTable } from '../../src/a11y/table-views';
import { renderPlacePageHtml, DEFAULT_BASE_URL } from '../../scripts/build/static-pages';
import { useCompareSession } from '../../src/modes/compare/store';
import type { UnitIndex } from '../../src/map/unit-index';
import type { EntityLookupResult } from '../../src/workers/lookup-types';
import { MiniEvent, miniDocument, miniWindow } from './year-control-minidom';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');

describe('TR-222 P1-2 compare pos / sel cleanup', () => {
  it('parses missing, empty and blank pos as 0.5 and keeps explicit values', () => {
    expect(parseComparePosParam('?m=compare&t=1111&tB=1211&cmp=swipe')).toBe(0.5);
    expect(parseComparePosParam('?m=compare&pos=')).toBe(0.5);
    expect(parseComparePosParam('?m=compare&pos=%20%20')).toBe(0.5);
    expect(parseComparePosParam('?m=compare&pos=0')).toBe(0);
    expect(parseComparePosParam('?m=compare&pos=0.25')).toBe(0.25);
    expect(parseComparePosParam('?m=compare&pos=abc')).toBe(0.5);
    expect(parseComparePosParam('?m=compare&pos=3')).toBe(1);
  });

  it('withEntityParam(search, null) clears both entity and legacy sel', () => {
    const next = withEntityParam('?entity=foo&sel=bar&t=1100', null);
    const params = new URLSearchParams(next);
    expect(params.has('entity')).toBe(false);
    expect(params.has('sel')).toBe(false);
    expect(params.get('t')).toBe('1100');
    const selOnly = new URLSearchParams(withEntityParam('?sel=unit:hvd_40079&t=1100', null));
    expect(selOnly.has('sel')).toBe(false);
    const opened = new URLSearchParams(withEntityParam('?t=1100', 'unit:hvd_40079'));
    expect(opened.get('entity')).toBe('unit:hvd_40079');
  });
});

const unitIndex: UnitIndex = {
  schema: 'unit-index/1',
  units: {
    'unit:hvd_40195': {
      name: '永贞县',
      level: 'county',
      vf: 907,
      vt: 945,
      parents: [],
    },
    'unit:hvd_40196': {
      name: '福清县',
      level: 'county',
      vf: 945,
      vt: 1369,
      parents: [],
    },
    'unit:hvd_40204': {
      name: '罗源县',
      level: 'county',
      vf: 1021,
      vt: 1022,
      parents: [],
    },
  },
  places: {},
};

function lookupFor(unitId: string, name: string): EntityLookupResult {
  return {
    found: true,
    entry: { name, level: 'county', vf: 945, vt: 1369, placeId: null },
    lineage: [
      {
        unitId: 'unit:hvd_40195',
        name: '永贞县',
        level: 'county',
        vf: 907,
        vt: 945,
        placeId: null,
        modernName: null,
      },
      {
        unitId: 'unit:hvd_40204',
        name: '罗源县',
        level: 'county',
        vf: 1021,
        vt: 1022,
        placeId: null,
        modernName: null,
      },
      {
        unitId,
        name,
        level: 'county',
        vf: 945,
        vt: 1369,
        placeId: null,
        modernName: null,
      },
    ],
    parentChainAtT: [],
    parentLinks: [],
    changes: [
      {
        id: 'chg:rename:unit:hvd_40195:unit:hvd_40196:945',
        kind: 'rename',
        year: 945,
        from: ['unit:hvd_40195'],
        to: ['unit:hvd_40196'],
        derivedFrom: 'seat-lineage-abut',
      },
      {
        id: 'chg:reparent:x',
        kind: 'reparent',
        year: 945,
        from: ['unit:hvd_99999'],
        to: ['unit:hvd_40196'],
        derivedFrom: 'parent-link-boundary',
      },
    ],
    homonyms: [],
    samePlaceDifferentNames: [],
  } as unknown as EntityLookupResult;
}

describe('TR-222 P1-1 lineage table half-open spans and readable change labels', () => {
  it('renders [vf, vt) as closed years, single-year spans, and never 1369 年', () => {
    const table = buildUnitLineageTable(
      'unit:hvd_40196',
      1111,
      lookupFor('unit:hvd_40196', '福清县'),
      unitIndex,
    );
    const spans = table.rows.map((r) => r.span);
    expect(spans).toContain('907 年 – 944 年');
    expect(spans).toContain('1021 年');
    expect(spans).toContain('945 年 – 1368 年');
    expect(spans.join('|')).not.toContain('1369');
    expect(spans.join('|')).not.toContain('1021 年 – 1021 年');
  });

  it('maps change unit ids to names and falls back to 未详 without exposing unit ids', () => {
    const table = buildUnitLineageTable(
      'unit:hvd_40196',
      1111,
      lookupFor('unit:hvd_40196', '福清县'),
      unitIndex,
    );
    const notes = table.rows.map((r) => r.note).join('；');
    expect(notes).toContain('945 年改名（永贞县 → 福清县）');
    expect(notes).toContain('945 年改隶（未详 → 福清县）');
    expect(notes).not.toMatch(/unit:/);

    const noIndex = buildUnitLineageTable(
      'unit:hvd_40196',
      1111,
      lookupFor('unit:hvd_40196', '福清县'),
      null,
    );
    expect(noIndex.rows.map((r) => r.note).join('；')).not.toMatch(/unit:/);

    const missing = buildUnitLineageTable('unit:hvd_00000', 1111, null, unitIndex);
    expect(missing.caption).not.toMatch(/unit:/);
    expect(missing.emptyMessage ?? '').not.toMatch(/unit:/);
  });

  it('place static page description and body use closed end year and readable names', () => {
    const html = renderPlacePageHtml({
      item: {
        unitId: 'unit:hvd_40196',
        slug: 'hvd-40196',
        entry: unitIndex.units['unit:hvd_40196']!,
        refYear: 1111,
        modernName: null,
      },
      unitIndex,
      baseUrl: DEFAULT_BASE_URL,
      siteBase: '/china-history-map/',
      buildKind: 'release',
    });
    expect(html).toContain('存续年代 945 年 – 1368 年');
    expect(html).not.toContain('1369 年');
    expect(html).not.toContain('unit:hvd_');
  });
});

describe('TR-222 P1-3 focus-visible and mobile touch targets', () => {
  it('global.css defines a high-contrast :focus-visible outline and keeps mouse focus clean', () => {
    const css = readFileSync(join(ROOT, 'src/styles/global.css'), 'utf8');
    expect(css).toMatch(/:focus-visible\s*\{[^}]*outline:\s*2px solid #1f3a60/);
    expect(css).toMatch(/:focus-visible\s*\{[^}]*outline-offset:\s*2px/);
    expect(css).toMatch(/:focus:not\(:focus-visible\)\s*\{[^}]*outline:\s*none/);
  });

  it('mobile.css gives frequent 360px controls a >= 44px real box without overlapping ::after expansion', () => {
    const css = readFileSync(join(ROOT, 'src/mobile/mobile.css'), 'utf8').replace(
      /\/\*[\s\S]*?\*\//g,
      '',
    );
    // 评审 MUST-FIX：不得再用透明 ::after 向四周外扩命中盒（会覆盖相邻控件与抽屉拖柄）。
    expect(css).not.toMatch(/[^{}]*::after[^{}]*\{/);
    // 补修规则位于文件末尾的 < 768px 媒体块内。
    const blocks = css.split('@media (max-width: 767px)').slice(1);
    const block = blocks.find((b) => b.includes('.mobile-drawer-handle')) ?? '';
    expect(block).toContain('.mobile-drawer-snap-group button');
    expect(css).toContain('@media (max-width: 767px)');
    const rule = (selector: string): string => {
      const idx = block.indexOf(`${selector} {`);
      expect(idx, selector).toBeGreaterThanOrEqual(0);
      return block.slice(idx, block.indexOf('}', idx));
    };
    expect(rule('.mobile-drawer-handle')).toMatch(/min-height:\s*44px/);
    for (const selector of [
      '.mobile-drawer-snap-group button,\n  .mobile-drawer-close',
      '.mobile-longpress-menu button',
    ]) {
      const body = rule(selector);
      expect(body, selector).toMatch(/min-width:\s*44px/);
      expect(body, selector).toMatch(/min-height:\s*44px/);
    }
    for (const selector of ['.mobile-year-badge', '.mobile-mode-select']) {
      expect(rule(selector), selector).toMatch(/min-height:\s*44px/);
    }
    for (const selector of [
      '.mobile-year-badge-popover-head button',
      '.mobile-menu-btn',
      ".app-header-search button[data-testid='search-open']",
    ]) {
      const body = rule(selector);
      expect(body, selector).toMatch(/min-width:\s*44px/);
      expect(body, selector).toMatch(/min-height:\s*44px/);
    }
  });
});

// ---- popstate behaviour through the real hook ----

type Loc = { pathname: string; search: string; hash: string };
const loc: Loc = { pathname: '/china-history-map/', search: '', hash: '' };
const historyWrites: string[] = [];

function installHistory() {
  const w = miniWindow as unknown as Record<string, unknown>;
  w.location = loc;
  w.history = {
    replaceState: (_s: unknown, _t: string, url: string) => {
      historyWrites.push(url);
      const u = new URL(url, 'http://localhost');
      loc.pathname = u.pathname;
      loc.search = u.search;
      loc.hash = u.hash;
    },
    pushState: (_s: unknown, _t: string, url: string) => {
      const u = new URL(url, 'http://localhost');
      loc.search = u.search;
    },
  };
  (globalThis as Record<string, unknown>).location = loc;
  (globalThis as Record<string, unknown>).history = w.history;
}

function Harness() {
  useAppUrlSync({ lessons: [], stories: [], isMobile: false });
  return null;
}

const roots: Root[] = [];

async function mountHarness() {
  const host = miniDocument.createElement('div');
  miniDocument.body.appendChild(host);
  const root = createRoot(host as unknown as Element);
  roots.push(root);
  await act(async () => {
    root.render(createElement(Harness));
  });
}

async function popTo(search: string) {
  loc.search = search;
  await act(async () => {
    miniWindow.dispatchEvent(new MiniEvent('popstate'));
  });
  await act(async () => {
    await Promise.resolve();
  });
}

beforeEach(() => {
  installHistory();
  historyWrites.length = 0;
  useCompareSession.setState({ active: false, yearA: 955, yearB: 1111, cmp: 'swipe', pos: 0.5 });
});

afterEach(() => {
  for (const root of roots.splice(0)) {
    act(() => {
      root.unmount();
    });
  }
  miniDocument.body.childNodes.splice(0);
});

describe('TR-222 P1-2 compare deep link and popstate sync (hook)', () => {
  it('opens compare without pos at 0.5 and does not write pos=0 back', async () => {
    loc.search = '?m=compare&t=1111&tB=1211&cmp=swipe';
    await mountHarness();
    const s = useCompareSession.getState();
    expect(s.active).toBe(true);
    expect(s.pos).toBe(0.5);
    expect(loc.search).not.toContain('pos=0&');
    expect(new URLSearchParams(loc.search).get('pos')).not.toBe('0');
  });

  it('syncs compare years, sub-mode and swipe pos on popstate while already in compare', async () => {
    loc.search = '?m=compare&t=1111&tB=1211&cmp=swipe&pos=0.5';
    await mountHarness();
    expect(useCompareSession.getState().yearA).toBe(1111);

    await popTo('?m=compare&t=1000&tB=1200&cmp=diff&pos=0.25');
    let s = useCompareSession.getState();
    expect(s.active).toBe(true);
    expect(s.yearA).toBe(1000);
    expect(s.yearB).toBe(1200);
    expect(s.cmp).toBe('diff');
    expect(s.pos).toBe(0.25);
    const p = new URLSearchParams(loc.search);
    expect(p.get('t')).toBe('1000');
    expect(p.get('tB')).toBe('1200');
    expect(p.get('cmp')).toBe('diff');
    expect(p.get('pos')).toBe('0.25');

    // 前进回到先前的对比 URL，空 pos 回到 0.5
    await popTo('?m=compare&t=1111&tB=1211&cmp=swipe&pos=');
    s = useCompareSession.getState();
    expect(s.yearA).toBe(1111);
    expect(s.yearB).toBe(1211);
    expect(s.cmp).toBe('swipe');
    expect(s.pos).toBe(0.5);
    expect(new URLSearchParams(loc.search).get('t')).toBe('1111');
  });

  it('still lets in-app compare edits write back to the URL after a popstate', async () => {
    loc.search = '?m=compare&t=1111&tB=1211&cmp=swipe&pos=0.5';
    await mountHarness();
    await popTo('?m=compare&t=1000&tB=1200&cmp=diff&pos=0.25');
    await act(async () => {
      useCompareSession.getState().setYearA(1050);
    });
    expect(new URLSearchParams(loc.search).get('t')).toBe('1050');
  });
});

describe('TR-226 residual 360px touch targets', () => {
  it('gives the mobile lesson button, menu items, and collapsed drawer actions a real >= 44px box', () => {
    const css = readFileSync(join(ROOT, 'src/mobile/mobile.css'), 'utf8').replace(
      /\/\*[\s\S]*?\*\//g,
      '',
    );
    expect(css).not.toMatch(/[^{}]*::after[^{}]*\{/);
    const blocks = css.split('@media (max-width: 767px)').slice(1);
    const block = blocks.find((b) => b.includes('.mobile-drawer-collapsed-actions button')) ?? '';
    const rule = (selector: string): string => {
      const idx = block.lastIndexOf(`${selector} {`);
      expect(idx, selector).toBeGreaterThanOrEqual(0);
      return block.slice(idx, block.indexOf('}', idx));
    };
    const lesson = rule('.lesson-menu-button');
    expect(lesson).toMatch(/min-width:\s*44px/);
    expect(lesson).toMatch(/min-height:\s*44px/);
    expect(lesson).not.toContain('::after');
    expect(rule('.mobile-menu-drawer button')).toMatch(/min-height:\s*44px/);
    const collapsed = rule('.mobile-drawer-collapsed-actions button');
    expect(collapsed).toMatch(/min-width:\s*44px/);
    expect(collapsed).toMatch(/min-height:\s*44px/);
  });
});
