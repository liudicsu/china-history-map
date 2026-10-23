import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import type { LineString, Polygon } from 'geojson';
import { area, centroid } from '@turf/turf';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  assignProvince,
  assignOrphanProvince,
  borderFeatures,
  countInteriorRings,
  finalizeValidityFeatures,
  gapDropDecision,
  interiorHoleFeatures,
  islandAdmin1Province,
  runBasemapBuild,
  selectMinorIslandParts,
  splitGapPartBySites,
  splitHoleByUnits,
  type BoxGeometry,
} from '../../scripts/build/basemap';
import { DASH10_FILE, GAP_EPSILON_M2 } from '../../scripts/lib/basemap';
import { ROOT_DIR } from '../../scripts/lib/io';

const DASH10_MESSAGE = 'dash10.reviewed=false：release 构建失败（第 10 段断续线未签核，DATA §1.3）';

describe('basemap province assignment', () => {
  it('assigns CHN units from iso_3166_2', () => {
    expect(assignProvince('CHN', 'CN-AH', '安徽')).toEqual({ code: 'CN-AH', name_zh: '安徽' });
  });

  it('rejects CHN units without a valid CN-xx code', () => {
    expect(() => assignProvince('CHN', 'X-XX', '安徽')).toThrow(/CN-xx/);
    expect(() => assignProvince('CHN', null, '安徽')).toThrow(/CN-xx/);
  });

  it('maps TW-KIN and TW-LIE to CN-FJ and other Taiwan units to CN-TW', () => {
    expect(assignProvince('TWN', 'TW-KIN', '金门县')).toEqual({ code: 'CN-FJ', name_zh: '福建省' });
    expect(assignProvince('TWN', 'TW-LIE', '连江县')).toEqual({ code: 'CN-FJ', name_zh: '福建省' });
    expect(assignProvince('TWN', 'TW-TPE', '台北市')).toEqual({ code: 'CN-TW', name_zh: '台湾省' });
  });

  it('maps HKG and MAC to SAR codes and 其余 to null (orphan)', () => {
    expect(assignProvince('HKG', 'HK-X15', '元朗区')).toEqual({
      code: 'CN-HK',
      name_zh: '香港特别行政区',
    });
    expect(assignProvince('MAC', 'MO-XX', '澳门')).toEqual({
      code: 'CN-MO',
      name_zh: '澳门特别行政区',
    });
    expect(assignProvince('IND', null, null)).toBeNull();
  });

  it('maps whole-island NE admin_1 units, rejecting non-China ones', () => {
    expect(islandAdmin1Province('PGA', '-99-X08~', '南沙群岛')).toEqual({
      code: 'CN-HI',
      name_zh: '海南省',
    });
    expect(islandAdmin1Province('PGA', '-99-X09~', '南沙群岛')).toEqual({
      code: 'CN-HI',
      name_zh: '海南省',
    });
    expect(islandAdmin1Province('TWN', 'TW-PEN', '澎湖县')).toEqual({
      code: 'CN-TW',
      name_zh: '台湾省',
    });
    expect(islandAdmin1Province('JPN', 'JP-47', '沖縄県')).toBeNull();
  });

  it('assigns an orphan to the assigned unit with the largest overlap', () => {
    const square = (x: number, y: number) => ({
      type: 'Polygon' as const,
      coordinates: [
        [
          [x, y],
          [x + 1, y],
          [x + 1, y + 1],
          [x, y + 1],
          [x, y],
        ],
      ],
    });
    const sharedEdgeProposal = {
      shapeName: '共享西边的邻区',
      assignment: { code: 'CN-XZ', name_zh: '西藏自治区' },
      geometry: square(89, 29),
    };
    const cornerProposal = {
      shapeName: '角点相接的邻区',
      assignment: { code: 'CN-YN', name_zh: '云南省' },
      geometry: square(91, 28),
    };
    const chap = assignOrphanProvince({ shapeName: 'Motuoxian', geometry: square(90, 29) }, [
      cornerProposal,
      sharedEdgeProposal,
    ]);
    expect(chap).toEqual({ code: 'CN-XZ', name_zh: '西藏自治区' });
    expect(() =>
      assignOrphanProvince({ shapeName: '远地', geometry: square(120, 30) }, [
        sharedEdgeProposal,
        cornerProposal,
      ]),
    ).toThrow(/找不到已归属的相邻单元/);
  });
});

