import { spawnSync } from 'node:child_process';
import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
  readFileSync,
  readdirSync,
  cpSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse, stringify } from 'yaml';
import jsts from 'jsts';
import { area as turfArea } from '@turf/turf';
import { afterAll, describe, expect, it } from 'vitest';
import {
  MISSING_FILE,
  type CapitalPoint,
  type Located,
  type PieceRecord,
  loadTerritoryPieces,
} from '../../scripts/lib/regimes';
import {
  PIECE_OVERLAP_TOLERANCE_DEG2,
  PIECE_GAP_TOLERANCE_KM2,
  PIECE_GAP_BUFFER_DEG,
  CHUANXIA_1111_BBOX,
  checkTerritory,
  checkDuplicateGeomRefs,
  checkTanAtlasPieces,
  checkClippedByTanYear,
  checkPieceClaims,
  checkCrossRegimeOverlaps,
  CROSS_REGIME_OVERLAP_TOLERANCE_KM2,
  KNOWN_CROSS_REGIME_OVERLAPS,
  type ValidPiece,
  IKCEST_MIN_GCP,
  TERRITORY_ADMIN_LEVELS,
  geometryKey,
  territoryCoverageLevel,
  territoryStrictForBuild,
  validateTerritory,
  yearRuns,
  type TerritoryInput,
} from '../../scripts/validate/territory';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '../..');
const goodRoot = resolve(repo, 'tests/fixtures/good/territory/full');
const badRoot = (name: string) => resolve(repo, 'tests/fixtures/bad/territory', name);

const require = createRequire(import.meta.url);
const tsxCli = require.resolve('tsx/cli');
const territoryScript = join(repo, 'scripts', 'validate', 'territory.ts');

const regime = (id: string, start: number, end: number): Located<Record<string, unknown>> => ({
  value: { id, type: 'regime', start, end },
  file: 'regimes.yaml',
  path: '$[0]',
});

const piece = (
  id: string,
  regimeId: string,
  vf: number,
  vt: number,
  geometry?: unknown,
): Located<import('../../scripts/lib/regimes').PieceRecord> => ({
  value: {
    props: { id, type: 'territory-piece', regimeId, vf, vt },
    geometry: geometry ?? {
      type: 'Polygon',
      coordinates: [
        [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
          [0, 0],
        ],
      ],
    },
  },
  file: 'pieces.geojson',
  path: '$.features[0].properties',
});

const mark = (regimeId: string, from: number, to: number) => ({
  value: { regimeId, from, to },
  file: 'data-src/regimes/territory/missing.yaml',
  path: '$[0]',
});

describe('@m1 territory gate', () => {
  it('@m1 yearRuns merges sorted unique years into contiguous inclusive runs', () => {
    expect(yearRuns([913, 907, 910, 909, 910, 907])).toEqual([
      [907, 907],
      [909, 910],
      [913, 913],
    ]);
    expect(yearRuns([])).toEqual([]);
    expect(yearRuns([1000])).toEqual([[1000, 1000]]);
  });

  it('@m1 geometryKey is independent of key order and pins geomRef keys', () => {
    const coordinates = [
      [
        [2, 3],
        [4, 3],
        [4, 5],
        [2, 5],
        [2, 3],
      ],
    ];
    const first = geometryKey({
      props: {},
      geometry: { type: 'Polygon', coordinates, bbox: [2, 3, 4, 5] },
    });
    const second = geometryKey({
      props: {},
      geometry: { bbox: [2, 3, 4, 5], coordinates, type: 'Polygon' },
    });
    expect(first).toBeDefined();
    expect(first).toBe(second);
    expect(first).not.toBe(
      geometryKey({ props: {}, geometry: { type: 'Polygon', coordinates: [[[0, 0]]] } }),
    );
    expect(geometryKey({ props: { geomRef: { pkg: 'core', fid: 1 } }, geometry: undefined })).toBe(
      'geomRef:core:1',
    );
    expect(geometryKey({ props: { geomRef: { pkg: 'core', fid: 2 } }, geometry: undefined })).toBe(
      'geomRef:core:2',
    );
  });

  it('@m1 observes closed display semantics for pieces and regimes', () => {
    const exact = checkTerritory({
      regimes: [regime('regime:a', 951, 960)],
      pieces: [piece('piece:fixture-exact', 'regime:a', 951, 960)],
      missing: [],
    });
    expect(exact).toEqual([]);

    const borrowing = checkTerritory({
      regimes: [regime('regime:a', 951, 960)],
      pieces: [piece('piece:fixture-borrow', 'regime:a', 951, 961)],
      missing: [],
    });
    expect(borrowing).toHaveLength(1);
    expect(borrowing[0]?.message).toMatch(
      /piece piece:fixture-borrow 在 961–961 年显示，但政权 regime:a 的存续区间为 \[951, 960\]/,
    );

    const singleYear = checkTerritory({
      regimes: [regime('regime:a', 951, 960)],
      pieces: [piece('piece:borrowed', 'regime:a', 920, 921)],
      missing: [mark('regime:a', 951, 960)],
    });
    expect(singleYear).toHaveLength(1);
    expect(singleYear[0]?.message).toMatch(
      /piece piece:borrowed 在 920–921 年显示，但政权 regime:a 的存续区间为 \[951, 960\]/,
    );
  });

  it('@m1 flags incomplete pieces and reversed vf/vt', () => {
    const incomplete = checkTerritory({
      regimes: [],
      pieces: [
        {
          value: {
            props: {
              id: 'piece:fixture-incomplete',
              type: 'territory-piece',
              regimeId: 'regime:a',
              vt: 930,
            },
          },
          file: 'pieces.geojson',
          path: '$.features[0].properties',
        },
      ],
      missing: [],
    });
    expect(incomplete).toHaveLength(1);
    expect(incomplete[0]?.message).toMatch(/疆域 piece 字段不完整：需要 id\/regimeId\/vf\/vt/);

    const reversed = checkTerritory({
      regimes: [],
      pieces: [piece('piece:fixture-reversed', 'regime:a', 960, 950)],
      missing: [],
    });
    expect(reversed).toHaveLength(1);
    expect(reversed[0]?.message).toMatch(/vf 不能大于 vt/);
  });

  it('@m1 errors on a piece with null geometry and does not count it as coverage', () => {
    const nullGeometryPiece = piece('piece:fixture-null-geometry', 'regime:a', 907, 910);
    nullGeometryPiece.value.geometry = null;

    const issues = checkTerritory(
      {
        regimes: [regime('regime:a', 907, 910)],
        pieces: [nullGeometryPiece],
        missing: [],
      },
      undefined,
      { strictCoverage: true },
    );

    expect(
      issues.some(
        (issue) =>
          issue.level === 'error' &&
          issue.message ===
            'piece piece:fixture-null-geometry：缺少几何（geometry 为空）；暂无几何请改用 territory/missing.yaml',
      ),
    ).toBe(true);
    expect(
      issues.some(
        (issue) =>
          issue.level === 'error' &&
          /政权 regime:a 在 907–910 年存续，但既没有疆域 piece 或借图，也没有在 territory\/missing\.yaml 标 missing/.test(
            issue.message,
          ),
      ),
    ).toBe(true);
  });

  it('@m1 piece and missing mark in the same year warn once per contiguous run', () => {
    const input: TerritoryInput = {
      regimes: [regime('regime:a', 907, 960)],
      pieces: [piece('piece:p', 'regime:a', 907, 960)],
      missing: [mark('regime:a', 912, 918)],
    };
    const issues = checkTerritory(input);
    expect(issues.filter((issue) => issue.level === 'error')).toEqual([]);
    expect(issues.filter((issue) => issue.level === 'warn').map((issue) => issue.message)).toEqual([
      '政权 regime:a 在 912–918 年既有 piece 或借图又标了 missing',
    ]);
  });

  it('@m1 piece and missing mark in the same year is an error in release builds and a warn otherwise', () => {
    const input: TerritoryInput = {
      regimes: [regime('regime:a', 907, 960)],
      pieces: [piece('piece:p', 'regime:a', 907, 960)],
      missing: [mark('regime:a', 912, 918)],
    };
    const message = '政权 regime:a 在 912–918 年既有 piece 或借图又标了 missing';

    const release = checkTerritory(input, undefined, { buildKind: 'release' });
    expect(
      release.filter((issue) => issue.level === 'error' && issue.message === message),
    ).toHaveLength(1);
    expect(release.filter((issue) => issue.level === 'warn' && issue.message === message)).toEqual(
      [],
    );

    const preview = checkTerritory(input, undefined, { buildKind: 'preview' });
    expect(
      preview.filter((issue) => issue.level === 'warn' && issue.message === message),
    ).toHaveLength(1);
    expect(preview.filter((issue) => issue.level === 'error' && issue.message === message)).toEqual(
      [],
    );

    const dev = checkTerritory(input);
    expect(dev.filter((issue) => issue.level === 'warn' && issue.message === message)).toHaveLength(
      1,
    );
    expect(dev.filter((issue) => issue.level === 'error' && issue.message === message)).toEqual([]);
  });

  it('@m1 territoryCoverageLevel strict mode always returns error', () => {
    expect(territoryCoverageLevel(0, 0, true)).toBe('error');
    expect(territoryCoverageLevel(1, 0, true)).toBe('error');
    expect(territoryCoverageLevel(0, 1, true)).toBe('error');
    expect(territoryCoverageLevel(1, 1, true)).toBe('error');
  });

  it('@m1 strict coverage with an empty layer and one regime yields only errors', () => {
    const issues = checkTerritory(
      { regimes: [regime('regime:a', 907, 1125)], pieces: [], missing: [] },
      undefined,
      { strictCoverage: true },
    );
    expect(issues).toHaveLength(2);
    expect(issues.every((issue) => issue.level === 'error')).toBe(true);
    expect(
      issues.some(
        (issue) =>
          issue.message ===
          '疆域层为空：验收要求至少有 1 个疆域 piece 或 missing 标记，且 907–1279 覆盖检查以 ERROR 模式通过',
      ),
    ).toBe(true);
    expect(
      issues.some((issue) =>
        issue.message.match(
          /政权 regime:a 在 907–1125 年存续，但既没有疆域 piece 或借图，也没有在 territory\/missing\.yaml 标 missing/,
        ),
      ),
    ).toBe(true);
    expect(issues.some((issue) => issue.level === 'warn')).toBe(false);
  });

  it('@m1 strict coverage with an empty layer and zero regimes yields exactly the layer-empty error', () => {
    const issues = checkTerritory({ regimes: [], pieces: [], missing: [] }, undefined, {
      strictCoverage: true,
    });
    expect(issues).toEqual([
      {
        level: 'error',
        file: MISSING_FILE,
        path: '$',
        message:
          '疆域层为空：验收要求至少有 1 个疆域 piece 或 missing 标记，且 907–1279 覆盖检查以 ERROR 模式通过',
      },
    ]);
  });

  it('@m1 strict coverage on the good fixture full produces zero issues', () => {
    expect(validateTerritory(goodRoot, { strictCoverage: true })).toEqual([]);
  });

  it('@m1 one unrelated missing mark keeps uncovered regimes errors', () => {
    const issues = checkTerritory({
      regimes: [regime('regime:a', 951, 960), regime('regime:other', 1000, 1010)],
      pieces: [],
      missing: [mark('regime:other', 1000, 1010)],
    });
    expect(issues).toHaveLength(1);
    expect(issues[0]?.level).toBe('error');
    expect(issues[0]?.message).toMatch(
      /政权 regime:a 在 951–960 年存续，但既没有疆域 piece 或借图，也没有在 territory\/missing\.yaml 标 missing/,
    );
  });

  it('@m1 good fixture full produces zero issues', () => {
    expect(validateTerritory(goodRoot)).toEqual([]);
  });

  const badCases: [string, RegExp, string][] = [
    [
      'piece-unknown-regime',
      /piece piece:fixture-x-1 指向不存在的政权 regime:fixture-nonexistent/,
      'pieces.geojson',
    ],
    [
      'piece-outside-life',
      /piece piece:fixture-alpha-1 在 931–940 年显示，但政权 regime:fixture-alpha 的存续区间为 \[907, 930\]/,
      'pieces.geojson',
    ],
    [
      'regime-uncovered',
      /政权 regime:fixture-alpha 在 931–960 年存续，但既没有疆域 piece 或借图，也没有在 territory\/missing\.yaml 标 missing/,
      'regimes.yaml',
    ],
    [
      'missing-unknown-regime',
      /missing 标记指向不存在的政权 regime:fixture-nonexistent/,
      'missing.yaml',
    ],
    [
      'missing-outside-life',
      /missing 标记 regime:fixture-alpha 931–940 超出政权存续区间/,
      'missing.yaml',
    ],
    [
      'subyear-uncovered',
      /政权 regime:fixture-alpha 在 1127–1127 年存续，但既没有疆域 piece/,
      'regimes.yaml',
    ],
  ];

  for (const [name, pattern, expectedFile] of badCases) {
    it(`@m1 bad fixture ${name} fails with exactly one specific error`, () => {
      const issues = validateTerritory(badRoot(name));
      expect(issues).toHaveLength(1);
      expect(issues[0]?.level).toBe('error');
      expect(issues[0]?.message).toMatch(pattern);
      expect(issues[0]?.file.endsWith(expectedFile)).toBe(true);
    });
  }

  it('@m1 bad fixture shared-geometry-across-regimes fails with the borrowed-face error and (TR-36 五代北方) the cross-regime overlap error', () => {
    const issues = validateTerritory(badRoot('shared-geometry-across-regimes'));
    expect(issues).toHaveLength(2);
    for (const issue of issues) {
      expect(issue.level).toBe('error');
      expect(issue.file.endsWith('pieces.geojson')).toBe(true);
    }
    expect(
      issues.filter((issue) =>
        /piece piece:fixture-aa（政权 regime:fixture-alpha）与 piece piece:fixture-bb（政权 regime:fixture-beta）共用同一几何（借用其他政权的面）/.test(
          issue.message,
        ),
      ),
    ).toHaveLength(1);
    expect(
      issues.filter((issue) =>
        /^跨政权 piece 重叠（五代北方）：piece:fixture-aa（regime:fixture-alpha）与 piece:fixture-bb（regime:fixture-beta）在 950–960 年相交/.test(
          issue.message,
        ),
      ),
    ).toHaveLength(1);
  });

  it('@m1 bad fixture shared-geomref-across-regimes fails with exactly the cross-regime and duplicate-fid errors', () => {
    const issues = validateTerritory(badRoot('shared-geomref-across-regimes'));
    expect(issues).toHaveLength(2);
    for (const issue of issues) {
      expect(issue.level).toBe('error');
      expect(issue.file.endsWith('pieces.yaml')).toBe(true);
    }
    const shared = issues.filter((issue) =>
      /piece piece:fixture-aa（政权 regime:fixture-alpha）与 piece piece:fixture-bb（政权 regime:fixture-beta）共用同一几何（借用其他政权的面）/.test(
        issue.message,
      ),
    );
    const duplicate = issues.filter((issue) =>
      /^geomRef 重复：piece piece:fixture-bb（.*）与 piece piece:fixture-aa（.*）使用同一 core fid 1$/.test(
        issue.message,
      ),
    );
    expect(shared).toHaveLength(1);
    expect(duplicate).toHaveLength(1);
    expect(shared[0]).not.toBe(duplicate[0]);
  });

  const newBadCases: [string, RegExp][] = [
    [
      'capital-unknown-regime',
      /都城 capital:fixture-capital 指向不存在的政权 regime:fixture-nonexistent/,
    ],
    [
      'capital-outside-life',
      /都城 capital:fixture-capital 的 from–to 超出政权 regime:fixture-alpha 存续区间/,
    ],
    ['capital-no-locator', /都城 capital:fixture-capital 缺少可核对出处（sources 需含 locator）/],
    [
      'capital-not-registered',
      /都城 capital:fixture-capital 未登记在政权 regime:fixture-alpha\.capitals/,
    ],
    ['capital-bad-coords', /都城 capital:fixture-capital 的经纬度超出范围/],
    ['capital-unknown-key', /都城记录含未知字段 foo/],
    ['tribal-bad-tracedfrom', /部族地区 tribal:fixture-area 缺少允许的 tracedFrom/],
    ['tribal-null-geometry', /部族地区 tribal:fixture-area 缺少有效几何/],
    [
      'hand-piece-no-tracedfrom',
      /手绘 piece piece:fixture-alpha-1 缺少允许的 tracedFrom 或出处 locator/,
    ],
    [
      'hand-piece-pd-confidence',
      /手绘 piece piece:fixture-alpha-1 使用 pd-historic-map 时 confidence 必须为 low/,
    ],
    [
      'duplicate-place-coord',
      /地点 settlement:fixture-b 与 settlement:fixture-a 坐标距离过近，需在 distinctFrom 说明差异/,
    ],
    [
      'duplicate-place-name',
      /地点 settlement:fixture-b 与 settlement:fixture-a 名称相同，需在 distinctFrom 说明差异/,
    ],
  ];

  for (const [name, pattern] of newBadCases) {
    it(`@m1 bad fixture ${name} reports the specific rule error`, () => {
      const issues = validateTerritory(badRoot(name));
      expect(issues.some((issue) => issue.level === 'error' && pattern.test(issue.message))).toBe(
        true,
      );
    });
  }

  it('@m1 bad fixture capital-registered-no-record warns instead of erroring', () => {
    const pattern =
      /政权 regime:fixture-alpha\.capitals 中 settlement:fixture-capital（907–920）无坐标记录（capitals\.yaml）——暂不出都城点/;
    const issues = validateTerritory(badRoot('capital-registered-no-record'));
    const matching = issues.filter((issue) => pattern.test(issue.message));
    expect(matching).toHaveLength(1);
    expect(matching[0]?.level).toBe('warn');
    expect(
      issues.filter((issue) => issue.level === 'error' && pattern.test(issue.message)),
    ).toEqual([]);
  });

  it('@m1 release/preview builds treat capital-registered-no-record as an error', () => {
    const pattern =
      /政权 regime:fixture-alpha\.capitals 中 settlement:fixture-capital（907–920）无坐标记录（capitals\.yaml）——暂不出都城点/;
    for (const buildKind of ['release', 'preview']) {
      const issues = validateTerritory(badRoot('capital-registered-no-record'), {
        env: { BUILD_KIND: buildKind },
      });
      const matching = issues.filter((issue) => pattern.test(issue.message));
      expect(matching).toHaveLength(1);
      expect(matching[0]?.level).toBe('error');
    }
  });

  const boundaryCapital = (regimeId: string, from: number, to: number): Located<CapitalPoint> => ({
    value: {
      id: 'capital:fixture-boundary',
      regimeId,
      settlementId: 'settlement:fixture-boundary',
      name: '夹具边界都城',
      from,
      to,
      lng: 100,
      lat: 30,
      confidence: 'low',
      sources: [{ id: 'fixture', license: 'CC0-1.0', locator: 'fixture#1' }],
    },
    file: 'data-src/regimes/territory/capitals.yaml',
    path: '$[0]',
  });

  const boundaryRegime = (from: number, to: number): Located<Record<string, unknown>> => ({
    value: {
      id: 'regime:fixture-boundary',
      type: 'regime',
      start: 951,
      end: 960,
      capitals: [{ settlementId: 'settlement:fixture-boundary', from, to }],
    },
    file: 'regimes.yaml',
    path: '$[0]',
  });

  it('@m1 capital display interval must stay inside the regime closed interval', () => {
    const outside = checkTerritory({
      regimes: [boundaryRegime(961, 961)],
      pieces: [],
      missing: [mark('regime:fixture-boundary', 951, 960)],
      capitals: [boundaryCapital('regime:fixture-boundary', 961, 961)],
    });
    const outsideErrors = outside.filter((issue) => issue.level === 'error');
    expect(
      outsideErrors.some(
        (issue) =>
          issue.message ===
          '都城 capital:fixture-boundary 的 from–to 超出政权 regime:fixture-boundary 存续区间',
      ),
    ).toBe(true);

    const inside = checkTerritory({
      regimes: [boundaryRegime(951, 951)],
      pieces: [],
      missing: [mark('regime:fixture-boundary', 951, 960)],
      capitals: [boundaryCapital('regime:fixture-boundary', 951, 951)],
    });
    expect(inside.filter((issue) => issue.level === 'error')).toEqual([]);
  });

  it('@m1 CLI exits 1 and prints ERROR on a bad fixture root', () => {
    const env: NodeJS.ProcessEnv = { ...process.env, VALIDATE_ROOT: badRoot('piece-outside-life') };
    delete env.BUILD_KIND;
    const result = spawnSync(process.execPath, [tsxCli, territoryScript], {
      cwd: repo,
      env,
      encoding: 'utf8',
      maxBuffer: 32 * 1024 * 1024,
    });
    const output = `${result.stdout}${result.stderr}`;
    expect(result.status, output).toBe(1);
    expect(output).toContain('ERROR');
    expect(output).toContain('931–940');
  });

  it('@m1 CLI exits 0 on a good fixture root', () => {
    const env: NodeJS.ProcessEnv = { ...process.env, VALIDATE_ROOT: goodRoot };
    delete env.BUILD_KIND;
    const result = spawnSync(process.execPath, [tsxCli, territoryScript], {
      cwd: repo,
      env,
      encoding: 'utf8',
      maxBuffer: 32 * 1024 * 1024,
    });
    const output = `${result.stdout}${result.stderr}`;
    expect(result.status, output).toBe(0);
    expect(output).toContain('territory: 0 error(s), 0 warning(s)');
  });
});

