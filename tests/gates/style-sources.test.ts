import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { LayerSpecification, StyleSpecification } from 'maplibre-gl';
import { describe, expect, it } from 'vitest';
import {
  BASELINE_SOURCE_LAYERS,
  BASEMAP_PMTILES_PATH,
  basemapStyle,
  layerDatasets,
  PALETTE,
  visibleDatasetIds,
} from '../../src/map/style';
import { checkStyleFills, checkStyleSources, DEM_ALLOWLIST } from '../../src/map/style-sources';

const here = dirname(fileURLToPath(import.meta.url));
const datasets = JSON.parse(
  readFileSync(resolve(here, '../../scripts/validate/datasets.json'), 'utf8'),
) as Record<string, unknown>;

const APP_ORIGIN = 'http://localhost:4173';
const BASE_HREF = `${APP_ORIGIN}/china-history-map/`;
const SRC_DIR = resolve(here, '../../src');

// 非运行时文档链接白名单：仅精确列出课程引文「查看原文（需联网）」的用户点击外链模板
// （src/learn/load.ts citationUrl，TR-97），它不是运行时资源请求。按完整模板串精确匹配。
const RUNTIME_URL_ALLOWLIST: string[] = ['https://zh.wikisource.org/w/index.php?oldid=${match[1]}'];
// TR-206：URL 内的模板插值 `${...}`（其中可含 `]`，如 `${match[1]}`）整体作为一个片段扫描，
// 避免在插值内部的 `]` 处提前截断而使 `${match[1]}&extra=1` 之类的后缀绕过精确白名单。
const HTTP_URL_PATTERN = /https?:\/\/(?:\$\{[^}]*\}|[^\s'"`<>)\]}])+/g;

/** 运行时源文件：src 下的 ts/tsx/css，排除不进入产物的同目录单测。 */
function isRuntimeSourceFile(name: string): boolean {
  return /\.(?:ts|tsx|css)$/.test(name) && !/\.test\.tsx?$/.test(name);
}

function collectHttpUrls(text: string): string[] {
  return text.match(HTTP_URL_PATTERN) ?? [];
}

function disallowedRuntimeUrls(text: string): string[] {
  return collectHttpUrls(text).filter(
    (url) =>
      !DEM_ALLOWLIST.some((prefix) => url.startsWith(prefix)) &&
      !RUNTIME_URL_ALLOWLIST.includes(url),
  );
}

function withSources(sources: Record<string, unknown>): StyleSpecification {
  return { version: 8, sources, layers: [] } as unknown as StyleSpecification;
}

describe('@m1 basemap style-sources gate', () => {
  it('@m1 accepts the standard basemap style', () => {
    const style = basemapStyle(BASE_HREF);
    expect(checkStyleSources(style, APP_ORIGIN)).toEqual([]);
  });

  it('@m1 builds the pmtiles url relative to the app base', () => {
    const style = basemapStyle(BASE_HREF);
    expect(style.sources.basemap).toMatchObject({
      type: 'vector',
      url: `pmtiles://${APP_ORIGIN}/china-history-map/${BASEMAP_PMTILES_PATH}`,
    });
    expect(style.glyphs).toBeUndefined();
    expect(style.sprite).toBeUndefined();
    expect(style.layers.some((layer) => layer.type === 'symbol')).toBe(false);
  });

  it('@m1 rejects an external pmtiles origin', () => {
    const style = withSources({
      basemap: {
        type: 'vector',
        url: 'pmtiles://https://evil.example/china-history-map/data/core/basemap.pmtiles',
      },
    });
    expect(checkStyleSources(style, APP_ORIGIN).length).toBeGreaterThan(0);
  });

  it('@m1 rejects vector tiles pointing at openfreemap/osm', () => {
    const style = withSources({
      basemap: {
        type: 'vector',
        tiles: ['https://tiles.openfreemap.org/planet/{z}/{x}/{y}.pbf'],
      },
    });
    expect(checkStyleSources(style, APP_ORIGIN).length).toBeGreaterThan(0);
  });

  it('@m1 rejects a raster OSM tile source', () => {
    const style = withSources({
      osm: {
        type: 'raster',
        tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
        tileSize: 256,
      },
    });
    expect(checkStyleSources(style, APP_ORIGIN).length).toBeGreaterThan(0);
  });

  it('@m1 rejects raster-dem tiles outside the DEM allowlist', () => {
    const style = withSources({
      dem: {
        type: 'raster-dem',
        tiles: ['https://s3.amazonaws.com/other-bucket/{z}/{x}/{y}.png'],
      },
    });
    expect(checkStyleSources(style, APP_ORIGIN).length).toBeGreaterThan(0);
  });

  it('@m1 rejects the mapterhorn lookalike host', () => {
    const style = withSources({
      dem: {
        type: 'raster-dem',
        tiles: ['https://tiles.mapterhorn.com.evil.example/{z}/{x}/{y}.webp'],
      },
    });
    expect(checkStyleSources(style, APP_ORIGIN).length).toBeGreaterThan(0);
  });

  it('@m1 accepts allowed raster-dem tiles from mapterhorn and elevation-tiles-prod', () => {
    for (const prefix of DEM_ALLOWLIST) {
      const style = withSources({
        dem: { type: 'raster-dem', tiles: [`${prefix}{z}/{x}/{y}.webp`] },
      });
      expect(checkStyleSources(style, APP_ORIGIN), prefix).toEqual([]);
    }
  });

  it('@m1 checks both url and tiles when raster-dem provides both', () => {
    const goodUrl = `pmtiles://${APP_ORIGIN}/china-history-map/data/dem/dem-cn-z7.pmtiles`;
    const goodTile = `${DEM_ALLOWLIST[0]}{z}/{x}/{y}.webp`;
    const badUrl = 'pmtiles://https://evil.example/china-history-map/data/dem/dem.pmtiles';
    const badTile = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

    expect(
      checkStyleSources(
        withSources({ dem: { type: 'raster-dem', url: goodUrl, tiles: [goodTile] } }),
        APP_ORIGIN,
      ),
    ).toEqual([]);
    expect(
      checkStyleSources(
        withSources({ dem: { type: 'raster-dem', url: badUrl, tiles: [goodTile] } }),
        APP_ORIGIN,
      ).length,
    ).toBeGreaterThan(0);
    expect(
      checkStyleSources(
        withSources({ dem: { type: 'raster-dem', url: goodUrl, tiles: [badTile] } }),
        APP_ORIGIN,
      ).length,
    ).toBeGreaterThan(0);
  });

  it('@m1 normalises DEM tile URLs before allowlist matching', () => {
    const tile = (url: string): StyleSpecification =>
      withSources({ dem: { type: 'raster-dem', tiles: [url] } });

    expect(
      checkStyleSources(
        tile('https://s3.amazonaws.com/elevation-tiles-prod/../other-bucket/{z}/{x}/{y}.png'),
        APP_ORIGIN,
      ).length,
    ).toBeGreaterThan(0);
    expect(
      checkStyleSources(
        tile('https://user@evil.example/elevation-tiles-prod/{z}/{x}/{y}.png'),
        APP_ORIGIN,
      ).length,
    ).toBeGreaterThan(0);
    expect(
      checkStyleSources(tile('https://tiles.mapterhorn.com/{z}/{x}/{y}.webp'), APP_ORIGIN),
    ).toEqual([]);
  });

  it('@m1 rejects external glyphs', () => {
    const style = {
      ...basemapStyle(BASE_HREF),
      glyphs: 'https://fonts.evil.example/{fontstack}/{range}.pbf',
    } as StyleSpecification;
    expect(checkStyleSources(style, APP_ORIGIN).length).toBeGreaterThan(0);
  });

  it('@m1 rejects an http/https origin mismatch', () => {
    const style = basemapStyle(BASE_HREF);
    expect(checkStyleSources(style, 'https://localhost:4173').length).toBeGreaterThan(0);
  });

  it('@m1 treats unparseable URLs as errors without throwing', () => {
    const style = withSources({
      basemap: { type: 'vector', url: 'pmtiles://://///' },
    });
    expect(() => checkStyleSources(style, APP_ORIGIN)).not.toThrow();
    expect(checkStyleSources(style, APP_ORIGIN).length).toBeGreaterThan(0);
  });

  it('@m1 rejects external sprite string and array', () => {
    const styleString = {
      ...basemapStyle(BASE_HREF),
      sprite: 'https://sprites.evil.example/sprite',
    } as StyleSpecification;
    expect(checkStyleSources(styleString, APP_ORIGIN).length).toBeGreaterThan(0);

    const styleArray = {
      ...basemapStyle(BASE_HREF),
      sprite: [{ id: 'default', url: 'https://sprites.evil.example/s' }],
    } as StyleSpecification;
    expect(checkStyleSources(styleArray, APP_ORIGIN).length).toBeGreaterThan(0);
  });

  it('@m1 accepts same-origin glyphs template and same-origin sprite', () => {
    const style = {
      ...basemapStyle(BASE_HREF),
      glyphs: 'http://localhost:4173/china-history-map/fonts/{fontstack}/{range}.pbf',
      sprite: 'http://localhost:4173/china-history-map/sprite',
    } as StyleSpecification;
    expect(checkStyleSources(style, APP_ORIGIN)).toEqual([]);
  });

  it('@m1 rejects relative glyphs', () => {
    const style = {
      ...basemapStyle(BASE_HREF),
      glyphs: '/fonts/{fontstack}/{range}.pbf',
    } as StyleSpecification;
    expect(checkStyleSources(style, APP_ORIGIN).length).toBeGreaterThan(0);
  });

  it('@m1 handles raster-dem pmtiles url and rejects non-pmtiles TileJSON url', () => {
    const styleOk = withSources({
      dem: {
        type: 'raster-dem',
        url: 'pmtiles://http://localhost:4173/china-history-map/data/dem/dem.pmtiles',
      },
    });
    expect(checkStyleSources(styleOk, APP_ORIGIN)).toEqual([]);

    const styleBad = withSources({
      dem: {
        type: 'raster-dem',
        url: 'https://tiles.mapterhorn.com/tiles.json',
      },
    });
    expect(checkStyleSources(styleBad, APP_ORIGIN).length).toBeGreaterThan(0);
  });
});

describe('@m1 basemap style metadata', () => {
  const style = basemapStyle(BASE_HREF);

  it('@m1 labels every non-background layer with registered datasets', () => {
    for (const layer of style.layers) {
      if (layer.id === 'background') continue;
      const ids = layerDatasets(layer);
      expect(ids.length, layer.id).toBeGreaterThan(0);
      for (const id of ids) {
        expect(Object.hasOwn(datasets, id), `${layer.id}: ${id}`).toBe(true);
      }
    }
  });

  it('@m1 maps each layer to the corrected DATA §1.3 datasets', () => {
    const expected: Record<string, string[]> = {
      'neighbor-fill': ['naturalearth', 'bzdt-gs2023-2767'],
      'country-fill': ['geoboundaries-chn-adm2', 'naturalearth', 'bzdt-gs2023-2767'],
      'province-line': [
        'geoboundaries-chn-adm2',
        'naturalearth',
        'prc-baselines',
        'bzdt-gs2023-2767',
      ],
      'sar-line': ['geoboundaries-chn-adm2'],
      'border-line': ['geoboundaries-chn-adm2', 'naturalearth', 'bzdt-gs2023-2767'],
      'border-undetermined-line': ['geoboundaries-chn-adm2', 'naturalearth', 'bzdt-gs2023-2767'],
      'coast-line': ['naturalearth'],
      'dash-line': ['bzdt-gs2023-2767'],
      'island-point': [
        'prc-baselines',
        'mnr-mca-2020-scs-names',
        'cgnc-1983-scs-names',
        'soa-2012-diaoyu-names',
        'bzdt-gs2023-2767',
      ],
    };
    for (const [id, ids] of Object.entries(expected)) {
      const layer = style.layers.find((candidate) => candidate.id === id);
      expect(layer, id).toBeDefined();
      expect(layerDatasets(layer!), id).toEqual(ids);
    }
  });

  it('@m1 attributes dash-line to the GS(2023)2767 standard map, not Natural Earth', () => {
    const layer = style.layers.find((candidate) => candidate.id === 'dash-line');
    expect(layer).toBeDefined();
    const ids = layerDatasets(layer!);
    expect(ids).toEqual(['bzdt-gs2023-2767']);
    expect(ids).not.toContain('naturalearth');
    const note = (datasets['bzdt-gs2023-2767'] as { note: string }).note;
    expect(note).toContain('GS(2023)2767号');
    expect(note).toContain('GS(2020)4628号');
  });

  it('@m1 reports both basemap datasets as visible at zoom 3.5', () => {
    const ids = visibleDatasetIds(style, 3.5);
    expect(ids).toContain('geoboundaries-chn-adm2');
    expect(ids).toContain('naturalearth');
  });

  it('@m1 keeps the layer order and palette from the spec', () => {
    expect(style.layers.map((layer) => layer.id)).toEqual([
      'background',
      'neighbor-fill',
      'country-fill',
      'province-line',
      'sar-line',
      'border-line',
      'border-undetermined-line',
      'coast-line',
      'dash-line',
      'island-point',
    ]);
    expect(PALETTE.land).toBe('#F4EEDF');
    expect(PALETTE.sea).toBe('#E3DED0');
  });

  it('@m1 renders island points as visible circles at low zoom', () => {
    const layer = style.layers.find((candidate) => candidate.id === 'island-point');
    expect(layer).toBeDefined();
    expect(layer).toMatchObject({
      type: 'circle',
      source: 'basemap',
      'source-layer': 'island_point',
    });
    const paint = layer?.paint as Record<string, unknown>;
    expect(paint['circle-color']).toBe(PALETTE.ink);
    expect(paint['circle-stroke-color']).toBe(PALETTE.land);
    const radius = paint['circle-radius'];
    expect(Array.isArray(radius)).toBe(true);
    expect(radius).toEqual(['interpolate', ['linear'], ['zoom'], 0, 3, 6, 4, 10, 5]);
    expect(radius as unknown[]).toContain(0);
    expect((radius as unknown[])[(radius as unknown[]).indexOf(0) + 1]).toBeGreaterThanOrEqual(3);
  });
});

describe('@m1 style fill gate', () => {
  const style = basemapStyle(BASE_HREF);

  function appendLayer(base: StyleSpecification, layer: LayerSpecification): StyleSpecification {
    return { ...base, layers: [...base.layers, layer] };
  }

  it('@m1 accepts the standard basemap style', () => {
    expect(checkStyleFills(basemapStyle(BASE_HREF))).toEqual([]);
  });

  it('@m1 does not reference scs_islands and fills country from land', () => {
    expect(
      style.layers.some(
        (layer) => 'source-layer' in layer && layer['source-layer'] === 'scs_islands',
      ),
    ).toBe(false);
    const countryFill = style.layers.find((layer) => layer.id === 'country-fill');
    expect(
      countryFill && 'source-layer' in countryFill ? countryFill['source-layer'] : undefined,
    ).toBe('land');
  });

  for (const sourceLayer of BASELINE_SOURCE_LAYERS) {
    it(`@m1 rejects a fill on ${sourceLayer}`, () => {
      const filled = appendLayer(style, {
        id: 'x',
        type: 'fill',
        source: 'basemap',
        'source-layer': sourceLayer,
        paint: {},
      });
      const errors = checkStyleFills(filled);
      expect(errors).toHaveLength(1);
      expect(errors[0]).toContain('x');
      expect(errors[0]).toContain(sourceLayer);
    });
  }

  it('@m1 rejects a fill-extrusion on scs_islands', () => {
    const extruded = appendLayer(style, {
      id: 'x',
      type: 'fill-extrusion',
      source: 'basemap',
      'source-layer': 'scs_islands',
      paint: {},
    });
    const errors = checkStyleFills(extruded);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain('x');
    expect(errors[0]).toContain('scs_islands');
  });

  it('@m1 rejects a vector fill without source-layer', () => {
    const unfilled = appendLayer(style, {
      id: 'x',
      type: 'fill',
      source: 'basemap',
      paint: {},
    });
    const errors = checkStyleFills(unfilled);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain('x');
    expect(errors[0]).toContain('source-layer');
  });

  it('@m1 allows a line on scs_islands', () => {
    const outlined = appendLayer(style, {
      id: 'x',
      type: 'line',
      source: 'basemap',
      'source-layer': 'scs_islands',
      paint: {},
    });
    expect(checkStyleFills(outlined)).toEqual([]);
  });
});

describe('@m1 src third-party runtime URL gate', () => {
  it('@m1 flags non-allowlisted URLs in the scanner helper', () => {
    expect(disallowedRuntimeUrls("const url = 'https://tile.openstreetmap.org/';")).toEqual([
      'https://tile.openstreetmap.org/',
    ]);
  });

  it('@m1 citation-link allowlist is exact and still flags other third-party URLs', () => {
    expect(
      disallowedRuntimeUrls(
        'return match ? `https://zh.wikisource.org/w/index.php?oldid=${match[1]}` : null;',
      ),
    ).toEqual([]);
    expect(disallowedRuntimeUrls("fetch('https://zh.wikisource.org/w/api.php');")).toEqual([
      'https://zh.wikisource.org/w/api.php',
    ]);
    expect(disallowedRuntimeUrls("'https://zh.wikisource.org/w/index.php?oldid=123&x=1'")).toEqual([
      'https://zh.wikisource.org/w/index.php?oldid=123&x=1',
    ]);
    // TR-206：插值后追加参数的模板必须被完整扫描并拦截，不得在 `]` 处截断成白名单串。
    expect(
      disallowedRuntimeUrls(
        'return `https://zh.wikisource.org/w/index.php?oldid=${match[1]}&extra=1`;',
      ),
    ).toEqual(['https://zh.wikisource.org/w/index.php?oldid=${match[1]}&extra=1']);
    expect(
      disallowedRuntimeUrls(
        'return `https://zh.wikisource.org/w/index.php?oldid=${match[1]}&amp;extra=1`;',
      ),
    ).toEqual(['https://zh.wikisource.org/w/index.php?oldid=${match[1]}&amp;extra=1']);
    expect(disallowedRuntimeUrls("const u = 'https://tile.openstreetmap.org/1/2/3.png';")).toEqual([
      'https://tile.openstreetmap.org/1/2/3.png',
    ]);
  });

  it('@m1 runtime scan skips colocated unit tests but still covers runtime sources', () => {
    const names = readdirSync(SRC_DIR, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => entry.name);
    expect(names).toContain('load.test.ts');
    expect(isRuntimeSourceFile('load.test.ts')).toBe(false);
    expect(isRuntimeSourceFile('panel.test.tsx')).toBe(false);
    expect(isRuntimeSourceFile('load.ts')).toBe(true);
    expect(isRuntimeSourceFile('pmtiles-range.ts')).toBe(true);
    // 运行时文件里的第三方 URL 与本地测试 base 以外的 URL 仍会被拦截。
    expect(disallowedRuntimeUrls("const base = 'http://127.0.0.1/china-history-map/';")).toEqual([
      'http://127.0.0.1/china-history-map/',
    ]);
  });

  it('@m1 src contains no third-party runtime URLs', () => {
    const files = readdirSync(SRC_DIR, { recursive: true, withFileTypes: true })
      .filter(
        (entry) =>
          // 同目录单测（*.test.ts / *.test.tsx）不进入运行时产物，其中的本地测试 base 不算运行时 URL。
          entry.isFile() && isRuntimeSourceFile(entry.name),
      )
      .map((entry) => join(entry.parentPath, entry.name));
    expect(files.length).toBeGreaterThan(0);

    const failures: string[] = [];
    for (const file of files) {
      const rel = relative(SRC_DIR, file);
      for (const url of disallowedRuntimeUrls(readFileSync(file, 'utf8'))) {
        failures.push(`${rel}: ${url}`);
      }
    }
    expect(failures).toEqual([]);
  });
});
