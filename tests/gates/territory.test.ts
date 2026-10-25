import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stringify } from 'yaml';
import { describe, expect, it } from 'vitest';
import { MISSING_FILE, type CapitalPoint, type Located } from '../../scripts/lib/regimes';
import {
  PIECE_OVERLAP_TOLERANCE_DEG2,
  checkTerritory,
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
          /政权 regime:a 在 907–910 年存续，但既没有疆域 piece，也没有在 territory\/missing\.yaml 标 missing/.test(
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
      '政权 regime:a 在 912–918 年既有 piece 又标了 missing',
    ]);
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
          /政权 regime:a 在 907–1125 年存续，但既没有疆域 piece，也没有在 territory\/missing\.yaml 标 missing/,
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
      /政权 regime:a 在 951–960 年存续，但既没有疆域 piece，也没有在 territory\/missing\.yaml 标 missing/,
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
      /政权 regime:fixture-alpha 在 931–960 年存续，但既没有疆域 piece，也没有在 territory\/missing\.yaml 标 missing/,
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
      'shared-geometry-across-regimes',
      /piece piece:fixture-aa（政权 regime:fixture-alpha）与 piece piece:fixture-bb（政权 regime:fixture-beta）共用同一几何（借用其他政权的面）/,
      'pieces.geojson',
    ],
    [
      'shared-geomref-across-regimes',
      /piece piece:fixture-aa（政权 regime:fixture-alpha）与 piece piece:fixture-bb（政权 regime:fixture-beta）共用同一几何（借用其他政权的面）/,
      'pieces.yaml',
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
      /政权 regime:a 在 951–960 年存续，但既没有疆域 piece，也没有在 territory\/missing\.yaml 标 missing/,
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
      /政权 regime:a 在 951–960 年存续，但既没有疆域 piece，也没有在 territory\/missing\.yaml 标 missing/,
    );
    expect(issues[1]?.message).toMatch(
      /政权 regime:b 在 1000–1010 年存续，但既没有疆域 piece，也没有在 territory\/missing\.yaml 标 missing/,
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
  });
});
