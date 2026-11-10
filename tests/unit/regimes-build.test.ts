import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  buildTerritoryIndex,
  buildTerritoryLayers,
  checkRuntimePieceFids,
  collectTerritorySources,
  runRegimesBuild,
  type TerritoryBuildInput,
} from '../../scripts/build/regimes';
import type { CapitalPoint } from '../../scripts/lib/regimes';
import {
  readSourcesRecords,
  removeSourcesRecords,
  upsertSourcesRecords,
} from '../../scripts/lib/sources-json';

const here = import.meta.dirname;
const goodFixture = resolve(here, '../fixtures/good/territory/full');
const badFixture = resolve(here, '../fixtures/bad/territory/capital-unknown-regime');
const roots: string[] = [];

function tempRoot(): string {
  const root = mkdtempSync(join(tmpdir(), 'china-history-map-regimes-'));
  roots.push(root);
  return root;
}

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

function findTippecanoe(): string | undefined {
  const path = process.env.PATH ?? '';
  return path
    .split(':')
    .map((dir) => join(dir, 'tippecanoe'))
    .find((candidate) => {
      try {
        return statSync(candidate).isFile();
      } catch {
        return false;
      }
    });
}

function square(x: number): unknown {
  return {
    type: 'Polygon',
    coordinates: [
      [
        [x, 0],
        [x + 1, 0],
        [x + 1, 1],
        [x, 1],
        [x, 0],
      ],
    ],
  };
}

interface PieceInput {
  props: Record<string, unknown>;
  geometry?: unknown;
}

function piece(
  id: string,
  regimeId: string,
  vf: number,
  vt: number,
  extra: Record<string, unknown> = {},
): PieceInput {
  return {
    props: {
      id,
      type: 'territory-piece',
      regimeId,
      vf,
      vt,
      confidence: 'low',
      method: 'hand-drawn',
      source: 'hand-drawn',
      geomRef: { pkg: 'core', fid: FIXTURE_FIDS[id] ?? 1 },
      ...extra,
    },
    geometry: square(0),
  };
}

// 夹具存储 fid（TR-33：运行时 fid 直接取存储值）；与旧的按 id 排序编号一致，便于沿用断言。
const FIXTURE_FIDS: Record<string, number> = {
  'piece:fx-a-1': 1,
  'piece:fx-a-2': 2,
  'piece:fx-b': 3,
};

function capital(
  id: string,
  regimeId: string,
  from: number,
  to: number,
  extra: Partial<CapitalPoint> = {},
): CapitalPoint {
  return {
    id,
    regimeId,
    settlementId: 'settlement:fx-cap',
    name: '夹具都城',
    from,
    to,
    lng: 100,
    lat: 30,
    confidence: 'low',
    sources: [{ id: 'fixture', license: 'CC0-1.0', locator: 'fixture#1' }],
    ...extra,
  };
}

function baseInput(overrides: Partial<TerritoryBuildInput> = {}): TerritoryBuildInput {
  return {
    regimes: [
      { id: 'regime:fx-a', name: '夹具甲', start: 907, end: 960 },
      { id: 'regime:fx-b', name: '夹具乙', start: 1127, end: 1127, subYear: true },
      { id: 'regime:fx-c', name: '夹具丙', start: 1300, end: 1400 },
    ],
    pieces: [
      piece('piece:fx-b', 'regime:fx-b', 1127, 1127, { subYear: true }),
      piece('piece:fx-a-1', 'regime:fx-a', 907, 930),
      piece('piece:fx-a-2', 'regime:fx-a', 930, 960),
    ],
    missing: [],
    capitals: [capital('capital:fx-a', 'regime:fx-a', 907, 920)],
    tribal: [
      {
        props: {
          id: 'tribal:fx-area',
          name: '夹具部族地区',
          from: 907,
          to: 960,
          confidence: 'low',
          sources: [{ id: 'fixture', license: 'CC0-1.0', locator: 'fixture#2' }],
        },
        geometry: square(20),
      },
    ],
    ...overrides,
  };
}

