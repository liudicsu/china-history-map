import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { booleanPointInPolygon, point, polygon } from '@turf/turf';
import { afterEach, describe, expect, it } from 'vitest';
import { parse as parseYaml, stringify as stringifyYaml } from 'yaml';
import { loadDash9, loadIslands } from '../../scripts/lib/basemap';
import { loadBaselines } from '../../scripts/lib/baselines';
import type { Feature, MultiPolygon, Polygon } from 'geojson';
import {
  checkIslandAuthority,
  checkIslandProvinceLocks,
  checkIslandSourceFiles,
  ISLAND_PROVINCE_LOCKS,
  loadIslandSources,
  REQUIRED_ISLANDS,
  scsDisplayRing,
  STANDARD_MAP_CROSSCHECK_MAX_KM,
  type IslandSourcesFile,
} from '../../scripts/lib/island-sources';
import { ROOT_DIR, isRecord } from '../../scripts/lib/io';

const islands = loadIslands();
const baselines = loadBaselines();
const sources = loadIslandSources();
const dash9 = loadDash9();

if (!baselines.data) throw new Error('baselines.yaml 无法解析');
const baselinesData = baselines.data;

const roots: string[] = [];

function makeRoot(): string {
  const root = mkdtempSync(join(tmpdir(), 'islands-authority-'));
  roots.push(root);
  return root;
}

function copy(relative: string, root: string): void {
  const target = join(root, relative);
  mkdirSync(dirname(target), { recursive: true });
  copyFileSync(join(ROOT_DIR, relative), target);
}

function cloneSources(): IslandSourcesFile {
  return structuredClone(sources);
}

interface IslandSourcesYaml {
  sources: unknown[];
  baselineDeclarations: unknown[];
  standardMapReadouts?: unknown[];
}

function writeIslandSourcesYaml(mutate: (data: IslandSourcesYaml) => void): string {
  const root = makeRoot();
  const relative = 'data-src/basemap/island-sources.yaml';
  const target = join(root, relative);
  mkdirSync(dirname(target), { recursive: true });
  const data = parseYaml(readFileSync(join(ROOT_DIR, relative), 'utf8')) as IslandSourcesYaml;
  mutate(data);
  writeFileSync(target, stringifyYaml(data));
  return root;
}

/**
 * 合成的台湾、福建省面（仅供本单测；真实 province.geojson 的省级锁定见 tests/accept/basemap.test.ts）。
 * 台湾面覆盖台湾岛与澎湖，福建面覆盖金门、厦门一带。
 */
const SYNTHETIC_TW: Feature<Polygon, { code: string }> = polygon(
  [
    [
      [119.3, 21.8],
      [122.1, 21.8],
      [122.1, 25.4],
      [119.3, 25.4],
      [119.3, 21.8],
    ],
  ],
  { code: 'CN-TW' },
);
const SYNTHETIC_FJ: Feature<Polygon, { code: string }> = polygon(
  [
    [
      [117.0, 23.5],
      [119.25, 23.5],
      [119.25, 27.0],
      [117.0, 27.0],
      [117.0, 23.5],
    ],
  ],
  { code: 'CN-FJ' },
);
const SYNTHETIC_PROVINCES: Feature<Polygon | MultiPolygon, { code?: unknown }>[] = [
  SYNTHETIC_TW,
  SYNTHETIC_FJ,
];

function authority(
  values: {
    islands?: typeof islands;
    sources?: IslandSourcesFile;
    baselines?: typeof baselinesData;
  } = {},
) {
  return checkIslandAuthority({
    islands: values.islands ?? islands,
    baselines: values.baselines ?? baselinesData,
    sources: values.sources ?? sources,
    dash9,
    country: [SYNTHETIC_TW],
  });
}

function expectKeyword(keyword: string, run: () => ReturnType<typeof authority>): void {
  const issues = run();
  expect(
    issues.some((issue) => issue.level === 'error' && issue.message.includes(keyword)),
    `${keyword}\n${issues.map((issue) => `${issue.path} ${issue.message}`).join('\n')}`,
  ).toBe(true);
}

function announcementSource(values: IslandSourcesFile, id: string) {
  const source = values.sources.find((item) => item.id === id);
  if (!source || source.kind !== 'announcement') throw new Error(`缺少公告来源 ${id}`);
  return source;
}

function island(values: typeof islands, id: string) {
  const entry = values.find((item) => item.id === id);
  if (!entry) throw new Error(`缺少岛屿 ${id}`);
  return entry;
}

function point2020(values: IslandSourcesFile, seq: number) {
  const entry = announcementSource(values, 'mnr-mca-2020-scs-names').points.find(
    (item) => item.seq === seq,
  );
  if (!entry) throw new Error(`缺少 2020 公告行 ${seq}`);
  return entry;
}

function standardMapSource(values: IslandSourcesFile) {
  const source = values.sources.find((item) => item.kind === 'standard-map');
  if (!source || source.kind !== 'standard-map') throw new Error('缺少标准地图来源');
  return source;
}

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