describe('basemap minor island selection (@m1)', () => {
  const squarePart = (west: number, south: number, east: number, north: number): Polygon => ({
    type: 'Polygon',
    coordinates: [
      [
        [west, south],
        [east, south],
        [east, north],
        [west, north],
        [west, south],
      ],
    ],
  });
  const anchorOf = (name: string, lon: number, lat: number, county: '连江县' | '金门县') => ({
    name,
    wikidata: 'Q1',
    revid: 1,
    lon,
    lat,
    county,
    province: 'CN-FJ' as const,
  });
  const collectionOf = (...parts: Polygon[]) => ({
    type: 'FeatureCollection' as const,
    features: parts.map((geometry) => ({
      type: 'Feature' as const,
      properties: {},
      geometry,
    })),
  });

  it('selects the part containing the anchor with distanceM 0', () => {
    const selection = selectMinorIslandParts(
      collectionOf(squarePart(0.4, 0.4, 0.6, 0.6)),
      [anchorOf('锚内', 0.5, 0.5, '连江县')],
      [],
    );
    expect(selection.features).toHaveLength(1);
    expect(selection.features[0].properties).toMatchObject({
      code: 'CN-FJ',
      name_zh: '福建省',
      land: 1,
      gap: 'minor-island',
    });
    expect(selection.summaries).toEqual([
      {
        anchor: '锚内',
        wikidata: 'Q1',
        county: '连江县',
        code: 'CN-FJ',
        inside: true,
        distanceM: 0,
        areaKm2: expect.any(Number),
      },
    ]);
  });

  it('selects the nearest part when the anchor is outside but within 1000 m', () => {
    // 0.005° 经差 ≈ 555 m（赤道附近）
    const selection = selectMinorIslandParts(
      collectionOf(squarePart(0.01, 0, 0.02, 1)),
      [anchorOf('就近', 0.005, 0.5, '连江县')],
      [],
    );
    expect(selection.features).toHaveLength(1);
    expect(selection.summaries[0]).toMatchObject({ inside: false, code: 'CN-FJ' });
    expect(selection.summaries[0].distanceM).toBeGreaterThan(500);
    expect(selection.summaries[0].distanceM).toBeLessThan(600);
  });

  it('throws when the nearest part is farther than 1000 m', () => {
    // 0.02° ≈ 2.2 km
    expect(() =>
      selectMinorIslandParts(
        collectionOf(squarePart(0.01, 0, 0.02, 1)),
        [anchorOf('超距', -0.01, 0.5, '金门县')],
        [],
      ),
    ).toThrow(/超距（Q1）/);
  });

  it('emits one feature when two anchors choose the same part', () => {
    const selection = selectMinorIslandParts(
      collectionOf(squarePart(0, 0, 1, 1)),
      [anchorOf('甲', 0.5, 0.5, '连江县'), anchorOf('乙', 0.25, 0.25, '金门县')],
      [],
    );
    expect(selection.features).toHaveLength(1);
    expect(selection.summaries).toHaveLength(2);
  });

  it('throws when a selected part overlaps already-assigned land', () => {
    const landPart = squarePart(0.4, 0.4, 0.6, 0.6);
    expect(() =>
      selectMinorIslandParts(
        collectionOf(landPart),
        [anchorOf('重叠', 0.5, 0.5, '连江县')],
        [{ type: 'Feature', properties: { code: 'CN-FJ' }, geometry: landPart }],
      ),
    ).toThrow(/交叠/);
  });
});