describe('@m1 regimes build layers', () => {
  it('@m1 uses closed display intervals including vf === vt', () => {
    const layers = buildTerritoryLayers(baseInput());

    expect(layers.piece.map((feature) => feature.properties?.id)).toEqual([
      'piece:fx-a-1',
      'piece:fx-a-2',
      'piece:fx-b',
    ]);
    const shortLived = layers.piece[2];
    expect(shortLived.properties).toMatchObject({
      fid: 3,
      vf: 1127,
      vt: 1127,
      y0: 1127,
      y1: 1128,
      subYear: true,
    });
    expect(layers.piece[0].properties).toMatchObject({ y0: 907, y1: 931, subYear: false });

    expect(layers.capital).toHaveLength(1);
    expect(layers.capital[0].properties).toMatchObject({
      fid: 1,
      y0: 907,
      y1: 921,
    });
    expect(layers.capital[0].geometry).toEqual({ type: 'Point', coordinates: [100, 30] });

    const equalCapital = buildTerritoryLayers(
      baseInput({ capitals: [capital('capital:fx-equal', 'regime:fx-a', 910, 910)] }),
    );
    expect(equalCapital.capital[0].properties).toMatchObject({ y0: 910, y1: 911 });

    expect(layers.tribal[0].properties).toMatchObject({ y0: 907, y1: 961 });
  });

  it('@m1 intersects missing marks with each capital of the same regime', () => {
    const layers = buildTerritoryLayers(
      baseInput({
        pieces: [],
        capitals: [
          capital('capital:fx-b', 'regime:fx-a', 925, 940),
          capital('capital:fx-a', 'regime:fx-a', 907, 920),
          capital('capital:fx-late', 'regime:fx-a', 940, 950),
        ],
        missing: [{ regimeId: 'regime:fx-a', from: 910, to: 930 }],
      }),
    );

    expect(layers.missing.map((feature) => feature.properties)).toEqual([
      {
        fid: 1,
        regimeId: 'regime:fx-a',
        name: '夹具甲',
        capitalId: 'capital:fx-a',
        y0: 910,
        y1: 921,
      },
      {
        fid: 2,
        regimeId: 'regime:fx-a',
        name: '夹具甲',
        capitalId: 'capital:fx-b',
        y0: 925,
        y1: 931,
      },
    ]);

    const noOverlap = buildTerritoryLayers(
      baseInput({
        pieces: [],
        capitals: [capital('capital:fx-late', 'regime:fx-a', 940, 950)],
        missing: [{ regimeId: 'regime:fx-a', from: 910, to: 930 }],
      }),
    );
    expect(noOverlap.missing).toHaveLength(0);
  });

  it('@m1 clamps missing marks to the range and assigns per-layer fids', () => {
    const layers = buildTerritoryLayers(
      baseInput({
        pieces: [piece('piece:fx-a-1', 'regime:fx-a', 907, 960)],
        capitals: [capital('capital:fx-a', 'regime:fx-a', 907, 940)],
        missing: [{ regimeId: 'regime:fx-a', from: 910, to: 930 }],
      }),
      [920, 925],
    );

    expect(layers.piece.map((feature) => feature.properties?.fid)).toEqual([1]);
    expect(layers.piece[0].properties).toMatchObject({ y0: 907, y1: 961 });
    expect(layers.missing.map((feature) => feature.properties)).toEqual([
      {
        fid: 1,
        regimeId: 'regime:fx-a',
        name: '夹具甲',
        capitalId: 'capital:fx-a',
        y0: 920,
        y1: 925,
      },
    ]);
  });

  it('@m1 never emits fid 0 in any layer or in the territory index', () => {
    const input = baseInput({ missing: [{ regimeId: 'regime:fx-a', from: 910, to: 930 }] });
    const layers = buildTerritoryLayers(input);
    const index = buildTerritoryIndex(input, layers);

    for (const layerName of ['piece', 'missing', 'capital', 'tribal', 'borrow'] as const) {
      const fids = layers[layerName].map((feature) => feature.properties?.fid);
      expect(fids.every((fid) => typeof fid === 'number' && fid >= 1)).toBe(true);
      expect(fids).not.toContain(0);
    }
    expect(index.pieces.map((record) => record.fid)).not.toContain(0);
    expect(index.capitals.map((record) => record.fid)).not.toContain(0);
    expect(index.tribal.map((record) => record.fid)).not.toContain(0);
    for (const entry of index.missing) {
      expect(entry.fids).not.toContain(0);
    }
  });

  it('@m1 orders layers deterministically regardless of input order', () => {
    const forward = baseInput({
      missing: [{ regimeId: 'regime:fx-a', from: 910, to: 930 }],
    });
    const reversed = baseInput({
      regimes: [...forward.regimes].reverse(),
      pieces: [...forward.pieces].reverse(),
      capitals: [...forward.capitals].reverse(),
      tribal: [...forward.tribal].reverse(),
      missing: forward.missing,
    });

    expect(buildTerritoryLayers(reversed)).toEqual(buildTerritoryLayers(forward));
  });

  it('@m1 builds the territory index from the emitted layers', () => {
    const input = baseInput({
      regimes: [
        { id: 'regime:fx-a', name: '夹具甲', start: 907, end: 960 },
        {
          id: 'regime:fx-b',
          name: '夹具乙',
          start: 1127,
          end: 1127,
          subYear: true,
          startJdn: 2135660,
          endJdn: 2136025,
        },
        { id: 'regime:fx-out', name: '夹具外', start: 1300, end: 1400, subYear: true },
      ],
      capitals: [
        capital('capital:fx-a2', 'regime:fx-a', 910, 915),
        capital('capital:fx-a1', 'regime:fx-a', 907, 920),
      ],
      missing: [
        { regimeId: 'regime:fx-a', from: 930, to: 940, note: '无重叠' },
        { regimeId: 'regime:fx-a', from: 907, to: 920 },
      ],
    });

    const layers = buildTerritoryLayers(input);
    const index = buildTerritoryIndex(input, layers);

    expect(index.schema).toBe('territory-hand/1');
    expect(index.range).toEqual([907, 1280]);
    expect(index.clip.file).toBe('admin/hand-piece-clip.json');

    expect(index.regimes.map((regime) => regime.id)).toEqual(['regime:fx-a', 'regime:fx-b']);
    expect(index.regimes[0]).toEqual({
      id: 'regime:fx-a',
      name: '夹具甲',
      start: 907,
      end: 960,
    });
    expect(index.regimes[1]).toMatchObject({
      id: 'regime:fx-b',
      subYear: true,
      startJdn: 2135660,
      endJdn: 2136025,
    });
    expect('subYear' in index.regimes[0]).toBe(false);

    expect(index.pieces.map((record) => record.geomRef)).toEqual([
      { pkg: 'core', fid: 1 },
      { pkg: 'core', fid: 2 },
      { pkg: 'core', fid: 3 },
    ]);
    expect(index.capitals.map((record) => record.id)).toEqual(['capital:fx-a1', 'capital:fx-a2']);
    expect(index.capitals.map((record) => record.fid)).toEqual([1, 2]);

    expect(index.missing).toEqual([
      {
        regimeId: 'regime:fx-a',
        from: 907,
        to: 920,
        fids: [1, 2],
      },
      {
        regimeId: 'regime:fx-a',
        from: 930,
        to: 940,
        note: '无重叠',
        fids: [],
      },
    ]);
    expect(index.tribal).toHaveLength(1);
    expect(index.tribal[0]).toMatchObject({ id: 'tribal:fx-area', fid: 1 });
  });

  it('@m1 deduplicates territory sources in first-seen order', () => {
    const shared = { id: 'fixture', license: 'CC0-1.0', kind: 'dataset', locator: 'fixture#1' };
    const input = baseInput({
      pieces: [
        piece('piece:fx-a', 'regime:fx-a', 907, 960, {
          sources: [
            shared,
            { id: 'fixture-other', license: 'PD', kind: 'dataset', locator: 'fixture#2' },
          ],
        }),
      ],
      capitals: [
        capital('capital:fx-a', 'regime:fx-a', 907, 920, {
          sources: [
            { ...shared, note: '重复来源' },
            { id: 'fixture-third', license: 'PD', textBasis: '原文', locator: 'fixture#3' },
          ],
        }),
      ],
      tribal: [
        {
          props: {
            id: 'tribal:fx-area',
            name: '夹具部族地区',
            from: 907,
            to: 960,
            confidence: 'low',
            sources: [shared],
          },
          geometry: square(20),
        },
      ],
    });

    const sources = collectTerritorySources(input);
    expect(sources.map((source) => source.id)).toEqual([
      'fixture',
      'fixture-other',
      'fixture-third',
    ]);
  });
});

