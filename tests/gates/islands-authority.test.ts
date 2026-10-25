import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { booleanPointInPolygon, point, polygon } from '@turf/turf';
import { afterEach, describe, expect, it } from 'vitest';
import { parse as parseYaml, stringify as stringifyYaml } from 'yaml';
import { loadDash9, loadIslands } from '../../scripts/lib/basemap';
import { loadBaselines } from '../../scripts/lib/baselines';
import {
  checkIslandAuthority,
  checkIslandSourceFiles,
  loadIslandSources,
  scsDisplayRing,
  type IslandSourcesFile,
} from '../../scripts/lib/island-sources';
import { ROOT_DIR } from '../../scripts/lib/io';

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
    country: [],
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
});

describe('@m1 scsDisplayRing', () => {
  const ring = scsDisplayRing(dash9, baselinesData);
  const display = polygon([ring]);

  it.each([
    [116.6813, 20.7529],
    [112.256667, 8.866667],
    [112.3375, 16.834167],
    [117.718333, 15.121667],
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
