import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import {
  hiddenPieceIds,
  loadHandPieceClip,
  parseHandPieceClip,
} from '../../src/map/hand-piece-clip';
import { basemapStyle } from '../../src/map/style';
import { checkStyleFills, checkStyleSources } from '../../src/map/style-sources';
import {
  HATCH_MISSING_IMAGE,
  HATCH_TRIBAL_IMAGE,
  TERRITORY_LAYER_IDS,
  aliveInYear,
  capitalFilter,
  missingFilter,
  hatchImage,
  loadTerritoryIndex,
  missingRegimeIds,
  pieceFilter,
  setTerritoryYear,
  lunarMonthLabel,
  subYearBadges,
  subYearMonths,
  territoryLayers,
  withTerritory,
  yearFilter,
  type TerritoryIndex,
} from '../../src/map/territory';

const here = dirname(fileURLToPath(import.meta.url));
const datasets = JSON.parse(
  readFileSync(resolve(here, '../../scripts/validate/datasets.json'), 'utf8'),
) as Record<string, unknown>;

const APP_ORIGIN = 'http://localhost:4173';
const BASE_HREF = `${APP_ORIGIN}/china-history-map/`;

const INDEX: TerritoryIndex = {
  schema: 'territory-hand/1',
  range: [907, 1279],
  pieces: [],
  missing: [
    { regimeId: 'regime:fx-a', from: 920, to: 930, fids: [] },
    { regimeId: 'regime:fx-a', from: 940, to: 960, fids: [] },
    { regimeId: 'regime:fx-b', from: 950, to: 1000, fids: [] },
  ],
  capitals: [{ id: 'capital:fx-a', regimeId: 'regime:fx-a', name: '夷州', from: 920, to: 930 }],
  tribal: [{ id: 'tribal:fx-a', name: '山后诸部', from: 907, to: 1279 }],
  regimes: [
    { id: 'regime:fx-a', name: '楚（张邦昌）', start: 1127, end: 1127 },
    { id: 'regime:fx-b', name: '西夏', start: 1038, end: 1227 },
  ],
};

const SUB_YEAR_INDEX: TerritoryIndex = {
  ...INDEX,
  regimes: [
    {
      id: 'regime:sub-early',
      name: '楚（张邦昌）',
      start: 1127,
      end: 1127,
      subYear: true,
      startJdn: 2132804,
      endJdn: 2132835,
    },
    {
      id: 'regime:sub-late',
      name: '齐（刘豫）',
      start: 1130,
      end: 1137,
      subYear: true,
      startJdn: 2133943,
      endJdn: 2134265,
    },
  ],
};

const SUB_YEAR_NO_JDN_INDEX: TerritoryIndex = {
  ...INDEX,
  regimes: [
    { id: 'regime:sub-start', name: '楚（张邦昌）', start: 1127, end: 1130, subYear: true },
    { id: 'regime:sub-one-year', name: '一年政权', start: 1127, end: 1127, subYear: true },
    { id: 'regime:sub-end', name: '齐（刘豫）', start: 1128, end: 1130, subYear: true },
  ],
};

describe('@m1 territory filters', () => {
  it('@m1 shapes the year filter', () => {
    expect(yearFilter(920)).toEqual(['all', ['<=', ['get', 'y0'], 920], ['>', ['get', 'y1'], 920]]);
  });

  it('@m1 omits the hidden-id clause for an empty list', () => {
    expect(pieceFilter(920)).toEqual(yearFilter(920));
    expect(pieceFilter(920, [])).toEqual(yearFilter(920));
  });

  it('@m1 excludes hidden piece ids', () => {
    expect(pieceFilter(920, ['piece-b', 'piece-a'])).toEqual([
      'all',
      ['<=', ['get', 'y0'], 920],
      ['>', ['get', 'y1'], 920],
      ['!', ['in', ['get', 'id'], ['literal', ['piece-b', 'piece-a']]]],
    ]);
  });
});