describe('@m1 sources-json', () => {
  it('@m1 upserts by file and keeps other records in order', () => {
    const root = tempRoot();
    const path = join(root, 'core', 'SOURCES.json');
    const first = { file: 'core/a.json', sources: [], builtAt: 't1', script: 'a' };
    const second = { file: 'core/b.json', sources: [], builtAt: 't2', script: 'b' };
    const third = { file: 'core/c.json', sources: [], builtAt: 't3', script: 'c' };

    upsertSourcesRecords(path, [first, second]);
    upsertSourcesRecords(path, [{ ...second, builtAt: 't2b' }, third]);

    expect(readSourcesRecords(path)).toEqual([first, { ...second, builtAt: 't2b' }, third]);
    expect(readFileSync(path, 'utf8')).toBe(
      `${JSON.stringify([first, { ...second, builtAt: 't2b' }, third], null, 2)}\n`,
    );
  });

  it('@m1 removes records and deletes the file when empty', () => {
    const root = tempRoot();
    const path = join(root, 'core', 'SOURCES.json');
    upsertSourcesRecords(path, [
      { file: 'core/a.json', sources: [], builtAt: 't1', script: 'a' },
      { file: 'core/b.json', sources: [], builtAt: 't2', script: 'b' },
    ]);

    removeSourcesRecords(path, ['core/a.json']);
    expect(readSourcesRecords(path).map((record) => record.file)).toEqual(['core/b.json']);

    removeSourcesRecords(path, ['core/b.json']);
    expect(existsSync(path)).toBe(false);
    removeSourcesRecords(path, ['core/b.json']);
  });

  it('@m1 throws on invalid JSON', () => {
    const root = tempRoot();
    const path = join(root, 'SOURCES.json');
    writeFileSync(path, '{not json');

    expect(() => readSourcesRecords(path)).toThrow(/解析失败/);

    writeFileSync(path, '{}');
    expect(() => readSourcesRecords(path)).toThrow(/必须是数组/);
  });
});