describe('@m1 island authority', () => {
  it('@m1 accepts the real repository data', () => {
    expect(authority()).toEqual([]);
    expect(checkIslandSourceFiles(sources, ROOT_DIR)).toEqual([]);
  });

  it('@m1 rejects a diaoyu point whose longitude drifts', () => {
    const values = structuredClone(islands);
    island(values, 'diaoyu-dao').point![0] += 0.001;
    expectKeyword('与公告坐标不符', () => authority({ islands: values }));
  });

  it('@m1 rejects a nansha point whose latitude drifts', () => {
    const values = structuredClone(islands);
    island(values, 'nansha-qundao').point![1] += 1e-5;
    expectKeyword('与公告坐标不符', () => authority({ islands: values }));
  });

  it('@m1 rejects a 2020 announcement lon that no longer matches its 度分', () => {
    const values = cloneSources();
    announcementSource(values, 'mnr-mca-2020-scs-names').points.find(
      (entry) => entry.seq === 13,
    )!.lon = 112.3;
    expectKeyword('度分换算不符', () => authority({ sources: values }));
  });

  it('@m1 rejects a foreign diaoyu point name', () => {
    const values = structuredClone(islands);
    island(values, 'diaoyu-dao').pointName = '尖阁诸岛';
    expectKeyword('非中国标准地名', () => authority({ islands: values }));
  });

  it('@m1 rejects a foreign huangyan name (English)', () => {
    const values = structuredClone(islands);
    island(values, 'huangyan-dao').name = 'Scarborough Shoal';
    expectKeyword('非中国标准地名', () => authority({ islands: values }));
  });

  it('@m1 rejects a foreign huangyan name (Chinese transliteration)', () => {
    const values = structuredClone(islands);
    island(values, 'huangyan-dao').name = '斯卡伯勒浅滩';
    expectKeyword('非中国标准地名', () => authority({ islands: values }));
  });

  it('@m1 rejects a missing diaoyu entry', () => {
    const values = structuredClone(islands).filter((entry) => entry.id !== 'diaoyu-dao');
    expectKeyword('必备岛屿缺失：钓鱼岛及其附属岛屿（diaoyu-dao）', () =>
      authority({ islands: values }),
    );
  });

  it('@m1 rejects a missing huangyan entry and thus 中沙群岛 without a point', () => {
    const values = structuredClone(islands).filter((entry) => entry.id !== 'huangyan-dao');
    expectKeyword('南海四群岛缺少代表点：中沙群岛', () => authority({ islands: values }));
  });

  it('@m1 rejects a wikipedia point source', () => {
    const values = structuredClone(islands);
    island(values, 'diaoyu-dao').pointRef!.source = 'wikipedia';
    expectKeyword('不得以维基类网站为来源', () => authority({ islands: values }));
  });

  it('@m1 rejects a wikipedia announcement url', () => {
    const values = cloneSources();
    announcementSource(values, 'mnr-mca-2020-scs-names').url = 'https://zh.wikipedia.org/wiki/x';
    expectKeyword('不得以维基类网站为来源', () => authority({ sources: values }));
  });

  it('@m1 rejects a wikidata point source', () => {
    const values = structuredClone(islands);
    island(values, 'dongsha-qundao').pointRef!.source = 'wikidata-p625';
    expectKeyword('不得以维基类网站为来源', () => authority({ islands: values }));
  });

  it('@m1 rejects a point source that is not registered', () => {
    const values = cloneSources();
    const source = values.sources.find((item) => item.id === 'prc-2012-diaoyu-baselines');
    if (!source) throw new Error('缺少 2012 来源');
    source.id = 'unknown-src';
    expectKeyword('代表点来源未登记', () => authority({ sources: values }));
  });

  it('@m1 rejects a nansha point moved to Palawan', () => {
    const values = structuredClone(islands);
    island(values, 'nansha-qundao').point = [118.7, 9.8];
    expectKeyword('不在中国面或南海断续线展示范围内', () => authority({ islands: values }));
  });

  it('@m1 rejects a dongsha point moved to Manila', () => {
    const values = structuredClone(islands);
    island(values, 'dongsha-qundao').point = [120.98, 14.6];
    expectKeyword('不在中国面或南海断续线展示范围内', () => authority({ islands: values }));
    expectKeyword('与标准地图读数不符', () => authority({ islands: values }));
  });

  it('@m1 rejects a standard-map point whose name already has announcement coordinates', () => {
    const values = structuredClone(islands);
    const entry = island(values, 'nansha-qundao');
    entry.pointKind = 'standard-map';
    entry.pointRef = { source: 'bzdt-gs2023-2767-dongsha', name: '西礁东岛' };
    entry.verified = false;
    expectKeyword('已有公告坐标，不得用标准地图读数', () => authority({ islands: values }));
  });

  it('@m1 rejects a standard-map point marked verified true', () => {
    const values = structuredClone(islands);
    island(values, 'dongsha-qundao').verified = true;
    expectKeyword('标准地图读数须标 verified: false 待核', () => authority({ islands: values }));
  });

  it('@m1 rejects a ne-land point kind', () => {
    const values = structuredClone(islands);
    island(values, 'xisha-qundao').pointKind = 'ne-land';
    expectKeyword('代表点须来自国家公告坐标或标准地图读数', () => authority({ islands: values }));
  });

  it('@m1 rejects a pointRef seq that names another baseline point', () => {
    const values = structuredClone(islands);
    island(values, 'diaoyu-dao').pointRef!.seq = 3;
    expectKeyword('代表点名称与公告不符', () => authority({ islands: values }));
  });

  it('@m1 rejects an xisha entry without archipelago', () => {
    const values = structuredClone(islands);
    delete island(values, 'xisha-qundao').archipelago;
    expectKeyword('必备岛屿群岛归属须为 西沙群岛', () => authority({ islands: values }));
  });

  it('@m1 rejects 西沙群岛 without any point once both xisha and yongxing lose it', () => {
    const values = structuredClone(islands);
    delete island(values, 'xisha-qundao').archipelago;
    delete island(values, 'yongxing-dao').archipelago;
    expectKeyword('南海四群岛缺少代表点：西沙群岛', () => authority({ islands: values }));
  });

  it('@m1 rejects a foreign standard name and reports it missing from the source text', () => {
    const values = cloneSources();
    values.standardNames.push({
      name: '钓鱼台列岛',
      source: 'cgnc-1983-scs-names',
      locator: 'x',
    });
    expectKeyword('非中国标准地名', () => authority({ sources: values }));
    const issues = checkIslandSourceFiles(values, ROOT_DIR);
    expect(
      issues.some(
        (issue) => issue.level === 'error' && issue.message.includes('标准地名在来源中找不到'),
      ),
      issues.map((issue) => issue.message).join('\n'),
    ).toBe(true);
  });

  it('@m1 rejects a dongsha pointName that is not a registered standard name', () => {
    const values = structuredClone(islands);
    island(values, 'dongsha-qundao').pointName = '普拉塔斯';
    expectKeyword('不是登记的中国标准地名', () => authority({ islands: values }));
  });

  it('@m1 rejects a changed snapshot byte and a missing text file', () => {
    const root = makeRoot();
    const announcement = announcementSource(sources, 'mnr-mca-2020-scs-names');
    const names = sources.sources.filter((item) => item.kind === 'names');
    const map = sources.sources.filter((item) => item.kind === 'standard-map');
    for (const source of [announcement, ...names, ...map]) {
      if (source.kind === 'announcement') {
        copy(source.snapshot, root);
        if (source.table) copy(source.table.snapshot, root);
      } else if (source.kind === 'names') {
        copy(source.text, root);
      } else if (source.kind === 'standard-map') {
        copy(source.review, root);
        if (source.crossCheckReview) copy(source.crossCheckReview, root);
      }
    }
    const tablePath = join(root, announcement.table!.snapshot);
    writeFileSync(tablePath, Buffer.concat([readFileSync(tablePath), Buffer.from('x')]));
    const changed = checkIslandSourceFiles(sources, root);
    expect(
      changed.some((issue) => issue.message.includes('快照 sha256 不符')),
      changed.map((issue) => issue.message).join('\n'),
    ).toBe(true);

    rmSync(join(root, names[0]!.kind === 'names' ? names[0]!.text : ''), { force: true });
    const missing = checkIslandSourceFiles(sources, root);
    expect(
      missing.some((issue) => issue.message.includes('快照文件缺失')),
      missing.map((issue) => issue.message).join('\n'),
    ).toBe(true);
  });

  it('@m1 rejects a review record that disagrees with the standard-map readout', () => {
    const root = makeRoot();
    const map = sources.sources.find((item) => item.kind === 'standard-map');
    if (!map || map.kind !== 'standard-map') throw new Error('缺少标准地图来源');
    copy(map.review, root);
    if (map.crossCheckReview) copy(map.crossCheckReview, root);
    const reviewPath = join(root, map.review);
    const review = JSON.parse(readFileSync(reviewPath, 'utf8')) as {
      result: Record<string, unknown>;
    };
    review.result['东沙岛'] = [0, 0];
    writeFileSync(reviewPath, `${JSON.stringify(review)}\n`);
    const issues = checkIslandSourceFiles(sources, root);
    expect(
      issues.some((issue) => issue.message.includes('与复核记录不符')),
      issues.map((issue) => issue.message).join('\n'),
    ).toBe(true);
  });

  it('@m1 rejects a standard-map readout placed inside sources[]', () => {
    const root = makeRoot();
    const relative = 'data-src/basemap/island-sources.yaml';
    const target = join(root, relative);
    mkdirSync(dirname(target), { recursive: true });
    const data = parseYaml(readFileSync(join(ROOT_DIR, relative), 'utf8')) as {
      sources: unknown[];
      standardMapReadouts: unknown[];
    };
    data.sources.push(data.standardMapReadouts.shift());
    writeFileSync(target, stringifyYaml(data));
    expect(() => loadIslandSources(root)).toThrow(/standardMapReadouts/);
  });

  it('@m1 reports a drifted diaoyu point for every BUILD_KIND', () => {
    const original = process.env.BUILD_KIND;
    try {
      for (const kind of ['dev', 'preview', 'release']) {
        process.env.BUILD_KIND = kind;
        const values = structuredClone(islands);
        island(values, 'diaoyu-dao').point![0] += 0.001;
        const issues = authority({ islands: values });
        expect(
          issues.some(
            (issue) => issue.level === 'error' && issue.message.includes('与公告坐标不符'),
          ),
          `${kind}\n${issues.map((issue) => `${issue.path} ${issue.message}`).join('\n')}`,
        ).toBe(true);
      }
    } finally {
      if (original === undefined) delete process.env.BUILD_KIND;
      else process.env.BUILD_KIND = original;
    }
  });

  it('@m1 allows the real Fujian homonym without a nearby Dongsha announcement point', () => {
    const values = structuredClone(islands);
    const entry = island(values, 'dongsha-qundao');
    entry.pointKind = 'standard-map';
    entry.pointName = '东沙岛';
    expect(authority({ islands: values })).toEqual([]);
  });

  it('@m1 rejects a standard-map Dongsha point next to the Fujian homonym', () => {
    const values = structuredClone(islands);
    island(values, 'dongsha-qundao').point = [120.405, 26.156667];
    const sourceValues = cloneSources();
    const map = sourceValues.sources.find((item) => item.kind === 'standard-map');
    if (!map || map.kind !== 'standard-map') throw new Error('缺少标准地图来源');
    const readout = map.readouts.find((item) => item.name === '东沙岛');
    if (!readout) throw new Error('缺少东沙岛读数');
    readout.lon = 120.405;
    readout.lat = 26.156667;
    expectKeyword('已有公告坐标，不得用标准地图读数', () =>
      authority({ islands: values, sources: sourceValues }),
    );
  });

  it('@m1 rejects a nansha archipelago that contradicts the announcement', () => {
    const values = structuredClone(islands);
    island(values, 'nansha-qundao').archipelago = '西沙群岛';
    expectKeyword('群岛归属与公告不符', () => authority({ islands: values }));
  });

  it('@m1 rejects an xisha archipelago that contradicts the baseline group', () => {
    const values = structuredClone(islands);
    island(values, 'xisha-qundao').archipelago = '南沙群岛';
    expectKeyword('群岛归属与公告不符', () => authority({ islands: values }));
  });

  it('@m1 rejects a huangyan entry without an archipelago', () => {
    const values = structuredClone(islands);
    delete island(values, 'huangyan-dao').archipelago;
    expectKeyword('群岛归属与公告不符', () => authority({ islands: values }));
  });

  it('@m1 rejects an archipelago on a diaoyu entry', () => {
    const values = structuredClone(islands);
    island(values, 'diaoyu-dao').archipelago = '东沙群岛';
    expectKeyword('群岛归属与公告不符', () => authority({ islands: values }));
  });

  it('@m1 rejects a 2020 announcement row whose archipelago contradicts the island entry', () => {
    const values = cloneSources();
    announcementSource(values, 'mnr-mca-2020-scs-names').points.find(
      (entry) => entry.seq === 13,
    )!.archipelago = '西沙群岛';
    expectKeyword('群岛归属与公告不符', () => authority({ sources: values }));
  });

  it('@m1 rejects a 2020 announcement with a missing row', () => {
    const values = cloneSources();
    announcementSource(values, 'mnr-mca-2020-scs-names').points.pop();
    expectKeyword('条目数与公告不符', () => authority({ sources: values }));
  });

  it('@m1 rejects a 2020 announcement row whose name changed', () => {
    const values = cloneSources();
    announcementSource(values, 'mnr-mca-2020-scs-names').points.find(
      (entry) => entry.seq === 13,
    )!.name = '西礁东屿';
    expectKeyword('代表点名称与公告不符', () => authority({ sources: values }));
  });

  it('@m1 rejects a 2020 announcement latDM that no longer matches lat', () => {
    const values = cloneSources();
    announcementSource(values, 'mnr-mca-2020-scs-names').points.find(
      (entry) => entry.seq === 13,
    )!.latDM = '北纬8°52.5′';
    expectKeyword('度分换算不符', () => authority({ sources: values }));
  });

  it('@m1 rejects a non-https or non-government 2020 announcement url', () => {
    const values = cloneSources();
    const source = announcementSource(values, 'mnr-mca-2020-scs-names');
    source.url = 'http://www.gov.cn/x';
    expectKeyword('来源 url 须为国家机关官网 https 链接', () => authority({ sources: values }));
    source.url = 'https://example.com/x';
    expectKeyword('来源 url 须为国家机关官网 https 链接', () => authority({ sources: values }));
  });

  it('@m1 rejects a malformed 2020 announcement sha256', () => {
    const values = cloneSources();
    announcementSource(values, 'mnr-mca-2020-scs-names').sha256 = 'abc';
    expectKeyword('sha256 格式错误', () => authority({ sources: values }));
  });

  it('@m1 rejects a registered 2020 snapshot sha256 that differs from the file', () => {
    const values = cloneSources();
    announcementSource(values, 'mnr-mca-2020-scs-names').sha256 = '0'.repeat(64);
    const issues = checkIslandSourceFiles(values, ROOT_DIR);
    expect(
      issues.some((issue) => issue.message.includes('快照 sha256 不符')),
      issues.map((issue) => issue.message).join('\n'),
    ).toBe(true);
  });

  it('@m1 rejects a registered cgnc-1983 text sha256 that differs from the file', () => {
    const values = cloneSources();
    const source = values.sources.find((item) => item.id === 'cgnc-1983-scs-names');
    if (!source || source.kind !== 'names') throw new Error('缺少 1983 名称来源');
    source.textSha256 = '0'.repeat(64);
    const issues = checkIslandSourceFiles(values, ROOT_DIR);
    expect(
      issues.some((issue) => issue.message.includes('快照 sha256 不符')),
      issues.map((issue) => issue.message).join('\n'),
    ).toBe(true);
  });

  it('@m1 rejects a missing 2020 row even when count is changed to match', () => {
    const values = cloneSources();
    const source = announcementSource(values, 'mnr-mca-2020-scs-names');
    source.points.pop();
    source.count = 24;
    expectKeyword('条目数与公告不符', () => authority({ sources: values }));
  });

  it('@m1 rejects a 2020 row 20 lonDM changed together with lon', () => {
    const values = cloneSources();
    const entry = point2020(values, 20);
    entry.lonDM = '东经112°12.9′';
    entry.lon = 112.215;
    expectKeyword('公告转录与锁定值不符', () => authority({ sources: values }));
  });

  it('@m1 rejects a 2020 row 8 name changed', () => {
    const values = cloneSources();
    point2020(values, 8).name = '广金北三岛';
    expectKeyword('公告转录与锁定值不符', () => authority({ sources: values }));
  });

  it('@m1 rejects a duplicate 2020 row seq', () => {
    const values = cloneSources();
    point2020(values, 2).seq = 13;
    expectKeyword('序号不连续', () => authority({ sources: values }));
  });

  it('@m1 rejects a duplicate 2020 row name', () => {
    const values = cloneSources();
    point2020(values, 3).name = point2020(values, 2).name;
    expectKeyword('名称重复', () => authority({ sources: values }));
  });

  it('@m1 rejects a malformed 2020 row latDM', () => {
    const values = cloneSources();
    point2020(values, 13).latDM = '北纬8°60.0′';
    expectKeyword('度分格式错误', () => authority({ sources: values }));
  });

  it('@m1 rejects a malformed 2020 row lonDM', () => {
    const values = cloneSources();
    point2020(values, 13).lonDM = 'E112°15.4′';
    expectKeyword('度分格式错误', () => authority({ sources: values }));
  });

  it('@m1 rejects a non-https 2020 table url', () => {
    const values = cloneSources();
    announcementSource(values, 'mnr-mca-2020-scs-names').table!.url = 'http://www.gov.cn/x';
    expectKeyword('来源 url 须为国家机关官网 https 链接', () => authority({ sources: values }));
  });

  it('@m1 rejects a non-government 2020 crossCheck url', () => {
    const values = cloneSources();
    announcementSource(values, 'mnr-mca-2020-scs-names').crossCheck!.url = 'https://example.com/x';
    expectKeyword('来源 url 须为国家机关官网 https 链接', () => authority({ sources: values }));
  });

  it('@m1 rejects a wikisource cgnc-1983 url', () => {
    const values = cloneSources();
    const source = values.sources.find((item) => item.id === 'cgnc-1983-scs-names');
    if (!source || source.kind !== 'names') throw new Error('缺少 1983 名称来源');
    source.url = 'https://zh.wikisource.org/x';
    expectKeyword('不得以维基类网站为来源', () => authority({ sources: values }));
  });

  it('@m1 rejects malformed 2020 table, crossCheck and names sha256', () => {
    const tableValues = cloneSources();
    announcementSource(tableValues, 'mnr-mca-2020-scs-names').table!.sha256 = 'xyz';
    expectKeyword('sha256 格式错误', () => authority({ sources: tableValues }));

    const crossValues = cloneSources();
    announcementSource(crossValues, 'mnr-mca-2020-scs-names').crossCheck!.sha256 = 'xyz';
    expectKeyword('sha256 格式错误', () => authority({ sources: crossValues }));

    const namesValues = cloneSources();
    const names = namesValues.sources.find((item) => item.id === 'cgnc-1983-scs-names');
    if (!names || names.kind !== 'names') throw new Error('缺少 1983 名称来源');
    names.textSha256 = 'xyz';
    expectKeyword('sha256 格式错误', () => authority({ sources: namesValues }));
  });

  it('@m1 rejects an incomplete standard-map source url', () => {
    const values = cloneSources();
    standardMapSource(values).url = 'https://example.com/';
    expectKeyword('标准地图来源登记不完整', () => authority({ sources: values }));
  });

  it('@m1 rejects an empty standard-map readout list', () => {
    const values = cloneSources();
    standardMapSource(values).readouts = [];
    expectKeyword('标准地图来源登记不完整', () => authority({ sources: values }));
  });

  it('@m1 rejects a crossCheck review record that disagrees with the readout', () => {
    const root = makeRoot();
    const map = standardMapSource(sources);
    copy(map.review, root);
    if (!map.crossCheckReview) throw new Error('缺少交叉复核文件');
    copy(map.crossCheckReview, root);
    const reviewPath = join(root, map.crossCheckReview);
    const review = JSON.parse(readFileSync(reviewPath, 'utf8')) as {
      result: Record<string, unknown>;
    };
    review.result['东沙岛'] = [0, 0];
    writeFileSync(reviewPath, `${JSON.stringify(review)}\n`);
    const issues = checkIslandSourceFiles(sources, root);
    expect(
      issues.some((issue) => issue.message.includes('与复核记录不符')),
      issues.map((issue) => issue.message).join('\n'),
    ).toBe(true);
  });

  it.each(REQUIRED_ISLANDS.map((entry) => [entry.id, entry.name] as const))(
    '@m1 rejects a missing required island %s',
    (id, name) => {
      const values = structuredClone(islands).filter((entry) => entry.id !== id);
      expectKeyword(`必备岛屿缺失：${name}（${id}）`, () => authority({ islands: values }));
    },
  );

  it('@m1 rejects a huangyan name that is the archipelago standard name', () => {
    const values = structuredClone(islands);
    island(values, 'huangyan-dao').name = '中沙群岛';
    expectKeyword('必备岛屿名称须为 黄岩岛', () => authority({ islands: values }));
  });

  it('@m1 rejects a zengmu entry without the required archipelago', () => {
    const values = structuredClone(islands);
    delete island(values, 'zengmu-ansha').archipelago;
    expectKeyword('必备岛屿群岛归属须为 南沙群岛', () => authority({ islands: values }));
  });

  it('@m1 rejects a yongxing entry with the wrong archipelago', () => {
    const values = structuredClone(islands);
    island(values, 'yongxing-dao').archipelago = '南沙群岛';
    expectKeyword('必备岛屿群岛归属须为 西沙群岛', () => authority({ islands: values }));
  });

  it('@m1 rejects a chiwei entry tagged with a South China Sea archipelago', () => {
    const values = structuredClone(islands);
    island(values, 'chiwei-yu').archipelago = '东沙群岛';
    expectKeyword('必备岛屿不得标南海群岛归属', () => authority({ islands: values }));
  });

  it('@m1 rejects a baseline declaration placed inside sources', () => {
    const root = writeIslandSourcesYaml((data) => {
      const declaration = data.baselineDeclarations.shift();
      if (declaration === undefined) throw new Error('缺少基线声明');
      data.sources.push(declaration);
    });
    expect(() => loadIslandSources(root)).toThrow(/baselineDeclarations/);
  });

  it('@m1 rejects a baseline declaration not registered as prc-baselines', () => {
    const root = writeIslandSourcesYaml((data) => {
      const declaration = data.baselineDeclarations[0];
      if (!isRecord(declaration)) throw new Error('缺少基线声明');
      declaration.dataset = 'wikidata';
    });
    expect(() => loadIslandSources(root)).toThrow(/prc-baselines/);
  });

  it('@m1 rejects missing standardMapReadouts', () => {
    const root = writeIslandSourcesYaml((data) => {
      delete data.standardMapReadouts;
    });
    expect(() => loadIslandSources(root)).toThrow(/standardMapReadouts/);
  });

  it('@m1 rejects a huangyan entry whose standard name is missing', () => {
    const values = cloneSources();
    values.standardNames = values.standardNames.filter((entry) => entry.name !== '黄岩岛');
    expectKeyword('不是登记的中国标准地名', () => authority({ sources: values }));
  });
});