describe('@m1 withTerritory', () => {
  const base = basemapStyle(BASE_HREF);
  const baseLayers = base.layers.map((layer) => layer.id);
  const composed = withTerritory(base, BASE_HREF, 920);

  it('@m1 keeps every basemap layer first and appends territory layers in order', () => {
    const ids = composed.layers.map((layer) => layer.id);
    expect(ids.slice(0, baseLayers.length)).toEqual(baseLayers);
    expect(ids.slice(baseLayers.length)).toEqual([...TERRITORY_LAYER_IDS]);
  });

  it('@m1 does not mutate the input style', () => {
    expect(base.layers).toHaveLength(baseLayers.length);
    expect(Object.keys(base.sources)).toEqual(['basemap']);
    expect(composed).not.toBe(base);
  });

  it('@m1 passes the style-sources and style-fills gates', () => {
    expect(checkStyleSources(composed, APP_ORIGIN)).toEqual([]);
    expect(checkStyleFills(composed)).toEqual([]);
  });

  it('@m1 builds the pmtiles url relative to the app base like the basemap does', () => {
    const source = composed.sources.territory as { type: string; url: string };
    expect(source.type).toBe('vector');
    expect(source.url).toBe(
      `pmtiles://${APP_ORIGIN}/china-history-map/data/core/territory-hand.pmtiles`,
    );
  });

  it('@m1 labels every territory layer with registered datasets', () => {
    const territoryLayers = composed.layers.slice(baseLayers.length);
    for (const layer of territoryLayers) {
      const metadata = layer.metadata as Record<string, unknown> | undefined;
      const ids = metadata?.['chm:datasets'];
      expect(Array.isArray(ids), layer.id).toBe(true);
      for (const id of ids as string[]) {
        expect(Object.hasOwn(datasets, id), `${layer.id}: ${id}`).toBe(true);
      }
    }
  });

  it('@m1 keeps text- properties off every territory symbol layer', () => {
    const territoryLayers = composed.layers.slice(baseLayers.length);
    for (const layer of territoryLayers) {
      if (layer.type !== 'symbol') continue;
      const layout = layer.layout as Record<string, unknown> | undefined;
      for (const key of Object.keys(layout ?? {})) {
        expect(key.startsWith('text-'), `${layer.id}: ${key}`).toBe(false);
      }
    }
  });
});

describe('@m1 hatchImage', () => {
  it('@m1 creates full RGBA buffers by default size', () => {
    const missing = hatchImage('missing');
    expect(missing.width).toBe(16);
    expect(missing.height).toBe(16);
    expect(missing.data).toBeInstanceOf(Uint8Array);
    expect(missing.data.length).toBe(16 * 16 * 4);

    const tribal = hatchImage('tribal');
    expect(tribal.width).toBe(8);
    expect(tribal.height).toBe(8);
    expect(tribal.data.length).toBe(8 * 8 * 4);
  });

  it('@m1 honours an explicit size', () => {
    expect(hatchImage('missing', 4).width).toBe(4);
    expect(hatchImage('missing', 4).data.length).toBe(64);
  });

  it('@m1 mixes transparent and ink pixels', () => {
    const { data } = hatchImage('missing');
    expect(data.some((value) => value === 0)).toBe(true);
    expect(data.some((value) => value > 0)).toBe(true);
  });

  it('@m1 keeps the missing icon round: corners stay transparent', () => {
    const { width, data } = hatchImage('missing');
    for (const [x, y] of [
      [0, 0],
      [width - 1, 0],
      [0, width - 1],
      [width - 1, width - 1],
    ]) {
      expect(data[(y * width + x) * 4 + 3], `${x},${y}`).toBe(0);
    }
  });

  it('@m1 names the two image ids', () => {
    expect(HATCH_MISSING_IMAGE).toBe('chm-hatch-missing');
    expect(HATCH_TRIBAL_IMAGE).toBe('chm-hatch-tribal');
  });
});

describe('@m1 lunarMonthLabel', () => {
  it('@m1 formats 正/四 and leap months', () => {
    expect(lunarMonthLabel(1)).toBe('正');
    expect(lunarMonthLabel(4)).toBe('四');
    expect(lunarMonthLabel(4, true)).toBe('闰四');
  });
});

describe('@m1 subYearMonths', () => {
  it('@m1 converts days to calendar months', () => {
    expect(subYearMonths(2132804, 2132835)).toBe(1);
    expect(subYearMonths(10, 10)).toBe(1);
    expect(subYearMonths(0, 176)).toBe(6);
  });
});