describe('basemap build gate (@m1)', () => {
  it('rejects release builds when dash10 is not signed off (<2 s)', async () => {
    const started = performance.now();
    await expect(runBasemapBuild({ root: ROOT_DIR, buildKind: 'release' })).rejects.toThrow(
      DASH10_MESSAGE,
    );
    expect(performance.now() - started).toBeLessThan(2000);
  });

  it('CLI --only=basemap fails fast in release mode with the dash10 message', () => {
    const result = spawnSync('npx', ['tsx', 'scripts/build/index.ts', '--only=basemap'], {
      cwd: ROOT_DIR,
      env: { ...process.env, BUILD_KIND: 'release' },
      timeout: 60_000,
      encoding: 'utf8',
    });
    expect(result.status).not.toBe(0);
    expect(`${result.stderr ?? ''}${result.stdout ?? ''}`).toContain(DASH10_MESSAGE);
  });

  describe('BUILD_KIND preview/dev gate', () => {
    let tempRoot: string;

    beforeEach(() => {
      // 只装 dash10：预览/开发构建先过 dash10 门，再因缺输入而失败。
      tempRoot = mkdtempSync(join(tmpdir(), 'basemap-build-kind-'));
      mkdirSync(dirname(join(tempRoot, DASH10_FILE)), { recursive: true });
      copyFileSync(join(ROOT_DIR, DASH10_FILE), join(tempRoot, DASH10_FILE));
    });

    afterEach(() => {
      rmSync(tempRoot, { recursive: true, force: true });
      tempRoot = '';
    });

    async function missingInputsRejection(buildKind: 'preview' | 'dev'): Promise<string> {
      try {
        await runBasemapBuild({ root: tempRoot, buildKind });
      } catch (error) {
        return error instanceof Error ? error.message : String(error);
      }
      throw new Error('runBasemapBuild 应因缺少输入而失败');
    }

    it('preview build warns about dash10 and later fails on missing inputs only', async () => {
      const warnMock = vi.spyOn(console, 'warn').mockImplementation(() => {});
      try {
        const message = await missingInputsRejection('preview');
        expect(message, message).not.toContain('dash10');
        expect(
          warnMock.mock.calls.some((call) => String(call[0]).includes('preview 构建仅警告')),
          warnMock.mock.calls.map((call) => String(call[0])).join('\n'),
        ).toBe(true);
      } finally {
        warnMock.mockRestore();
      }
    });

    it('dev build prints nothing about dash10', async () => {
      const warnMock = vi.spyOn(console, 'warn').mockImplementation(() => {});
      try {
        const message = await missingInputsRejection('dev');
        expect(message, message).not.toContain('dash10');
        expect(
          warnMock.mock.calls.some((call) => String(call[0]).includes('dash10')),
          warnMock.mock.calls.map((call) => String(call[0])).join('\n'),
        ).toBe(false);
      } finally {
        warnMock.mockRestore();
      }
    });
  });
});

