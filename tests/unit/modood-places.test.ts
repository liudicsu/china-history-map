import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  MCA_NAMES_COUNTY_COUNT,
  MCA_NAMES_DATASET,
  MODOOD_DATASET,
  MODOOD_TAG,
  readMcaNamesPin,
  readModoodPin,
  runModoodFetch,
} from '../../scripts/fetch/modood';
import {
  MODERN_ADMIN_BOUNDARY_NOTICE,
  buildAdm2NameIndex,
  buildAmbiguousModernPinyinKeys,
  buildPlacesAndCrosswalk,
  chineseNameToAdm2Key,
  collectModoodCodes,
  crosswalkToCsv,
  immediateParentCode,
  levelOf,
  matchAdm2Block,
  padModoodCode,
  resolveParentCode,
  type Adm2Block,
} from '../../scripts/build/places';
import { AI_NOTICE_TEXT, MODERN_ADMIN_BOUNDARY_NOTICE as UI_NOTICE } from '../../src/app/AiNotice';
import { ROOT_DIR } from '../../scripts/lib/io';

const workRoots: string[] = [];
afterEach(() => {
  while (workRoots.length > 0) {
    const root = workRoots.pop();
    if (root) rmSync(root, { recursive: true, force: true });
  }
});

function tempRoot(): string {
  const root = mkdtempSync(join(tmpdir(), 'modood-'));
  workRoots.push(root);
  return root;
}

describe('modood / mca-names pins', () => {
  it('readModoodPin reads committed ARCHIVE.json', async () => {
    const pin = await readModoodPin(ROOT_DIR);
    expect(pin.dataset).toBe(MODOOD_DATASET);
    expect(pin.tag).toBe(MODOOD_TAG);
    expect(pin.license).toBe('WTFPL');
    expect(pin.files.map((f) => f.file).sort()).toEqual(
      ['LICENSE', 'areas.csv', 'cities.csv', 'provinces.csv'].sort(),
    );
    for (const f of pin.files) {
      expect(f.sha256).toMatch(/^[a-f0-9]{64}$/);
      expect(f.bytes).toBeGreaterThan(0);
    }
  });

  it('readMcaNamesPin locks 2024 county count 2846', async () => {
    const pin = await readMcaNamesPin(ROOT_DIR);
    expect(pin.dataset).toBe(MCA_NAMES_DATASET);
    expect(pin.countyCount).toBe(MCA_NAMES_COUNTY_COUNT);
    expect(pin.license).toBe('CC0-1.0');
    expect(pin.sha256).toMatch(/^[a-f0-9]{64}$/);
  });

  it('runModoodFetch fails when pin sha mismatches local seed bytes', async () => {
    const root = tempRoot();
    const modoodArch = {
      dataset: 'modood',
      tag: '2.7.0',
      commit: '6fb5380de7e6c961869dcd1629df4adc088fa9bb',
      license: 'WTFPL',
      files: [
        {
          file: 'areas.csv',
          url: 'https://example.invalid/areas.csv',
          sha256: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
          bytes: 4,
        },
      ],
    };
    const mcaArch = JSON.parse(
      readFileSync(join(ROOT_DIR, 'data-src/admin/mca-names/ARCHIVE.json'), 'utf8'),
    );
    mkdirSync(join(root, 'data-src/admin/modood'), { recursive: true });
    mkdirSync(join(root, 'data-src/admin/mca-names'), { recursive: true });
    writeFileSync(
      join(root, 'data-src/admin/modood/ARCHIVE.json'),
      `${JSON.stringify(modoodArch)}\n`,
    );
    writeFileSync(
      join(root, 'data-src/admin/mca-names/ARCHIVE.json'),
      `${JSON.stringify(mcaArch)}\n`,
    );
    mkdirSync(join(root, 'data-src/fetch-frozen/modood'), { recursive: true });
    writeFileSync(join(root, 'data-src/fetch-frozen/modood/areas.csv'), 'nope');
    await expect(
      runModoodFetch({
        rootDir: root,
        fetchImpl: async () => {
          throw new Error('network disabled');
        },
        log: () => {},
      }),
    ).rejects.toThrow();
  });
});