describe('@m1 subYearBadges', () => {
  it('@m1 labels a one-month interregnum regime in its year', () => {
    expect(subYearBadges(SUB_YEAR_INDEX, 1127)).toEqual([
      {
        regimeId: 'regime:sub-early',
        label: '楚（张邦昌） · 本年内存续约 1 个月',
      },
    ]);
  });

  it('@m1 hides badges after the regime is gone', () => {
    expect(subYearBadges(SUB_YEAR_INDEX, 1128)).toEqual([]);
  });

  it('@m1 labels mid-year end without subYear when endLunar present', () => {
    const index: TerritoryIndex = {
      ...INDEX,
      regimes: [
        {
          id: 'regime:tang',
          name: '唐',
          start: 618,
          end: 907,
          endLunar: { month: 4, leap: false },
        },
        {
          id: 'regime:later-liang',
          name: '后梁',
          start: 907,
          end: 923,
          startLunar: { month: 4, leap: false },
        },
      ],
    };
    expect(subYearBadges(index, 907)).toEqual([
      { regimeId: 'regime:tang', label: '唐 · 至四月' },
      { regimeId: 'regime:later-liang', label: '后梁 · 四月起' },
    ]);
  });

  it('@m1 falls back to 本年亡/立 for start/end year without lunar', () => {
    expect(subYearBadges(INDEX, 1127)).toEqual([
      { regimeId: 'regime:fx-a', label: '楚（张邦昌） · 本年亡（月份未录）' },
    ]);
  });

  it('@m1 labels start and end years when JDNs are missing', () => {
    expect(subYearBadges(SUB_YEAR_NO_JDN_INDEX, 1127)).toEqual([
      { regimeId: 'regime:sub-start', label: '楚（张邦昌） · 本年立（月份未录）' },
      { regimeId: 'regime:sub-one-year', label: '一年政权 · 本年亡（月份未录）' },
    ]);
    expect(subYearBadges(SUB_YEAR_NO_JDN_INDEX, 1128)).toEqual([
      { regimeId: 'regime:sub-end', label: '齐（刘豫） · 本年立（月份未录）' },
    ]);
    expect(subYearBadges(SUB_YEAR_NO_JDN_INDEX, 1130)).toEqual([
      { regimeId: 'regime:sub-start', label: '楚（张邦昌） · 本年亡（月份未录）' },
      { regimeId: 'regime:sub-end', label: '齐（刘豫） · 本年亡（月份未录）' },
    ]);
  });

  it('@m1 prefers the JDN month span when both JDNs are present', () => {
    expect(subYearBadges(SUB_YEAR_INDEX, 1127)).toEqual([
      { regimeId: 'regime:sub-early', label: '楚（张邦昌） · 本年内存续约 1 个月' },
    ]);
  });
});

describe('@m1 missingRegimeIds and aliveInYear', () => {
  it('@m1 lists alive mark regimes in index order, de-duplicated', () => {
    expect(missingRegimeIds(INDEX, 920)).toEqual(['regime:fx-a']);
    expect(missingRegimeIds(INDEX, 955)).toEqual(['regime:fx-a', 'regime:fx-b']);
    expect(missingRegimeIds(INDEX, 1300)).toEqual([]);
  });

  it('@m1 uses closed display intervals including the end year', () => {
    expect(aliveInYear(900, 905, 904)).toBe(true);
    expect(aliveInYear(900, 905, 905)).toBe(true);
    expect(aliveInYear(900, 905, 906)).toBe(false);
    expect(aliveInYear(1127, 1127, 1127)).toBe(true);
  });
});

describe('@m1 parseHandPieceClip', () => {
  it('@m1 keeps only hide/clip entries', () => {
    const parsed = parseHandPieceClip({
      'piece-a': { action: 'hide' },
      'piece-b': { action: 'clip', clipBy: ['admin-1'] },
      'piece-c': { action: 'nope' },
      'piece-d': 'hide',
      'piece-e': null,
    });
    expect(parsed).toEqual({
      'piece-a': { action: 'hide' },
      'piece-b': { action: 'clip', clipBy: ['admin-1'] },
    });
  });

  it('@m1 drops entries with a malformed clipBy', () => {
    const parsed = parseHandPieceClip({
      'piece-a': { action: 'hide' },
      'piece-b': { action: 'clip', clipBy: 'admin-1' },
      'piece-c': { action: 'clip', clipBy: [1, 2] },
    });
    expect(parsed).toEqual({ 'piece-a': { action: 'hide' } });
  });

  it('@m1 returns {} for a non-object', () => {
    expect(parseHandPieceClip(null)).toEqual({});
    expect(parseHandPieceClip('hide')).toEqual({});
  });

  it('@m1 hides both hidden and clipped pieces, sorted', () => {
    expect(
      hiddenPieceIds({ 'b-piece': { action: 'clip' }, 'a-piece': { action: 'hide' } }),
    ).toEqual(['a-piece', 'b-piece']);
    expect(hiddenPieceIds({})).toEqual([]);
  });
});