describe('basemap borderFeatures', () => {
  let borderDir: string | undefined;

  afterEach(() => {
    if (borderDir) {
      rmSync(borderDir, { recursive: true, force: true });
      borderDir = undefined;
    }
  });

  it('keeps border runs inside a single country ring and covers both shared edges', () => {
    borderDir = mkdtempSync(join(tmpdir(), 'basemap-border-'));
    const countryRings: number[][][] = [
      [
        [2, 0],
        [2, 2],
        [0, 2],
        [0, 0],
        [2, 0],
      ],
      [
        [12, 10],
        [12, 12],
        [10, 12],
        [10, 10],
        [12, 10],
      ],
    ];
    writeFileSync(
      join(borderDir, 'country.geojson'),
      JSON.stringify({
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            properties: { id: 'country:china', name_zh: '中国' },
            geometry: {
              type: 'MultiPolygon',
              coordinates: countryRings.map((ring) => [ring]),
            },
          },
        ],
      }),
    );
    writeFileSync(
      join(borderDir, 'neighbor.geojson'),
      JSON.stringify({
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            properties: { adm0_a3: 'AAA', name_zh: 'AAA' },
            geometry: {
              type: 'MultiPolygon',
              coordinates: [
                [
                  [
                    [2, 0],
                    [4, 0],
                    [4, 2],
                    [2, 2],
                    [2, 0],
                  ],
                ],
                [
                  [
                    [12, 10],
                    [14, 10],
                    [14, 12],
                    [12, 12],
                    [12, 10],
                  ],
                ],
              ],
            },
          },
        ],
      }),
    );

    const borders = borderFeatures(
      join(borderDir, 'country.geojson'),
      join(borderDir, 'neighbor.geojson'),
    );
    expect(borders.length).toBeGreaterThan(0);

    const edgeKey = (a: number[], b: number[]): string => {
      const [first, second] = [a, b].sort((m, n) => m[0] - n[0] || m[1] - n[1]);
      return `${first[0]},${first[1]}|${second[0]},${second[1]}`;
    };
    const isRingEdge = (ring: number[][], p: number[], q: number[]): boolean =>
      ring.some((v, i) => {
        if (i + 1 >= ring.length) return false;
        const w = ring[i + 1];
        return (
          (v[0] === p[0] && v[1] === p[1] && w[0] === q[0] && w[1] === q[1]) ||
          (v[0] === q[0] && v[1] === q[1] && w[0] === p[0] && w[1] === p[1])
        );
      });

    const covered = new Set<string>();
    for (const border of borders) {
      expect(border.properties).toEqual({
        kind: 'land-border',
        adm0_a3: 'AAA',
        lineTypeVerified: false,
      });
      expect(border.geometry?.type).toBe('LineString');
      const coordinates = (border.geometry as LineString).coordinates;
      for (let i = 0; i + 1 < coordinates.length; i += 1) {
        const [p, q] = [coordinates[i], coordinates[i + 1]];
        expect(
          (p[0] === 2 && q[0] === 12) || (q[0] === 2 && p[0] === 12),
          `ring 间弦段 ${JSON.stringify(p)}→${JSON.stringify(q)}`,
        ).toBe(false);
        expect(
          countryRings.some((ring) => isRingEdge(ring, p, q)),
          `顶点未在同一国界环上相邻：${JSON.stringify(p)}→${JSON.stringify(q)}`,
        ).toBe(true);
        covered.add(edgeKey(p, q));
      }
    }
    expect(covered.has(edgeKey([2, 0], [2, 2]))).toBe(true);
    expect(covered.has(edgeKey([12, 10], [12, 12]))).toBe(true);
  });
});

describe('basemap gap split helpers', () => {
  const square = (x0: number, y0: number, size: number): Polygon => ({
    type: 'Polygon',
    coordinates: [
      [
        [x0, y0],
        [x0 + size, y0],
        [x0 + size, y0 + size],
        [x0, y0 + size],
        [x0, y0],
      ],
    ],
  });
  const featureOf = (geometry: BoxGeometry) => ({
    type: 'Feature' as const,
    properties: {},
    geometry,
  });

  it('splits a square part between two label groups and keeps the full area', async () => {
    const part = featureOf(square(0, 0, 1));
    const pieces = await splitGapPartBySites(part, [
      {
        label: 'A',
        positions: [
          [0.2, 0],
          [0.2, 0.5],
          [0.2, 1],
        ],
      },
      {
        label: 'B',
        positions: [
          [0.8, 0],
          [0.8, 0.5],
          [0.8, 1],
        ],
      },
    ]);
    expect(new Set(pieces.map((piece) => piece.label))).toEqual(new Set(['A', 'B']));
    const pieceArea = pieces.reduce((sum, piece) => sum + area(featureOf(piece.geometry)), 0);
    expect(pieceArea / area(part)).toBeCloseTo(1, 6);
  });

  it('returns no pieces when there are no sites', async () => {
    expect(await splitGapPartBySites(featureOf(square(0, 0, 1)), [])).toEqual([]);
  });

  it('decides the 1000 m² epsilon on both sides', () => {
    expect(gapDropDecision(GAP_EPSILON_M2 - 1)).toBe('drop');
    expect(gapDropDecision(GAP_EPSILON_M2)).toBe('throw');
    expect(gapDropDecision(GAP_EPSILON_M2 + 1)).toBe('throw');
  });

  it('extracts inner rings from Polygon and MultiPolygon', () => {
    const outer = square(0, 0, 4).coordinates[0];
    const holeOne = square(1, 1, 1).coordinates[0];
    const holeTwo = square(2, 2, 1).coordinates[0];
    const polygon: BoxGeometry = {
      type: 'Polygon',
      coordinates: [outer, holeOne],
    };
    const multiPolygon: BoxGeometry = {
      type: 'MultiPolygon',
      coordinates: [
        [outer, holeOne],
        [square(10, 10, 4).coordinates[0], holeTwo],
      ],
    };
    expect(countInteriorRings(polygon)).toBe(1);
    expect(interiorHoleFeatures(polygon).map((hole) => hole.geometry.coordinates)).toEqual([
      [holeOne],
    ]);
    expect(countInteriorRings(multiPolygon)).toBe(2);
    expect(interiorHoleFeatures(multiPolygon).map((hole) => hole.geometry.coordinates)).toEqual([
      [holeOne],
      [holeTwo],
    ]);
  });
});

