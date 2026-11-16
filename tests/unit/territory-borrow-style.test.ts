import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ROOT_DIR } from '../../scripts/lib/io';
import { loadRegimes } from '../../scripts/lib/regimes';
import { KEY_YEAR_BORROWS, allBorrowRules } from '../../scripts/lib/territory-borrow';
import { borrowDisplayLabel } from '../../src/map/borrow-label';
import { TerritoryLegend } from '../../src/map/TerritoryLegend';
import { PALETTE } from '../../src/map/style';
import {
  BORROW_REGIME_COLORS,
  REGIME_COLORS,
  HATCH_BORROW_IMAGE,
  HATCH_MISSING_IMAGE,
  HATCH_TRIBAL_IMAGE,
  TERRITORY_LAYER_IDS,
  borrowRegimeColor,
  hatchImage,
  territoryLayers,
  type TerritoryIndex,
} from '../../src/map/territory';

/**
 * TR-69：借图层按政权着色 + 宣纸色斜线 + 政权色虚线框；标注统一「借 1111 谭图（非本年实测）」。
 * 色板为本 TR 新定（代码原无政权色板），DESIGN §13.1：相邻政权 CIEDE2000 ≥ 12——这里从严，五色两两
 * 以及与墨 / 朱砂（选中）/ 金（悬停）/ 宣纸（陆地）都 ≥ 12。
 */

function srgbToLab(hex: string): [number, number, number] {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r, g, b] = c.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)) as [
    number,
    number,
    number,
  ];
  const x = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047;
  const y = r * 0.2126 + g * 0.7152 + b * 0.0722;
  const z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
}

const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;

/** CIEDE2000（Sharma 2005）。 */
function ciede2000(l1: [number, number, number], l2: [number, number, number]): number {
  const [L1, a1, b1] = l1;
  const [L2, a2, b2] = l2;
  const cBar = (Math.hypot(a1, b1) + Math.hypot(a2, b2)) / 2;
  const g = 0.5 * (1 - Math.sqrt(cBar ** 7 / (cBar ** 7 + 25 ** 7)));
  const a1p = (1 + g) * a1;
  const a2p = (1 + g) * a2;
  const c1p = Math.hypot(a1p, b1);
  const c2p = Math.hypot(a2p, b2);
  const h = (b: number, ap: number) =>
    b === 0 && ap === 0 ? 0 : (deg(Math.atan2(b, ap)) + 360) % 360;
  const h1 = h(b1, a1p);
  const h2 = h(b2, a2p);
  const dL = L2 - L1;
  const dC = c2p - c1p;
  let dh = 0;
  if (c1p * c2p !== 0) {
    dh = h2 - h1;
    if (dh > 180) dh -= 360;
    else if (dh < -180) dh += 360;
  }
  const dH = 2 * Math.sqrt(c1p * c2p) * Math.sin(rad(dh / 2));
  const lBar = (L1 + L2) / 2;
  const cBarP = (c1p + c2p) / 2;
  let hBar = h1 + h2;
  if (c1p * c2p !== 0) {
    hBar =
      Math.abs(h1 - h2) <= 180
        ? (h1 + h2) / 2
        : h1 + h2 < 360
          ? (h1 + h2 + 360) / 2
          : (h1 + h2 - 360) / 2;
  }
  const t =
    1 -
    0.17 * Math.cos(rad(hBar - 30)) +
    0.24 * Math.cos(rad(2 * hBar)) +
    0.32 * Math.cos(rad(3 * hBar + 6)) -
    0.2 * Math.cos(rad(4 * hBar - 63));
  const dTheta = 30 * Math.exp(-(((hBar - 275) / 25) ** 2));
  const rc = 2 * Math.sqrt(cBarP ** 7 / (cBarP ** 7 + 25 ** 7));
  const sl = 1 + (0.015 * (lBar - 50) ** 2) / Math.sqrt(20 + (lBar - 50) ** 2);
  const sc = 1 + 0.045 * cBarP;
  const sh = 1 + 0.015 * cBarP * t;
  const rt = -Math.sin(rad(2 * dTheta)) * rc;
  return Math.sqrt((dL / sl) ** 2 + (dC / sc) ** 2 + (dH / sh) ** 2 + rt * (dC / sc) * (dH / sh));
}

