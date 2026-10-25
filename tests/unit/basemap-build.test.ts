import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import type { Feature, FeatureCollection, LineString, MultiPolygon, Polygon } from 'geojson';
import { area, booleanPointInPolygon, centroid, featureCollection, point, union } from '@turf/turf';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  applyBorderGeometry,
  assignProvince,
  assignOrphanProvince,
  borderFeatures,
  borderGeometryRegion,
  countInteriorRings,
  dashEnclosure,
  finalizeValidityFeatures,
  gapDropDecision,
  interiorHoleFeatures,
  islandAdmin1Province,
  runBasemapBuild,
  selectMinorIslandParts,
  selectNeIslandLand,
  splitGapPartBySites,
  splitHoleByUnits,
  type BoxGeometry,
  type NeIslandLandInput,
} from '../../scripts/build/basemap';
import {
  BORDER_GEOMETRY_REQUIRED_IDS,
  BORDER_GEOMETRY_SOURCE,
  DASH10_FILE,
  DASH9_FILE,
  GAP_EPSILON_M2,
  loadBorderGeometry,
  loadBorderLineTypes,
  loadDash10,
  loadDash9,
  parseBorderGeometry,
  parseBorderLineTypes,
  type BorderGeometrySection,
  type BorderLineTypeSegment,
  type BorderLineTypes,
} from '../../scripts/lib/basemap';
import { ROOT_DIR } from '../../scripts/lib/io';

const DASH10_MESSAGE = 'dash10.reviewed=false：release 构建失败（第 10 段断续线未签核，DATA §1.3）';

function writeUnreviewedDash10(root: string): void {
  const file = join(root, DASH10_FILE);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(
    file,
    JSON.stringify({
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          geometry: null,
          properties: { id: 'dash:10', method: 'hand-drawn', reviewed: false },
        },
      ],
    }),
    'utf8',
  );
}

function writeDash9(root: string, reviewed: boolean): void {
  const review = join(root, 'docs', 'review', 'basemap.md');
  mkdirSync(dirname(review), { recursive: true });
  writeFileSync(review, '# fixture review\n', 'utf8');
  const file = join(root, DASH9_FILE);
  mkdirSync(dirname(file), { recursive: true });
  const features = Array.from({ length: 9 }, (_, index) => {
    const seq = index + 1;
    return {
      type: 'Feature',
      geometry: {
        type: 'LineString',
        coordinates: [
          [110 + index, 8],
          [111 + index, 9],
        ],
      },
      properties: {
        id: `dash:${seq}`,
        seq,
        method: 'hand-drawn',
        reviewed,
        confidence: 'medium',
        ...(reviewed
          ? { tracedFrom: 'fixture GS(2023)2767号', review: 'docs/review/basemap.md' }
          : {}),
      },
    };
  });
  writeFileSync(file, JSON.stringify({ type: 'FeatureCollection', features }), 'utf8');
}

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