describe('basemap cross-province hole split and final validity core', () => {
  const square = (x0: number, y0: number, size: number): Polygon => ({
    type: 'Polygon',
    coordinates: [
      [
        [x0, y0],
        [x0 + size, y0],
        [x0 + size, y0 + size],
        [x0, y0 + size],
        [x0, y0],
      ],
    ],
  });
  const featureOf = (geometry: BoxGeometry, properties: Record<string, unknown> = {}) => ({
    type: 'Feature' as const,
    properties,
    geometry,
  });
  /** 自相触外环：隐藏一格 [1,1]–[2,2] 的水域。 */
  const selfTouchingRing = (): [number, number][] => [
    [0, 0],
    [4, 0],
    [4, 4],
    [0, 4],
    [0, 0],
    [1, 1],
    [1, 2],
    [2, 2],
    [2, 1],
    [1, 1],
    [0, 0],
  ];

  it('splits a hole between two province units, one piece per side and full area', async () => {
    const hole = square(0, 0, 1);
    const pieces = await splitHoleByUnits(hole, [
      { label: 'CN-FJ', code: 'CN-FJ', geometry: square(0.1, 0, 0.2) },
      { label: 'CN-ZJ', code: 'CN-ZJ', geometry: square(0.7, 0, 0.2) },
    ]);
    expect(pieces.map((piece) => piece.code).sort()).toEqual(['CN-FJ', 'CN-ZJ']);
    const pieceArea = pieces.reduce((sum, piece) => sum + area(featureOf(piece.geometry)), 0);
    expect(pieceArea / area(featureOf(hole))).toBeCloseTo(1, 6);
    const fj = pieces.find((piece) => piece.code === 'CN-FJ')!;
    const zj = pieces.find((piece) => piece.code === 'CN-ZJ')!;
    expect(centroid(featureOf(fj.geometry)).geometry.coordinates[0]).toBeLessThan(0.5);
    expect(centroid(featureOf(zj.geometry)).geometry.coordinates[0]).toBeGreaterThan(0.5);
  });

  it('finalizeValidityFeatures fills a hidden country hole into country and province', async () => {
    const country = featureOf(
      { type: 'Polygon', coordinates: [selfTouchingRing()] },
      {
        id: 'country:china',
      },
    );
    const province = featureOf(
      {
        type: 'Polygon',
        coordinates: [
          [
            [0, 0],
            [4, 0],
            [4, 4],
            [0, 4],
            [0, 0],
          ],
          [
            [1, 1],
            [1, 2],
            [2, 2],
            [2, 1],
            [1, 1],
          ],
        ],
      },
      { code: 'CN-FJ' },
    );
    const result = await finalizeValidityFeatures({
      country,
      province: [province],
      sar: [],
      neighbor: [],
      scsIslands: [],
    });
    expect(countInteriorRings(result.country.geometry)).toBe(0);
    expect(countInteriorRings(result.province[0].geometry as BoxGeometry)).toBe(0);
    expect(area(result.province[0]) / area(result.country)).toBeCloseTo(1, 6);
    expect(result.countryHolesFilled.count).toBe(1);
    expect(result.countryHolesFilled.holes[0].code).toBe('CN-FJ');
    expect(result.countryHolesAfter).toBe(0);
  });
});