const COLOR_EXPR = [
  'match',
  ['get', 'regimeId'],
  ...Object.entries(REGIME_COLORS).flatMap(([key, color]) => [`regime:${key}`, color]),
  PALETTE.ink,
];

describe('@m1 TR-69 borrow regime palette', () => {
  it('@m1 CIEDE2000 implementation matches Sharma 2005 reference pairs', () => {
    expect(ciede2000([50, 2.6772, -79.7751], [50, 0, -82.7485])).toBeCloseTo(2.0425, 4);
    expect(ciede2000([50, 2.5, 0], [73, 25, -18])).toBeCloseTo(27.1492, 4);
    expect(ciede2000([2.0776, 0.0795, -1.135], [0.9033, -0.0636, -0.5514])).toBeCloseTo(0.9082, 4);
  });

  it('@m1 has exactly the borrowing regimes with fixed colours (TR-76 伪齐，TR-86 蒙古/元，TR-91 后理，TR-100 南唐，TR-101 吴越 / 楚 / 南汉 / 北汉)', () => {
    expect(BORROW_REGIME_COLORS).toEqual({
      'northern-song': '#8B5A3C',
      'southern-song': '#3E8A73',
      'khitan-liao': '#A08040',
      jin: '#5F7A8A',
      'western-xia': '#7A5C8E',
      'liu-qi': '#8A4B55',
      'mongol-yuan': '#3E4A32',
      'later-dali': '#633A58',
      'southern-tang': '#1D723F',
      wuyue: '#2B6459',
      'chu-ma': '#8DBC2F',
      'southern-han': '#339299',
      'northern-han': '#64512B',
    });
    expect(borrowRegimeColor('regime:western-xia')).toBe('#7A5C8E');
    expect(borrowRegimeColor('regime:southern-tang')).toBe('#1D723F');
    expect(borrowRegimeColor('regime:later-dali')).toBe('#633A58');
    expect(borrowRegimeColor('regime:nope')).toBe(PALETTE.ink);
  });

  it('@m1 every pair and every pair with ink / select / hover / land is CIEDE2000 ≥ 12', () => {
    const colors = Object.values(BORROW_REGIME_COLORS);
    const others = [PALETTE.ink, PALETTE.select, PALETTE.hover, PALETTE.land];
    const low: string[] = [];
    for (let i = 0; i < colors.length; i += 1) {
      for (const other of [...colors.slice(i + 1), ...others]) {
        const d = ciede2000(srgbToLab(colors[i]!), srgbToLab(other));
        if (d < 12) low.push(`${colors[i]}–${other}: ${d.toFixed(1)}`);
      }
    }
    expect(low).toEqual([]);
  });

  it('@m1 palette keys are the regimes’ colorKey and cover every borrowing regime', () => {
    const regimes = loadRegimes(ROOT_DIR).items.map((item) => item.value);
    for (const key of Object.keys(BORROW_REGIME_COLORS)) {
      const regime = regimes.find((r) => r.id === `regime:${key}`);
      expect({ key, colorKey: regime?.colorKey }).toEqual({ key, colorKey: key });
    }
    const borrowing = new Set(
      [...KEY_YEAR_BORROWS, ...allBorrowRules(ROOT_DIR).rules].flatMap((r) => r.regimeIds),
    );
    expect([...borrowing].map((id) => id.replace(/^regime:/, '')).sort()).toEqual(
      Object.keys(BORROW_REGIME_COLORS).sort(),
    );
  });
});

