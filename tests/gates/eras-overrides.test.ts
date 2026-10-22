import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { EraTables } from '../../scripts/build/eras-lib';
import {
  applyEraOverrides,
  CHEN_YUAN_SHUORUN,
  loadBibliographyGroups,
  loadBibliographyIds,
  loadEraOverrides,
  validateEraNameOverrides,
  validateEraOverridesData,
  validateEraOverridesFile,
} from '../../scripts/build/eras-overrides';
import type { EraOverride } from '../../scripts/build/eras-overrides';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const bibliographyIds = loadBibliographyIds(repo);
const badDir = resolve(repo, 'tests/fixtures/bad/eras-overrides');

function validateBad(name: string) {
  return validateEraOverridesFile(resolve(badDir, name), bibliographyIds, repo);
}

describe('@m1 eras overrides', () => {
  it('@m1 ships an overrides file with data, pending only the was backfill from DDBC', () => {
    const result = loadEraOverrides(repo, bibliographyIds);
    const pending = result.issues.filter(
      (item) => !/patch-month 缺少 was（DDBC 原值）/.test(item.message),
    );
    expect(pending).toEqual([]);
    expect(result.overrides.length).toBeGreaterThan(0);
  });

  it('@m1 accepts one entry per operation plus the 朔闰表 citation form', () => {
    const result = validateEraOverridesFile(
      resolve(repo, 'tests/fixtures/good/eras-overrides.yaml'),
      bibliographyIds,
      repo,
    );
    expect(result.issues).toEqual([]);
    expect(result.overrides).toHaveLength(8);
    expect([...result.sourceIds]).toContain('zizhi-tongjian');
  });

  it('@m1 rejects duplicate ids', () => {
    expect(
      validateBad('duplicate-id.yaml')
        .issues.map((issue) => issue.message)
        .join('\n'),
    ).toMatch(/id 重复/);
  });

  it('@m1 rejects missing sources', () => {
    expect(
      validateBad('missing-sources.yaml')
        .issues.map((issue) => issue.message)
        .join('\n'),
    ).toMatch(/缺少 sources/);
  });

  it('@m1 rejects malformed textBasis', () => {
    expect(
      validateBad('bad-text-basis.yaml')
        .issues.map((issue) => issue.message)
        .join('\n'),
    ).toMatch(/textBasis 格式错误/);
  });

  it('@m1 rejects unknown operations', () => {
    expect(
      validateBad('unknown-op.yaml')
        .issues.map((issue) => issue.message)
        .join('\n'),
    ).toMatch(/未知 op/);
  });

  it('@m1 rejects year zero', () => {
    expect(
      validateBad('year-zero.yaml')
        .issues.map((issue) => issue.message)
        .join('\n'),
    ).toMatch(/不能为 0/);
  });

  it('@m1 rejects bibliography ids that do not exist', () => {
    expect(
      validateBad('unknown-bibliography.yaml')
        .issues.map((issue) => issue.message)
        .join('\n'),
    ).toMatch(/不在 bibliography/);
  });

  it('@m1 rejects add-era without a slug', () => {
    expect(
      validateBad('add-era-no-slug.yaml')
        .issues.map((issue) => issue.message)
        .join('\n'),
    ).toMatch(/需要 era\.slug/);
  });

  it('@m1 rejects add-era with a malformed slug', () => {
    expect(
      validateBad('add-era-bad-slug.yaml')
        .issues.map((issue) => issue.message)
        .join('\n'),
    ).toMatch(/需要 era\.slug/);
  });

  it('@m1 applies add-era as era:local-<slug> and ruler:local-<slug>', () => {
    const validation = validateEraOverridesFile(
      resolve(repo, 'tests/fixtures/good/eras-overrides.yaml'),
      bibliographyIds,
      repo,
    );
    expect(validation.issues).toEqual([]);
    const tables: EraTables = {
      regimes: [],
      rulers: [],
      eras: [],
      eraYears: [],
      eraNames: {},
      droppedProlepsis: 0,
      anchorGanzhiMismatch: 0,
      warnings: [],
    };
    const added = validation.overrides.filter((override) => override.op === 'add-era');
    const result = applyEraOverrides(tables, added);
    expect(result.issues).toEqual([]);
    expect(tables.eras.map((era) => era.id)).toContain('era:local-fake-jia-yuan');
    expect(tables.rulers.map((ruler) => ruler.id)).toContain('ruler:local-fake-jia-yuan');
  });

  const messages = (name: string) =>
    validateBad(name)
      .issues.map((issue) => issue.message)
      .join('\n');

  it('@m1 rejects a 朔闰表 citation without a page', () => {
    expect(messages('sha1-no-page.yaml')).toMatch(/朔闰表引文须有 page（1–242）/);
  });

  it('@m1 pins the 朔闰表 sha1 exactly (a different 40-hex hash fails)', () => {
    expect(CHEN_YUAN_SHUORUN.sha1).toBe('6b3c72dddde02d3f79cf255b424d62627d6a348a');
    expect(messages('sha1-wrong.yaml')).toMatch(/sha1 必须是勵耘書屋本/);
  });

  it('@m1 rejects a 朔闰表 locator without the pinned sha1', () => {
    expect(messages('shuorun-no-sha1.yaml')).toMatch(/sha1 必须是勵耘書屋本/);
  });

  it('@m1 rejects a 朔闰表 page outside 1–242', () => {
    expect(messages('shuorun-page-out-of-range.yaml')).toMatch(/page（1–242）/);
  });

  it('@m1 rejects pageVerified:false without textBasis', () => {
    expect(messages('page-unverified-no-text-basis.yaml')).toMatch(
      /pageVerified:false 的出处必须带 textBasis/,
    );
  });

  it('@m1 rejects patch-month with an empty set', () => {
    expect(messages('patch-month-empty-set.yaml')).toMatch(/patch-month 的 set 至少需要一个字段/);
  });

  it('@m1 rejects patch-era with an empty name', () => {
    expect(messages('patch-era-empty-name.yaml')).toMatch(/patch-era name 不能为空/);
  });

  it('@m1 rejects patch-month with an invalid date', () => {
    expect(messages('patch-month-bad-date.yaml')).toMatch(/patch-month firstDay 不是有效日期/);
  });

  it('@m1 rejects patch-month without was', () => {
    expect(messages('patch-month-missing-was.yaml')).toMatch(/patch-month 缺少 was/);
  });

  it('@m1 rejects patch-month whose was key set differs from set', () => {
    const text = messages('patch-month-was-key-mismatch.yaml');
    expect(text).toMatch(/patch-month was 缺少字段：lastDay/);
    expect(text).toMatch(/patch-month was 有多余字段：startFrom/);
  });

  it('@m1 rejects patch-month whose was equals set', () => {
    expect(messages('patch-month-was-same-as-set.yaml')).toMatch(
      /patch-month firstDay 的 was 与 set 相同，覆写无效/,
    );
    expect(messages('patch-month-was-same-as-set.yaml')).toMatch(
      /patch-month startFrom 的 was 与 set 相同，覆写无效/,
    );
  });

  it('@m1 rejects patch-month with an invalid was date', () => {
    expect(messages('patch-month-was-bad-date.yaml')).toMatch(
      /patch-month was firstDay 不是有效日期/,
    );
  });

  it('@m1 rejects patch-month whose was only emits the bad-date error', () => {
    const text = messages('patch-month-was-bad-date.yaml');
    expect(text).toMatch(/patch-month was firstDay 不是有效日期/);
    expect(text).not.toMatch(/was 与 set 相同/);
    expect(text).not.toMatch(/缺少字段|多余字段/);
  });

  it('@m1 rejects patch-month whose was is not an object (array or string)', () => {
    expect(messages('patch-month-was-array.yaml')).toMatch(/patch-month 缺少 was（DDBC 原值）/);
    expect(messages('patch-month-was-string.yaml')).toMatch(/patch-month 缺少 was（DDBC 原值）/);
  });

  it('@m1 rejects patch-month whose was date equals set by JDN but not spelling', () => {
    const result = validateEraOverridesData(
      {
        version: 1,
        overrides: [
          {
            id: 'patch-month-was-same-jdn',
            op: 'patch-month',
            reason: '合成测试：was 与 set 同日异写',
            sources: [
              {
                id: 'zizhi-tongjian',
                locator: '合成测试卷',
                textBasis: 'wikisource@7908334',
              },
            ],
            target: { monthId: 1 },
            was: { firstDay: '1-01-01' },
            set: { firstDay: '0001-01-01' },
          },
        ],
      },
      bibliographyIds,
    );
    expect(result.issues.map((issue) => issue.message).join('\n')).toMatch(
      /patch-month firstDay 的 was 与 set 相同，覆写无效/,
    );
  });

  it('@m1 rejects patch-month whose was startFrom is 0 or negative', () => {
    const text = messages('patch-month-was-startfrom-bounds.yaml');
    expect(text).toMatch(/patch-month was startFrom 必须是 ≥1 的整数/);
    expect(text.match(/was startFrom 必须是 ≥1 的整数/g)).toHaveLength(2);
  });

  it('@m1 rejects patch-month whose was yearNo is 0', () => {
    expect(messages('patch-month-was-yearno-zero.yaml')).toMatch(
      /patch-month was yearNo 必须是非零整数/,
    );
  });

  it('@m1 rejects renumber-year with year zero', () => {
    expect(messages('renumber-year-zero.yaml')).toMatch(/set\.yearNo 必须是非零整数/);
  });

  it('@m1 rejects add-months without months', () => {
    expect(messages('add-months-empty.yaml')).toMatch(/add-months 至少需要一个 months 条目/);
  });

  it('@m1 rejects add-months with month 13', () => {
    expect(messages('add-months-bad-month.yaml')).toMatch(/months\[0\]\.month 非法/);
  });

  it('@m1 rejects name-era with an empty set', () => {
    expect(messages('name-era-empty-set.yaml')).toMatch(/name-era 的 set 至少需要一个字段/);
  });

  it('@m1 rejects add-months with more than 999 months', () => {
    const months = Array.from({ length: 1000 }, () => ({
      yearNo: 1,
      month: 1,
      monthNameTrad: '正',
      firstDay: '0001-01-01',
      lastDay: '0001-01-29',
    }));
    const result = validateEraOverridesData(
      {
        version: 1,
        overrides: [
          {
            id: 'add-months-too-many',
            op: 'add-months',
            reason: '合成测试',
            sources: [
              {
                id: 'zizhi-tongjian',
                locator: '合成测试卷第八页',
                textBasis: 'wikisource@7908334',
              },
            ],
            target: { ddbcEraId: 999999 },
            months,
          },
        ],
      },
      bibliographyIds,
    );
    expect(result.issues.map((issue) => issue.message).join('\n')).toMatch(/最多 999 个月/);
  });

  it('@m1 rejects name-era when DDBC already names the era', () => {
    const issues = validateEraNameOverrides(
      [
        {
          id: 'name-era-existing',
          op: 'name-era',
          reason: 'test',
          sources: [],
          target: { ddbcEraId: 7 },
          set: { name: '新名' },
        },
      ],
      new Map([[7, { emperor_id: 3 }]]),
      new Map([[7, '旧名']]),
      new Map([[3, '旧帝']]),
    );
    expect(issues.map((issue) => issue.message).join('\n')).toMatch(/DDBC 已有，请改用 patch-era/);
  });

  it('@m1 rejects a gregorian add-era with leap flags', () => {
    expect(messages('add-era-gregorian-leap.yaml')).toMatch(
      /gregorian 年不能有 firstLeap\/lastLeap/,
    );
  });

  it('@m1 rejects renumber-year with a zero target.yearNo', () => {
    expect(messages('renumber-year-target-zero.yaml')).toMatch(/target\.yearNo 必须是非零整数/);
  });

  it('@m1 rejects add-months with a zero yearNo', () => {
    expect(messages('add-months-bad-yearno.yaml')).toMatch(/months\[0\]\.yearNo 必须是非零整数/);
  });

  it('@m1 add-era stores a simplified name and a traditional nameTrad', () => {
    const tables: EraTables = {
      regimes: [],
      rulers: [],
      eras: [],
      eraYears: [],
      eraNames: {},
      droppedProlepsis: 0,
      anchorGanzhiMismatch: 0,
      warnings: [],
    };
    const overrides: EraOverride[] = [
      {
        id: 'add-era-traditional-name',
        op: 'add-era',
        reason: 'test',
        sources: [],
        era: {
          slug: 'fake-min-guo',
          regimeId: 'regime:fake-min-guo',
          regimeName: '民國',
          rulerName: '大總統',
          name: '民國',
          kind: 'regnal',
          confidence: 'high',
        },
        years: [
          {
            ordinal: 1,
            y: 1912,
            firstMonth: 1,
            lastMonth: 12,
            firstDay: '1912-01-01',
            lastDay: '1912-12-31',
          },
        ],
      },
    ];
    const result = applyEraOverrides(tables, overrides);
    expect(result.issues).toEqual([]);
    const era = tables.eras.find((item) => item.id === 'era:local-fake-min-guo');
    expect(era?.name).toBe('民国');
    expect(tables.eraNames['era:local-fake-min-guo']).toMatchObject({ nameTrad: '民國' });
    expect(tables.regimes.find((item) => item.id === 'regime:fake-min-guo')).toMatchObject({
      name: '民国',
      nameTrad: '民國',
    });
    expect(tables.rulers.find((item) => item.id === 'ruler:local-fake-min-guo')).toMatchObject({
      name: '大总统',
      nameTrad: '大總統',
    });
  });

  it('@m1 patch-era with name 「乾祐」 updates nameTrad from the old DDBC 「乾佑」', () => {
    const tables: EraTables = {
      regimes: [],
      rulers: [],
      eras: [
        {
          id: 'era:ddbc-461',
          regimeId: 'regime:ddbc-63',
          rulerId: 'ruler:ddbc-461',
          kind: 'nianhao',
          name: '乾佑',
          startJdn: 0,
          endJdn: 0,
          startYear: 948,
          endYear: 950,
          firstYearNumber: 1,
          confidence: 'low',
          sources: [],
        },
      ],
      eraYears: [],
      eraNames: { 'era:ddbc-461': { nameTrad: '乾佑', altNames: [] } },
      droppedProlepsis: 0,
      anchorGanzhiMismatch: 0,
      warnings: [],
    };
    const overrides: EraOverride[] = [
      {
        id: 'patch-era-name-trad',
        op: 'patch-era',
        reason: 'test',
        sources: [],
        target: { ddbcEraId: 461 },
        set: { name: '乾祐' },
      },
    ];
    const result = applyEraOverrides(tables, overrides);
    expect(result.issues).toEqual([]);
    const era = tables.eras.find((item) => item.id === 'era:ddbc-461');
    expect(era?.name).toBe('乾祐');
    expect(tables.eraNames['era:ddbc-461']).toMatchObject({ nameTrad: '乾祐' });
  });

  it('@m1 patch-era with name 「後梁」 and rulerName 「後主」 stores simplified names', () => {
    const tables: EraTables = {
      regimes: [],
      rulers: [],
      eras: [
        {
          id: 'era:ddbc-999',
          regimeId: 'regime:ddbc-64',
          rulerId: 'ruler:ddbc-999',
          kind: 'nianhao',
          name: '开平',
          startJdn: 0,
          endJdn: 0,
          startYear: 907,
          endYear: 911,
          firstYearNumber: 1,
          confidence: 'low',
          sources: [],
        },
      ],
      eraYears: [],
      eraNames: { 'era:ddbc-999': { nameTrad: '開平', altNames: [] } },
      droppedProlepsis: 0,
      anchorGanzhiMismatch: 0,
      warnings: [],
    };
    const overrides: EraOverride[] = [
      {
        id: 'patch-era-synthetic',
        op: 'patch-era',
        reason: 'test',
        sources: [],
        target: { ddbcEraId: 999 },
        set: { name: '後梁', rulerName: '後主' },
      },
    ];
    const result = applyEraOverrides(tables, overrides);
    expect(result.issues).toEqual([]);
    const era = tables.eras.find((item) => item.id === 'era:ddbc-999');
    expect(era?.name).toBe('后梁');
    expect(tables.eraNames['era:ddbc-999']).toMatchObject({ nameTrad: '後梁' });
    expect(tables.rulers.find((item) => item.id === 'ruler:ddbc-999')).toMatchObject({
      name: '后主',
      nameTrad: '後主',
    });
  });

  it('@m1 add-era on an existing regime keeps the regime name and reports a mismatch', () => {
    const tables: EraTables = {
      regimes: [{ id: 'regime:fake-min-guo', name: '民国', nameTrad: '民國', ddbcDynastyId: null }],
      rulers: [],
      eras: [],
      eraYears: [],
      eraNames: {},
      droppedProlepsis: 0,
      anchorGanzhiMismatch: 0,
      warnings: [],
    };
    const overrides: EraOverride[] = [
      {
        id: 'add-era-existing-regime',
        op: 'add-era',
        reason: 'test',
        sources: [],
        era: {
          slug: 'fake-min-guo-2',
          regimeId: 'regime:fake-min-guo',
          regimeName: '中華民國',
          rulerName: '大總統',
          name: '民國',
          kind: 'regnal',
          confidence: 'high',
        },
        years: [
          {
            ordinal: 1,
            y: 1913,
            firstMonth: 1,
            lastMonth: 12,
            firstDay: '1913-01-01',
            lastDay: '1913-12-31',
          },
        ],
      },
    ];
    const result = applyEraOverrides(tables, overrides);
    expect(result.issues.map((issue) => issue.message).join('\n')).toMatch(
      /add-era 的 regimeName 与已有政权 regime:fake-min-guo 名称不符/,
    );
    expect(tables.regimes.find((item) => item.id === 'regime:fake-min-guo')).toMatchObject({
      name: '民国',
      nameTrad: '民國',
    });
  });
});