describe('@m1 regimes build run', () => {
  const tippecanoe = findTippecanoe();

  it.skipIf(!tippecanoe)(
    '@m1 builds territory-hand outputs and preserves other SOURCES records',
    async () => {
      const root = tempRoot();
      cpSync(goodFixture, root, { recursive: true });

      const coreDir = join(root, 'public', 'data', 'core');
      mkdirSync(coreDir, { recursive: true });
      const basemapRecord = {
        file: 'core/basemap.pmtiles',
        sources: [{ id: 'naturalearth', license: 'PD' }],
        builtAt: '2026-01-01T00:00:00.000Z',
        script: 'scripts/build/basemap.ts',
      };
      writeFileSync(join(coreDir, 'SOURCES.json'), `${JSON.stringify([basemapRecord], null, 2)}\n`);

      await runRegimesBuild({ root });

      expect(existsSync(join(coreDir, 'territory-hand.pmtiles'))).toBe(true);
      expect(existsSync(join(coreDir, 'territory-hand.json'))).toBe(true);
      expect(existsSync(join(coreDir, 'territory-hand.sources.json'))).toBe(true);
      expect(statSync(join(coreDir, 'territory-hand.pmtiles')).size).toBeGreaterThan(0);

      const index = JSON.parse(readFileSync(join(coreDir, 'territory-hand.json'), 'utf8')) as {
        schema: string;
        pieces: { id: string; fid: number }[];
        missing: { fids: number[] }[];
        capitals: { id: string; fid: number }[];
        tribal: { id: string; fid: number }[];
      };
      expect(index.schema).toBe('territory-hand/1');
      expect(index.pieces.map((record) => record.id)).toEqual([
        'piece:fixture-alpha-1',
        'piece:fixture-alpha-2',
        'piece:fixture-beta-1',
      ]);
      expect(index.capitals.map((record) => record.id)).toEqual(['capital:fixture-capital']);
      expect(index.tribal.map((record) => record.id)).toEqual(['tribal:fixture-area']);

      const sidecar = JSON.parse(
        readFileSync(join(coreDir, 'territory-hand.sources.json'), 'utf8'),
      ) as {
        file: string;
        layers: string[];
        counts: Record<string, number>;
      };
      expect(sidecar.file).toBe('core/territory-hand.pmtiles');
      expect(sidecar.layers).toEqual(['piece', 'missing', 'capital', 'tribal', 'borrow']);
      expect(sidecar.counts).toEqual({ piece: 3, missing: 0, capital: 1, tribal: 1, borrow: 0 });

      const records = readSourcesRecords(join(coreDir, 'SOURCES.json'));
      expect(records.map((record) => record.file)).toEqual([
        'core/basemap.pmtiles',
        'core/territory-hand.pmtiles',
        'core/territory-hand.json',
      ]);
      expect(records[0]).toEqual(basemapRecord);
    },
  );

  it('@m1 rejects invalid territory data without writing outputs', async () => {
    const root = tempRoot();
    cpSync(badFixture, root, { recursive: true });

    await expect(runRegimesBuild({ root })).rejects.toThrow(/校验失败/);

    expect(existsSync(join(root, 'public', 'data', 'core', 'territory-hand.json'))).toBe(false);
    expect(existsSync(join(root, 'data-build', 'territory', 'piece.geojson'))).toBe(false);
    expect(existsSync(join(root, 'public', 'data', 'core', 'SOURCES.json'))).toBe(false);
  });
});