describe('basemap NE island land merge (@m1)', () => {
  const rect = (west: number, south: number, east: number, north: number): Polygon => ({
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
  const featureOf = (geometry: Polygon, properties: Record<string, unknown> = {}) => ({
    type: 'Feature' as const,
    properties,
    geometry,
  });
  const collectionOf = (...features: Feature<Polygon>[]): FeatureCollection => ({
    type: 'FeatureCollection',
    features,
  });
  function inputOf(overrides: Partial<NeIslandLandInput>): NeIslandLandInput {
    return {
      minorIslands: collectionOf(),
      countries: collectionOf(),
      baselineIslands: [],
      existingLand: [],
      provinces: [featureOf(rect(114, 14, 121, 21), { code: 'CN-HI', name_zh: '海南省' })],
      dashEnclosure: featureOf(rect(115, 15, 120, 20)),
      neighbours: [],
      ...overrides,
    };
  }

  it('rule a: merges a piece intersecting a baseline island into its group/province', () => {
    const result = selectNeIslandLand(
      inputOf({
        baselineIslands: [
          featureOf(rect(110, 20, 111, 21), {
            code: 'CN-TW',
            name_zh: '台湾省',
            island: 'diaoyu-dao',
          }),
        ],
        minorIslands: collectionOf(featureOf(rect(110.8, 20.8, 111.8, 21.8))),
      }),
    );
    expect(result.count).toBe(1);
    expect(result.features[0].properties).toMatchObject({
      code: 'CN-TW',
      name_zh: '台湾省',
      land: 1,
      gap: 'ne-island',
      rule: 'baseline',
      group: 'diaoyu-dao',
    });
    expect(result.byRule.baseline.count).toBe(1);
    expect(result.byGroup['diaoyu-dao'].count).toBe(1);
    expect(result.byProvince['CN-TW'].count).toBe(1);
  });

  it('rule a: includes CHN admin-0 parts only when they intersect a baseline island', () => {
    const baseline = featureOf(rect(110, 20, 111, 21), {
      code: 'CN-TW',
      name_zh: '台湾省',
      island: 'diaoyu-dao',
    });
    const result = selectNeIslandLand(
      inputOf({
        baselineIslands: [baseline],
        countries: collectionOf(
          featureOf(rect(110.8, 20.8, 111.8, 21.8), { ADM0_A3: 'CHN' }),
          featureOf(rect(130, 30, 131, 31), { ADM0_A3: 'CHN' }),
        ),
      }),
    );
    expect(result.count).toBe(1);
    expect(result.features[0].properties).toMatchObject({
      rule: 'baseline',
      group: 'diaoyu-dao',
    });
  });

  it('rule b: assigns a piece inside the nine-dash-line enclosure to CN-HI', () => {
    const result = selectNeIslandLand(
      inputOf({ minorIslands: collectionOf(featureOf(rect(116, 16, 117, 17))) }),
    );
    expect(result.count).toBe(1);
    expect(result.features[0].properties).toMatchObject({
      code: 'CN-HI',
      name_zh: '海南省',
      rule: 'dash',
      gap: 'ne-island',
    });
    expect(result.byRule.dash.count).toBe(1);
  });

  it('rule c: assigns to the nearest Chinese province when it is closer and outside 12 nm', () => {
    const result = selectNeIslandLand(
      inputOf({
        minorIslands: collectionOf(featureOf(rect(120, 20, 120.2, 20.2))),
        provinces: [featureOf(rect(120.5, 20, 121.5, 21), { code: 'CN-GD', name_zh: '广东省' })],
        neighbours: [featureOf(rect(122, 21, 123, 22), { ADM0_A3: 'VNM' })],
      }),
    );
    expect(result.count).toBe(1);
    expect(result.features[0].properties).toMatchObject({
      code: 'CN-GD',
      name_zh: '广东省',
      rule: 'nearest',
    });
    expect(result.byRule.nearest.count).toBe(1);
  });

  it('rule d: records but does not merge a piece closer to China but within 12 nm of a neighbour', () => {
    const result = selectNeIslandLand(
      inputOf({
        minorIslands: collectionOf(featureOf(rect(125, 25, 125.1, 25.1))),
        provinces: [featureOf(rect(124.9, 25, 125.0, 26), { code: 'CN-GD', name_zh: '广东省' })],
        neighbours: [featureOf(rect(125.12, 25, 126, 26), { ADM0_A3: 'VNM' })],
      }),
    );
    expect(result.features).toEqual([]);
    expect(result.recorded).toHaveLength(1);
    expect(result.recorded[0]).toMatchObject({
      nearestProvince: 'CN-GD',
      nearestNeighbour: 'VNM',
    });
    expect(result.recorded[0].dCKm).toBeLessThan(result.recorded[0].dNKm);
    expect(result.recorded[0].dNKm).toBeLessThan(22.224);
    expect(result.recorded[0].lonLat).toHaveLength(2);
    expect(result.recorded[0].areaKm2).toBeGreaterThan(0);
  });

  it('rule d: counts dC against any China face in provinces, e.g. a restored gap block', () => {
    const restoredBlock = featureOf(rect(124.35, 39.28, 124.92, 39.93), {
      code: 'CN-LN',
      name_zh: '辽宁省',
      gap: 'restored',
    });
    const result = selectNeIslandLand(
      inputOf({
        minorIslands: collectionOf(featureOf(rect(124.96, 39.44, 125.06, 39.54))),
        provinces: [restoredBlock],
        existingLand: [restoredBlock],
        neighbours: [featureOf(rect(125.2, 38.6, 125.95, 39.6), { ADM0_A3: 'KOR' })],
      }),
    );
    expect(result.features).toEqual([]);
    expect(result.recorded).toHaveLength(1);
    expect(result.recorded[0]).toMatchObject({
      nearestProvince: 'CN-LN',
      nearestNeighbour: 'KOR',
    });
    expect(result.recorded[0].dCKm).toBeGreaterThan(0);
    expect(result.recorded[0].dCKm).toBeLessThan(22.224);
    expect(result.recorded[0].dCKm).toBeLessThan(result.recorded[0].dNKm);
    expect(result.recorded[0].dNKm).toBeLessThan(22.224);
  });

  it('rule e: ignores pieces far from China, the dash enclosure and neighbours', () => {
    const result = selectNeIslandLand(
      inputOf({ minorIslands: collectionOf(featureOf(rect(130, 30, 130.2, 30.2))) }),
    );
    expect(result.features).toEqual([]);
    expect(result.recorded).toEqual([]);
  });

  it('skips a part that is at least 50% already existing land', () => {
    const result = selectNeIslandLand(
      inputOf({
        minorIslands: collectionOf(featureOf(rect(112, 10, 113, 11))),
        existingLand: [featureOf(rect(112, 10, 112.6, 11), { code: 'CN-HI', name_zh: '海南省' })],
      }),
    );
    expect(result.features).toEqual([]);
    expect(result.recorded).toEqual([]);
  });

  it('drops remainder fragments smaller than GAP_EPSILON_M2', () => {
    const result = selectNeIslandLand(
      inputOf({ minorIslands: collectionOf(featureOf(rect(118, 18, 118.0001, 18.0001))) }),
    );
    expect(result.features).toEqual([]);
    expect(result.recorded).toEqual([]);
  });
});

describe('basemap nine-dash enclosure (@m1)', () => {
  function line(seq: number, coordinates: [number, number][]): Feature<LineString> {
    return {
      type: 'Feature',
      properties: { id: `dash:${seq}`, seq },
      geometry: { type: 'LineString', coordinates },
    };
  }

  const vertices: [number, number][] = [
    [0, 0],
    [4, 0],
    [4, 1],
    [4, 2],
    [4, 4],
    [2, 4],
    [0, 4],
    [0, 2],
    [0, 1],
  ];
  const order: { seq: number; reverse: boolean }[] = [
    { seq: 1, reverse: false },
    { seq: 2, reverse: false },
    { seq: 4, reverse: false },
    { seq: 6, reverse: false },
    { seq: 7, reverse: false },
    { seq: 9, reverse: false },
    { seq: 8, reverse: true },
    { seq: 5, reverse: true },
    { seq: 3, reverse: true },
  ];

  function segments(): Feature<LineString>[] {
    return order.map(({ seq, reverse }, index) => {
      const from = vertices[index];
      const to = vertices[(index + 1) % vertices.length];
      return line(seq, reverse ? [to, from] : [from, to]);
    });
  }

  it('closes the nine segments in the specified order', () => {
    const enclosure = dashEnclosure(segments());
    expect(enclosure.geometry.type).toBe('Polygon');
    expect(enclosure.geometry.coordinates[0].length).toBeGreaterThanOrEqual(5);
    expect(booleanPointInPolygon(point([2, 2]), enclosure)).toBe(true);
    expect(booleanPointInPolygon(point([10, 10]), enclosure)).toBe(false);
  });

  it('throws when a segment is missing', () => {
    expect(() =>
      dashEnclosure(segments().filter((feature) => feature.properties?.seq !== 3)),
    ).toThrow(/缺少第 3 段/);
  });
});

describe('basemap build gate (@m1)', () => {
  it('rejects release builds when dash10 is not signed off (<2 s)', async () => {
    const tempRoot = mkdtempSync(join(tmpdir(), 'basemap-build-release-'));
    try {
      writeDash9(tempRoot, true);
      writeUnreviewedDash10(tempRoot);
      const started = performance.now();
      await expect(runBasemapBuild({ root: tempRoot, buildKind: 'release' })).rejects.toThrow(
        DASH10_MESSAGE,
      );
      expect(performance.now() - started).toBeLessThan(2000);
    } finally {
      rmSync(tempRoot, { recursive: true, force: true });
    }
  });

  it('rejects release builds when any dash9 segment is not signed off (<2 s)', async () => {
    const tempRoot = mkdtempSync(join(tmpdir(), 'basemap-build-dash9-release-'));
    try {
      writeDash9(tempRoot, false);
      const started = performance.now();
      await expect(runBasemapBuild({ root: tempRoot, buildKind: 'release' })).rejects.toThrow(
        /dash9\.reviewed=false/,
      );
      expect(performance.now() - started).toBeLessThan(2000);
    } finally {
      rmSync(tempRoot, { recursive: true, force: true });
    }
  });

  it('release build passes the dash9/dash10 gates with the reviewed repo files (then fails on missing inputs)', async () => {
    // 只装仓库里的 dash10.geojson 与其 review 记录：release 构建须先过 dash10 门，
    // 再因缺其他输入而失败；失败信息里不能出现 dash10。
    const tempRoot = mkdtempSync(join(tmpdir(), 'basemap-build-reviewed-'));
    try {
      const reviews = new Set([
        loadDash10(ROOT_DIR).properties.review!.split('#')[0],
        ...loadDash9(ROOT_DIR).map((feature) => feature.properties.review!.split('#')[0]),
      ]);
      for (const relative of [DASH9_FILE, DASH10_FILE, ...reviews]) {
        mkdirSync(dirname(join(tempRoot, relative)), { recursive: true });
        copyFileSync(join(ROOT_DIR, relative), join(tempRoot, relative));
      }
      let message = '';
      try {
        await runBasemapBuild({ root: tempRoot, buildKind: 'release' });
      } catch (error) {
        message = error instanceof Error ? error.message : String(error);
      }
      expect(message, 'runBasemapBuild 应因缺少输入而失败').not.toBe('');
      expect(message, message).not.toContain('dash9');
      expect(message, message).not.toContain('dash10');
    } finally {
      rmSync(tempRoot, { recursive: true, force: true });
    }
  });

  describe('BUILD_KIND preview/dev gate', () => {
    let tempRoot: string;

    beforeEach(() => {
      // 只装已签核 dash9 + unreviewed dash10：预览/开发构建先过两道签核门，再因缺输入而失败。
      tempRoot = mkdtempSync(join(tmpdir(), 'basemap-build-kind-'));
      writeDash9(tempRoot, true);
      writeUnreviewedDash10(tempRoot);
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

  const lineTypes = (segments: BorderLineTypeSegment[] = []): BorderLineTypes => ({
    source: {
      primary: 'TEST-GS(2023)2767号',
      crossCheck: 'TEST-GS(2020)4628号',
      review: 'tests',
      checkedOn: '2026-10-24',
    },
    maxSnapKm: 10,
    segments,
  });

  const segment = (overrides: Partial<BorderLineTypeSegment> = {}): BorderLineTypeSegment => ({
    id: 'mid',
    adm0_a3: 'AAA',
    kind: 'undetermined-border',
    from: [4, 1],
    to: [4, 3],
    tracedFrom: 'TEST 像素 (0, 0)',
    ...overrides,
  });

  /** 国家矩形 [0,4]×[0,4]，东边 5 个顶点均与邻国 AAA 共享，形成连续段。 */
  function writeBorderFixture(dir: string): void {
    const countryRing = [
      [0, 0],
      [4, 0],
      [4, 1],
      [4, 2],
      [4, 3],
      [4, 4],
      [0, 4],
      [0, 0],
    ];
    writeFileSync(
      join(dir, 'country.geojson'),
      JSON.stringify({
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            properties: { id: 'country:china', name_zh: '中国' },
            geometry: { type: 'Polygon', coordinates: [countryRing] },
          },
        ],
      }),
    );
    writeFileSync(
      join(dir, 'neighbor.geojson'),
      JSON.stringify({
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            properties: { adm0_a3: 'AAA', name_zh: 'AAA' },
            geometry: {
              type: 'Polygon',
              coordinates: [
                [
                  [4, 0],
                  [8, 0],
                  [8, 4],
                  [4, 4],
                  [4, 3],
                  [4, 2],
                  [4, 1],
                  [4, 0],
                ],
              ],
            },
          },
        ],
      }),
    );
  }

  /** 国家矩形 [0,4]×[0,4]，东边 5 个顶点均与邻国 IND 共享，形成连续段。 */
  function writeGeometryFixture(dir: string): void {
    const countryRing = [
      [0, 0],
      [4, 0],
      [4, 1],
      [4, 2],
      [4, 3],
      [4, 4],
      [0, 4],
      [0, 0],
    ];
    writeFileSync(
      join(dir, 'country.geojson'),
      JSON.stringify({
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            properties: { id: 'country:china', name_zh: '中国' },
            geometry: { type: 'Polygon', coordinates: [countryRing] },
          },
        ],
      }),
    );
    writeFileSync(
      join(dir, 'neighbor.geojson'),
      JSON.stringify({
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            properties: { adm0_a3: 'IND', name_zh: 'IND' },
            geometry: {
              type: 'Polygon',
              coordinates: [
                [
                  [4, 0],
                  [8, 0],
                  [8, 4],
                  [4, 4],
                  [4, 3],
                  [4, 2],
                  [4, 1],
                  [4, 0],
                ],
              ],
            },
          },
        ],
      }),
    );
  }

  const geometrySection = (
    overrides: Partial<BorderGeometrySection> = {},
  ): BorderGeometrySection => ({
    id: 'galwan',
    adm0_a3: 'IND',
    province: 'CN-XZ',
    source: BORDER_GEOMETRY_SOURCE,
    tracedFrom: 'GS(2023)2767号 fixture',
    crossCheck: 'GS(2020)4628号',
    reviewed: true,
    review: 'docs/review/basemap.md#bm7',
    checkedOn: '2026-10-25',
    line: [
      [4, 1],
      [4, 2],
      [4, 3],
    ],
    replaces: [
      [4, 1],
      [4, 3],
    ],
    ...overrides,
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
      lineTypes(),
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
        lineTypeVerified: true,
        lineTypeSource: 'TEST-GS(2023)2767号',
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

  it('cuts a run into 3 pieces with the middle undetermined-border and exact properties', () => {
    const dir = mkdtempSync(join(tmpdir(), 'basemap-border-cut-'));
    borderDir = dir;
    writeBorderFixture(dir);

    const borders = borderFeatures(
      join(dir, 'country.geojson'),
      join(dir, 'neighbor.geojson'),
      lineTypes([segment()]),
    );

    expect(borders).toHaveLength(3);
    const kinds = borders.map((borderFeature) => borderFeature.properties!.kind);
    expect(kinds).toEqual(['land-border', 'undetermined-border', 'land-border']);
    const middle = borders[1];
    expect(middle.properties).toEqual({
      kind: 'undetermined-border',
      adm0_a3: 'AAA',
      lineTypeVerified: true,
      lineTypeSource: 'TEST-GS(2023)2767号',
      lineTypeSegment: 'mid',
    });
    for (const feature of borders) {
      expect(feature.properties!.adm0_a3).toBe('AAA');
    }
    expect((middle.geometry as LineString).coordinates).toEqual([
      [4, 1],
      [4, 2],
      [4, 3],
    ]);
    expect((borders[0].geometry as LineString).coordinates).toEqual([
      [4, 0],
      [4, 1],
    ]);
    expect((borders[2].geometry as LineString).coordinates).toEqual([
      [4, 3],
      [4, 4],
    ]);
  });

  it('rejects a from point farther than maxSnapKm from any ADM0 vertex', () => {
    const dir = mkdtempSync(join(tmpdir(), 'basemap-border-snap-'));
    borderDir = dir;
    writeBorderFixture(dir);

    expect(() =>
      borderFeatures(
        join(dir, 'country.geojson'),
        join(dir, 'neighbor.geojson'),
        lineTypes([segment({ id: 'pamir', from: [4, 8] })]),
      ),
    ).toThrow(/pamir.*from.*超过 maxSnapKm 10 km/);
  });

  it('rejects a segment whose adm0_a3 has no border run', () => {
    const dir = mkdtempSync(join(tmpdir(), 'basemap-border-adm0-'));
    borderDir = dir;
    writeBorderFixture(dir);

    expect(() =>
      borderFeatures(
        join(dir, 'country.geojson'),
        join(dir, 'neighbor.geojson'),
        lineTypes([segment({ adm0_a3: 'ZZZ' })]),
      ),
    ).toThrow(/ZZZ/);
  });

  it('rejects a segment whose from and to snap to two different runs', () => {
    const dir = mkdtempSync(join(tmpdir(), 'basemap-border-split-'));
    borderDir = dir;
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
      join(dir, 'country.geojson'),
      JSON.stringify({
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            properties: { id: 'country:china', name_zh: '中国' },
            geometry: { type: 'MultiPolygon', coordinates: countryRings.map((ring) => [ring]) },
          },
        ],
      }),
    );
    writeFileSync(
      join(dir, 'neighbor.geojson'),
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

    expect(() =>
      borderFeatures(
        join(dir, 'country.geojson'),
        join(dir, 'neighbor.geojson'),
        lineTypes([segment({ from: [2, 0], to: [12, 10] })]),
      ),
    ).toThrow(/两个不同连续段/);
  });

  it('@m1 emits exactly one geometrySegment feature with the section provenance', () => {
    const dir = mkdtempSync(join(tmpdir(), 'basemap-border-geometry-'));
    borderDir = dir;
    writeGeometryFixture(dir);
    const section = geometrySection();

    const borders = borderFeatures(
      join(dir, 'country.geojson'),
      join(dir, 'neighbor.geojson'),
      lineTypes(),
      [section],
    );

    const owned = borders.filter(
      (borderFeature) => borderFeature.properties?.geometrySegment === section.id,
    );
    expect(owned).toHaveLength(1);
    expect(owned[0].properties).toMatchObject({
      kind: 'land-border',
      geometrySegment: section.id,
      geometrySource: section.source,
      geometryReview: section.review,
    });
    expect(owned[0].properties?.lineTypeSegment).toBeUndefined();
    expect((owned[0].geometry as LineString).coordinates).toEqual([
      [4, 1],
      [4, 2],
      [4, 3],
    ]);
    for (const borderFeature of borders) {
      if (borderFeature === owned[0]) continue;
      expect(borderFeature.properties?.geometrySegment).toBeUndefined();
    }
  });

  it('@m1 rejects a geometry section whose endpoints snap to the same vertex', () => {
    const dir = mkdtempSync(join(tmpdir(), 'basemap-border-geometry-same-'));
    borderDir = dir;
    writeGeometryFixture(dir);

    expect(() =>
      borderFeatures(join(dir, 'country.geojson'), join(dir, 'neighbor.geojson'), lineTypes(), [
        geometrySection({
          line: [
            [4, 1],
            [4, 1.00001],
          ],
        }),
      ]),
    ).toThrow(/同一顶点/);
  });

  it('@m1 rejects a geometry section overlapping a line-type segment', () => {
    const dir = mkdtempSync(join(tmpdir(), 'basemap-border-geometry-overlap-'));
    borderDir = dir;
    writeGeometryFixture(dir);

    expect(() =>
      borderFeatures(
        join(dir, 'country.geojson'),
        join(dir, 'neighbor.geojson'),
        lineTypes([segment({ adm0_a3: 'IND', from: [4, 0], to: [4, 2] })]),
        [geometrySection()],
      ),
    ).toThrow(/重叠/);
  });

  it('@m1 rejects a geometry section whose first point is beyond maxSnapKm', () => {
    const dir = mkdtempSync(join(tmpdir(), 'basemap-border-geometry-snap-'));
    borderDir = dir;
    writeGeometryFixture(dir);

    expect(() =>
      borderFeatures(join(dir, 'country.geojson'), join(dir, 'neighbor.geojson'), lineTypes(), [
        geometrySection({
          line: [
            [4, 8],
            [4, 3],
          ],
        }),
      ]),
    ).toThrow(/maxSnapKm/);
  });
});