function standardMapSourceById(values: IslandSourcesFile, id: string) {
  const source = values.sources.find((item) => item.id === id);
  if (!source || source.kind !== 'standard-map') throw new Error(`缺少标准地图来源 ${id}`);
  return source;
}

function readout(values: IslandSourcesFile, id: string, name: string) {
  const entry = standardMapSourceById(values, id).readouts.find((item) => item.name === name);
  if (!entry) throw new Error(`缺少读数 ${name}`);
  return entry;
}

const STANDARD_MAP_POINTS = [
  ['yongxing-dao', 'bzdt-gs2023-2767-scs-inset', '永兴岛'],
  ['zengmu-ansha', 'bzdt-gs2023-2767-scs-inset', '曾母暗沙'],
  ['taiwan-dao', 'bzdt-gs2023-2767-taiwan', '台湾岛'],
  ['penghu-liedao', 'bzdt-gs2023-2767-taiwan', '澎湖列岛'],
] as const;

describe('@m1 TR-18 standard-map points (永兴岛、曾母暗沙、台湾岛、澎湖列岛)', () => {
  it('@m1 locks 台湾岛 and 澎湖列岛 to CN-TW and accepts the real points on synthetic faces', () => {
    expect(ISLAND_PROVINCE_LOCKS).toEqual({ 'taiwan-dao': 'CN-TW', 'penghu-liedao': 'CN-TW' });
    expect(checkIslandProvinceLocks(islands, SYNTHETIC_PROVINCES)).toEqual([]);
  });

  it.each(STANDARD_MAP_POINTS)(
    '@m1 %s is a verified:false standard-map point equal to its readout',
    (id, sourceId, name) => {
      const entry = island(islands, id);
      expect(entry.pointKind).toBe('standard-map');
      expect(entry.verified).toBe(false);
      expect(entry.pointName).toBe(name);
      expect(entry.pointRef).toEqual({ source: sourceId, name });
      const value = readout(sources, sourceId, name);
      expect(entry.point).toEqual([value.lon, value.lat]);
    },
  );

  it.each(STANDARD_MAP_POINTS)('@m1 rejects a deleted %s point', (id) => {
    const values = structuredClone(islands);
    delete island(values, id).point;
    expectKeyword('必备岛屿缺少代表点', () => authority({ islands: values }));
  });

  it.each(STANDARD_MAP_POINTS)('@m1 rejects a renamed %s point', (id, _sourceId, name) => {
    const values = structuredClone(islands);
    island(values, id).pointName = `${name}X`;
    expectKeyword(`代表点须为 ${name}`, () => authority({ islands: values }));
  });

  it.each(STANDARD_MAP_POINTS)('@m1 rejects a renamed %s entry', (id, _sourceId, name) => {
    const values = structuredClone(islands);
    island(values, id).name = `${name}X`;
    expectKeyword(`必备岛屿名称须为 ${name}`, () => authority({ islands: values }));
  });

  it.each(STANDARD_MAP_POINTS)(
    '@m1 rejects a %s pointRef that names another readout',
    (id, sourceId) => {
      const values = structuredClone(islands);
      const other = STANDARD_MAP_POINTS.find((item) => item[1] === sourceId && item[0] !== id)!;
      island(values, id).pointRef = { source: sourceId, name: other[2] };
      expectKeyword('读数', () => authority({ islands: values }));
    },
  );

  it.each(STANDARD_MAP_POINTS)('@m1 rejects a %s point that drifts from its readout', (id) => {
    const values = structuredClone(islands);
    island(values, id).point![0] += 0.01;
    expectKeyword('与标准地图读数不符', () => authority({ islands: values }));
  });

  it.each(STANDARD_MAP_POINTS)(
    '@m1 rejects a %s readout whose GS(2020)4628 cross value is beyond the threshold',
    (_id, sourceId, name) => {
      const values = cloneSources();
      const value = readout(values, sourceId, name);
      // 纬度 0.05° ≈ 5.6 km，超过 STANDARD_MAP_CROSSCHECK_MAX_KM。
      value.crossCheck = [value.lon, value.lat + 0.05];
      expect(STANDARD_MAP_CROSSCHECK_MAX_KM).toBe(5);
      expectKeyword(`超过 ${STANDARD_MAP_CROSSCHECK_MAX_KM} km`, () =>
        authority({ sources: values }),
      );
    },
  );

  it.each(STANDARD_MAP_POINTS)(
    '@m1 rejects a wrong %s readout (point and readout moved together beyond the cross value)',
    (id, sourceId, name) => {
      const values = cloneSources();
      const value = readout(values, sourceId, name);
      value.lat += 0.1;
      const islandValues = structuredClone(islands);
      island(islandValues, id).point = [value.lon, value.lat];
      expectKeyword('超过 5 km', () => authority({ islands: islandValues, sources: values }));
    },
  );

  it.each(STANDARD_MAP_POINTS)(
    '@m1 rejects a %s readout without a cross value',
    (_id, sourceId, name) => {
      const values = cloneSources();
      delete readout(values, sourceId, name).crossCheck;
      expectKeyword('标准地图读数须有交叉读数', () => authority({ sources: values }));
    },
  );

  it('@m1 rejects a standard-map source without a crossCheck review', () => {
    const values = cloneSources();
    delete standardMapSourceById(values, 'bzdt-gs2023-2767-taiwan').crossCheckReview;
    expectKeyword('交叉复核记录', () => authority({ sources: values }));
  });

  it.each(STANDARD_MAP_POINTS)(
    '@m1 rejects a %s review record that disagrees with the readout',
    (_id, sourceId, name) => {
      const root = makeRoot();
      const map = standardMapSourceById(sources, sourceId);
      copy(map.review, root);
      copy(map.crossCheckReview!, root);
      const reviewPath = join(root, map.review);
      const review = JSON.parse(readFileSync(reviewPath, 'utf8')) as {
        result: Record<string, [number, number]>;
      };
      review.result[name] = [review.result[name]![0] + 0.001, review.result[name]![1]];
      writeFileSync(reviewPath, `${JSON.stringify(review)}\n`);
      const issues = checkIslandSourceFiles(
        { ...sources, sources: [map] },
        root,
      );
      expect(issues.map((issue) => issue.message)).toContain('与复核记录不符');
    },
  );

  it('@m1 rejects a standard name whose standard-map source has no such readout', () => {
    const values = cloneSources();
    standardMapSourceById(values, 'bzdt-gs2023-2767-taiwan').readouts = standardMapSourceById(
      values,
      'bzdt-gs2023-2767-taiwan',
    ).readouts.filter((item) => item.name !== '澎湖列岛');
    expectKeyword('标准地名在来源中找不到', () => authority({ sources: values }));
  });

  it('@m1 rejects a 台湾岛 point that falls outside the country face and the SCS display ring', () => {
    const values = structuredClone(islands);
    island(values, 'taiwan-dao').point = [123.0, 23.7];
    expectKeyword('不在中国面或南海断续线展示范围内', () => authority({ islands: values }));
  });

  it.each([
    ['taiwan-dao', [118.1, 24.5], 'CN-FJ'],
    ['penghu-liedao', [118.35, 24.45], 'CN-FJ'],
    ['taiwan-dao', [123.0, 23.7], '无'],
    ['penghu-liedao', [119.0, 23.0], '无'],
  ] as const)(
    '@m1 rejects %s moved to %j (in %s, not CN-TW)',
    (id, coordinates, actual) => {
      const values = structuredClone(islands);
      island(values, id).point = [coordinates[0], coordinates[1]];
      const issues = checkIslandProvinceLocks(values, SYNTHETIC_PROVINCES);
      expect(issues.map((issue) => issue.message)).toEqual([
        `代表点须在 CN-TW 面内（实际：${actual}）`,
      ]);
    },
  );

  it.each(['taiwan-dao', 'penghu-liedao'])(
    '@m1 rejects a %s point whose province lock is switched to CN-FJ',
    (id) => {
      const issues = checkIslandProvinceLocks(islands, SYNTHETIC_PROVINCES, {
        ...ISLAND_PROVINCE_LOCKS,
        [id]: 'CN-FJ',
      });
      expect(issues.map((issue) => issue.message)).toEqual([
        '代表点须在 CN-FJ 面内（实际：CN-TW）',
      ]);
    },
  );

  it.each(['taiwan-dao', 'penghu-liedao'])(
    '@m1 rejects a deleted or missing %s for the province lock',
    (id) => {
      const missing = structuredClone(islands).filter((entry) => entry.id !== id);
      expect(checkIslandProvinceLocks(missing, SYNTHETIC_PROVINCES)).toHaveLength(1);
      const noPoint = structuredClone(islands);
      delete island(noPoint, id).point;
      expect(checkIslandProvinceLocks(noPoint, SYNTHETIC_PROVINCES)[0]!.message).toContain(
        '省级锁定岛屿缺少代表点',
      );
    },
  );

  it('@m1 rejects province locks when the CN-TW face is missing', () => {
    expect(checkIslandProvinceLocks(islands, [SYNTHETIC_FJ]).map((i) => i.message)).toEqual([
      '省级面缺失：CN-TW',
      '省级面缺失：CN-TW',
    ]);
  });
});

describe('@m1 scsDisplayRing', () => {
  const ring = scsDisplayRing(dash9, baselinesData);
  const display = polygon([ring]);

  it.each([
    [116.6813, 20.7529],
    [112.256667, 8.866667],
    [112.3375, 16.834167],
    [117.718333, 15.121667],
    [112.3323, 16.7919],
    [112.0718, 3.8148],
  ])('@m1 contains [%s, %s]', (lon, lat) => {
    expect(booleanPointInPolygon(point([lon, lat]), display)).toBe(true);
  });

  it.each([
    [118.7, 9.8],
    [120.98, 14.6],
    [108.22, 16.07],
    [109.46, 12.9],
    [116.07, 5.98],
    [114.9, 4.9],
    [108.2, 3.9],
  ])('@m1 excludes [%s, %s]', (lon, lat) => {
    expect(booleanPointInPolygon(point([lon, lat]), display)).toBe(false);
  });
});
