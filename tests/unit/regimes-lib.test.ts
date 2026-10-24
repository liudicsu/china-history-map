import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  EXCLUDED_FILE,
  MISSING_FILE,
  PENDING_FILE,
  PLACES_FILE,
  REGIMES_DIR,
  TERRITORY_DIR,
  aliveIn,
  displayEnd,
  loadExcluded,
  loadMissingMarks,
  loadPending,
  loadPlaces,
  loadRegimes,
  loadTerritoryPieces,
} from '../../scripts/lib/regimes';

const roots: string[] = [];

function tempRoot(): string {
  const root = mkdtempSync(join(tmpdir(), 'chm-regimes-'));
  roots.push(root);
  return root;
}

function writeFixture(root: string, relativePath: string, content: string): void {
  const filePath = join(root, relativePath);
  mkdirSync(dirname(filePath), { recursive: true });
  writeFileSync(filePath, content);
}

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

describe('@m1 regimes lib', () => {
  it('@m1 display intervals are closed and include the end year', () => {
    expect(displayEnd(907, 960)).toBe(961);
    expect(displayEnd(907, 907)).toBe(908);
    expect(aliveIn(907, 960, 906)).toBe(false);
    expect(aliveIn(907, 960, 907)).toBe(true);
    expect(aliveIn(907, 960, 959)).toBe(true);
    expect(aliveIn(907, 960, 960)).toBe(true);
    expect(aliveIn(907, 960, 961)).toBe(false);
    expect(aliveIn(907, 907, 907)).toBe(true);
    expect(aliveIn(907, 907, 908)).toBe(false);
  });

  it('@m1 loads regimes from regime files but not territory or excluded data', () => {
    const root = tempRoot();
    writeFixture(
      root,
      join(REGIMES_DIR, 'fixture.yaml'),
      [
        '- id: regime:fixture-alpha',
        '  type: regime',
        '  name: 夹具甲',
        '  start: 907',
        '  end: 923',
        '  sources:',
        '    - id: fixture-source',
        '      license: CC0-1.0',
        '- id: regime:fixture-beta',
        '  type: regime',
        '  name: 夹具乙',
        '  start: 923',
        '  end: 960',
        '  sources:',
        '    - id: fixture-source',
        '      license: CC0-1.0',
        '',
      ].join('\n'),
    );
    writeFixture(
      root,
      join(TERRITORY_DIR, 'piece.yaml'),
      [
        '- id: piece:fixture-a',
        '  type: territory-piece',
        '  regimeId: regime:fixture-alpha',
        '',
      ].join('\n'),
    );
    writeFixture(
      root,
      EXCLUDED_FILE,
      ['- ddbcDynastyId: "1"', '  name: 夹具甲', '  reason: 夹具原因', ''].join('\n'),
    );

    const result = loadRegimes(root);

    expect(result.issues).toEqual([]);
    expect(result.items.map((item) => item.value.id)).toEqual([
      'regime:fixture-alpha',
      'regime:fixture-beta',
    ]);
    expect(result.items[0].file).toBe('data-src/regimes/fixture.yaml');
    expect(result.items[0].path).toBe('$[0]');
    expect(result.items[1].path).toBe('$[1]');
  });

  it('@m1 loads territory pieces and keeps geojson geometry', () => {
    const root = tempRoot();
    const geometry = {
      type: 'Polygon',
      coordinates: [
        [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 0],
        ],
      ],
    };
    writeFixture(
      root,
      join(TERRITORY_DIR, 'hand.geojson'),
      JSON.stringify({
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            properties: {
              id: 'piece:fixture-a',
              type: 'territory-piece',
              regimeId: 'regime:fixture-alpha',
            },
            geometry,
          },
        ],
      }),
    );
    writeFixture(
      root,
      join(TERRITORY_DIR, 'pieces.yaml'),
      [
        '- id: piece:fixture-b',
        '  type: territory-piece',
        '  regimeId: regime:fixture-alpha',
        '',
      ].join('\n'),
    );
    writeFixture(root, MISSING_FILE, '[]\n');

    const result = loadTerritoryPieces(root);

    expect(result.issues).toEqual([]);
    expect(result.items).toHaveLength(2);
    expect(result.items[0].value.props.id).toBe('piece:fixture-a');
    expect(result.items[0].value.geometry).toEqual(geometry);
    expect(result.items[0].file).toBe('data-src/regimes/territory/hand.geojson');
    expect(result.items[0].path).toBe('$.features[0].properties');
    expect(result.items[1].value.props.id).toBe('piece:fixture-b');
    expect(result.items[1].value.geometry).toBeUndefined();
    expect(result.items[1].path).toBe('$[0]');
  });

  it('@m1 loads places with names and skips places.yaml when loading pieces', () => {
    const root = tempRoot();
    writeFixture(
      root,
      PLACES_FILE,
      [
        '- id: settlement:fixture-place',
        '  lng: 100',
        '  lat: 30',
        '  confidence: low',
        '  names:',
        '    - name: 夹具城',
        '      from: 907',
        '      to: 960',
        '      sources:',
        '        - id: fixture',
        '          license: CC0-1.0',
        '          locator: fixture#1',
        '  coordSources:',
        '    - id: fixture',
        '      license: CC0-1.0',
        '      locator: fixture#1',
        '',
      ].join('\n'),
    );

    const places = loadPlaces(root);
    expect(places.issues).toEqual([]);
    expect(places.items).toHaveLength(1);
    expect(places.items[0]).toEqual({
      value: {
        id: 'settlement:fixture-place',
        lng: 100,
        lat: 30,
        confidence: 'low',
        names: [
          {
            name: '夹具城',
            from: 907,
            to: 960,
            sources: [{ id: 'fixture', license: 'CC0-1.0', locator: 'fixture#1' }],
          },
        ],
        coordSources: [{ id: 'fixture', license: 'CC0-1.0', locator: 'fixture#1' }],
      },
      file: PLACES_FILE,
      path: '$[0]',
    });
    expect(loadTerritoryPieces(root)).toEqual({ items: [], issues: [] });
  });

  it('@m1 treats a .json FeatureCollection as GeoJSON and keeps geometry', () => {
    const root = tempRoot();
    const geometry = {
      type: 'Point',
      coordinates: [0, 0],
    };
    writeFixture(
      root,
      join(TERRITORY_DIR, 'pieces.json'),
      JSON.stringify({
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            properties: {
              id: 'piece:fixture-json',
              type: 'territory-piece',
              regimeId: 'regime:fixture-alpha',
            },
            geometry,
          },
        ],
      }),
    );

    const result = loadTerritoryPieces(root);

    expect(result.issues).toEqual([]);
    expect(result.items).toHaveLength(1);
    expect(result.items[0].value.props.id).toBe('piece:fixture-json');
    expect(result.items[0].value.geometry).toEqual(geometry);
    expect(result.items[0].file).toBe('data-src/regimes/territory/pieces.json');
    expect(result.items[0].path).toBe('$.features[0].properties');
  });

  it('@m1 rejects a .geojson that is not a FeatureCollection', () => {
    const root = tempRoot();
    writeFixture(
      root,
      join(TERRITORY_DIR, 'bad.geojson'),
      JSON.stringify({ type: 'Feature', properties: {} }),
    );

    const result = loadTerritoryPieces(root);

    expect(result.items).toEqual([]);
    expect(result.issues).toEqual([
      {
        level: 'error',
        file: 'data-src/regimes/territory/bad.geojson',
        path: '$',
        message: 'data-src/regimes/territory/bad.geojson 不是 GeoJSON FeatureCollection',
      },
    ]);
  });

  it('@m1 reports a feature without properties', () => {
    const root = tempRoot();
    writeFixture(
      root,
      join(TERRITORY_DIR, 'noprops.geojson'),
      JSON.stringify({
        type: 'FeatureCollection',
        features: [{ type: 'Feature', geometry: { type: 'Point', coordinates: [0, 0] } }],
      }),
    );

    const result = loadTerritoryPieces(root);

    expect(result.items).toEqual([]);
    expect(result.issues).toEqual([
      {
        level: 'error',
        file: 'data-src/regimes/territory/noprops.geojson',
        path: '$.features[0]',
        message: 'feature 缺少 properties',
      },
    ]);
  });

  it('@m1 rejects a feature whose properties.type is not territory-piece', () => {
    const root = tempRoot();
    writeFixture(
      root,
      join(TERRITORY_DIR, 'typo.geojson'),
      JSON.stringify({
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            properties: { id: 'piece:fixture-a', type: 'territory-peice' },
            geometry: { type: 'Point', coordinates: [0, 0] },
          },
        ],
      }),
    );

    const result = loadTerritoryPieces(root);

    expect(result.items).toEqual([]);
    expect(result.issues).toEqual([
      {
        level: 'error',
        file: 'data-src/regimes/territory/typo.geojson',
        path: '$.features[0].properties.type',
        message: 'feature 的 properties.type 必须是 territory-piece，实际为 territory-peice',
      },
    ]);
  });

  it('@m1 reports duplicate regime ids and keeps both items', () => {
    const root = tempRoot();
    writeFixture(
      root,
      join(REGIMES_DIR, 'duplicates.yaml'),
      [
        '- id: regime:fixture-alpha',
        '  type: regime',
        '  name: 夹具甲',
        '- id: regime:fixture-alpha',
        '  type: regime',
        '  name: 夹具甲',
        '',
      ].join('\n'),
    );

    const result = loadRegimes(root);

    expect(result.items).toHaveLength(2);
    expect(result.issues).toHaveLength(1);
    expect(result.issues[0]).toMatchObject({
      level: 'error',
      file: 'data-src/regimes/duplicates.yaml',
      path: '$[1]',
      message: '政权 id 重复：regime:fixture-alpha',
    });
  });

  it('@m1 reports duplicate territory piece ids and keeps both items', () => {
    const root = tempRoot();
    writeFixture(
      root,
      join(TERRITORY_DIR, 'duplicates.yaml'),
      [
        '- id: piece:fixture-a',
        '  type: territory-piece',
        '  regimeId: regime:fixture-alpha',
        '- id: piece:fixture-a',
        '  type: territory-piece',
        '  regimeId: regime:fixture-alpha',
        '',
      ].join('\n'),
    );

    const result = loadTerritoryPieces(root);

    expect(result.items).toHaveLength(2);
    expect(result.issues).toHaveLength(1);
    expect(result.issues[0]).toMatchObject({
      level: 'error',
      path: '$[1]',
      message: '疆域 piece id 重复：piece:fixture-a',
    });
  });

  it('@m1 validates excluded entries and converts numeric dynasty ids', () => {
    const root = tempRoot();
    writeFixture(
      root,
      EXCLUDED_FILE,
      [
        '- ddbcDynastyId: 42',
        '  name: 夹具甲',
        '  reason: 夹具原因',
        '- ddbcDynastyId: "43"',
        '  name: 夹具乙',
        '',
      ].join('\n'),
    );

    const result = loadExcluded(root);

    expect(result.items).toHaveLength(1);
    expect(result.items[0].value).toEqual({
      ddbcDynastyId: '42',
      name: '夹具甲',
      reason: '夹具原因',
    });
    expect(result.issues).toHaveLength(1);
    expect(result.issues[0]).toMatchObject({
      level: 'error',
      file: EXCLUDED_FILE,
      path: '$[1].reason',
    });
  });

  it('@m1 loads pending entries and converts numeric dynasty ids', () => {
    const root = tempRoot();
    writeFixture(
      root,
      PENDING_FILE,
      [
        '- ddbcDynastyId: 9001',
        '  reason: 夹具暂缓理由',
        '  plannedPr: PR9',
        '- ddbcDynastyId: "9002"',
        '  reason: 夹具暂缓理由二',
        "  plannedPr: '#12'",
        '',
      ].join('\n'),
    );

    const result = loadPending(root);

    expect(result.issues).toEqual([]);
    expect(result.items).toHaveLength(2);
    expect(result.items[0]).toEqual({
      value: { ddbcDynastyId: '9001', reason: '夹具暂缓理由', plannedPr: 'PR9' },
      file: PENDING_FILE,
      path: '$[0]',
    });
    expect(result.items[1]).toEqual({
      value: { ddbcDynastyId: '9002', reason: '夹具暂缓理由二', plannedPr: '#12' },
      file: PENDING_FILE,
      path: '$[1]',
    });
  });

  it('@m1 rejects a pending entry without reason', () => {
    const root = tempRoot();
    writeFixture(
      root,
      PENDING_FILE,
      ['- ddbcDynastyId: "9001"', '  plannedPr: PR9', ''].join('\n'),
    );

    const result = loadPending(root);

    expect(result.items).toEqual([]);
    expect(result.issues).toEqual([
      {
        level: 'error',
        file: PENDING_FILE,
        path: '$[0].reason',
        message: 'reason 必须是非空字符串',
      },
    ]);
  });

  it('@m1 rejects a pending entry without plannedPr', () => {
    const root = tempRoot();
    writeFixture(
      root,
      PENDING_FILE,
      ['- ddbcDynastyId: "9001"', '  reason: 夹具暂缓理由', ''].join('\n'),
    );

    const result = loadPending(root);

    expect(result.items).toEqual([]);
    expect(result.issues).toEqual([
      {
        level: 'error',
        file: PENDING_FILE,
        path: '$[0].plannedPr',
        message: 'plannedPr 必须是非空字符串',
      },
    ]);
  });

  it('@m1 rejects unknown keys in a pending entry', () => {
    const root = tempRoot();
    writeFixture(
      root,
      PENDING_FILE,
      [
        '- ddbcDynastyId: "9001"',
        '  reason: 夹具暂缓理由',
        '  plannedPr: PR9',
        '  extra: 夹具多余字段',
        '',
      ].join('\n'),
    );

    const result = loadPending(root);

    expect(result.items).toEqual([]);
    expect(result.issues).toEqual([
      {
        level: 'error',
        file: PENDING_FILE,
        path: '$[0].extra',
        message: '未知字段：extra',
      },
    ]);
  });

  it('@m1 rejects duplicate pending dynasty ids', () => {
    const root = tempRoot();
    writeFixture(
      root,
      PENDING_FILE,
      [
        '- ddbcDynastyId: "9001"',
        '  reason: 夹具暂缓理由',
        '  plannedPr: PR9',
        '- ddbcDynastyId: "9001"',
        '  reason: 夹具暂缓理由二',
        '  plannedPr: PR10',
        '',
      ].join('\n'),
    );

    const result = loadPending(root);

    expect(result.items).toHaveLength(2);
    expect(result.issues).toEqual([
      {
        level: 'error',
        file: PENDING_FILE,
        path: '$[1].ddbcDynastyId',
        message: 'DDBC 政权 id 重复：9001',
      },
    ]);
  });

  it('@m1 ignores pending.yaml when loading regimes', () => {
    const root = tempRoot();
    writeFixture(
      root,
      join(REGIMES_DIR, 'fixture.yaml'),
      [
        '- id: regime:fixture-alpha',
        '  type: regime',
        '  name: 夹具甲',
        '  start: 907',
        '  end: 923',
        '  sources:',
        '    - id: fixture-source',
        '      license: CC0-1.0',
        '',
      ].join('\n'),
    );
    writeFixture(
      root,
      PENDING_FILE,
      [
        '- id: regime:fixture-pending',
        '  type: regime',
        '  name: 夹具暂缓',
        '  start: 923',
        '  end: 960',
        '  sources:',
        '    - id: fixture-source',
        '      license: CC0-1.0',
        '',
      ].join('\n'),
    );

    const result = loadRegimes(root);

    expect(result.issues).toEqual([]);
    expect(result.items.map((item) => item.value.id)).toEqual(['regime:fixture-alpha']);
  });

  it('@m1 rejects non-list excluded and missing files', () => {
    const root = tempRoot();
    writeFixture(root, EXCLUDED_FILE, 'foo: bar\n');
    writeFixture(root, MISSING_FILE, 'foo: bar\n');

    const excluded = loadExcluded(root);
    const missing = loadMissingMarks(root);

    expect(excluded.items).toEqual([]);
    expect(excluded.issues).toEqual([
      {
        level: 'error',
        file: EXCLUDED_FILE,
        path: '$',
        message: `${EXCLUDED_FILE} 顶层必须是列表`,
      },
    ]);
    expect(missing.items).toEqual([]);
    expect(missing.issues).toEqual([
      {
        level: 'error',
        file: MISSING_FILE,
        path: '$',
        message: `${MISSING_FILE} 顶层必须是列表`,
      },
    ]);
  });

  it('@m1 rejects missing marks with from after to', () => {
    const root = tempRoot();
    writeFixture(
      root,
      MISSING_FILE,
      ['- regimeId: regime:fixture-alpha', '  from: 950', '  to: 940', ''].join('\n'),
    );

    const result = loadMissingMarks(root);

    expect(result.items).toEqual([]);
    expect(result.issues).toHaveLength(1);
    expect(result.issues[0]).toMatchObject({
      level: 'error',
      file: MISSING_FILE,
      path: '$[0].from',
      message: 'from 不能大于 to',
    });
  });

  it('@m1 returns empty results without issues when no data files exist', () => {
    const root = tempRoot();

    expect(loadRegimes(root)).toEqual({ items: [], issues: [] });
    expect(loadTerritoryPieces(root)).toEqual({ items: [], issues: [] });
    expect(loadExcluded(root)).toEqual({ items: [], issues: [] });
    expect(loadPending(root)).toEqual({ items: [], issues: [] });
    expect(loadMissingMarks(root)).toEqual({ items: [], issues: [] });
    expect(loadPlaces(root)).toEqual({ items: [], issues: [] });
  });
});