describe('GB parent walk-up and modood code padding', () => {
  it('padModoodCode expands 2/4-digit codes to 6 digits', () => {
    expect(padModoodCode('11')).toBe('110000');
    expect(padModoodCode('1101')).toBe('110100');
    expect(padModoodCode('110101')).toBe('110101');
    expect(padModoodCode('4100')).toBe('410000');
    expect(collectModoodCodes([{ code: '11' }, { code: '1101' }, { code: '110101' }])).toEqual(
      new Set(['110000', '110100', '110101']),
    );
  });

  it('levelOf treats 429000 as prefecture bucket, not province', () => {
    expect(levelOf('420000')).toBe('province');
    expect(levelOf('429000')).toBe('prefecture');
    expect(levelOf('110100')).toBe('prefecture');
    expect(levelOf('110101')).toBe('county');
    expect(immediateParentCode('429000')).toBe('420000');
    expect(immediateParentCode('110101')).toBe('110100');
  });

  it('resolveParentCode skips missing 市辖区 / 省直辖虚拟码', () => {
    const known = new Set(['110000', '110101', '410000', '419001', '420000', '429004']);
    expect(resolveParentCode('110101', known)).toBe('110000');
    expect(resolveParentCode('419001', known)).toBe('410000');
    expect(resolveParentCode('429004', known)).toBe('420000');
    expect(resolveParentCode('110000', known)).toBe('');
  });

  it('synthetic 北京东城 + 河南济源: parents and modood codeSource', () => {
    const mcaText = ['110000 北京市', '110101 东城区', '410000 河南省', '419001 济源市'].join('\n');
    // modood-style short codes (provinces 2-digit, cities 4-digit, areas 6-digit)
    const result = buildPlacesAndCrosswalk({
      mcaText,
      modoodProvinces: [
        { code: '11', name: '北京市' },
        { code: '41', name: '河南省' },
      ],
      modoodCities: [{ code: '1101', name: '市辖区', provinceCode: '11' }],
      modoodAreas: [
        { code: '110101', name: '东城区', cityCode: '1101', provinceCode: '11' },
        { code: '419001', name: '济源市', cityCode: '4190', provinceCode: '41' },
      ],
      adm2Blocks: [],
      expectedCountyCount: 2,
    });

    const beijing = result.places.find((p) => p.gbCode === '110000');
    const dongcheng = result.places.find((p) => p.gbCode === '110101');
    const henan = result.places.find((p) => p.gbCode === '410000');
    const jiyuan = result.places.find((p) => p.gbCode === '419001');

    expect(beijing?.codeSource).toBe('modood@2.7.0');
    expect(beijing?.codeYear).toBe(2023);
    expect(dongcheng?.parentId).toBe('place:cn-110000');
    expect(jiyuan?.parentId).toBe('place:cn-410000');
    expect(henan?.parentId).toBeNull();

    const tree = result.tree as {
      provinces: {
        gbCode: string;
        counties: { gbCode: string }[];
        prefectures: unknown[];
      }[];
    };
    const bj = tree.provinces.find((p) => p.gbCode === '110000');
    expect(bj?.prefectures).toEqual([]);
    expect(bj?.counties.map((c) => c.gbCode)).toEqual(['110101']);
    const hn = tree.provinces.find((p) => p.gbCode === '410000');
    expect(hn?.counties.map((c) => c.gbCode)).toEqual(['419001']);

    const bjRow = result.crosswalk.find((r) => r.gbCode === '110000');
    expect(bjRow?.note).not.toMatch(/modood 2\.7\.0 无此码/);
    expect(crosswalkToCsv(result.crosswalk)).toContain('modood@2.7.0');
  });

  it('ADM2: unique pinyin match writes shape; ambiguous / missing stay empty', () => {
    const blocks: Adm2Block[] = [
      {
        shapeId: 'ID-JIYUAN',
        shapeName: 'Jiyuanshi',
        boundaryYear: 2017,
        source: 'geoboundaries-chn-adm2',
        license: 'PDDL-1.0',
      },
      {
        shapeId: 'ID-YIXIAN-A',
        shapeName: 'Yixian',
        boundaryYear: 2017,
        source: 'geoboundaries-chn-adm2',
        license: 'PDDL-1.0',
      },
      {
        shapeId: 'ID-YIXIAN-B',
        shapeName: 'Yixian',
        boundaryYear: 2017,
        source: 'geoboundaries-chn-adm2',
        license: 'PDDL-1.0',
      },
    ];
    expect(chineseNameToAdm2Key('济源市')).toBe('jiyuanshi');
    const index = buildAdm2NameIndex(blocks);
    expect(matchAdm2Block('419001', '济源市', 'county', index)).toMatchObject({
      reason: 'matched',
      block: { shapeId: 'ID-JIYUAN', shapeName: 'Jiyuanshi' },
    });
    expect(matchAdm2Block('130628', '易县', 'county', index).reason).toBe('ambiguous-shape-name');
    expect(matchAdm2Block('110101', '东城区', 'county', index).reason).toBe('no-unique-match');
    expect(matchAdm2Block('710101', '某区', 'county', index).reason).toBe('sensitive-skip');
    expect(matchAdm2Block('410000', '河南省', 'province', index).reason).toBe('non-county');

    const result = buildPlacesAndCrosswalk({
      mcaText: ['410000 河南省', '419001 济源市', '130000 河北省', '130628 易县'].join('\n'),
      modoodProvinces: [
        { code: '41', name: '河南省' },
        { code: '13', name: '河北省' },
      ],
      modoodCities: [],
      modoodAreas: [
        { code: '419001', name: '济源市' },
        { code: '130628', name: '易县' },
      ],
      adm2Blocks: blocks,
      expectedCountyCount: 2,
    });
    const jiyuan = result.crosswalk.find((r) => r.gbCode === '419001');
    const yixian = result.crosswalk.find((r) => r.gbCode === '130628');
    const henan = result.crosswalk.find((r) => r.gbCode === '410000');
    expect(jiyuan?.adm2ShapeId).toBe('ID-JIYUAN');
    expect(jiyuan?.adm2ShapeName).toBe('Jiyuanshi');
    expect(result.places.find((p) => p.gbCode === '419001')?.adm2ShapeId).toBe('ID-JIYUAN');
    expect(yixian?.adm2ShapeId).toBe('');
    expect(henan?.adm2ShapeId).toBe('');
    expect(result.adm2MatchStats.matched).toBe(1);
    expect(result.adm2MatchStats.ambiguous).toBe(1);
  });

  it('ADM2: 盐山县 + 铅山县 share Yanshanxian pinyin → both stay empty', () => {
    expect(chineseNameToAdm2Key('盐山县')).toBe('yanshanxian');
    expect(chineseNameToAdm2Key('铅山县')).toBe('yanshanxian');
    const blocks: Adm2Block[] = [
      {
        shapeId: 'ID-YANSHAN',
        shapeName: 'Yanshanxian',
        boundaryYear: 2017,
        source: 'geoboundaries-chn-adm2',
        license: 'PDDL-1.0',
      },
      {
        shapeId: 'ID-JIYUAN',
        shapeName: 'Jiyuanshi',
        boundaryYear: 2017,
        source: 'geoboundaries-chn-adm2',
        license: 'PDDL-1.0',
      },
    ];
    const index = buildAdm2NameIndex(blocks);
    const keys = buildAmbiguousModernPinyinKeys([
      { name: '盐山县', level: 'county' },
      { name: '铅山县', level: 'county' },
      { name: '济源市', level: 'county' },
    ]);
    expect(keys.has('yanshanxian')).toBe(true);
    expect(keys.has('jiyuanshi')).toBe(false);
    expect(matchAdm2Block('130925', '盐山县', 'county', index, keys).reason).toBe(
      'ambiguous-modern-pinyin',
    );
    expect(matchAdm2Block('361124', '铅山县', 'county', index, keys).reason).toBe(
      'ambiguous-modern-pinyin',
    );
    expect(matchAdm2Block('419001', '济源市', 'county', index, keys)).toMatchObject({
      reason: 'matched',
      block: { shapeId: 'ID-JIYUAN' },
    });

    const result = buildPlacesAndCrosswalk({
      mcaText: [
        '130000 河北省',
        '130925 盐山县',
        '360000 江西省',
        '361124 铅山县',
        '410000 河南省',
        '419001 济源市',
      ].join('\n'),
      modoodProvinces: [
        { code: '13', name: '河北省' },
        { code: '36', name: '江西省' },
        { code: '41', name: '河南省' },
      ],
      modoodCities: [],
      modoodAreas: [
        { code: '130925', name: '盐山县' },
        { code: '361124', name: '铅山县' },
        { code: '419001', name: '济源市' },
      ],
      adm2Blocks: blocks,
      expectedCountyCount: 3,
    });
    const yanshan = result.crosswalk.find((r) => r.gbCode === '130925');
    const qianshan = result.crosswalk.find((r) => r.gbCode === '361124');
    const jiyuan = result.crosswalk.find((r) => r.gbCode === '419001');
    expect(yanshan?.adm2ShapeId).toBe('');
    expect(qianshan?.adm2ShapeId).toBe('');
    expect(yanshan?.note).toMatch(/今政区县级去调拼音不唯一/);
    expect(qianshan?.note).toMatch(/今政区县级去调拼音不唯一/);
    expect(jiyuan?.adm2ShapeId).toBe('ID-JIYUAN');
    expect(result.places.find((p) => p.gbCode === '130925')?.adm2ShapeId).toBeUndefined();
    expect(result.adm2MatchStats.ambiguousModernPinyin).toBe(2);
    expect(result.adm2MatchStats.matched).toBe(1);
    expect(result.adm2MatchStats.duplicateShapeId).toBe(0);
  });

  it('ADM2 safety net: identical shapeId on two unique names clears both rows', () => {
    const blocks: Adm2Block[] = [
      {
        shapeId: 'ID-SHARED',
        shapeName: 'Jiyuanshi',
        boundaryYear: 2017,
        source: 'geoboundaries-chn-adm2',
        license: 'PDDL-1.0',
      },
      {
        shapeId: 'ID-SHARED',
        shapeName: 'Zhengdingxian',
        boundaryYear: 2017,
        source: 'geoboundaries-chn-adm2',
        license: 'PDDL-1.0',
      },
    ];
    const result = buildPlacesAndCrosswalk({
      mcaText: ['410000 河南省', '419001 济源市', '130000 河北省', '130123 正定县'].join('\n'),
      modoodProvinces: [
        { code: '41', name: '河南省' },
        { code: '13', name: '河北省' },
      ],
      modoodCities: [],
      modoodAreas: [
        { code: '419001', name: '济源市' },
        { code: '130123', name: '正定县' },
      ],
      adm2Blocks: blocks,
      expectedCountyCount: 2,
    });
    expect(result.crosswalk.find((r) => r.gbCode === '419001')?.adm2ShapeId).toBe('');
    expect(result.crosswalk.find((r) => r.gbCode === '130123')?.adm2ShapeId).toBe('');
    expect(result.places.find((p) => p.gbCode === '419001')?.adm2ShapeId).toBeUndefined();
    expect(result.adm2MatchStats.matched).toBe(0);
    expect(result.adm2MatchStats.duplicateShapeId).toBe(2);
  });
});

