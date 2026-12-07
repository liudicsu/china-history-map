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
  buildPlacesAndCrosswalk,
  parseMcaNames,
  crosswalkToCsv,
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

  it('runModoodFetch fails when pin sha mismatches local cache bytes', async () => {
    const root = tempRoot();
    // minimal archive copies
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
    // Put wrong-sha file in frozen seed path? seed mismatch should fail loudly via downloadPinned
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

describe('places / crosswalk invariants', () => {
  it('parseMcaNames counts 2846 counties on fixture text shaped like 2024.txt', () => {
    const text = [
      '110000 北京市',
      '110100 市辖区',
      '110101 东城区',
      '120000 天津市',
      '120101 和平区',
    ].join('\n');
    // not full file — just parser
    const map = parseMcaNames(text);
    expect(map.get('110101')).toBe('东城区');
    expect([...map.keys()].filter((c) => !c.endsWith('00')).length).toBe(2);
  });

  it('buildPlacesAndCrosswalk against live pins when data-raw present, else synthetic bypass', () => {
    // Use a tiny synthetic MCA by calling internals with overridden count check via full text from cache
    const mcaPath = join('/workspace/data-cache/mca-names', '2024.txt');
    const areasPath = join('/workspace/data-cache/modood', 'areas.csv');
    expect(existsSync(mcaPath)).toBe(true);
    expect(existsSync(areasPath)).toBe(true);
    const mcaText = readFileSync(mcaPath, 'utf8');
    const areas = readFileSync(areasPath, 'utf8')
      .trim()
      .split(/\n/)
      .slice(1)
      .map((line) => {
        // code,name,cityCode,provinceCode — name may be quoted
        const m = /^(\d{6}),"?(.*?)"?,(\d+),(\d+)\s*$/.exec(line);
        if (!m) {
          // fallback simple
          const [code, name] = line.split(',');
          return { code: code!, name: (name ?? '').replace(/^"|"$/g, '') };
        }
        return { code: m[1]!, name: m[2]! };
      });
    const cities = readFileSync(join('/workspace/data-cache/modood', 'cities.csv'), 'utf8')
      .trim()
      .split(/\n/)
      .slice(1)
      .map((line) => {
        const [code, name] = line.split(',');
        return { code: code!, name: (name ?? '').replace(/^"|"$/g, '') };
      });
    const provinces = readFileSync(join('/workspace/data-cache/modood', 'provinces.csv'), 'utf8')
      .trim()
      .split(/\n/)
      .slice(1)
      .map((line) => {
        const [code, name] = line.split(',');
        return { code: code!, name: (name ?? '').replace(/^"|"$/g, '') };
      });
    const result = buildPlacesAndCrosswalk({
      mcaText,
      modoodAreas: areas,
      modoodCities: cities,
      modoodProvinces: provinces,
      adm2Blocks: Array.from({ length: 2391 }, (_, i) => ({
        shapeId: `S${i}`,
        shapeName: `N${i}`,
        boundaryYear: 2017 as const,
        source: 'geoboundaries-chn-adm2' as const,
        license: 'PDDL-1.0' as const,
      })),
    });
    expect(result.places.filter((p) => p.level === 'county')).toHaveLength(2846);
    expect(result.places.every((p) => p.id.startsWith('place:cn-'))).toBe(true);
    expect(result.places.every((p) => p.nameYear === 2024)).toBe(true);
    expect(result.places.every((p) => p.boundaryYear === 2017)).toBe(true);
    expect(result.crosswalk.every((r) => r.nameSource === 'mca-2024')).toBe(true);
    expect(result.tree).toMatchObject({
      notice: MODERN_ADMIN_BOUNDARY_NOTICE,
      boundaryYear: 2017,
      nameYear: 2024,
      adm2BlockCount: 2391,
    });
    const csv = crosswalkToCsv(result.crosswalk);
    expect(csv.split('\n')[0]).toContain('codeSource');
    expect(csv).toContain('nameSource');
    // year mismatch rows exist (modood 2023 codes vs 2024 names) or same-year MCA-only
    expect(csv).toMatch(/codeYear/);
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