const makeRoot = (regime?: Record<string, unknown>, missing?: unknown[]): string => {
  const root = mkdtempSync(join(tmpdir(), 'china-history-map-territory-build-'));
  mkdirSync(join(root, 'data-src', 'regimes'), { recursive: true });
  if (regime) {
    writeFileSync(join(root, 'data-src', 'regimes', 'regimes.yaml'), stringify([regime]), 'utf8');
  }
  if (missing) {
    mkdirSync(join(root, 'data-src', 'regimes', 'territory'), { recursive: true });
    writeFileSync(
      join(root, 'data-src', 'regimes', 'territory', 'missing.yaml'),
      stringify(missing),
      'utf8',
    );
  }
  return root;
};

const runCli = (root: string, buildKind?: string) => {
  const env: NodeJS.ProcessEnv = { ...process.env, VALIDATE_ROOT: root };
  delete env.BUILD_KIND;
  if (buildKind !== undefined) env.BUILD_KIND = buildKind;
  const result = spawnSync(process.execPath, [tsxCli, territoryScript], {
    cwd: repo,
    env,
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
  });
  return { result, output: `${result.stdout}${result.stderr}` };
};

const tempRegime = { id: 'regime:temp', type: 'regime', name: '临时', start: 907, end: 923 };

describe('@m1 territory gate: release/preview builds force strictCoverage', () => {
  it('@m1 release/preview fail on one regime with an empty territory layer', () => {
    const root = makeRoot(tempRegime);
    try {
      for (const buildKind of ['release', 'preview']) {
        const { result, output } = runCli(root, buildKind);
        expect(result.status, output).toBe(1);
        expect(output).toContain(`BUILD_KIND=${buildKind} 构建要求疆域层非空`);
        expect(output).toContain('territory: ');
        expect(output).not.toContain('0 error(s)');
        expect(output).toContain('ERROR');
        expect(output).toMatch(/政权 regime:temp 在 907–923 年存续/);
      }
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('@m1 release with no regimes and no territory passes', () => {
    const root = makeRoot();
    try {
      const { result, output } = runCli(root, 'release');
      expect(result.status, output).toBe(0);
      expect(output).toContain('0 error(s)');
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('@m1 release with one regime covered by a missing mark passes', () => {
    const root = makeRoot(tempRegime, [{ regimeId: 'regime:temp', from: 907, to: 923 }]);
    try {
      const { result, output } = runCli(root, 'release');
      expect(result.status, output).toBe(0);
      expect(output).toContain('0 error(s)');
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('@m1 territoryStrictForBuild matches the exact BUILD_KIND strings', () => {
    expect(territoryStrictForBuild({})).toBe(false);
    expect(territoryStrictForBuild({ BUILD_KIND: 'release' })).toBe(true);
    expect(territoryStrictForBuild({ BUILD_KIND: 'preview' })).toBe(true);
    expect(territoryStrictForBuild({ BUILD_KIND: 'ci' })).toBe(false);
    expect(territoryStrictForBuild({ BUILD_KIND: 'Release' })).toBe(false);
  });
});

describe('territory gate: dev builds keep the empty-layer WARN period (check only, intentionally untagged)', () => {
  it('dev and ci builds keep the WARN period for one regime with an empty layer', () => {
    const root = makeRoot(tempRegime);
    try {
      const dev = runCli(root);
      expect(dev.result.status, dev.output).toBe(0);
      expect(dev.output).toContain('territory: 0 error(s), 2 warning(s)');

      const ci = runCli(root, 'ci');
      expect(ci.result.status, ci.output).toBe(0);
      expect(ci.output).toContain('territory: 0 error(s), 2 warning(s)');
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('validateTerritory ignores process.env.BUILD_KIND without options.env', () => {
    const root = makeRoot(tempRegime);
    const original = process.env.BUILD_KIND;
    try {
      process.env.BUILD_KIND = 'release';
      const errors = validateTerritory(root).filter((issue) => issue.level === 'error');
      expect(errors).toEqual([]);
    } finally {
      if (original === undefined) delete process.env.BUILD_KIND;
      else process.env.BUILD_KIND = original;
      rmSync(root, { recursive: true, force: true });
    }
  });
});

// accept:m1 must require a non-empty layer (strictCoverage), so these WARN-period tests
// are excluded from it by having no @m1 tag; they still run under npm run check.
describe('territory gate: empty-layer WARN period (check only, intentionally untagged)', () => {
  it('territoryCoverageLevel is warn only while the territory layer is empty', () => {
    expect(territoryCoverageLevel(0, 0)).toBe('warn');
    expect(territoryCoverageLevel(1, 0)).toBe('error');
    expect(territoryCoverageLevel(0, 1)).toBe('error');
    expect(territoryCoverageLevel(1, 1)).toBe('error');
  });

  it('observes empty-layer warn semantics for a regime with no pieces', () => {
    const uncovered = checkTerritory({
      regimes: [regime('regime:a', 951, 960)],
      pieces: [],
      missing: [],
    });
    expect(uncovered).toHaveLength(2);
    expect(uncovered.every((issue) => issue.level === 'warn')).toBe(true);
    expect(uncovered[0]?.message).toMatch(
      /政权 regime:a 在 951–960 年存续，但既没有疆域 piece 或借图，也没有在 territory\/missing\.yaml 标 missing/,
    );
    expect(uncovered[1]?.message).toBe(
      '疆域层为空（没有 piece，也没有 missing 标记）：1 个政权的存续年份暂无疆域记录（PR10 起为 ERROR）',
    );
    expect(uncovered[1]?.file).toBe(MISSING_FILE);
    expect(uncovered[1]?.path).toBe('$');
  });

  it('empty territory layer only warns for regimes without coverage', () => {
    const issues = checkTerritory({
      regimes: [regime('regime:a', 951, 960), regime('regime:b', 1000, 1010)],
      pieces: [],
      missing: [],
    });
    expect(issues.filter((issue) => issue.level === 'error')).toEqual([]);
    expect(issues.map((issue) => issue.level)).toEqual(['warn', 'warn', 'warn']);
    expect(issues[0]?.message).toMatch(
      /政权 regime:a 在 951–960 年存续，但既没有疆域 piece 或借图，也没有在 territory\/missing\.yaml 标 missing/,
    );
    expect(issues[1]?.message).toMatch(
      /政权 regime:b 在 1000–1010 年存续，但既没有疆域 piece 或借图，也没有在 territory\/missing\.yaml 标 missing/,
    );
    expect(issues[2]).toEqual({
      level: 'warn',
      file: MISSING_FILE,
      path: '$',
      message:
        '疆域层为空（没有 piece，也没有 missing 标记）：2 个政权的存续年份暂无疆域记录（PR10 起为 ERROR）',
    });
  });

  it('CLI exits 0 on a temp root with an empty territory layer', () => {
    const root = mkdtempSync(join(tmpdir(), 'china-history-map-territory-empty-'));
    try {
      mkdirSync(join(root, 'data-src', 'regimes'), { recursive: true });
      writeFileSync(
        join(root, 'data-src', 'regimes', 'regimes.yaml'),
        stringify([{ id: 'regime:temp', type: 'regime', name: '临时', start: 907, end: 1125 }]),
        'utf8',
      );
      const env: NodeJS.ProcessEnv = { ...process.env, VALIDATE_ROOT: root };
      delete env.BUILD_KIND;
      const result = spawnSync(process.execPath, [tsxCli, territoryScript], {
        cwd: repo,
        env,
        encoding: 'utf8',
        maxBuffer: 32 * 1024 * 1024,
      });
      const output = `${result.stdout}${result.stderr}`;
      expect(result.status, output).toBe(0);
      expect(output).toContain('疆域层为空（没有 piece，也没有 missing 标记）：1 个政权的存续年份');
      expect(output).toContain('territory: 0 error(s), 2 warning(s)');
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('repo data has no territory errors today (empty data)', () => {
    expect(validateTerritory().filter((issue) => issue.level === 'error')).toEqual([]);
  });
});

const square = (x0: number, y0: number, size: number) => ({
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

const overlapErrors = (input: TerritoryInput) =>
  checkTerritory(input).filter(
    (issue) => issue.level === 'error' && issue.message.includes('同政权同年 piece 重叠'),
  );

describe('@m1 territory gate: same-regime same-year pieces must not overlap', () => {
  const regimes = [regime('regime:a', 1100, 1120), regime('regime:b', 1100, 1120)];

  it('@m1 tolerance is 1e-9 square degrees', () => {
    expect(PIECE_OVERLAP_TOLERANCE_DEG2).toBe(1e-9);
  });

  it('@m1 two same-regime same-year pieces overlapping by 0.01 deg² fail', () => {
    // [100,101]×[30,31] and [100.99,101.99]×[30,31]: overlap 0.01 × 1 = 0.01 deg²
    const a = piece('piece:a-1', 'regime:a', 1111, 1111, square(100, 30, 1));
    const b = piece('piece:a-2', 'regime:a', 1105, 1115, square(100.99, 30, 1));
    const errors = overlapErrors({ regimes, pieces: [a, b], missing: [] });
    expect(errors).toHaveLength(1);
    expect(errors[0]!.message).toContain('piece:a-1');
    expect(errors[0]!.message).toContain('piece:a-2');
    expect(errors[0]!.message).toContain('1111 年');
    expect(errors[0]!.message).toContain('1.000e-2 deg²');
  });

  it('@m1 an overlap within tolerance (1e-10 deg²) passes', () => {
    // [100,101]×[30,31] and [101 - 1e-10, 102]×[30,31]: overlap 1e-10 deg²
    const a = piece('piece:a-1', 'regime:a', 1111, 1111, square(100, 30, 1));
    const b = piece('piece:a-2', 'regime:a', 1111, 1111, {
      type: 'Polygon',
      coordinates: [
        [
          [101 - 1e-10, 30],
          [102, 30],
          [102, 31],
          [101 - 1e-10, 31],
          [101 - 1e-10, 30],
        ],
      ],
    });
    expect(overlapErrors({ regimes, pieces: [a, b], missing: [] })).toEqual([]);
  });

  it('@m1 an overlap just above tolerance (1e-8 deg²) fails', () => {
    const a = piece('piece:a-1', 'regime:a', 1111, 1111, square(100, 30, 1));
    const b = piece('piece:a-2', 'regime:a', 1111, 1111, {
      type: 'Polygon',
      coordinates: [
        [
          [101 - 1e-8, 30],
          [102, 30],
          [102, 31],
          [101 - 1e-8, 31],
          [101 - 1e-8, 30],
        ],
      ],
    });
    expect(overlapErrors({ regimes, pieces: [a, b], missing: [] })).toHaveLength(1);
  });

  it('@m1 overlapping pieces of different regimes or disjoint years pass', () => {
    const a = piece('piece:a-1', 'regime:a', 1111, 1111, square(100, 30, 1));
    const otherRegime = piece('piece:b-1', 'regime:b', 1111, 1111, square(100.5, 30, 1));
    const otherYear = piece('piece:a-2', 'regime:a', 1112, 1120, square(100.5, 30, 1));
    expect(overlapErrors({ regimes, pieces: [a, otherRegime, otherYear], missing: [] })).toEqual(
      [],
    );
  });

  it('@m1 MultiPolygon pieces are checked part by part', () => {
    const a = piece('piece:a-1', 'regime:a', 1111, 1111, {
      type: 'MultiPolygon',
      coordinates: [square(90, 30, 1).coordinates, square(100, 30, 1).coordinates],
    });
    const b = piece('piece:a-2', 'regime:a', 1111, 1111, square(100.5, 30.5, 1));
    expect(overlapErrors({ regimes, pieces: [a, b], missing: [] })).toHaveLength(1);
  });

  it('@m1 repository territory data has no same-regime same-year overlap', () => {
    const errors = validateTerritory(repo).filter((issue) =>
      issue.message.includes('同政权同年 piece 重叠'),
    );
    expect(errors).toEqual([]);
  }, 600_000);
});

const gapErrors = (input: TerritoryInput) =>
  checkTerritory(input).filter(
    (issue) => issue.level === 'error' && issue.message.includes('川峡 1111 缝隙过大'),
  );

const tanPiece = (
  id: string,
  regimeId: string,
  vf: number,
  vt: number,
  geometry: unknown,
): Located<import('../../scripts/lib/regimes').PieceRecord> => ({
  value: {
    props: {
      id,
      type: 'territory-piece',
      regimeId,
      vf,
      vt,
      sources: [
        {
          id: 'tan-atlas-6',
          license: 'LicenseRef-citation-only',
          tracedFrom: 'tan-atlas',
          locator:
            'tan-atlas-6:ccts-wmts=ad1111;z=12;gcpFile=data-src/regimes/territory/upstream/tan-atlas/ad1111-fixture-gcp.json;gcp=4;rms_m=1;georef=wmts',
        },
      ],
    },
    geometry,
  },
  file: 'pieces.geojson',
  path: '$.features[0].properties',
});

/** 在川峡框内用四块互不重叠的谭图面围出边长 2*holeHalf 的内环（中心约 105°E, 30°N）。 */
const ringAroundHole = (holeHalf: number): unknown[] => {
  const cx = 105;
  const cy = 30;
  const outer = 0.2;
  const h = holeHalf;
  const o = outer;
  return [
    // bottom (full width)
    {
      type: 'Polygon',
      coordinates: [
        [
          [cx - o, cy - o],
          [cx + o, cy - o],
          [cx + o, cy - h],
          [cx - o, cy - h],
          [cx - o, cy - o],
        ],
      ],
    },
    // top (full width)
    {
      type: 'Polygon',
      coordinates: [
        [
          [cx - o, cy + h],
          [cx + o, cy + h],
          [cx + o, cy + o],
          [cx - o, cy + o],
          [cx - o, cy + h],
        ],
      ],
    },
    // left (middle height only — no overlap with top/bottom)
    {
      type: 'Polygon',
      coordinates: [
        [
          [cx - o, cy - h],
          [cx - h, cy - h],
          [cx - h, cy + h],
          [cx - o, cy + h],
          [cx - o, cy - h],
        ],
      ],
    },
    // right (middle height only)
    {
      type: 'Polygon',
      coordinates: [
        [
          [cx + h, cy - h],
          [cx + o, cy - h],
          [cx + o, cy + h],
          [cx + h, cy + h],
          [cx + h, cy - h],
        ],
      ],
    },
  ];
};

describe('@m1 territory gate: chuanxia 1111 tan-atlas gap area', () => {
  const regimes = [regime('regime:northern-song', 960, 1127)];

  it('@m1 gap tolerance is 0.05 km² and buffer is 1e-5°', () => {
    expect(PIECE_GAP_TOLERANCE_KM2).toBe(0.05);
    expect(PIECE_GAP_BUFFER_DEG).toBe(1e-5);
    expect(CHUANXIA_1111_BBOX).toEqual([101.5, 26.5, 111.0, 34.5]);
  });

  it('@m1 an enclosed gap above tolerance fails', () => {
    // hole half=0.02° → ~0.04°×0.04° ≈ 0.0016 deg² ≈ 17 km² at 30°N >> 0.05
    const geoms = ringAroundHole(0.02);
    const pieces = geoms.map((g, i) =>
      tanPiece(`piece:gap-big-${i}`, 'regime:northern-song', 1111, 1111, g),
    );
    const errors = gapErrors({ regimes, pieces, missing: [] });
    expect(errors.length).toBeGreaterThanOrEqual(1);
    expect(errors[0]!.message).toContain('川峡 1111 缝隙过大');
    expect(errors[0]!.message).toContain('regime:northern-song');
  });

  it('@m1 a tiny enclosed gap within tolerance passes', () => {
    // hole half=0.0005° → 0.001°×0.001° = 1e-6 deg² ≈ 0.01 km² < 0.05
    const geoms = ringAroundHole(0.0005);
    const pieces = geoms.map((g, i) =>
      tanPiece(`piece:gap-tiny-${i}`, 'regime:northern-song', 1111, 1111, g),
    );
    expect(gapErrors({ regimes, pieces, missing: [] })).toEqual([]);
  });

  it('@m1 gaps outside the chuanxia bbox are not checked', () => {
    // shift ring to 120°E (outside bbox)
    const geoms = ringAroundHole(0.02).map((g) => {
      const coords = (g as { coordinates: number[][][] }).coordinates.map((ring) =>
        ring.map(([x, y]) => [x + 15, y]),
      );
      return { type: 'Polygon', coordinates: coords };
    });
    const pieces = geoms.map((g, i) =>
      tanPiece(`piece:gap-out-${i}`, 'regime:northern-song', 1111, 1111, g),
    );
    expect(gapErrors({ regimes, pieces, missing: [] })).toEqual([]);
  });

  it('@m1 non-tan-atlas pieces are not checked for gaps', () => {
    const geoms = ringAroundHole(0.02);
    const pieces = geoms.map((g, i) =>
      piece(`piece:nottan-${i}`, 'regime:northern-song', 1111, 1111, g),
    );
    expect(gapErrors({ regimes, pieces, missing: [] })).toEqual([]);
  });

  it('@m1 repository chuanxia 1111 tan-atlas gaps are within tolerance', () => {
    const errors = validateTerritory(repo).filter((issue) =>
      issue.message.includes('川峡 1111 缝隙过大'),
    );
    expect(errors).toEqual([]);
  }, 600_000);
});

describe('@m1 territory gate: duplicate geomRef check', () => {
  const pieceWithGeomRef = (
    id: string,
    regimeId: string,
    vf: number,
    vt: number,
    pkg: string,
    fid: number,
  ): Located<PieceRecord> => ({
    value: {
      props: {
        id,
        type: 'territory-piece',
        regimeId,
        vf,
        vt,
        confidence: 'low',
        method: 'hand-drawn',
        source: 'hand-drawn',
        geomRef: { pkg, fid },
        sources: [{ id: 's', license: 'CC0-1.0', tracedFrom: 'naturalearth', locator: 'x#1' }],
        aiGenerated: true,
      },
    },
    file: 'pieces.geojson',
    path: '$.features[0].properties',
  });

  it('@m1 duplicate fid: two pieces same regime with same geomRef pkg and fid → error', () => {
    const issues = checkDuplicateGeomRefs([
      pieceWithGeomRef('piece:a-1', 'regime:a', 907, 960, 'core', 7),
      pieceWithGeomRef('piece:a-2', 'regime:a', 907, 960, 'core', 7),
    ]);
    expect(issues).toHaveLength(1);
    expect(issues[0]?.level).toBe('error');
    expect(issues[0]?.message).toMatch(
      /geomRef 重复：piece piece:a-2.*与 piece piece:a-1.*使用同一 core fid 7/,
    );
  });

  it('@m1 duplicate fid: two pieces with fid 7 and 8 → no duplicate error', () => {
    const issues = checkDuplicateGeomRefs([
      pieceWithGeomRef('piece:a-1', 'regime:a', 907, 960, 'core', 7),
      pieceWithGeomRef('piece:a-2', 'regime:a', 907, 960, 'core', 8),
    ]);
    expect(issues.filter((i) => i.message.includes('geomRef 重复'))).toHaveLength(0);
  });

  it('@m1 duplicate fid: same fid different pkg (core vs admin) → no duplicate error', () => {
    const issues = checkDuplicateGeomRefs([
      pieceWithGeomRef('piece:a-1', 'regime:a', 907, 960, 'core', 7),
      pieceWithGeomRef('piece:a-2', 'regime:a', 907, 960, 'admin', 7),
    ]);
    expect(issues.filter((i) => i.message.includes('geomRef 重复'))).toHaveLength(0);
  });

  it('@m1 duplicate fid: same pkg:fid across different regimes → error', () => {
    const issues = checkDuplicateGeomRefs([
      pieceWithGeomRef('piece:a-1', 'regime:a', 907, 960, 'core', 7),
      pieceWithGeomRef('piece:b-1', 'regime:b', 907, 960, 'core', 7),
    ]);
    expect(issues).toHaveLength(1);
    expect(issues[0]?.message).toMatch(
      /geomRef 重复：piece piece:b-1.*与 piece piece:a-1.*使用同一 core fid 7/,
    );
  });

  it('@m1 duplicate fid: piece without geomRef does not trigger error', () => {
    const issues = checkDuplicateGeomRefs([
      pieceWithGeomRef('piece:a-1', 'regime:a', 907, 960, 'core', 7),
      piece('piece:a-2', 'regime:a', 907, 960),
    ]);
    expect(issues.filter((i) => i.message.includes('geomRef 重复'))).toHaveLength(0);
  });
});

describe('@m1 territory gate: tan-atlas piece confidenceReview and sidecar', () => {
  const rootDir = mkdtempSync(join(tmpdir(), 'tan-atlas-test-'));
  const regimesDir = join(rootDir, 'data-src', 'regimes');
  const territoryDir = join(regimesDir, 'territory');
  const upstreamDir = join(territoryDir, 'upstream', 'tan-atlas');
  const reviewDir = join(rootDir, 'docs', 'review');
  const pieceFile = join(territoryDir, 'pieces-tan-test.geojson');
  const regimesFile = join(regimesDir, 'regimes.yaml');

  const square = (x0: number, y0: number, size: number) => ({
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

  const baseTanPiece = (id: string, confidence: string, confidenceReview?: string) => ({
    type: 'Feature',
    properties: {
      id,
      type: 'territory-piece',
      regimeId: 'regime:test',
      vf: 1111,
      vt: 1111,
      subYear: true,
      confidence,
      method: 'hand-drawn',
      source: 'hand-drawn',
      aiGenerated: true,
      geomRef: { pkg: 'core', fid: 999 },
      sources: [
        {
          id: 'tan-atlas-6',
          license: 'LicenseRef-citation-only',
          kind: 'secondary-compilation',
          tracedFrom: 'tan-atlas',
          locator:
            'tan-atlas-6:ccts-wmts=ad1111;z=11;gcpFile=data-src/regimes/territory/upstream/tan-atlas/ad1111-test-gcp.json;gcp=3;rms_m=1000.0;georef=wmts-tile-schema-epsg4326;region=测试',
        },
      ],
      ...(confidenceReview ? { confidenceReview } : {}),
    },
    geometry: square(100, 30, 1),
  });

  const validSidecar = {
    layer: 'ad1111',
    atlas: '谭其骧《中国历史地图集》第六册 via CCTS WMTS ad1111',
    zoom: 11,
    georef: 'WMTS Web Mercator tile schema → EPSG:4326',
    gcp_count: 3,
    rms_m: 1000.0,
    residuals: [
      { from: [100, 30], to: [100.1, 30.1], snap_m: 1000.0, snapped: true },
      { from: [101, 30], to: [101.1, 30.1], snap_m: 1000.0, snapped: true },
      { from: [100, 31], to: [100.1, 31.1], snap_m: 1000.0, snapped: true },
    ],
  };

  const writeFiles = (
    pieceConfidence: string,
    pieceConfidenceReview?: string,
    sidecarOverride?: Record<string, unknown>,
    gcpFileName = 'ad1111-test-gcp.json',
  ) => {
    mkdirSync(upstreamDir, { recursive: true });
    mkdirSync(reviewDir, { recursive: true });
    writeFileSync(
      regimesFile,
      '- id: regime:test\n  type: regime\n  name: 测试\n  start: 907\n  end: 960\n',
      'utf8',
    );
    writeFileSync(
      pieceFile,
      JSON.stringify({
        type: 'FeatureCollection',
        features: [baseTanPiece('piece:test', pieceConfidence, pieceConfidenceReview)],
      }),
      'utf8',
    );
    writeFileSync(
      join(upstreamDir, gcpFileName),
      JSON.stringify({ ...validSidecar, ...sidecarOverride }),
      'utf8',
    );
  };

  const loadPieces = () => loadTerritoryPieces(rootDir).items;

  afterAll(() => rmSync(rootDir, { recursive: true, force: true }));
  it('@m1 tan piece confidence low with valid sidecar → no errors', () => {
    writeFiles('low');
    const issues = checkTanAtlasPieces(loadPieces(), rootDir);
    expect(issues.filter((i) => i.level === 'error')).toEqual([]);
  });

  it('@m1 tan piece medium without confidenceReview → error', () => {
    writeFiles('medium');
    const issues = checkTanAtlasPieces(loadPieces(), rootDir);
    const errors = issues.filter((i) => i.level === 'error');
    expect(
      errors.some((e) =>
        e.message.includes('confidence=medium 须为 low；升级须在 confidenceReview 写明'),
      ),
    ).toBe(true);
  });

  it('@m1 tan piece medium with confidenceReview pointing to non-existent docs/review/x.md → error', () => {
    writeFiles('medium', 'docs/review/x.md');
    const issues = checkTanAtlasPieces(loadPieces(), rootDir);
    const errors = issues.filter((i) => i.level === 'error');
    expect(errors.some((e) => e.message.includes('confidenceReview 指向的文件不存在'))).toBe(true);
  });

  it('@m1 tan piece medium with docs/review/../README.md → error (.. segment)', () => {
    writeFiles('medium', 'docs/review/../README.md');
    const issues = checkTanAtlasPieces(loadPieces(), rootDir);
    const errors = issues.filter((i) => i.level === 'error');
    expect(errors.some((e) => e.message.includes('confidenceReview 不得包含 .. 段'))).toBe(true);
  });

  it('@m1 tan piece medium with absolute path → error', () => {
    writeFiles('medium', '/absolute/path/review.md');
    const issues = checkTanAtlasPieces(loadPieces(), rootDir);
    const errors = issues.filter((i) => i.level === 'error');
    expect(errors.some((e) => e.message.includes('confidenceReview 须为相对路径'))).toBe(true);
  });

  it('@m1 tan piece medium with path outside docs/review/ that exists → error', () => {
    writeFileSync(join(rootDir, 'some-other-file.md'), 'content', 'utf8');
    writeFiles('medium', 'some-other-file.md');
    const issues = checkTanAtlasPieces(loadPieces(), rootDir);
    const errors = issues.filter((i) => i.level === 'error');
    expect(errors.some((e) => e.message.includes('confidenceReview 须位于 docs/review/ 下'))).toBe(
      true,
    );
  });

  it('@m1 tan piece medium with existing docs/review/ok.md → no errors', () => {
    writeFileSync(join(reviewDir, 'ok.md'), 'review content', 'utf8');
    writeFiles('medium', 'docs/review/ok.md');
    const issues = checkTanAtlasPieces(loadPieces(), rootDir);
    expect(issues.filter((i) => i.level === 'error')).toEqual([]);
  });

  it('@m1 tan piece high with valid review → no errors', () => {
    writeFileSync(join(reviewDir, 'high-review.md'), 'review content', 'utf8');
    writeFiles('high', 'docs/review/high-review.md');
    const issues = checkTanAtlasPieces(loadPieces(), rootDir);
    expect(issues.filter((i) => i.level === 'error')).toEqual([]);
  });

  it('@m1 tan piece low with confidenceReview still validates path rules', () => {
    writeFiles('low', 'docs/review/../bad.md');
    const issues = checkTanAtlasPieces(loadPieces(), rootDir);
    const errors = issues.filter((i) => i.level === 'error');
    expect(errors.some((e) => e.message.includes('confidenceReview 不得包含 .. 段'))).toBe(true);
  });
});

describe('@m1 territory gate: tan-atlas sidecar validation', () => {
  const rootDir = mkdtempSync(join(tmpdir(), 'tan-sidecar-test-'));
  const regimesDir = join(rootDir, 'data-src', 'regimes');
  const territoryDir = join(regimesDir, 'territory');
  const upstreamDir = join(territoryDir, 'upstream', 'tan-atlas');
  const pieceFile = join(territoryDir, 'pieces-tan-test.geojson');
  const regimesFile = join(regimesDir, 'regimes.yaml');

  const square = (x0: number, y0: number, size: number) => ({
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

  const baseTanPiece = (id: string, locatorGcpFile: string) => ({
    type: 'Feature',
    properties: {
      id,
      type: 'territory-piece',
      regimeId: 'regime:test',
      vf: 1111,
      vt: 1111,
      subYear: true,
      confidence: 'low',
      method: 'hand-drawn',
      source: 'hand-drawn',
      aiGenerated: true,
      geomRef: { pkg: 'core', fid: 999 },
      sources: [
        {
          id: 'tan-atlas-6',
          license: 'LicenseRef-citation-only',
          kind: 'secondary-compilation',
          tracedFrom: 'tan-atlas',
          locator: `tan-atlas-6:ccts-wmts=ad1111;z=11;gcpFile=${locatorGcpFile};gcp=3;rms_m=1000.0;georef=wmts-tile-schema-epsg4326;region=测试`,
        },
      ],
    },
    geometry: square(100, 30, 1),
  });

  const validSidecar = {
    layer: 'ad1111',
    atlas: '谭其骧《中国历史地图集》第六册 via CCTS WMTS ad1111',
    zoom: 11,
    georef: 'WMTS Web Mercator tile schema → EPSG:4326',
    gcp_count: 3,
    rms_m: 1000.0,
    residuals: [
      { from: [100, 30], to: [100.1, 30.1], snap_m: 1000.0, snapped: true },
      { from: [101, 30], to: [101.1, 30.1], snap_m: 1000.0, snapped: true },
      { from: [100, 31], to: [100.1, 31.1], snap_m: 1000.0, snapped: true },
    ],
  };

  const writeFiles = (
    locatorGcpFile: string,
    sidecarOverride?: Record<string, unknown>,
    gcpFileName?: string,
    pieceOverride?: Record<string, unknown>,
  ) => {
    const piece = baseTanPiece('piece:test', locatorGcpFile);
    const feature = { ...piece, properties: { ...piece.properties, ...pieceOverride } };
    mkdirSync(upstreamDir, { recursive: true });
    writeFileSync(
      regimesFile,
      '- id: regime:test\n  type: regime\n  name: 测试\n  start: 907\n  end: 960\n',
      'utf8',
    );
    writeFileSync(
      pieceFile,
      JSON.stringify({
        type: 'FeatureCollection',
        features: [feature],
      }),
      'utf8',
    );
    const actualGcpFile = gcpFileName ?? locatorGcpFile.replace(/^.*\//, '');
    writeFileSync(
      join(upstreamDir, actualGcpFile),
      JSON.stringify({ ...validSidecar, ...sidecarOverride }),
      'utf8',
    );
  };

  const loadPieces = () => loadTerritoryPieces(rootDir).items;

  afterAll(() => rmSync(rootDir, { recursive: true, force: true }));
  it('@m1 sidecar deleted → error', () => {
    writeFiles('data-src/regimes/territory/upstream/tan-atlas/ad1111-test-gcp.json');
    // Delete the sidecar
    const sidecarPath = join(upstreamDir, 'ad1111-test-gcp.json');
    rmSync(sidecarPath, { force: true });
    const issues = checkTanAtlasPieces(loadPieces(), rootDir);
    expect(issues.map((e) => [e.level, e.message])).toEqual([
      [
        'error',
        '谭图 piece piece:test 的 gcp sidecar data-src/regimes/territory/upstream/tan-atlas/ad1111-test-gcp.json 不存在',
      ],
    ]);
  });

  it('@m1 sidecar with bad JSON → parse error', () => {
    writeFiles('data-src/regimes/territory/upstream/tan-atlas/ad1111-test-gcp.json');
    writeFileSync(join(upstreamDir, 'ad1111-test-gcp.json'), '{not json', 'utf8');
    const issues = checkTanAtlasPieces(loadPieces(), rootDir);
    const errors = issues.filter((i) => i.level === 'error');
    expect(errors.some((e) => e.message.includes('JSON 解析失败'))).toBe(true);
  });

  it('@m1 sidecar valid JSON but missing residuals → error', () => {
    writeFiles('data-src/regimes/territory/upstream/tan-atlas/ad1111-test-gcp.json', {
      residuals: undefined,
    });
    const issues = checkTanAtlasPieces(loadPieces(), rootDir);
    const errors = issues.filter((i) => i.level === 'error');
    expect(errors.some((e) => e.message.includes('residuals 必须为非空数组'))).toBe(true);
  });

  it('@m1 sidecar gcp_count mismatch → error', () => {
    writeFiles('data-src/regimes/territory/upstream/tan-atlas/ad1111-test-gcp.json', {
      gcp_count: 5,
    });
    const issues = checkTanAtlasPieces(loadPieces(), rootDir);
    const errors = issues.filter((i) => i.level === 'error');
    expect(
      errors.some((e) => e.message.includes('gcp_count') && e.message.includes('不一致')),
    ).toBe(true);
  });

  it('@m1 sidecar rms mismatch → error', () => {
    // 3 snapped residuals with snap_m=1000, so rms should be 1000.0
    // But we set rms_m to 2000.0
    writeFiles('data-src/regimes/territory/upstream/tan-atlas/ad1111-test-gcp.json', {
      rms_m: 2000.0,
    });
    const issues = checkTanAtlasPieces(loadPieces(), rootDir);
    const errors = issues.filter((i) => i.level === 'error');
    expect(errors.some((e) => e.message.includes('rms_m') && e.message.includes('不一致'))).toBe(
      true,
    );
  });

  describe('@m1 adminLevel ↔ sidecar admin_level', () => {
    const gcp = 'data-src/regimes/territory/upstream/tan-atlas/ad1111-test-gcp.json';
    const prefix = `谭图 piece piece:test 的 gcp sidecar ${gcp}`;
    const check = (sidecarLevel: unknown, pieceLevel: unknown) => {
      writeFiles(
        gcp,
        sidecarLevel === undefined ? undefined : { admin_level: sidecarLevel },
        undefined,
        pieceLevel === undefined ? undefined : { adminLevel: pieceLevel },
      );
      return checkTanAtlasPieces(loadPieces(), rootDir).map((i) => [i.level, i.message]);
    };

    it('@m1 piece + sidecar both capital-direct-county → no errors', () => {
      expect(check('capital-direct-county', 'capital-direct-county')).toEqual([]);
    });

    it('@m1 neither piece adminLevel nor sidecar admin_level → no errors', () => {
      expect(check(undefined, undefined)).toEqual([]);
    });

    it('@m1 sidecar admin_level present but piece adminLevel deleted → 不一致 error', () => {
      expect(check('capital-direct-county', undefined)).toEqual([
        [
          'error',
          `${prefix} admin_level ("capital-direct-county") 与 piece adminLevel (undefined) 不一致`,
        ],
      ]);
    });

    it('@m1 piece adminLevel present but sidecar admin_level missing → 不一致 error', () => {
      expect(check(undefined, 'capital-direct-county')).toEqual([
        [
          'error',
          `${prefix} admin_level (undefined) 与 piece adminLevel ("capital-direct-county") 不一致`,
        ],
      ]);
    });

    it('@m1 unknown level on both sides (even if equal) → enum errors for adminLevel and admin_level', () => {
      expect(check('prefecture-x', 'prefecture-x')).toEqual([
        ['error', `${prefix} admin_level ("prefecture-x") 不在允许取值 capital-direct-county 中`],
        [
          'error',
          '谭图 piece piece:test adminLevel ("prefecture-x") 不在允许取值 capital-direct-county 中',
        ],
      ]);
    });

    it('@m1 piece adminLevel misspelt, sidecar correct → enum + 不一致 errors', () => {
      const issues = check('capital-direct-county', 'capital-direct-county ');
      expect(issues.length).toBe(2);
      expect(issues.every(([level]) => level === 'error')).toBe(true);
      expect(issues.some(([, m]) => m.includes('adminLevel') && m.includes('不在允许取值'))).toBe(
        true,
      );
      expect(issues.some(([, m]) => m.includes('admin_level') && m.includes('不一致'))).toBe(true);
    });

    it('@m1 TERRITORY_ADMIN_LEVELS matches the schema enum', () => {
      expect([...TERRITORY_ADMIN_LEVELS]).toEqual(['capital-direct-county']);
    });
  });

  it('@m1 sidecar zoom / layer disagreeing with locator z / ccts-wmts → errors', () => {
    writeFiles('data-src/regimes/territory/upstream/tan-atlas/ad1111-test-gcp.json', {
      zoom: 12,
      layer: 'ad1112',
    });
    const messages = checkTanAtlasPieces(loadPieces(), rootDir).map((i) => i.message);
    expect(messages).toEqual([
      '谭图 piece piece:test 的 gcp sidecar data-src/regimes/territory/upstream/tan-atlas/ad1111-test-gcp.json zoom (12) 与 locator z (11) 不一致',
      '谭图 piece piece:test 的 gcp sidecar data-src/regimes/territory/upstream/tan-atlas/ad1111-test-gcp.json locator ccts-wmts (ad1111) 与 layer (ad1112) 不一致',
    ]);
  });

  it('@m1 sidecar valid JSON but wrong top-level shape / bad residual item → errors', () => {
    writeFiles('data-src/regimes/territory/upstream/tan-atlas/ad1111-test-gcp.json');
    writeFileSync(join(upstreamDir, 'ad1111-test-gcp.json'), '[1, 2, 3]', 'utf8');
    expect(checkTanAtlasPieces(loadPieces(), rootDir).map((i) => i.message)).toEqual([
      '谭图 piece piece:test 的 gcp sidecar data-src/regimes/territory/upstream/tan-atlas/ad1111-test-gcp.json 顶层必须是对象',
    ]);
    writeFiles('data-src/regimes/territory/upstream/tan-atlas/ad1111-test-gcp.json', {
      residuals: [
        { from: [100, 30], to: [100.1, 30.1], snap_m: 1000.0, snapped: true },
        { from: [101, 30], to: [101.1, 30.1], snap_m: 1000.0, snapped: true },
        { from: [100], to: [100.1, 31.1], snap_m: -1, snapped: 'yes' },
      ],
    });
    const messages = checkTanAtlasPieces(loadPieces(), rootDir).map((i) => i.message);
    expect(messages.some((m) => m.endsWith('residuals[2].from 必须为 [有限lng, 有限lat]'))).toBe(
      true,
    );
    expect(messages.some((m) => m.endsWith('residuals[2].snap_m 必须为 >=0 的有限数字'))).toBe(
      true,
    );
    expect(messages.some((m) => m.endsWith('residuals[2].snapped 必须为布尔值'))).toBe(true);
  });

  it('@m1 locator without gcpFile → error', () => {
    const pieceNoGcpFile = {
      type: 'Feature',
      properties: {
        id: 'piece:test',
        type: 'territory-piece',
        regimeId: 'regime:test',
        vf: 1111,
        vt: 1111,
        subYear: true,
        confidence: 'low',
        method: 'hand-drawn',
        source: 'hand-drawn',
        aiGenerated: true,
        geomRef: { pkg: 'core', fid: 999 },
        sources: [
          {
            id: 'tan-atlas-6',
            license: 'LicenseRef-citation-only',
            kind: 'secondary-compilation',
            tracedFrom: 'tan-atlas',
            locator:
              'tan-atlas-6:ccts-wmts=ad1111;z=11;gcp=3;rms_m=1000.0;georef=wmts-tile-schema-epsg4326;region=测试',
          },
        ],
      },
      geometry: square(100, 30, 1),
    };
    mkdirSync(upstreamDir, { recursive: true });
    writeFileSync(
      regimesFile,
      '- id: regime:test\n  type: regime\n  name: 测试\n  start: 907\n  end: 960\n',
      'utf8',
    );
    writeFileSync(
      pieceFile,
      JSON.stringify({ type: 'FeatureCollection', features: [pieceNoGcpFile] }),
      'utf8',
    );
    const issues = checkTanAtlasPieces(loadPieces(), rootDir);
    const errors = issues.filter((i) => i.level === 'error');
    expect(errors.some((e) => e.message.includes('locator 缺少 gcpFile'))).toBe(true);
  });

  it('@m1 gcpFile with .. → error', () => {
    const gcpFile = 'data-src/regimes/territory/upstream/tan-atlas/../ad1111-test-gcp.json';
    writeFiles(gcpFile, {}, 'ad1111-test-gcp.json');
    const issues = checkTanAtlasPieces(loadPieces(), rootDir);
    const errors = issues.filter((i) => i.level === 'error');
    expect(errors.some((e) => e.message.includes('gcpFile 不得包含 .. 段'))).toBe(true);
  });

  it('@m1 gcpFile not matching expected pattern → error', () => {
    const gcpFile = 'data-src/regimes/territory/upstream/tan-atlas/bad-name.json';
    writeFiles(gcpFile, {}, 'bad-name.json');
    const issues = checkTanAtlasPieces(loadPieces(), rootDir);
    const errors = issues.filter((i) => i.level === 'error');
    expect(errors.some((e) => e.message.includes('gcpFile 路径不符合预期格式'))).toBe(true);
  });
});

describe('@m1 territory gate: non-tan pieces not checked by checkTanAtlasPieces', () => {
  const rootDir = mkdtempSync(join(tmpdir(), 'non-tan-test-'));
  const regimesDir = join(rootDir, 'data-src', 'regimes');
  const territoryDir = join(regimesDir, 'territory');
  const pieceFile = join(territoryDir, 'pieces-pd-test.geojson');
  const regimesFile = join(regimesDir, 'regimes.yaml');

  const square = (x0: number, y0: number, size: number) => ({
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

  const pdPiece = {
    type: 'Feature',
    properties: {
      id: 'piece:pd-test',
      type: 'territory-piece',
      regimeId: 'regime:test',
      vf: 1111,
      vt: 1111,
      subYear: true,
      confidence: 'high',
      method: 'hand-drawn',
      source: 'hand-drawn',
      aiGenerated: true,
      geomRef: { pkg: 'core', fid: 999 },
      sources: [
        {
          id: 'pd-historic-map-1',
          license: 'CC0-1.0',
          kind: 'secondary-compilation',
          tracedFrom: 'pd-historic-map',
          locator: 'pd-historic-map-1:some-locator',
        },
      ],
    },
    geometry: square(100, 30, 1),
  };

  const loadPieces = () => loadTerritoryPieces(rootDir).items;

  afterAll(() => rmSync(rootDir, { recursive: true, force: true }));
  mkdirSync(territoryDir, { recursive: true });
  writeFileSync(
    regimesFile,
    '- id: regime:test\n  type: regime\n  name: 测试\n  start: 907\n  end: 960\n',
    'utf8',
  );
  writeFileSync(
    pieceFile,
    JSON.stringify({ type: 'FeatureCollection', features: [pdPiece] }),
    'utf8',
  );
  it('@m1 non-tan piece (tracedFrom pd-historic-map) is not checked by checkTanAtlasPieces', () => {
    const issues = checkTanAtlasPieces(loadPieces(), rootDir);
    expect(issues.filter((i) => i.level === 'error')).toEqual([]);
  });
});

describe('@m1 territory gate: integration with real repo data', () => {
  it('@m1 validateTerritory(repo root) has zero error-level issues containing 谭图 piece or geomRef 重复', () => {
    const issues = validateTerritory(repo);
    const tanErrors = issues.filter(
      (i) =>
        i.level === 'error' &&
        (i.message.includes('谭图 piece') || i.message.includes('geomRef 重复')),
    );
    expect(tanErrors).toEqual([]);
  }, 600_000);

  it('@m1 checkTanAtlasPieces on real pieces returns []', () => {
    const pieces = loadTerritoryPieces(repo).items;
    const tanPieces = pieces.filter((p) => {
      const sources = p.value.props.sources;
      return Array.isArray(sources) && sources[0]?.tracedFrom === 'tan-atlas';
    });
    // 62 川峡 1111（京兆府 fid 22 已由 m0525 京兆府取代退役，TR-38）+ 2 南唐 m050a（TR-32）
    // + 5 辽道 1111（TR-34）+ 1 西夏 1111（TR-35）
    // + 北宋 1111 第一批 ikcest：m0525 永兴军路 21 + m0526 秦凤路 24 + m051b 府州·丰州 1（TR-37）
    const songIkcest = tanPieces.filter((p) =>
      /^piece:northern-song-tan-m05[0-9a-z]{2}-/.test(String(p.value.props.id)),
    );
    expect(songIkcest.length).toBe(46);
    // + 北宋 1111 河东路 CCTS ad1111 z12 21 块（fid 138–158，TR-39）
    const songHedong = tanPieces.filter((p) =>
      /^piece:northern-song-tan-hd-[a-z-]+-1111$/.test(String(p.value.props.id)),
    );
    expect(songHedong.length).toBe(21);
    // + 北宋 1111 河北西路 17 + 河北东路 17 CCTS ad1111 z12（fid 159–192，TR-40）
    const songHebei = tanPieces.filter((p) =>
      /^piece:northern-song-tan-hb-[a-z-]+-1111$/.test(String(p.value.props.id)),
    );
    expect(songHebei.length).toBe(34);
    // + 北宋 1111 京东西路 + 开封府 z12 部分 10（fid 193–202）、京西北路 + 开封府西部 10（fid 203–212）、
    //   京东东路 9（fid 213–221）、京西南路 9（fid 222–230），CCTS ad1111 z12（TR-41）；
    //   河南府 z11 fid 21 已退役（TR-41），故基数 70 → 69
    const songJing = tanPieces.filter((p) =>
      /^piece:northern-song-tan-(jd|jx|jdd|jxn)-[a-z-]+-1111$/.test(String(p.value.props.id)),
    );
    expect(songJing.length).toBe(JING_COUNT);
    // + 北宋 1111 淮南东路 12 + 淮南西路 9（fid 231–251，含涟水军），CCTS ad1111 z12（TR-42）
    const songHuainan = tanPieces.filter((p) =>
      /^piece:northern-song-tan-hn-[a-z-]+-1111$/.test(String(p.value.props.id)),
    );
    expect(songHuainan.length).toBe(21);
    // + 北宋 1111 两浙路 CCTS ad1111 z12（fid 252 起，TR-43）
    const songLiangzhe = tanPieces.filter((p) =>
      /^piece:northern-song-tan-lz-[a-z-]+-1111$/.test(String(p.value.props.id)),
    );
    expect(songLiangzhe.length).toBe(14);
    // + 北宋 1111 江南东路 10 + 江南西路 10 CCTS ad1111 z12（fid 266–285，TR-44）
    const songJiangnan = tanPieces.filter((p) =>
      /^piece:northern-song-tan-jn-[a-z-]+-1111$/.test(String(p.value.props.id)),
    );
    expect(songJiangnan.length).toBe(20);
    // + 北宋 1111 荆湖北路 14 + 荆湖南路 9（含全州）CCTS ad1111 z12（fid 286–308，TR-45）
    const songJinghu = tanPieces.filter((p) =>
      /^piece:northern-song-tan-jh-[a-z-]+-1111$/.test(String(p.value.props.id)),
    );
    expect(songJinghu.length).toBe(23);
    // + 北宋 1111 福建路 8 州军 CCTS ad1111 z12（fid 309–316，TR-46）
    const songFujian = tanPieces.filter((p) =>
      /^piece:northern-song-tan-fj-[a-z-]+-1111$/.test(String(p.value.props.id)),
    );
    expect(songFujian.length).toBe(8);
    // + 北宋 1111 广南东/西路 40 州军 CCTS ad1111 z12（fid 317–356，TR-47）+ 平州 fid 357（TR-48）
    const songGuangnan = tanPieces.filter((p) =>
      /^piece:northern-song-tan-gn-[a-z-]+-1111$/.test(String(p.value.props.id)),
    );
    expect(songGuangnan.length).toBe(41);
    // 基数 69 → 71：TR-50 辽 m0518 上京 / 东京 z9 新增 fid 89 / 90（辽 5 → 7 块），此前漏改
    expect(tanPieces.length).toBe(
      71 +
        songIkcest.length +
        songHedong.length +
        songHebei.length +
        songJing.length +
        songHuainan.length +
        songLiangzhe.length +
        songJiangnan.length +
        songJinghu.length +
        songFujian.length +
        songGuangnan.length,
    );
    expect(
      pieces.some((p) => (p.value.props.geomRef as { fid?: number } | undefined)?.fid === 22),
    ).toBe(false);
    expect(checkTanAtlasPieces(pieces, repo)).toEqual([]);
    expect(checkPieceClaims(pieces, repo)).toEqual([]);
    const nantang = pieces.filter((p) =>
      String(p.value.props.id).startsWith('piece:southern-tang-tan-m050a-'),
    );
    expect(nantang.map((p) => p.value.props.geomRef)).toEqual([
      { pkg: 'core', fid: 8 },
      { pkg: 'core', fid: 9 },
    ]);
    expect(
      pieces.some((p) => String(p.value.props.id).startsWith('piece:chgis-southern-tang-')),
    ).toBe(false);
    expect(checkDuplicateGeomRefs(pieces)).toEqual([]);
  });

  // box 慢：复制整份 regimes + validateTerritory 可超 gates 默认 300s；同 missing-year / TR-39 fixed-point 的 per-test timeout，只加长本条。
  it('@m1 duplicate fid in copied real data → geomRef 重复 error', () => {
    const rootDir = mkdtempSync(join(tmpdir(), 'integration-neg-dup-'));
    try {
      cpSync(join(repo, 'data-src', 'regimes'), join(rootDir, 'data-src', 'regimes'), {
        recursive: true,
      });
      const geojsonPath = join(
        rootDir,
        'data-src/regimes/territory/pieces-tan-northern-song.geojson',
      );
      const geojson = JSON.parse(readFileSync(geojsonPath, 'utf8')) as {
        features: { properties: { id: string; geomRef: { pkg: string; fid: number } } }[];
      };
      // fid 22（川峡京兆府，TR-38）、fid 21（z11 河南府，TR-41）已退役，改用开封府 fid 23 撞成都府 fid 24。
      const kaifeng = geojson.features.find(
        (f) => f.properties.id === 'piece:northern-song-tan-kaifeng-1111',
      );
      expect(kaifeng?.properties.geomRef.fid).toBe(23);
      if (kaifeng) kaifeng.properties.geomRef.fid = 24;
      writeFileSync(geojsonPath, JSON.stringify(geojson), 'utf8');
      const errors = validateTerritory(rootDir).filter(
        (i) => i.level === 'error' && i.message.startsWith('geomRef 重复'),
      );
      expect(errors).toHaveLength(1);
      // 报错按文件顺序：开封府 fid 23 经 TR-41 重写后排在成都府之后
      expect(errors[0]?.message).toMatch(
        /^geomRef 重复：piece piece:northern-song-tan-sc-chengdu-1111（.*）与 piece piece:northern-song-tan-kaifeng-1111（.*）使用同一 core fid 24$/,
      );
    } finally {
      rmSync(rootDir, { recursive: true, force: true });
    }
  }, 600_000);

  it('@m1 release build on the real repo data returns zero error-level issues', () => {
    const issues = validateTerritory(repo, { env: { BUILD_KIND: 'release' } });
    expect(issues.filter((issue) => issue.level === 'error')).toEqual([]);
  }, 600_000);
});

describe('@m1 territory gate: integration negative with copied real data', () => {
  it('@m1 delete one real sidecar → validateTerritory reports sidecar error', () => {
    const rootDir = mkdtempSync(join(tmpdir(), 'integration-neg-1-'));
    const realRegimes = join(repo, 'data-src', 'regimes');
    const copiedRegimes = join(rootDir, 'data-src', 'regimes');
    try {
      cpSync(realRegimes, copiedRegimes, { recursive: true });
      const sidecarPath = join(
        rootDir,
        'data-src',
        'regimes',
        'territory',
        'upstream',
        'tan-atlas',
        'ad1111-kaifeng-gcp.json',
      );
      rmSync(sidecarPath, { force: true });
      const issues = validateTerritory(rootDir);
      const errors = issues.filter((i) => i.level === 'error' && i.message.includes('谭图 piece'));
      expect(errors.map((e) => e.message)).toEqual([
        '谭图 piece piece:northern-song-tan-kaifeng-1111 的 gcp sidecar data-src/regimes/territory/upstream/tan-atlas/ad1111-kaifeng-gcp.json 不存在',
      ]);
    } finally {
      rmSync(rootDir, { recursive: true, force: true });
    }
  }, 600_000);

  it('@m1 overwrite sidecar with bad JSON → parse error reported', () => {
    const rootDir = mkdtempSync(join(tmpdir(), 'integration-neg-2-'));
    const realRegimes = join(repo, 'data-src', 'regimes');
    const copiedRegimes = join(rootDir, 'data-src', 'regimes');
    try {
      cpSync(realRegimes, copiedRegimes, { recursive: true });
      const sidecarPath = join(
        rootDir,
        'data-src',
        'regimes',
        'territory',
        'upstream',
        'tan-atlas',
        'ad1111-kaifeng-gcp.json',
      );
      writeFileSync(sidecarPath, '{not json', 'utf8');
      const issues = validateTerritory(rootDir);
      const errors = issues.filter((i) => i.level === 'error' && i.message.includes('谭图 piece'));
      expect(errors.some((e) => e.message.includes('JSON 解析失败'))).toBe(true);
    } finally {
      rmSync(rootDir, { recursive: true, force: true });
    }
  }, 600_000);

  // box 慢：复制整份 regimes + validateTerritory 可超 gates 默认 300s；同 missing-year / TR-39 fixed-point 的 per-test timeout，只加长本条。
  it('@m1 set one tan feature confidence to medium in copied geojson → error', () => {
    const rootDir = mkdtempSync(join(tmpdir(), 'integration-neg-3-'));
    const realRegimes = join(repo, 'data-src', 'regimes');
    const copiedRegimes = join(rootDir, 'data-src', 'regimes');
    try {
      cpSync(realRegimes, copiedRegimes, { recursive: true });
      // Modify the geojson to set confidence to medium
      const geojsonPath = join(
        rootDir,
        'data-src',
        'regimes',
        'territory',
        'pieces-tan-northern-song.geojson',
      );
      const geojson = JSON.parse(readFileSync(geojsonPath, 'utf8')) as {
        features: Array<{ properties: { id: string; confidence: string } }>;
      };
      const feature = geojson.features.find(
        (f) => f.properties.id === 'piece:northern-song-tan-kaifeng-1111',
      );
      expect(feature).toBeDefined();
      if (feature) feature.properties.confidence = 'medium';
      writeFileSync(geojsonPath, JSON.stringify(geojson), 'utf8');
      const issues = validateTerritory(rootDir);
      const errors = issues.filter((i) => i.level === 'error' && i.message.includes('谭图 piece'));
      expect(
        errors.some((e) =>
          e.message.includes('confidence=medium 须为 low；升级须在 confidenceReview 写明'),
        ),
      ).toBe(true);
    } finally {
      rmSync(rootDir, { recursive: true, force: true });
    }
  }, 600_000);

  // T5（piece 与 missing 同年）只看同一政权的 piece 显示年份与 missing 标记。复制的 regimes 只保留
  // 被移动的北宋谭图 piece（其余 pieces-*.geojson 清空 features），其余门禁在缩减数据上报的
  // 无关错误不影响断言；对照组同样缩减但不移动，证明这条错误由移动引起而非缩减造成。
  // CI run 41572950928 中整份数据跑两遍 validateTerritory 约 616s 超时，故缩减。
  const T5_PIECE_ID = 'piece:northern-song-tan-sc3-quzhou-1111';
  const T5_MESSAGE = /^政权 regime:northern-song 在 1127–1127 年既有 piece 或借图又标了 missing$/;
  const withReducedT5Copy = (move: boolean, fn: (rootDir: string) => void) => {
    const rootDir = mkdtempSync(join(tmpdir(), 'integration-neg-t5-piece-and-missing-'));
    try {
      cpSync(join(repo, 'data-src', 'regimes'), join(rootDir, 'data-src', 'regimes'), {
        recursive: true,
      });
      const territoryDir = join(rootDir, 'data-src', 'regimes', 'territory');
      for (const name of readdirSync(territoryDir)) {
        if (!/^pieces-.*\.geojson$/.test(name)) continue;
        const path = join(territoryDir, name);
        const geojson = JSON.parse(readFileSync(path, 'utf8')) as {
          features: { properties: { id: string; vf: number; vt: number } }[];
        };
        geojson.features = geojson.features.filter((f) => f.properties.id === T5_PIECE_ID);
        const feature = geojson.features[0];
        if (name === 'pieces-tan-northern-song.geojson') expect(feature).toBeDefined();
        if (feature && move) {
          feature.properties.vf = 1127;
          feature.properties.vt = 1127;
        }
        writeFileSync(path, JSON.stringify(geojson), 'utf8');
      }
      const missing = parse(readFileSync(join(territoryDir, 'missing.yaml'), 'utf8')) as {
        regimeId: string;
        from: number;
        to: number;
      }[];
      expect(
        missing.some(
          (entry) =>
            entry.regimeId === 'regime:northern-song' && entry.from <= 1127 && 1127 <= entry.to,
        ),
      ).toBe(true);
      fn(rootDir);
    } finally {
      rmSync(rootDir, { recursive: true, force: true });
    }
  };

  it('@m1 moving a real piece onto a missing year errors on release and warns on preview', () => {
    withReducedT5Copy(true, (rootDir) => {
      const release = validateTerritory(rootDir, { env: { BUILD_KIND: 'release' } });
      expect(release.some((i) => i.level === 'error' && T5_MESSAGE.test(i.message))).toBe(true);

      const preview = validateTerritory(rootDir, { env: { BUILD_KIND: 'preview' } });
      const matching = preview.filter((i) => T5_MESSAGE.test(i.message));
      expect(matching.length).toBeGreaterThan(0);
      expect(matching.every((i) => i.level === 'warn')).toBe(true);
      expect(preview.filter((i) => i.level === 'error' && T5_MESSAGE.test(i.message))).toEqual([]);
    });
  }, 600_000);

  it('@m1 control: same reduced copy without moving the piece has no piece/missing overlap', () => {
    withReducedT5Copy(false, (rootDir) => {
      const release = validateTerritory(rootDir, { env: { BUILD_KIND: 'release' } });
      expect(release.filter((i) => /既有 piece 或借图又标了 missing/.test(i.message))).toEqual([]);
    });
  }, 600_000);
});

describe('@m1 territory gate: checkClippedByTanYear', () => {
  const located = (
    props: Record<string, unknown>,
    file = 'pieces.geojson',
    path = '$.features[0].properties',
  ): Located<PieceRecord> => ({ value: { props }, file, path });

  const tanPiece = located({
    id: 'piece:tan-1111',
    type: 'territory-piece',
    regimeId: 'regime:northern-song',
    vf: 1111,
    vt: 1111,
    sources: [{ tracedFrom: 'tan-atlas', locator: 'x' }],
  });

  const chgis = (year: number, clippedByTanYear?: number): Located<PieceRecord> =>
    located({
      id: `piece:chgis-${year}`,
      type: 'territory-piece',
      regimeId: 'regime:northern-song',
      vf: year,
      vt: year,
      ...(clippedByTanYear !== undefined ? { clippedByTanYear } : {}),
      sources: [{ tracedFrom: 'chgis', locator: 'chgis' }],
    });

  it('errors when clipped CHGIS piece lacks clippedByTanYear', () => {
    const issues = checkClippedByTanYear([tanPiece, chgis(1111), chgis(1100)]);
    expect(issues.map((i) => i.message).sort()).toEqual([
      'CHGIS piece piece:chgis-1100 已被谭图年 1111 裁切，须有 clippedByTanYear: 1111',
      'CHGIS piece piece:chgis-1111 已被谭图年 1111 裁切，须有 clippedByTanYear: 1111',
    ]);
    expect(issues.every((i) => i.level === 'error')).toBe(true);
  });

  it('errors when clippedByTanYear is the wrong year', () => {
    const issues = checkClippedByTanYear([tanPiece, chgis(1111, 960)]);
    expect(issues).toHaveLength(1);
    expect(issues[0]!.message).toContain('clippedByTanYear=960');
    expect(issues[0]!.message).toContain('1111');
  });

  it('passes when clippedByTanYear matches the Tan ink year', () => {
    const issues = checkClippedByTanYear([
      tanPiece,
      chgis(1000, 1111),
      chgis(1040, 1111),
      chgis(1080, 1111),
      chgis(1100, 1111),
      chgis(1111, 1111),
      chgis(1126, 1111),
    ]);
    expect(issues).toEqual([]);
  });

  it('ignores tan-atlas pieces and non-matching CHGIS (no false positive)', () => {
    const other = located({
      id: 'piece:chgis-liao',
      type: 'territory-piece',
      regimeId: 'regime:liao',
      vf: 1111,
      vt: 1111,
      sources: [{ tracedFrom: 'chgis', locator: 'chgis' }],
    });
    const wudai = located({
      id: 'piece:wudai',
      type: 'territory-piece',
      regimeId: 'regime:southern-tang',
      vf: 960,
      vt: 960,
      sources: [{ tracedFrom: 'chgis', locator: 'chgis' }],
    });
    expect(checkClippedByTanYear([tanPiece, other, wudai])).toEqual([]);
  });

  it('repo northern-song CHGIS pieces pass validateTerritory clippedByTanYear gate', () => {
    const errors = validateTerritory(repo).filter(
      (i) => i.level === 'error' && i.message.includes('clippedByTanYear'),
    );
    expect(errors).toEqual([]);
  }, 600_000);

  it('CLI: missing clippedByTanYear → exit 1; correct field → no clippedByTanYear error', () => {
    const rootDir = mkdtempSync(join(tmpdir(), 'clipped-by-tan-'));
    try {
      const regimesDir = join(rootDir, 'data-src', 'regimes');
      const territoryDir = join(regimesDir, 'territory');
      mkdirSync(territoryDir, { recursive: true });
      writeFileSync(
        join(regimesDir, 'regimes.yaml'),
        '- id: regime:northern-song\n  type: regime\n  name: 北宋\n  start: 960\n  end: 1127\n',
        'utf8',
      );
      const square = {
        type: 'Polygon',
        coordinates: [
          [
            [100, 30],
            [101, 30],
            [101, 31],
            [100, 31],
            [100, 30],
          ],
        ],
      };
      const tanFeat = {
        type: 'Feature',
        properties: {
          id: 'piece:tan-1111',
          type: 'territory-piece',
          regimeId: 'regime:northern-song',
          vf: 1111,
          vt: 1111,
          subYear: true,
          confidence: 'low',
          method: 'hand-drawn',
          source: 'hand-drawn',
          geomRef: { pkg: 'core', fid: 1 },
          sources: [
            {
              id: 'tan',
              license: 'CC0-1.0',
              kind: 'secondary-compilation',
              tracedFrom: 'tan-atlas',
              locator:
                'gcpFile=data-src/regimes/territory/upstream/tan-atlas/ad6-placeholder-gcp.json;ccts-wmts=x;rms_m=1',
            },
          ],
        },
        geometry: square,
      };
      const chgisProps = {
        id: 'piece:chgis-1111',
        type: 'territory-piece',
        regimeId: 'regime:northern-song',
        vf: 1111,
        vt: 1111,
        subYear: true,
        confidence: 'low',
        method: 'hand-drawn',
        source: 'hand-drawn',
        geomRef: { pkg: 'core', fid: 2 },
        sources: [
          {
            id: 'chgis',
            license: 'CC0-1.0',
            kind: 'secondary-compilation',
            tracedFrom: 'chgis',
            locator: 'chgis',
          },
        ],
      };
      writeFileSync(
        join(territoryDir, 'pieces-tan.geojson'),
        JSON.stringify({ type: 'FeatureCollection', features: [tanFeat] }),
        'utf8',
      );
      writeFileSync(
        join(territoryDir, 'pieces-chgis.geojson'),
        JSON.stringify({
          type: 'FeatureCollection',
          features: [{ type: 'Feature', properties: { ...chgisProps }, geometry: square }],
        }),
        'utf8',
      );
      // Direct gate: missing → errors (CLI path covered via reportIssues when errors present)
      const missingIssues = checkClippedByTanYear(loadTerritoryPieces(rootDir).items);
      expect(missingIssues.some((i) => i.message.includes('须有 clippedByTanYear'))).toBe(true);

      writeFileSync(
        join(territoryDir, 'pieces-chgis.geojson'),
        JSON.stringify({
          type: 'FeatureCollection',
          features: [
            {
              type: 'Feature',
              properties: { ...chgisProps, clippedByTanYear: 960 },
              geometry: square,
            },
          ],
        }),
        'utf8',
      );
      const wrongIssues = checkClippedByTanYear(loadTerritoryPieces(rootDir).items);
      expect(wrongIssues.some((i) => i.message.includes('不符'))).toBe(true);

      writeFileSync(
        join(territoryDir, 'pieces-chgis.geojson'),
        JSON.stringify({
          type: 'FeatureCollection',
          features: [
            {
              type: 'Feature',
              properties: { ...chgisProps, clippedByTanYear: 1111 },
              geometry: square,
            },
          ],
        }),
        'utf8',
      );
      expect(checkClippedByTanYear(loadTerritoryPieces(rootDir).items)).toEqual([]);
    } finally {
      rmSync(rootDir, { recursive: true, force: true });
    }
  });
});

describe('@m1 territory gate: ikcest-tan-raster sidecar (TR-32)', () => {
  const rootDir = mkdtempSync(join(tmpdir(), 'ikcest-sidecar-test-'));
  const regimesDir = join(rootDir, 'data-src', 'regimes');
  const territoryDir = join(regimesDir, 'territory');
  const upstreamDir = join(territoryDir, 'upstream', 'tan-atlas');
  const pieceFile = join(territoryDir, 'pieces-tan-ikcest-test.geojson');
  const gcpRel = 'data-src/regimes/territory/upstream/tan-atlas/ikcest-m050a-test-gcp.json';
  const defaultLocator = `tan-atlas-5:ikcest-tan-raster=m050a;z=9;gcpFile=${gcpRel};gcp=4;rms_m=2000.0;georef=epsg3857-tile-grid-affine;region=测试`;

  const residual = (x: number, y: number) => ({
    from: [x, y],
    to: [x + 0.01, y + 0.01],
    snap_m: 2000.0,
    snapped: true,
  });
  const validSidecar = {
    basemap: 'ikcest-tan-raster',
    map_id: 'm050a',
    layer: 'mp050a',
    atlas: '谭其骧《中国历史地图集》第五册 via ikcest-drr m050a',
    service: 'ikcest-drr ArcGIS tile service mp050a',
    page_url: 'https://ikcest-drr.data.ac.cn/map/m050a',
    zoom: 9,
    georef: 'EPSG:3857 tile grid + affine (GCP)',
    retrieved: '2026-10-26',
    license: 'uncertain',
    sheet_year: { label: '保大十二年（954）', year: 954, verified: true },
    offset_km: { mean: 3.3, rms: 3.5, max: 5.0 },
    correction: { method: 'affine' },
    gcp_count: 4,
    rms_m: 2000.0,
    residuals: [residual(100, 30), residual(101, 30), residual(100, 31), residual(101, 31)],
  };

  const write = (
    sidecarOverride: Record<string, unknown> = {},
    locator = defaultLocator,
    gcpFileName = 'ikcest-m050a-test-gcp.json',
  ) => {
    mkdirSync(upstreamDir, { recursive: true });
    writeFileSync(
      join(regimesDir, 'regimes.yaml'),
      '- id: regime:test\n  type: regime\n  name: 测试\n  start: 907\n  end: 960\n',
      'utf8',
    );
    writeFileSync(
      pieceFile,
      JSON.stringify({
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            properties: {
              id: 'piece:test-ikcest',
              type: 'territory-piece',
              regimeId: 'regime:test',
              vf: 955,
              vt: 955,
              subYear: true,
              confidence: 'low',
              method: 'hand-drawn',
              source: 'hand-drawn',
              aiGenerated: true,
              geomRef: { pkg: 'core', fid: 999 },
              sources: [
                {
                  id: 'tan-atlas-5',
                  license: 'LicenseRef-citation-only',
                  kind: 'secondary-compilation',
                  tracedFrom: 'tan-atlas',
                  locator,
                },
              ],
            },
            geometry: {
              type: 'Polygon',
              coordinates: [
                [
                  [100, 30],
                  [101, 30],
                  [101, 31],
                  [100, 31],
                  [100, 30],
                ],
              ],
            },
          },
        ],
      }),
      'utf8',
    );
    const sidecar: Record<string, unknown> = { ...validSidecar, ...sidecarOverride };
    for (const [k, v] of Object.entries(sidecarOverride)) if (v === undefined) delete sidecar[k];
    writeFileSync(join(upstreamDir, gcpFileName), JSON.stringify(sidecar), 'utf8');
  };
  const errors = () =>
    checkTanAtlasPieces(loadTerritoryPieces(rootDir).items, rootDir)
      .filter((i) => i.level === 'error')
      .map((i) => i.message);
  const expectError = (fragment: string) => {
    const errs = errors();
    expect(
      errs.some((m) => m.includes(fragment)),
      errs.join('\n'),
    ).toBe(true);
  };

  afterAll(() => rmSync(rootDir, { recursive: true, force: true }));

  it('@m1 valid ikcest sidecar → no errors', () => {
    write();
    expect(errors()).toEqual([]);
  });

  it('@m1 locator with both ccts-wmts and ikcest-tan-raster → error', () => {
    write(
      {},
      defaultLocator.replace(
        'ikcest-tan-raster=m050a;',
        'ikcest-tan-raster=m050a;ccts-wmts=ad1111;',
      ),
    );
    expectError('不得同时含 ccts-wmts 与 ikcest-tan-raster');
  });

  it('@m1 ikcest gcpFile not matching ikcest-mXXXX-*-gcp.json → error', () => {
    const bad = 'data-src/regimes/territory/upstream/tan-atlas/ad0955-test-gcp.json';
    write({}, defaultLocator.replace(gcpRel, bad), 'ad0955-test-gcp.json');
    expect(errors().length).toBeGreaterThan(0);
  });

  it('@m1 wrong basemap → error', () => {
    write({ basemap: 'ccts-wmts' });
    expectError('basemap');
  });

  it('@m1 map_id not matching locator → error', () => {
    write({}, defaultLocator.replace('ikcest-tan-raster=m050a', 'ikcest-tan-raster=m0510'));
    expectError('与 map_id (m050a) 不一致');
  });

  it('@m1 map_id not matching file name → error', () => {
    write(
      { map_id: 'm0510', layer: 'mp0510', page_url: 'https://ikcest-drr.data.ac.cn/map/m0510' },
      defaultLocator.replace('=m050a', '=m0510'),
    );
    expectError('文件名图号 (m050a) 与 map_id (m0510) 不一致');
  });

  it('@m1 malformed map_id → error', () => {
    write({ map_id: 'M50' });
    expectError('map_id');
  });

  it('@m1 layer not mp+图号 → error', () => {
    write({ layer: 'ad0955' });
    expectError('须为 mp050a');
  });

  it('@m1 wrong page_url → error', () => {
    write({ page_url: 'https://example.com/m050a' });
    expectError('page_url');
  });

  it(`@m1 fewer than ${IKCEST_MIN_GCP} gcps → error`, () => {
    write(
      { gcp_count: 3, residuals: validSidecar.residuals.slice(0, 3) },
      defaultLocator.replace('gcp=4', 'gcp=3'),
    );
    expectError(`少于 ${IKCEST_MIN_GCP}`);
  });

  it.each(['service', 'license'])('@m1 missing %s → error', (key) => {
    write({ [key]: undefined });
    expectError(`${key} 必须为非空字符串`);
  });

  it('@m1 bad retrieved date → error', () => {
    write({ retrieved: '26 Oct 2026' });
    expectError('retrieved 须为 YYYY-MM-DD');
  });

  it.each([
    ['missing', undefined],
    ['negative', { mean: -1, rms: 1, max: 1 }],
    ['non-numeric', { mean: 1, rms: '3', max: 1 }],
  ])('@m1 offset_km %s → error', (_label, value) => {
    write({ offset_km: value });
    expectError('offset_km');
  });

  it('@m1 unknown correction.method → error', () => {
    write({ correction: { method: 'tps' } });
    expectError('correction.method');
  });

  it.each([
    ['missing', undefined],
    ['non-int year', { label: 'x', year: 954.5, verified: true }],
    ['verified not bool', { label: 'x', year: 954, verified: 'yes' }],
    ['empty label', { label: '', year: 954, verified: false }],
  ])('@m1 sheet_year %s → error', (_label, value) => {
    write({ sheet_year: value });
    expectError('sheet_year');
  });

  it('@m1 inset present but missing used → error (TR-35)', () => {
    write({ inset: { name: '兴庆府附近' } });
    expectError('inset');
  });

  it('@m1 inset used:true → error until separately registered (TR-35)', () => {
    write({ inset: { name: '兴庆府附近', used: true } });
    expectError('used:true');
    expectError('单独配准');
  });

  it('@m1 inset used:false → no inset error (TR-35)', () => {
    write({ inset: { name: '兴庆府附近', used: false } });
    expect(errors().filter((m) => m.includes('inset'))).toEqual([]);
  });
});
describe('@m1 territory gate: piece claims (TR-32)', () => {
  const rootDir = mkdtempSync(join(tmpdir(), 'piece-claims-test-'));
  const territoryDir = join(rootDir, 'data-src', 'regimes', 'territory');
  const claimsRel = 'data-src/regimes/territory/upstream/chgis-v6/claims/test-claims.geojson';
  const poly = {
    type: 'Polygon',
    coordinates: [
      [
        [100, 30],
        [101, 30],
        [101, 31],
        [100, 31],
        [100, 30],
      ],
    ],
  };
  const claim = (over: Record<string, unknown> = {}) => ({
    id: 'test-geometry-chgis',
    field: 'geometry',
    value: { file: claimsRel, pieceId: 'piece:chgis-test' },
    school: 'alt',
    method: 'derived',
    sources: [{ id: 'chgis-v6' }],
    ...over,
  });
  const claimFeature = (over: Record<string, unknown> = {}, geometry: unknown = poly) => ({
    type: 'Feature',
    properties: { id: 'piece:chgis-test', claimOf: 'piece:test', ...over },
    geometry,
  });
  const write = (claims: unknown, features: unknown[] = [claimFeature()], raw?: string) => {
    mkdirSync(join(rootDir, dirname(claimsRel)), { recursive: true });
    writeFileSync(
      join(rootDir, claimsRel),
      raw ?? JSON.stringify({ type: 'FeatureCollection', features }),
      'utf8',
    );
    mkdirSync(territoryDir, { recursive: true });
    writeFileSync(
      join(territoryDir, 'pieces-test.geojson'),
      JSON.stringify({
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            properties: {
              id: 'piece:test',
              type: 'territory-piece',
              regimeId: 'regime:test',
              vf: 955,
              vt: 955,
              claims,
            },
            geometry: poly,
          },
        ],
      }),
      'utf8',
    );
  };
  const errors = () =>
    checkPieceClaims(loadTerritoryPieces(rootDir).items, rootDir)
      .filter((i) => i.level === 'error')
      .map((i) => i.message);
  const expectError = (fragment: string) => {
    const errs = errors();
    expect(
      errs.some((m) => m.includes(fragment)),
      errs.join('\n'),
    ).toBe(true);
  };

  afterAll(() => rmSync(rootDir, { recursive: true, force: true }));

  it('@m1 valid geometry claim → no errors', () => {
    write([claim()]);
    expect(errors()).toEqual([]);
  });

  it('@m1 claims not an array → error', () => {
    write({ a: 1 });
    expectError('claims 必须为数组');
  });

  it('@m1 duplicate claim id → error', () => {
    write([claim(), claim()]);
    expectError('id 重复');
  });

  it('@m1 empty sources → error', () => {
    write([claim({ sources: [] })]);
    expectError('sources 必须为非空数组');
  });

  it('@m1 field other than geometry → error', () => {
    write([claim({ field: 'name' })]);
    expectError('field 只允许 geometry');
  });

  it('@m1 value missing pieceId → error', () => {
    write([claim({ value: { file: claimsRel } })]);
    expectError('value 须为 { file, pieceId }');
  });

  it('@m1 value.file with .. → error', () => {
    write([
      claim({
        value: {
          file: 'data-src/regimes/territory/upstream/../x.geojson',
          pieceId: 'piece:chgis-test',
        },
      }),
    ]);
    expectError('不含 .. 的相对路径');
  });

  it('@m1 value.file outside upstream/ → error', () => {
    write([
      claim({
        value: { file: 'data-src/regimes/territory/x.geojson', pieceId: 'piece:chgis-test' },
      }),
    ]);
    expectError('upstream/ 下的 .geojson');
  });

  it('@m1 value.file does not exist → error', () => {
    write([
      claim({
        value: {
          file: 'data-src/regimes/territory/upstream/none.geojson',
          pieceId: 'piece:chgis-test',
        },
      }),
    ]);
    expectError('value.file 不存在');
  });

  it('@m1 unparseable claims file → error', () => {
    write([claim()], [], '{not json');
    expectError('不是可解析的 FeatureCollection');
  });

  it('@m1 referenced claim feature missing → error', () => {
    write([claim({ value: { file: claimsRel, pieceId: 'piece:chgis-other' } })]);
    expectError('不在');
  });

  it('@m1 claim feature without polygon geometry → error', () => {
    write([claim()], [claimFeature({}, { type: 'Point', coordinates: [100, 30] })]);
    expectError('Polygon/MultiPolygon');
  });

  it('@m1 claim feature claimOf not pointing back → error', () => {
    write([claim()], [claimFeature({ claimOf: 'piece:else' })]);
    expectError('未回指本 piece');
  });

  it('@m1 claim feature carrying geomRef → error', () => {
    write([claim()], [claimFeature({ geomRef: { pkg: 'core', fid: 8 } })]);
    expectError('不得带 geomRef');
  });

  it('@m1 orphan claim feature not referenced by its claimOf piece → error', () => {
    write([claim()], [claimFeature(), claimFeature({ id: 'piece:chgis-orphan' })]);
    expectError('未引用它');
  });

  it('@m1 unknown school → error (TR-34)', () => {
    write([claim({ school: 'upstream' })]);
    expectError('school 非法');
  });

  it('@m1 missing school → error (TR-34)', () => {
    write([claim({ school: undefined })]);
    expectError('school 非法');
  });

  it('@m1 school source without note → error (TR-34)', () => {
    write([claim({ school: 'source' })]);
    expectError('school=source');
    write([claim({ school: 'source', note: '  ' })]);
    expectError('school=source');
  });

  it('@m1 school source with note → no errors (TR-34)', () => {
    write([claim({ school: 'source', note: '谭图优先裁切前：CHGIS 原值' })]);
    expect(errors()).toEqual([]);
  });
});

describe('@m1 territory data: 谭图优先裁切/降级前的 CHGIS claim 标 school=source (TR-34)', () => {
  const claimsOf = (rel: string) =>
    (
      JSON.parse(readFileSync(join(repo, rel), 'utf8')) as {
        features: { properties: { id: string; claims?: Record<string, unknown>[] } }[];
      }
    ).features.flatMap((f) => (f.properties.claims ?? []).map((c) => ({ id: f.properties.id, c })));

  it('@m1 吴越 preclip claims: school source + note 谭图优先裁切前', () => {
    const got = claimsOf('data-src/regimes/territory/pieces-chgis-wudai.geojson').filter(({ c }) =>
      String((c.value as { pieceId?: string } | undefined)?.pieceId).endsWith('-preclip'),
    );
    expect(got.map(({ id }) => id).sort()).toEqual([
      'piece:chgis-chengde-920',
      'piece:chgis-wuyue-955',
      'piece:chgis-wuyue-960',
    ]);
    for (const { id, c } of got) {
      expect(c.school).toBe('source');
      // 成德 920 由同源 CHGIS 义武裁（TR-36），其余为谭图优先
      expect(String(c.note)).toMatch(
        id === 'piece:chgis-chengde-920' ? /^同源裁切前：CHGIS V6/ : /^谭图优先裁切前/,
      );
    }
  });

  it('@m1 南唐 CHGIS demotion claims: school source + note 谭图优先降级前 CHGIS 原值', () => {
    const got = claimsOf('data-src/regimes/territory/pieces-tan-wudai.geojson').filter(({ c }) =>
      /^piece:chgis-southern-tang-/.test(
        String((c.value as { pieceId?: string } | undefined)?.pieceId),
      ),
    );
    expect(got).toHaveLength(2);
    for (const { c } of got) {
      expect(c.school).toBe('source');
      expect(String(c.note)).toMatch(/^谭图优先降级前 CHGIS 原值/);
    }
  });
});

describe('@m1 territory gate: cross-regime overlap (TR-33)', () => {
  // 30°N 附近 1 km ≈ 0.00899° 纬度、≈ 0.01038° 经度
  const rect = (x0: number, y0: number, w: number, h: number) => ({
    type: 'Polygon',
    coordinates: [
      [
        [x0, y0],
        [x0 + w, y0],
        [x0 + w, y0 + h],
        [x0, y0 + h],
        [x0, y0],
      ],
    ],
  });
  const vp = (
    id: string,
    regimeId: string,
    vf: number,
    vt: number,
    geometry: unknown,
  ): ValidPiece => ({
    id,
    regimeId,
    vf,
    vt,
    located: {
      file: 'x.geojson',
      path: `$.${id}`,
      value: { props: { id, regimeId, vf, vt }, geometry },
    },
  });
  const base = rect(119, 29, 1, 1);
  // 与 base 东缘重叠 dx 度宽、1° 高的条带
  const strip = (dx: number) => rect(120 - dx, 29, 1, 1);
  const errs = (pieces: ValidPiece[], known = KNOWN_CROSS_REGIME_OVERLAPS) =>
    checkCrossRegimeOverlaps(pieces, known).filter((i) => i.level === 'error');

  it('@m1 tolerance is 1 km²', () => {
    expect(CROSS_REGIME_OVERLAP_TOLERANCE_KM2).toBe(1);
  });

  it('@m1 五代南方 cross-regime overlap > 1 km² → error', () => {
    const issues = errs([
      vp('piece:a', 'regime:southern-tang', 955, 955, base),
      vp('piece:b', 'regime:wuyue', 955, 955, strip(0.01)), // ≈ 0.96 km × 111 km
    ]);
    expect(issues).toHaveLength(1);
    expect(issues[0]!.message).toContain('跨政权 piece 重叠（五代南方）');
  });

  it('@m1 五代南方 overlap below 1 km² → ok', () => {
    // 1e-5° 宽 × 1° 高 ≈ 0.001 km × 111 km ≈ 0.1 km²
    expect(
      errs([
        vp('piece:a', 'regime:southern-tang', 955, 955, base),
        vp('piece:b', 'regime:wuyue', 955, 955, strip(1e-5)),
      ]),
    ).toEqual([]);
  });

  it('@m1 non-overlapping years → ok', () => {
    expect(
      errs([
        vp('piece:a', 'regime:southern-tang', 955, 955, base),
        vp('piece:b', 'regime:wuyue', 960, 960, strip(0.5)),
      ]),
    ).toEqual([]);
  });

  it('@m1 same regime is left to the same-regime gate → no cross-regime error', () => {
    expect(
      errs([
        vp('piece:a', 'regime:wuyue', 955, 955, base),
        vp('piece:b', 'regime:wuyue', 955, 955, strip(0.5)),
      ]),
    ).toEqual([]);
  });

  it('@m1 五代北方 (成德/义武 920) → checked since TR-36', () => {
    const issues = errs([
      vp('piece:a', 'regime:chengde', 920, 920, rect(115, 38, 1, 1)),
      vp('piece:b', 'regime:yiwu', 920, 920, rect(115.5, 38, 1, 1)),
    ]);
    expect(issues).toHaveLength(1);
    expect(issues[0]!.message).toContain('跨政权 piece 重叠（五代北方）');
  });

  it('@m1 southern regime vs northern regime in 907–979 → checked', () => {
    const issues = errs([
      vp('piece:a', 'regime:southern-tang', 955, 955, base),
      vp('piece:b', 'regime:later-zhou', 955, 955, strip(0.5)),
    ]);
    expect(issues).toHaveLength(1);
  });

  it('@m1 川峡 1111 cross-regime overlap → error', () => {
    const issues = errs([
      vp('piece:a', 'regime:northern-song', 1111, 1111, rect(104, 30, 1, 1)),
      vp('piece:b', 'regime:dali', 1100, 1120, rect(104.5, 30, 1, 1)),
    ]);
    expect(issues).toHaveLength(1);
    expect(issues[0]!.message).toContain('川峡 1111');
  });

  it('@m1 1111 北宋 × 辽 outside 川峡 bbox → checked as 辽宋夏金 since TR-36', () => {
    const issues = errs([
      vp('piece:a', 'regime:northern-song', 1111, 1111, rect(116, 39, 1, 1)),
      vp('piece:b', 'regime:khitan-liao', 1111, 1111, rect(116.5, 39, 1, 1)),
    ]);
    expect(issues).toHaveLength(1);
    expect(issues[0]!.message).toContain('跨政权 piece 重叠（辽宋夏金）');
  });

  it('@m1 overlap of two non-辽宋夏金 regimes outside 907–979 and 川峡 → not checked', () => {
    expect(
      errs([
        vp('piece:a', 'regime:x', 1200, 1200, rect(116, 39, 1, 1)),
        vp('piece:b', 'regime:y', 1200, 1200, rect(116.5, 39, 1, 1)),
      ]),
    ).toEqual([]);
  });

  it('@m1 known pair within its maxKm2 → ok; above → error (ratchet)', () => {
    const known = [{ a: 'piece:a', b: 'piece:b', maxKm2: 200, note: 't' }];
    const small = [
      vp('piece:b', 'regime:wuyue', 907, 907, base),
      vp('piece:a', 'regime:wu-yang', 907, 907, strip(0.01)),
    ];
    expect(errs(small, known)).toEqual([]);
    const big = [
      vp('piece:b', 'regime:wuyue', 907, 907, base),
      vp('piece:a', 'regime:wu-yang', 907, 907, strip(0.1)),
    ];
    const issues = errs(big, known);
    expect(issues).toHaveLength(1);
    expect(issues[0]!.message).toContain('上限 200 km²');
  });

  it('@m1 known list only holds the pre-existing 907 吴/吴越 pair', () => {
    expect(KNOWN_CROSS_REGIME_OVERLAPS.map((k) => [k.a, k.b, k.maxKm2])).toEqual([
      ['piece:chgis-wu-yang-907', 'piece:chgis-wuyue-907', 34],
    ]);
  });

  it('@m1 real repo data passes the cross-regime gate (五代南方 / 川峡 1111)', () => {
    const pieces = loadTerritoryPieces(repo).items.map((located) => {
      const p = located.value.props as { id: string; regimeId: string; vf: number; vt: number };
      return { id: p.id, regimeId: p.regimeId, vf: p.vf, vt: p.vt, located } as ValidPiece;
    });
    expect(errs(pieces)).toEqual([]);
    // 去掉棘轮清单则 907 吴/吴越 报错，说明门禁确实在查真实数据
    expect(
      errs(pieces, [])
        .map((i) => i.message)
        .join('\n'),
    ).toContain('piece:chgis-wuyue-907');
  });
});

describe('@m1 territory data: 辽 1111 谭图 ikcest 面 (TR-34 ②)', () => {
  type P = { id: string; regimeId: string; vf: number; vt: number; geomRef?: { fid?: number } };
  type F = {
    properties: P & { sources: { locator: string }[]; confidence: string };
    geometry: unknown;
  };
  const feats = (rel: string) =>
    (
      JSON.parse(readFileSync(join(repo, 'data-src/regimes/territory', rel), 'utf8')) as {
        features: F[];
      }
    ).features;
  const liao = feats('pieces-tan-liao.geojson');
  const song = ['pieces-chgis-northern-song.geojson', 'pieces-tan-northern-song.geojson']
    .flatMap(feats)
    .filter((f) => f.properties.vf <= 1111 && f.properties.vt >= 1111);
  const reader = new jsts.io.GeoJSONReader();
  const writer = new jsts.io.GeoJSONWriter();
  /** 相交面积 km²（与跨政权门禁同算法：jsts 求交 + turf 球面面积）；TR-36 起门禁本身也查「辽宋夏金」。 */
  const overlapKm2 = (a: unknown, b: unknown): number => {
    const inter = reader.read(a).intersection(reader.read(b));
    if (inter.isEmpty()) return 0;
    return (
      turfArea({ type: 'Feature', properties: null, geometry: writer.write(inter) as never }) / 1e6
    );
  };
  const worstVsSong = (pieces: F[]) => {
    let worst = { km2: 0, pair: '' };
    for (const a of pieces)
      for (const b of song) {
        const km2 = overlapKm2(a.geometry, b.geometry);
        if (km2 > worst.km2) worst = { km2, pair: `${a.properties.id} × ${b.properties.id}` };
      }
    return worst;
  };

  // TR-50：m0518「临潢府附近」z9 在图廓内接替上京道 / 东京道 z7 面，新增 fid 89 / 90（辽五道 7 块）。
  it('@m1 fids 84–90 (辽五道；TR-50 起 m0518 上京 / 东京 z9 两块), all 1111, low, ikcest locator', () => {
    expect(liao.map((f) => f.properties.geomRef?.fid)).toEqual([84, 85, 86, 87, 88, 89, 90]);
    for (const f of liao) {
      expect([f.properties.vf, f.properties.vt, f.properties.confidence]).toEqual([
        1111,
        1111,
        'low',
      ]);
      expect(f.properties.sources[0]!.locator).toMatch(
        /^tan-atlas-6:ikcest-tan-raster=m05(16|17|18|19|1b);z=\d+;gcpFile=data-src\/regimes\/territory\/upstream\/tan-atlas\/ikcest-m05[0-9a-z]{2}-[a-z-]+-gcp\.json;gcp=\d+;rms_m=/,
      );
    }
    expect(song.length).toBeGreaterThan(60);
  });

  it('@m1 辽 1111 vs 北宋 1111 overlap ≤ CROSS_REGIME_OVERLAP_TOLERANCE_KM2', () => {
    const worst = worstVsSong(liao);
    expect(worst.km2, worst.pair).toBeLessThanOrEqual(CROSS_REGIME_OVERLAP_TOLERANCE_KM2);
  });

  it('@m1 negative: a 北宋 1111 square inside 南京道 is caught by the same check', () => {
    // 南京道析津府（幽州，116.4E 39.9N）附近 0.1° 方块 ≈ 95 km²
    const sq = {
      type: 'Polygon',
      coordinates: [
        [
          [116.35, 39.85],
          [116.45, 39.85],
          [116.45, 39.95],
          [116.35, 39.95],
          [116.35, 39.85],
        ],
      ],
    };
    const nanjing = liao.find((f) => f.properties.id.includes('nanjing'))!;
    expect(overlapKm2(nanjing.geometry, sq)).toBeGreaterThan(CROSS_REGIME_OVERLAP_TOLERANCE_KM2);
  });

  it('@m1 sidecars: sheet_year 1111 inferred (verified:false), ≥4 GCP, license uncertain', () => {
    const files = [
      'ikcest-m0516-liao-zhongjing-gcp.json',
      'ikcest-m051b-liao-nanjing-xijing-gcp.json',
      'ikcest-m0519-liao-dongjing-gcp.json',
      'ikcest-m0517-liao-shangjing-gcp.json',
    ];
    for (const name of files) {
      const s = JSON.parse(
        readFileSync(join(repo, 'data-src/regimes/territory/upstream/tan-atlas', name), 'utf8'),
      ) as { sheet_year: { year: number; verified: boolean }; gcp_count: number; license: string };
      expect([s.sheet_year.year, s.sheet_year.verified, s.license]).toEqual([
        1111,
        false,
        'uncertain',
      ]);
      expect(s.gcp_count).toBeGreaterThanOrEqual(IKCEST_MIN_GCP);
    }
  });

  it('@m1 negative: the real 中京道 piece fails T10 when its sidecar gcp count is tampered', () => {
    const root = mkdtempSync(join(tmpdir(), 'chm-liao-'));
    try {
      const rel =
        'data-src/regimes/territory/upstream/tan-atlas/ikcest-m0516-liao-zhongjing-gcp.json';
      mkdirSync(dirname(join(root, rel)), { recursive: true });
      const s = JSON.parse(readFileSync(join(repo, rel), 'utf8')) as {
        residuals: unknown[];
        gcp_count: number;
      };
      s.residuals = s.residuals.slice(0, 3);
      s.gcp_count = 3;
      writeFileSync(join(root, rel), JSON.stringify(s));
      const f = liao[0]!;
      const located = {
        value: { props: f.properties as unknown as Record<string, unknown>, geometry: f.geometry },
        file: 'pieces-tan-liao.geojson',
        path: '$.features[0].properties',
      } as Located<PieceRecord>;
      const msgs = checkTanAtlasPieces([located], root)
        .map((i) => i.message)
        .join('\n');
      expect(msgs).toContain('gcp_count (3) 少于 4');
      expect(msgs).toContain('locator gcp (7) 与 gcp_count (3) 不一致');
      expect(checkTanAtlasPieces([located], repo)).toEqual([]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

describe('@m1 territory data: 西夏 1111 谭图 ikcest 面 (TR-35)', () => {
  type P = { id: string; regimeId: string; vf: number; vt: number; geomRef?: { fid?: number } };
  type F = {
    properties: P & { sources: { locator: string }[]; confidence: string };
    geometry: unknown;
  };
  const feats = (rel: string) =>
    (
      JSON.parse(readFileSync(join(repo, 'data-src/regimes/territory', rel), 'utf8')) as {
        features: F[];
      }
    ).features;
  const xia = feats('pieces-tan-western-xia.geojson');
  const liao = feats('pieces-tan-liao.geojson');
  const song = ['pieces-chgis-northern-song.geojson', 'pieces-tan-northern-song.geojson']
    .flatMap(feats)
    .filter((f) => f.properties.vf <= 1111 && f.properties.vt >= 1111);
  const reader = new jsts.io.GeoJSONReader();
  const writer = new jsts.io.GeoJSONWriter();
  const overlapKm2 = (a: unknown, b: unknown): number => {
    const inter = reader.read(a).intersection(reader.read(b));
    if (inter.isEmpty()) return 0;
    return (
      turfArea({ type: 'Feature', properties: null, geometry: writer.write(inter) as never }) / 1e6
    );
  };
  const worstVs = (pieces: F[], others: F[]) => {
    let worst = { km2: 0, pair: '' };
    for (const a of pieces)
      for (const b of others) {
        const km2 = overlapKm2(a.geometry, b.geometry);
        if (km2 > worst.km2) worst = { km2, pair: `${a.properties.id} × ${b.properties.id}` };
      }
    return worst;
  };

  it('@m1 fid 91, regime:western-xia, 1111, low, ikcest m0538 locator', () => {
    expect(xia.map((f) => f.properties.geomRef?.fid)).toEqual([91]);
    for (const f of xia) {
      expect(f.properties.regimeId).toBe('regime:western-xia');
      expect([f.properties.vf, f.properties.vt, f.properties.confidence]).toEqual([
        1111,
        1111,
        'low',
      ]);
      expect(f.properties.sources[0]!.locator).toMatch(
        /^tan-atlas-6:ikcest-tan-raster=m0538;z=9;gcpFile=data-src\/regimes\/territory\/upstream\/tan-atlas\/ikcest-m0538-western-xia-gcp\.json;gcp=10;rms_m=.*;region=西夏$/,
      );
    }
  });

  it('@m1 西夏 1111 vs 北宋 1111 overlap ≤ CROSS_REGIME_OVERLAP_TOLERANCE_KM2', () => {
    const worst = worstVs(xia, song);
    expect(worst.km2, worst.pair).toBeLessThanOrEqual(CROSS_REGIME_OVERLAP_TOLERANCE_KM2);
  });

  it('@m1 西夏 1111 vs 辽 1111 (5 道 7 块，TR-50) overlap ≤ CROSS_REGIME_OVERLAP_TOLERANCE_KM2', () => {
    expect(liao.length).toBe(7);
    const worst = worstVs(xia, liao);
    expect(worst.km2, worst.pair).toBeLessThanOrEqual(CROSS_REGIME_OVERLAP_TOLERANCE_KM2);
  });

  it('@m1 negative: a 辽 square inside 西夏 near 兴庆府 is caught by the same check', () => {
    // 兴庆府附近约 106.25E 38.45N，0.1° 方块 ≈ 96 km²
    const sq = {
      type: 'Polygon',
      coordinates: [
        [
          [106.2, 38.4],
          [106.3, 38.4],
          [106.3, 38.5],
          [106.2, 38.5],
          [106.2, 38.4],
        ],
      ],
    };
    expect(overlapKm2(xia[0]!.geometry, sq)).toBeGreaterThan(CROSS_REGIME_OVERLAP_TOLERANCE_KM2);
  });

  it('@m1 m0538 sidecar: sheet_year 1111 inferred (verified:false), license uncertain, 10 GCP, inset not used', () => {
    const s = JSON.parse(
      readFileSync(
        join(
          repo,
          'data-src/regimes/territory/upstream/tan-atlas/ikcest-m0538-western-xia-gcp.json',
        ),
        'utf8',
      ),
    ) as {
      sheet_year: { year: number; verified: boolean };
      gcp_count: number;
      license: string;
      residuals: unknown[];
      inset: { name: string; used: boolean };
    };
    expect([s.sheet_year.year, s.sheet_year.verified, s.license]).toEqual([
      1111,
      false,
      'uncertain',
    ]);
    expect(s.gcp_count).toBe(10);
    expect(s.gcp_count).toBeGreaterThanOrEqual(IKCEST_MIN_GCP);
    expect(s.residuals.length).toBe(s.gcp_count);
    expect(s.inset.used).toBe(false);
    expect(s.inset.name).toBe('兴庆府附近');
  });

  it('@m1 negative: the real 西夏 piece fails T10 when its m0538 sidecar gcp count is tampered', () => {
    const root = mkdtempSync(join(tmpdir(), 'chm-xia-'));
    try {
      const rel = 'data-src/regimes/territory/upstream/tan-atlas/ikcest-m0538-western-xia-gcp.json';
      mkdirSync(dirname(join(root, rel)), { recursive: true });
      const s = JSON.parse(readFileSync(join(repo, rel), 'utf8')) as {
        residuals: unknown[];
        gcp_count: number;
      };
      s.residuals = s.residuals.slice(0, 3);
      s.gcp_count = 3;
      writeFileSync(join(root, rel), JSON.stringify(s));
      const f = xia[0]!;
      const located = {
        value: { props: f.properties as unknown as Record<string, unknown>, geometry: f.geometry },
        file: 'pieces-tan-western-xia.geojson',
        path: '$.features[0].properties',
      } as Located<PieceRecord>;
      const msgs = checkTanAtlasPieces([located], root)
        .map((i) => i.message)
        .join('\n');
      expect(msgs).toContain('gcp_count (3) 少于 4');
      expect(msgs).toContain('locator gcp (10) 与 gcp_count (3) 不一致');
      expect(checkTanAtlasPieces([located], repo)).toEqual([]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

describe('@m1 territory gate: 北方跨政权重叠 on real data (TR-36)', () => {
  const realPieces = (): ValidPiece[] =>
    loadTerritoryPieces(repo).items.map((located) => {
      const p = located.value.props as { id: string; regimeId: string; vf: number; vt: number };
      return { id: p.id, regimeId: p.regimeId, vf: p.vf, vt: p.vt, located } as ValidPiece;
    });
  const errMsgs = (pieces: ValidPiece[], known = KNOWN_CROSS_REGIME_OVERLAPS) =>
    checkCrossRegimeOverlaps(pieces, known)
      .filter((i) => i.level === 'error')
      .map((i) => i.message);
  const reader = new jsts.io.GeoJSONReader();
  const writer = new jsts.io.GeoJSONWriter();
  const overlapKm2 = (a: unknown, b: unknown): number => {
    const inter = reader.read(a).intersection(reader.read(b));
    if (inter.isEmpty()) return 0;
    return (
      turfArea({ type: 'Feature', properties: null, geometry: writer.write(inter) as never }) / 1e6
    );
  };
  const claimFeature = (rel: string, pieceId: string) =>
    (
      JSON.parse(readFileSync(join(repo, rel), 'utf8')) as {
        features: { properties: Record<string, unknown>; geometry: unknown }[];
      }
    ).features.find((f) => f.properties.id === pieceId)!;
  const WUDAI_CLAIMS =
    'data-src/regimes/territory/upstream/chgis-v6/claims/pieces-chgis-wudai-claims.geojson';
  const SONG_CLAIMS =
    'data-src/regimes/territory/upstream/chgis-v6/claims/pieces-chgis-northern-song-claims.geojson';
  /** 把真实 piece 的几何换成别的（如裁前 claim 面）。 */
  const withGeometry = (pieces: ValidPiece[], id: string, geometry: unknown): ValidPiece[] =>
    pieces.map((p) =>
      p.id === id
        ? { ...p, located: { ...p.located, value: { ...p.located.value, geometry } } }
        : p,
    );

  it('@m1 real data: no 五代北方 / 辽宋夏金 overlap above 1 km² and none whitelisted', () => {
    const pieces = realPieces();
    expect(errMsgs(pieces)).toEqual([]);
    // 去掉棘轮清单只剩 907 吴/吴越（南方）一条，北方没有任何 > 1 km² 的对
    const bare = errMsgs(pieces, []);
    expect(bare).toHaveLength(1);
    expect(bare[0]).toContain('piece:chgis-wuyue-907');
  });

  it('@m1 whitelist: maxKm2 = ceil(current) (ratchet can only shrink); new entries ≤ 10 km²', () => {
    const byId = new Map(realPieces().map((p) => [p.id, p.located.value.geometry]));
    for (const k of KNOWN_CROSS_REGIME_OVERLAPS) {
      const km2 = overlapKm2(byId.get(k.a), byId.get(k.b));
      expect(k.maxKm2, `${k.a} × ${k.b} = ${km2}`).toBe(Math.ceil(km2));
      if (k.a !== 'piece:chgis-wu-yang-907') expect(k.maxKm2).toBeLessThanOrEqual(10);
    }
  });

  it('@m1 negative ①: a non-whitelisted 北宋 1111 square inside 南京道 → error (辽宋夏金)', () => {
    // 析津府（116.4E 39.9N）附近 0.1° 方块 ≈ 95 km²，挂到北宋 CHGIS 1111 名下
    const sq = {
      type: 'Polygon',
      coordinates: [
        [
          [116.35, 39.85],
          [116.45, 39.85],
          [116.45, 39.95],
          [116.35, 39.95],
          [116.35, 39.85],
        ],
      ],
    };
    const fake: ValidPiece = {
      id: 'piece:fake-song-in-nanjing-1111',
      regimeId: 'regime:northern-song',
      vf: 1111,
      vt: 1111,
      located: {
        file: 'fake.geojson',
        path: '$.fake',
        value: { props: { id: 'piece:fake-song-in-nanjing-1111' }, geometry: sq },
      },
    };
    const msgs = errMsgs([...realPieces(), fake]);
    expect(msgs).toHaveLength(1);
    expect(msgs[0]).toContain('（辽宋夏金）');
    expect(msgs[0]).toContain('piece:khitan-liao-tan-m051b-nanjing-1111');
  });

  it('@m1 negative ①: restoring the 成德 920 pre-clip geometry → error (五代北方 ≈ 85 km²)', () => {
    const pre = claimFeature(WUDAI_CLAIMS, 'piece:chgis-chengde-920-preclip');
    const msgs = errMsgs(withGeometry(realPieces(), 'piece:chgis-chengde-920', pre.geometry));
    expect(msgs).toHaveLength(1);
    expect(msgs[0]).toContain('（五代北方）');
    expect(msgs[0]).toMatch(/piece:chgis-yiwu-920.*相交约 8[45]\.\d+ km²，上限 1 km²/);
  });

  it('@m1 negative ①: restoring the 北宋 CHGIS 1111 pre-clip geometry → errors vs 辽 南京道 / 西京道', () => {
    const pre = claimFeature(SONG_CLAIMS, 'piece:northern-song-chgis-1111-preclip');
    const msgs = errMsgs(
      withGeometry(realPieces(), 'piece:northern-song-chgis-1111', pre.geometry),
    );
    expect(msgs.join('\n')).toContain('piece:khitan-liao-tan-m051b-nanjing-1111');
    expect(msgs.join('\n')).toContain('piece:khitan-liao-tan-m051b-xijing-1111');
    for (const m of msgs) expect(m).toContain('（辽宋夏金）');
  });

  it('@m1 negative ②: lowering a whitelist cap below the current value → error', () => {
    const lowered = KNOWN_CROSS_REGIME_OVERLAPS.map((k) => ({ ...k, maxKm2: k.maxKm2 - 1 }));
    const msgs = errMsgs(realPieces(), lowered);
    expect(msgs).toHaveLength(KNOWN_CROSS_REGIME_OVERLAPS.length);
    expect(msgs[0]).toContain('上限 33 km²');
  });

  describe('@m1 negative ③: deleting the note of a pre-clip claim → error', () => {
    const cases: [string, string][] = [
      ['pieces-chgis-northern-song.geojson', 'piece:northern-song-chgis-1111'],
      ['pieces-chgis-wudai.geojson', 'piece:chgis-chengde-920'],
    ];
    for (const [file, id] of cases) {
      it(`@m1 ${id}`, () => {
        const root = mkdtempSync(join(tmpdir(), 'chm-tr36-note-'));
        try {
          const dir = 'data-src/regimes/territory';
          cpSync(join(repo, dir), join(root, dir), { recursive: true });
          const path = join(root, dir, file);
          const fc = JSON.parse(readFileSync(path, 'utf8')) as {
            features: { properties: { id: string; claims?: Record<string, unknown>[] } }[];
          };
          const f = fc.features.find((x) => x.properties.id === id)!;
          const c = f.properties.claims!.find((x) => String(x.id).endsWith('-geometry-preclip'))!;
          expect(c.school).toBe('source');
          expect(checkPieceClaims(loadTerritoryPieces(root).items, root)).toEqual([]);
          delete c.note;
          writeFileSync(path, JSON.stringify(fc));
          const msgs = checkPieceClaims(loadTerritoryPieces(root).items, root)
            .filter((i) => i.level === 'error')
            .map((i) => i.message);
          expect(msgs).toHaveLength(1);
          expect(msgs[0]).toContain('school=source（原始来源值）须写 note');
        } finally {
          rmSync(root, { recursive: true, force: true });
        }
      }, 600_000);
    }
  });

  it('@m1 data: 北宋 CHGIS 1111 pre-clip claim (CHGIS V6, ADR 0007, clipped by 辽五道)', () => {
    const fc = JSON.parse(
      readFileSync(
        join(repo, 'data-src/regimes/territory/pieces-chgis-northern-song.geojson'),
        'utf8',
      ),
    ) as {
      features: {
        properties: { id: string; geomRef: { fid: number }; claims?: Record<string, unknown>[] };
      }[];
    };
    const f = fc.features.find((x) => x.properties.id === 'piece:northern-song-chgis-1111')!;
    expect(f.properties.geomRef.fid).toBe(19);
    const claims = f.properties.claims ?? [];
    expect(claims.map((c) => c.id)).toEqual(['northern-song-chgis-1111-geometry-preclip']);
    const c = claims[0]!;
    expect([c.field, c.school, c.method]).toEqual(['geometry', 'source', 'derived']);
    expect(String(c.note)).toMatch(/^谭图优先裁切前：CHGIS V6 北宋 1111/);
    expect(String(c.note)).toContain('ADR 0007');
    expect(c.value).toEqual({
      file: SONG_CLAIMS,
      pieceId: 'piece:northern-song-chgis-1111-preclip',
    });
    const pre = claimFeature(SONG_CLAIMS, 'piece:northern-song-chgis-1111-preclip');
    expect(pre.properties.claimOf).toBe('piece:northern-song-chgis-1111');
    expect(pre.properties.geomRef).toBeUndefined();
    // 先辽五道（跨政权），后同政权谭图北宋面（TR-37 sameRegimeTanFile）
    const clippedBy = pre.properties.clippedBy as string[];
    expect(clippedBy.slice(0, 5)).toEqual([
      'piece:khitan-liao-tan-m0516-zhongjing-1111',
      'piece:khitan-liao-tan-m051b-nanjing-1111',
      'piece:khitan-liao-tan-m051b-xijing-1111',
      'piece:khitan-liao-tan-m0519-dongjing-1111',
      'piece:khitan-liao-tan-m0517-shangjing-1111',
    ]);
    for (const id of clippedBy.slice(5)) expect(id).toMatch(/^piece:northern-song-tan-/);
  });
});

/** 京东 / 京西 CCTS z12 面块数：TR-41 京东西路 10 + 京西北路 10 + 京东东路 9 + 京西南路 9 = 38（fid 193–230）；+ TR-53 滑州 1（fid 358）= 39。 */
const JING_COUNT = 39;