describe('@m1 loadHandPieceClip', () => {
  it('@m1 never fetches when there are no pieces', async () => {
    const fetchMock = vi.fn();
    await expect(loadHandPieceClip(BASE_HREF, 0, fetchMock)).resolves.toEqual({});
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('@m1 falls back to {} on a 404', async () => {
    const fetchMock = vi.fn(async () => new Response('not found', { status: 404 }));
    await expect(loadHandPieceClip(BASE_HREF, 2, fetchMock)).resolves.toEqual({});
  });

  it('@m1 falls back to {} when fetch throws', async () => {
    const fetchMock = vi.fn(async () => {
      throw new Error('boom');
    });
    await expect(loadHandPieceClip(BASE_HREF, 2, fetchMock)).resolves.toEqual({});
  });

  it('@m1 parses a valid clip file', async () => {
    const fetchMock = vi.fn(
      async () => new Response(JSON.stringify({ 'piece-a': { action: 'clip' } }), { status: 200 }),
    );
    await expect(loadHandPieceClip(BASE_HREF, 2, fetchMock)).resolves.toEqual({
      'piece-a': { action: 'clip' },
    });
  });
});

describe('@m1 loadTerritoryIndex', () => {
  it('@m1 returns null on a non-ok response', async () => {
    const fetchMock = vi.fn(async () => new Response('missing', { status: 404 }));
    await expect(loadTerritoryIndex(BASE_HREF, fetchMock)).resolves.toBeNull();
  });

  it('@m1 returns null for a wrong schema', async () => {
    const fetchMock = vi.fn(
      async () => new Response(JSON.stringify({ schema: 'other/1' }), { status: 200 }),
    );
    await expect(loadTerritoryIndex(BASE_HREF, fetchMock)).resolves.toBeNull();
  });

  it('@m1 parses a valid index', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify(INDEX), { status: 200 }));
    await expect(loadTerritoryIndex(BASE_HREF, fetchMock)).resolves.toEqual(INDEX);
  });
});

describe('@m1 setTerritoryYear', () => {
  it('@m1 re-filters only the layers that exist', () => {
    const existing = new Set<string>(['territory-piece-fill', 'territory-capital']);
    const setFilterCalls: [string, unknown][] = [];
    const map = {
      getLayer: (id: string) => (existing.has(id) ? ({} as never) : undefined),
      setFilter: (id: string, filter: unknown) => {
        setFilterCalls.push([id, filter]);
      },
    };
    setTerritoryYear(map as never, 1127, ['piece-a']);
    expect(setFilterCalls.map(([id]) => id)).toEqual(['territory-piece-fill', 'territory-capital']);
    expect(setFilterCalls[0][1]).toEqual(pieceFilter(1127, ['piece-a']));
    expect(setFilterCalls[1][1]).toEqual(yearFilter(1127));
  });

  it('@m1 960 hides the Later Zhou Kaifeng capital point', () => {
    const existing = new Set<string>(['territory-capital']);
    const setFilterCalls: [string, unknown][] = [];
    const map = {
      getLayer: (id: string) => (existing.has(id) ? ({} as never) : undefined),
      setFilter: (id: string, filter: unknown) => {
        setFilterCalls.push([id, filter]);
      },
    };
    setTerritoryYear(map as never, 960);
    expect(setFilterCalls).toEqual([['territory-capital', capitalFilter(960)]]);
    expect(capitalFilter(960)).toEqual([
      'any',
      [
        'all',
        ['<=', ['get', 'y0'], 960],
        ['>', ['get', 'y1'], 960],
        ['!=', ['get', 'id'], 'capital:later-zhou-kaifeng'],
      ],
      ['==', ['get', 'id'], 'capital:khitan-liao-lindong'],
    ]);
    expect(capitalFilter(961)).toEqual([
      'any',
      yearFilter(961),
      ['==', ['get', 'id'], 'capital:khitan-liao-lindong'],
    ]);
    expect(missingFilter(960)).toEqual([
      'all',
      ['<=', ['get', 'y0'], 960],
      ['>', ['get', 'y1'], 960],
      ['!=', ['get', 'capitalId'], 'capital:later-zhou-kaifeng'],
    ]);
    expect(missingFilter(961)).toEqual(yearFilter(961));
  });

  it('@m1 shows Liao Shangjing in 1111 and 960 even when tile y1 is still 939, not in 1120', () => {
    expect(capitalFilter(1111)).toEqual([
      'any',
      yearFilter(1111),
      ['==', ['get', 'id'], 'capital:khitan-liao-lindong'],
    ]);
    expect(capitalFilter(1119)).toEqual([
      'any',
      yearFilter(1119),
      ['==', ['get', 'id'], 'capital:khitan-liao-lindong'],
    ]);
    expect(capitalFilter(1120)).toEqual(yearFilter(1120));
    expect(capitalFilter(917)).toEqual(yearFilter(917));
  });

  it('@m1 initial style also hides Later Zhou Kaifeng at 960', () => {
    const layers = territoryLayers(960) as unknown as { id: string; filter: unknown }[];
    const byId = (id: string) => layers.find((layer) => layer.id === id)!;
    expect(byId('territory-capital').filter).toEqual(capitalFilter(960));
    expect(byId('territory-missing-hatch').filter).toEqual(missingFilter(960));
    expect(byId('territory-missing-ring').filter).toEqual(missingFilter(960));
  });
});