describe('places / crosswalk optional live check', () => {
  const mcaPath = join(ROOT_DIR, 'data-raw/mca-names/2024.txt');
  const areasPath = join(ROOT_DIR, 'data-raw/modood/areas.csv');
  const citiesPath = join(ROOT_DIR, 'data-raw/modood/cities.csv');
  const provincesPath = join(ROOT_DIR, 'data-raw/modood/provinces.csv');
  const hasLocal =
    existsSync(mcaPath) &&
    existsSync(areasPath) &&
    existsSync(citiesPath) &&
    existsSync(provincesPath);

  it.runIf(hasLocal)('live data-raw: 2846 counties, Beijing/Jiyuan parents, padded modood', () => {
    const mcaText = readFileSync(mcaPath, 'utf8');
    const parseSimple = (path: string) =>
      readFileSync(path, 'utf8')
        .trim()
        .split(/\n/)
        .slice(1)
        .map((line) => {
          const cells = line.match(/("([^"]*)"|[^,]*)/g) ?? [];
          const code = (cells[0] ?? '').replace(/^"|"$/g, '');
          const name = (cells[1] ?? '').replace(/^"|"$/g, '');
          return { code, name };
        });
    const result = buildPlacesAndCrosswalk({
      mcaText,
      modoodAreas: parseSimple(areasPath),
      modoodCities: parseSimple(citiesPath),
      modoodProvinces: parseSimple(provincesPath),
      adm2Blocks: Array.from({ length: 2391 }, (_, i) => ({
        shapeId: `S${i}`,
        shapeName: `N${i}`,
        boundaryYear: 2017 as const,
        source: 'geoboundaries-chn-adm2' as const,
        license: 'PDDL-1.0' as const,
      })),
    });
    expect(result.places.filter((p) => p.level === 'county')).toHaveLength(2846);
    expect(result.places.find((p) => p.gbCode === '110101')?.parentId).toBe('place:cn-110000');
    expect(result.places.find((p) => p.gbCode === '419001')?.parentId).toBe('place:cn-410000');
    expect(result.places.find((p) => p.gbCode === '110000')?.codeSource).toBe('modood@2.7.0');
    expect(result.places.filter((p) => p.level === 'county' && p.parentId == null)).toHaveLength(0);
    const tree = result.tree as {
      provinces: { gbCode: string; counties: unknown[]; prefectures: unknown[] }[];
    };
    const bj = tree.provinces.find((p) => p.gbCode === '110000');
    expect(bj?.counties.length).toBeGreaterThan(0);
    expect(
      result.crosswalk.filter((r) => r.note.includes('modood 2.7.0 无此码')).length,
    ).toBeLessThan(50);
  });
});