describe('basemap parseBorderLineTypes (@m1)', () => {
  const valid: Record<string, unknown> = {
    source: {
      primary: 'GS(2023)2767号',
      crossCheck: 'GS(2020)4628号',
      review: 'docs/review/basemap.md#bm4',
      checkedOn: '2026-10-24',
    },
    maxSnapKm: 10,
    segments: [
      {
        id: 'pamir',
        adm0_a3: 'TJK',
        kind: 'undetermined-border',
        from: [74.9067, 37.2534],
        to: [73.8897, 38.6159],
        tracedFrom: 'GS(2023)2767号 像素 (505.5, 2147)',
      },
    ],
  };

  it('@m1 accepts a structurally valid document', () => {
    expect(parseBorderLineTypes(structuredClone(valid))).toEqual(valid);
  });

  it('@m1 rejects an unknown segment kind', () => {
    const bad = structuredClone(valid);
    (bad.segments as { kind: string }[])[0].kind = 'land-border';
    expect(() => parseBorderLineTypes(bad)).toThrow(/kind 必须为 'undetermined-border'/);
  });

  it('@m1 rejects a non-ADM0 a3 code', () => {
    const bad = structuredClone(valid);
    (bad.segments as { adm0_a3: string }[])[0].adm0_a3 = 'tj';
    expect(() => parseBorderLineTypes(bad)).toThrow(/3 个大写字母/);
  });

  it('@m1 rejects a duplicated segment id', () => {
    const bad = structuredClone(valid);
    (bad.segments as Record<string, unknown>[]).push({
      ...(bad.segments as Record<string, unknown>[])[0],
    });
    expect(() => parseBorderLineTypes(bad)).toThrow(/id 重复：pamir/);
  });

  it('@m1 rejects a non-positive maxSnapKm', () => {
    const bad = structuredClone(valid);
    bad.maxSnapKm = 0;
    expect(() => parseBorderLineTypes(bad)).toThrow(/maxSnapKm 须为有限正数/);
  });

  it('@m1 rejects an out-of-range coordinate', () => {
    const bad = structuredClone(valid);
    (bad.segments as { from: [number, number] }[])[0].from = [200, 37];
    expect(() => parseBorderLineTypes(bad)).toThrow(/坐标越界/);
  });

  it('@m1 loads the real data-src/basemap/border-linetypes.yaml with pamir/TJK', () => {
    const lineTypes = loadBorderLineTypes();
    const pamir = lineTypes.segments.find((entry) => entry.id === 'pamir');
    expect(pamir).toBeDefined();
    expect(pamir!.adm0_a3).toBe('TJK');
    expect(pamir!.kind).toBe('undetermined-border');
    expect(lineTypes.source.primary).toContain('GS(2023)2767');
    expect(lineTypes.maxSnapKm).toBeGreaterThan(0);
  });
});