describe('@m1 TR-84 measured and borrowed regimes share the palette', () => {
  it('@m1 REGIME_COLORS includes the borrow colours and the extra measured regimes', () => {
    for (const [key, color] of Object.entries(BORROW_REGIME_COLORS)) {
      expect(REGIME_COLORS[key]).toBe(color);
    }
    expect(REGIME_COLORS.wuyue).toBe('#2B6459');
    expect(REGIME_COLORS['wu-yang']).toBe('#5C9933');
    expect(REGIME_COLORS['southern-tang']).toBe('#1D723F');
    expect(REGIME_COLORS['chu-ma']).toBe('#8DBC2F');
    expect(REGIME_COLORS['southern-han']).toBe('#339299');
    expect(REGIME_COLORS['northern-han']).toBe('#64512B');
    expect(REGIME_COLORS.chengde).toBe('#BC672F');
    expect(REGIME_COLORS.yiwu).toBe('#A49E46');
  });

  it('@m1 every REGIME_COLORS pair and pair with ink / select / hover / land is CIEDE2000 ≥ 12', () => {
    const colors = Object.values(REGIME_COLORS);
    const others = [PALETTE.ink, PALETTE.select, PALETTE.hover, PALETTE.land];
    const low: string[] = [];
    for (let i = 0; i < colors.length; i += 1) {
      for (const other of [...colors.slice(i + 1), ...others]) {
        const d = ciede2000(srgbToLab(colors[i]!), srgbToLab(other));
        if (d < 12) low.push(`${colors[i]}–${other}: ${d.toFixed(1)}`);
      }
    }
    expect(low).toEqual([]);
  });

  it('@m1 measured piece fill and line use the same regime colour expression as borrow', () => {
    const layers = territoryLayers(1111) as unknown as Record<string, unknown>[];
    const byId = (id: string) => layers.find((l) => l.id === id)!;
    expect(byId('territory-piece-fill').paint).toEqual({
      'fill-color': COLOR_EXPR,
      'fill-opacity': 0.28,
    });
    expect(byId('territory-piece-line').paint).toEqual({
      'line-color': COLOR_EXPR,
      'line-width': 1.2,
    });
  });
});

describe('@m1 TR-69 borrow layers and hatch', () => {
  it('@m1 orders borrow fill, hatch, line together in the territory stack', () => {
    const i = TERRITORY_LAYER_IDS.indexOf('territory-borrow-fill');
    expect(TERRITORY_LAYER_IDS.slice(i, i + 3)).toEqual([
      'territory-borrow-fill',
      'territory-borrow-hatch',
      'territory-borrow-line',
    ]);
  });

  it('@m1 colours fill and dashed line by regimeId and stripes the face with the borrow hatch', () => {
    const layers = territoryLayers(1230) as unknown as Record<string, unknown>[];
    const byId = (id: string) => layers.find((l) => l.id === id)!;
    const filter = ['all', ['<=', ['get', 'y0'], 1230], ['>', ['get', 'y1'], 1230]];
    const fill = byId('territory-borrow-fill');
    const hatch = byId('territory-borrow-hatch');
    const line = byId('territory-borrow-line');
    for (const layer of [fill, hatch, line]) {
      expect(layer.source).toBe('territory');
      expect(layer['source-layer']).toBe('borrow');
      expect(layer.filter).toEqual(filter);
    }
    expect([fill.type, hatch.type, line.type]).toEqual(['fill', 'fill', 'line']);
    expect(fill.paint).toEqual({ 'fill-color': COLOR_EXPR, 'fill-opacity': 0.28 });
    expect(hatch.paint).toEqual({ 'fill-pattern': HATCH_BORROW_IMAGE, 'fill-opacity': 0.75 });
    expect(line.paint).toEqual({
      'line-color': COLOR_EXPR,
      'line-width': 1.2,
      'line-dasharray': [3, 2],
    });
  });

  it('@m1 borrow hatch is land-colour 45° stripes, distinct id from missing / tribal', () => {
    expect(new Set([HATCH_BORROW_IMAGE, HATCH_MISSING_IMAGE, HATCH_TRIBAL_IMAGE]).size).toBe(3);
    const { width, height, data } = hatchImage('borrow');
    expect([width, height, data.length]).toEqual([16, 16, 16 * 16 * 4]);
    let on = 0;
    for (let y = 0; y < 16; y += 1) {
      for (let x = 0; x < 16; x += 1) {
        const px = [...data.slice((y * 16 + x) * 4, (y * 16 + x) * 4 + 4)];
        if ((x + y) % 8 < 3) {
          expect(px).toEqual([0xf4, 0xee, 0xdf, 220]);
          on += 1;
        } else {
          expect(px).toEqual([0, 0, 0, 0]);
        }
      }
    }
    expect(on).toBe(96);
  });

  it('@m1 display label is per tan year, verbatim', () => {
    expect(borrowDisplayLabel(1111)).toBe('借 1111 谭图（非本年实测）');
    expect(borrowDisplayLabel(1142)).toBe('借 1142 谭图（非本年实测）');
    expect(borrowDisplayLabel(1208)).toBe('借 1208 谭图（非本年实测）');
  });
});