describe('UI modern-admin notice', () => {
  it('AiNotice includes the exact 今界/名称 sentence', () => {
    expect(UI_NOTICE).toBe('今界为 2017 年近似，名称为 2024 年');
    expect(MODERN_ADMIN_BOUNDARY_NOTICE).toBe(UI_NOTICE);
    expect(AI_NOTICE_TEXT.endsWith(UI_NOTICE)).toBe(true);
    expect(AI_NOTICE_TEXT).toContain('不能据此宣称上游许可或授权已清');
  });

  it('gitignore hard-blocks fetch-frozen modood and mca-names', () => {
    const lines = readFileSync(join(ROOT_DIR, '.gitignore'), 'utf8').split('\n');
    expect(lines).toContain('data-src/fetch-frozen/modood/');
    expect(lines).toContain('data-src/fetch-frozen/mca-names/');
    for (const path of [
      'data-src/fetch-frozen/modood/areas.csv',
      'data-src/fetch-frozen/mca-names/2024.txt',
    ]) {
      const r = spawnSync('git', ['check-ignore', '-v', '--', path], {
        cwd: ROOT_DIR,
        encoding: 'utf8',
      });
      expect(r.status, path).toBe(0);
    }
  });
});

describe('default data:fetch order unchanged (modood --only only)', () => {
  it('default pipeline excludes modood/tgaz/cbdb', () => {
    const src = readFileSync(join(ROOT_DIR, 'scripts/fetch/index.ts'), 'utf8');
    const m = src.match(/if \(only === undefined\) \{([\s\S]*?)return;\n {2}\}/);
    expect(m).toBeTruthy();
    const block = m![1]!;
    const order = [
      'runWikisourceFetch',
      'runDdbcFetch',
      'runNaturalEarthFetch',
      'runGeoBoundariesFetch',
      'runChgisFetch',
    ];
    let last = -1;
    for (const name of order) {
      const idx = block.indexOf(name);
      expect(idx).toBeGreaterThan(last);
      last = idx;
    }
    expect(block).not.toMatch(/runModood/);
    expect(block).not.toMatch(/runTgaz/);
    expect(block).not.toMatch(/runCbdb/);
    expect(src).toMatch(/only === 'modood'/);
  });
});