describe('basemap border geometry (@m1)', () => {
  const geometryFeature = (id: string): Record<string, unknown> => ({
    type: 'Feature',
    properties: {
      id,
      adm0_a3: 'IND',
      province: 'CN-XZ',
      source: BORDER_GEOMETRY_SOURCE,
      tracedFrom: 'GS(2023)2767号 fixture',
      crossCheck: 'GS(2020)4628号',
      reviewed: true,
      review: 'docs/review/basemap.md#bm7',
      checkedOn: '2026-10-25',
      replaces: [
        [80, 30],
        [80, 32],
      ],
      line: [
        [80, 30],
        [81, 31],
        [80, 32],
      ],
    },
    geometry: {
      type: 'LineString',
      coordinates: [
        [80, 30],
        [81, 31],
        [80, 32],
      ],
    },
  });

  it('loads the real border geometry with exactly the required signed sections', () => {
    const sections = loadBorderGeometry();
    expect(sections.map((section) => section.id).sort()).toEqual(
      [...BORDER_GEOMETRY_REQUIRED_IDS].sort(),
    );
    for (const section of sections) {
      expect(section.source).toBe(BORDER_GEOMETRY_SOURCE);
      expect(section.reviewed).toBe(true);
    }
  });

  it('rejects a line whose first point differs from replaces', () => {
    const data = {
      type: 'FeatureCollection',
      features: [geometryFeature('zangnan-east')],
    };
    (
      (data.features[0] as { geometry: LineString }).geometry.coordinates[0] as [number, number]
    )[0] = 80.1;
    expect(() => parseBorderGeometry(data, ROOT_DIR)).toThrow(/line 首点与 replaces 首点不一致/);
  });

  it('rejects duplicate section ids', () => {
    const data = {
      type: 'FeatureCollection',
      features: [geometryFeature('zangnan-east'), geometryFeature('zangnan-east')],
    };
    expect(() => parseBorderGeometry(data, ROOT_DIR)).toThrow(/id 重复：zangnan-east/);
  });

  it('rejects a non-LineString section geometry', () => {
    const feature = geometryFeature('zangnan-east');
    feature.geometry = { type: 'Point', coordinates: [80, 31] };
    expect(() =>
      parseBorderGeometry({ type: 'FeatureCollection', features: [feature] }, ROOT_DIR),
    ).toThrow(/须为至少含 2 个坐标的 LineString/);
  });

  it('reroutes a unit and its neighbour without changing their combined area', () => {
    const unit: Feature<Polygon> = {
      type: 'Feature',
      properties: { code: 'CN-XZ', name_zh: '西藏' },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [79, 30],
            [80, 30],
            [80, 40],
            [79, 40],
            [79, 30],
          ],
        ],
      },
    };
    const neighbour: Feature<Polygon> = {
      type: 'Feature',
      properties: { adm0_a3: 'IND' },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [80, 30],
            [81, 30],
            [81, 40],
            [80, 40],
            [80, 30],
          ],
        ],
      },
    };
    const section: BorderGeometrySection = {
      id: 'bm7-fixture',
      adm0_a3: 'IND',
      province: 'CN-XZ',
      source: BORDER_GEOMETRY_SOURCE,
      tracedFrom: 'GS(2023)2767号 fixture',
      crossCheck: 'GS(2020)4628号',
      reviewed: true,
      review: 'docs/review/basemap.md#bm7',
      checkedOn: '2026-10-25',
      replaces: [
        [80, 30],
        [80, 35],
        [80, 40],
      ],
      line: [
        [80, 30],
        [80.5, 32.5],
        [80, 35],
        [79.5, 37.5],
        [80, 40],
      ],
    };

    const region = borderGeometryRegion(section);
    expect(region).not.toBeNull();
    expect(area({ type: 'Feature', properties: {}, geometry: region! })).toBeGreaterThan(0);

    const result = applyBorderGeometry(
      [unit],
      [neighbour],
      [section],
      new Map([['CN-XZ', '西藏']]),
    );
    expect(result.summaries).toHaveLength(1);
    expect(result.summaries[0].gainedKm2).toBeGreaterThan(0);
    expect(result.summaries[0].lostKm2).toBeGreaterThan(0);

    const unionArea = (features: Feature<Polygon | MultiPolygon>[]): number => {
      if (features.length === 1) return area(features[0]);
      const merged = union(featureCollection(features));
      expect(merged).not.toBeNull();
      return area(merged!);
    };
    const before = area(unit) + area(neighbour);
    const after =
      unionArea(result.units as Feature<Polygon | MultiPolygon>[]) +
      unionArea(result.neighbours as Feature<Polygon | MultiPolygon>[]);
    expect(Math.abs(after - before) / before).toBeLessThan(1e-6);

    const gained = result.units.find((feature) => feature.properties?.gap === 'bm7:bm7-fixture');
    expect(gained).toBeDefined();
    expect(gained!.properties!.gap).toBe('bm7:bm7-fixture');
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