describe('@m1 runtime piece fid = stored fid (TR-33)', () => {
  const shuffled = () =>
    baseInput({
      pieces: [
        piece('piece:fx-b', 'regime:fx-b', 1127, 1127, {
          subYear: true,
          geomRef: { pkg: 'core', fid: 11 },
        }),
        piece('piece:fx-a-1', 'regime:fx-a', 907, 930, { geomRef: { pkg: 'core', fid: 42 } }),
        piece('piece:fx-a-2', 'regime:fx-a', 930, 960, { geomRef: { pkg: 'core', fid: 7 } }),
      ],
    });

  it('@m1 layer and index use stored geomRef.fid, not the sorted index', () => {
    const input = shuffled();
    const layers = buildTerritoryLayers(input);
    const index = buildTerritoryIndex(input, layers);
    expect(layers.piece.map((f) => [f.properties?.id, f.properties?.fid])).toEqual([
      ['piece:fx-a-1', 42],
      ['piece:fx-a-2', 7],
      ['piece:fx-b', 11],
    ]);
    expect(index.pieces.map((r) => r.geomRef)).toEqual([
      { pkg: 'core', fid: 42 },
      { pkg: 'core', fid: 7 },
      { pkg: 'core', fid: 11 },
    ]);
    expect(checkRuntimePieceFids(input, layers, index)).toEqual([]);
  });

  it('@m1 gate: layer fid differing from stored fid → issue', () => {
    const input = shuffled();
    const layers = buildTerritoryLayers(input);
    const index = buildTerritoryIndex(input, layers);
    // 模拟旧行为：按排序重新编号
    layers.piece.forEach((f, i) => {
      if (f.properties) f.properties.fid = i + 1;
    });
    const issues = checkRuntimePieceFids(input, layers, index);
    expect(issues.some((m) => m.includes('piece:fx-a-1 运行时 fid 1 ≠ 存储 fid 42'))).toBe(true);
  });

  it('@m1 gate: index geomRef.fid differing from stored fid → issue', () => {
    const input = shuffled();
    const layers = buildTerritoryLayers(input);
    const index = buildTerritoryIndex(input, layers);
    index.pieces[2] = { ...index.pieces[2], geomRef: { pkg: 'core', fid: 3 } };
    const issues = checkRuntimePieceFids(input, layers, index);
    expect(
      issues.some((m) => m.includes('索引 piece piece:fx-b geomRef.fid 3 ≠ 存储 fid 11')),
    ).toBe(true);
  });

  it('@m1 gate: duplicate runtime fid → issue', () => {
    const input = shuffled();
    const layers = buildTerritoryLayers(input);
    const index = buildTerritoryIndex(input, layers);
    if (layers.piece[1].properties) layers.piece[1].properties.fid = 42;
    const issues = checkRuntimePieceFids(input, layers, index);
    expect(issues.some((m) => m.includes('fid 42 重复'))).toBe(true);
  });

  it('@m1 gate: layer feature not in input → issue', () => {
    const input = shuffled();
    const layers = buildTerritoryLayers(input);
    const index = buildTerritoryIndex(input, layers);
    if (layers.piece[0].properties) layers.piece[0].properties.id = 'piece:ghost';
    expect(checkRuntimePieceFids(input, layers, index).some((m) => m.includes('piece:ghost'))).toBe(
      true,
    );
  });

  it.each([
    ['missing geomRef', { geomRef: undefined }],
    ['non-core pkg', { geomRef: { pkg: 'ext', fid: 5 } }],
    ['fid 0', { geomRef: { pkg: 'core', fid: 0 } }],
    ['non-integer fid', { geomRef: { pkg: 'core', fid: 1.5 } }],
  ])('@m1 build rejects piece with %s', (_label, extra) => {
    const input = baseInput({ pieces: [piece('piece:fx-a-1', 'regime:fx-a', 907, 960, extra)] });
    expect(() => buildTerritoryLayers(input)).toThrow(/缺少合法的存储 fid/);
  });
});