describe('@m1 eras overrides web sources (丁组)', () => {
  const webTestIds = new Set([
    'zizhi-tongjian',
    'npc-1949-guodu-jinian-jueyi',
    'npc-non-ding-group',
  ]);
  const webTestGroups = new Map([
    ['zizhi-tongjian', '丙'],
    ['npc-1949-guodu-jinian-jueyi', '丁'],
    ['npc-non-ding-group', '乙'],
  ]);
  const validateWebFixture = (relativePath: string) =>
    validateEraOverridesFile(resolve(repo, relativePath), webTestIds, repo, webTestGroups);
  const webMessages = (name: string) =>
    validateWebFixture(`tests/fixtures/bad/eras-overrides/${name}`)
      .issues.map((issue) => issue.message)
      .join('\n');

  it('@m1 loads bibliography groups from the real bibliography', () => {
    const groups = loadBibliographyGroups(repo);
    expect(groups.get('mca-xzqh')).toBe('丁');
    expect(groups.get('gongkai-ditu-guifan')).toBe('丁');
    expect(groups.get('zizhi-tongjian')).toBe('丙');
  });

  it('@m1 accepts a wikisource source plus a gov.cn web source in group 丁', () => {
    const result = validateWebFixture('tests/fixtures/good/eras-overrides/web-source.yaml');
    expect(result.issues).toEqual([]);
    expect(result.overrides).toHaveLength(1);
    expect([...result.sourceIds]).toContain('npc-1949-guodu-jinian-jueyi');
  });

  it('@m1 rejects a web source without accessed', () => {
    expect(webMessages('web-no-accessed.yaml')).toMatch(/网页出处需要 accessed（YYYY-MM-DD）/);
  });

  it('@m1 rejects a web source with an invalid accessed date', () => {
    expect(webMessages('web-bad-accessed.yaml')).toMatch(/accessed 不是有效日期（YYYY-MM-DD）/);
  });

  it('@m1 rejects a web source whose accessed is not a string', () => {
    expect(webMessages('web-accessed-number.yaml')).toMatch(/accessed 必须是 YYYY-MM-DD 字符串/);
  });

  it('@m1 rejects a web source that is not on a gov.cn host', () => {
    expect(webMessages('web-non-gov-host.yaml')).toMatch(/网页出处必须是政府网站域名（gov.cn）/);
  });

  const noVerbatimFields =
    /网页出处不能带 quote\/textBasis\/sha1\/page\/pageVerified（无法逐字核对）/;

  it('@m1 rejects a web source that carries a quote', () => {
    expect(webMessages('web-with-quote.yaml')).toMatch(noVerbatimFields);
  });

  it('@m1 rejects a web source that carries textBasis', () => {
    expect(webMessages('web-with-textbasis.yaml')).toMatch(noVerbatimFields);
  });

  it('@m1 rejects a web source that carries pageVerified', () => {
    expect(webMessages('web-with-pageverified.yaml')).toMatch(noVerbatimFields);
  });

  it('@m1 treats an uppercase-scheme locator as a web source', () => {
    const text = webMessages('web-uppercase-scheme.yaml');
    expect(text).toMatch(/网页出处必须是政府网站域名（gov.cn）/);
    expect(text).toMatch(noVerbatimFields);
  });

  it('@m1 rejects a web source whose bibliography group is not 丁', () => {
    expect(webMessages('web-wrong-group.yaml')).toMatch(
      /网页出处只限书目丁组（1912 年后国内权威来源）/,
    );
  });

  it('@m1 rejects accessed on a wikisource source', () => {
    expect(webMessages('accessed-on-wikisource.yaml')).toMatch(/accessed 只用于网页出处/);
  });

  it('@m1 rejects an override whose only sources are web sources', () => {
    const result = validateWebFixture('tests/fixtures/bad/eras-overrides/only-web-sources.yaml');
    expect(result.issues.map((issue) => issue.message)).toEqual([
      '条目 only-web-sources: 至少需要一条可逐字核对的出处（维基文库或陈垣）',
    ]);
  });

  it('@m1 passes the group map from loadEraOverrides', () => {
    const result = loadEraOverrides(repo, bibliographyIds, loadBibliographyGroups(repo));
    expect(result.issues).toEqual([]);
  });
});