describe('@m1 TR-69 legend: one row per borrowing regime, label per window', () => {
  const B = '借 1111 谭图（非本年实测）';
  const index = {
    schema: 'territory-hand/1',
    range: [907, 1280],
    pieces: [],
    missing: [],
    capitals: [],
    tribal: [],
    regimes: [
      { id: 'regime:jin', name: '金', from: 1115, to: 1234 },
      { id: 'regime:western-xia', name: '西夏', from: 1038, to: 1227 },
    ],
    borrows: [
      {
        regimeId: 'regime:jin',
        tanYear: 1111,
        years: [],
        windows: [
          { from: 1142, to: 1160, label: B, tr: 'TR-63' },
          { from: 1165, to: 1205, label: B, tr: 'TR-64' },
        ],
        label: B,
      },
      {
        regimeId: 'regime:western-xia',
        tanYear: 1111,
        years: [1100],
        windows: [{ from: 1127, to: 1204, label: B, tr: 'TR-66' }],
        label: B,
      },
    ],
  } as unknown as TerritoryIndex;

  const rows = (year: number) => {
    const html = renderToStaticMarkup(createElement(TerritoryLegend, { index, year }));
    return [
      ...html.matchAll(
        /data-testid="territory-legend-borrow" data-regime-id="([^"]+)">(.*?)<\/div>/g,
      ),
    ].map((m) => [m[1], m[2]!.replace(/<span[^>]*><\/span>/, '')]);
  };

  it('@m1 1204: 金 second window and 西夏 TR-66 window, no 邻年近似', () => {
    expect(rows(1204)).toEqual([
      ['regime:jin', `金：${B}，1165–1205`],
      ['regime:western-xia', `西夏：${B}，1127–1204`],
    ]);
  });

  it('@m1 1150 picks the 1142–1160 window; key year has no range; swatch carries the regime colour', () => {
    expect(rows(1150)).toEqual([
      ['regime:jin', `金：${B}，1142–1160`],
      ['regime:western-xia', `西夏：${B}，1127–1204`],
    ]);
    expect(rows(1100)).toEqual([['regime:western-xia', `西夏：${B}`]]);
    expect(rows(1161)).toEqual([['regime:western-xia', `西夏：${B}，1127–1204`]]);
    const html = renderToStaticMarkup(createElement(TerritoryLegend, { index, year: 1150 }));
    expect(html).toContain('background-color:#5F7A8A;border-color:#5F7A8A');
    expect(html).toContain('background-color:#7A5C8E;border-color:#7A5C8E');
    expect(html).not.toContain('邻年近似');
  });
});
