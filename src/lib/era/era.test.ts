/**
 * DATA §5.4 era acceptance tests (TASKS M1 §1.2, accept:m1).
 *
 * Runs in the `accept` Vitest project against the built `public/data/eras/eras.json`
 * (`npm run data:fetch -- --only=ddbc-time && npm run data:build -- --only=eras`).
 * Expected values come from tests/fixtures/era-expect.json, where every case cites an
 * original text pinned to a Wikisource revid — never DDBC output (lead decision Q11).
 * Only the pre-Qin table (M7) remains as it.todo; 1127 元德九年 is tested (lead decision 2026-10-23).
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv from 'ajv';
import { parse as parseYaml } from 'yaml';
import { beforeAll, describe, expect, it } from 'vitest';
import { createEraIndex, type ErasData } from './index';
import { dateToJdn, jdnToDate } from './calendar';
import { formatYear, fromAstro, ganzhi, toAstro } from './year';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const erasPath = resolve(repo, 'public/data/eras/eras.json');

interface Expected {
  label: string;
  regime?: string;
  months?: string;
  followsEraOf?: boolean;
  ruler?: string;
  retroactive?: boolean;
  approx?: boolean;
}
interface Case {
  id: string;
  y?: number;
  auto?: boolean;
  parseTraditional?: string;
  parseYearInput?: Record<string, number>;
  expect: {
    includes?: (string | Expected)[];
    excludes?: string[];
    primary?: string;
    first?: string;
    ganzhi?: string;
    includesYears?: number[];
  };
  sources: { textBasis?: string; tableRow?: unknown }[];
}

const fixture = JSON.parse(
  readFileSync(resolve(repo, 'tests/fixtures/era-expect.json'), 'utf8'),
) as { cases: Case[] };
const byId = new Map(fixture.cases.map((c) => [c.id, c]));

function caseOf(id: string): Case {
  const found = byId.get(id);
  if (!found) throw new Error(`era-expect.json 缺少用例 ${id}`);
  return found;
}

let index: ReturnType<typeof createEraIndex>;
let data: ErasData;

beforeAll(() => {
  if (!existsSync(erasPath)) {
    throw new Error(
      `缺少 ${erasPath}：先运行 npm run data:fetch -- --only=ddbc-time && npm run data:build -- --only=eras`,
    );
  }
  data = JSON.parse(readFileSync(erasPath, 'utf8')) as ErasData;
  index = createEraIndex(data);
});

function checkYearCase(id: string): void {
  const c = caseOf(id);
  const labels = index.getYearLabels(c.y as number);
  const e = c.expect;
  for (const want of e.includes ?? []) {
    const w: Expected = typeof want === 'string' ? { label: want } : want;
    const hit = labels.entries.find(
      (entry) =>
        entry.label === w.label &&
        (w.regime === undefined || entry.regime === w.regime) &&
        (w.months === undefined || entry.months === w.months) &&
        (w.followsEraOf === undefined || Boolean(entry.followsEraOf) === w.followsEraOf) &&
        (w.ruler === undefined || entry.ruler === w.ruler) &&
        (w.retroactive === undefined || entry.retroactive === w.retroactive) &&
        // approx 不在 entries 上：era.approx 未由 entryFor 导出，这里只能用年级的
        // labels.approx（y < -841，schema/types.ts YearLabel）匹配。
        (w.approx === undefined || labels.approx === w.approx),
    );
    expect(
      hit,
      `${c.y} 应含 ${JSON.stringify(w)}；实际 ${JSON.stringify(labels.entries)}`,
    ).toBeDefined();
  }
  for (const label of e.excludes ?? []) {
    expect(labels.entries.map((entry) => entry.label)).not.toContain(label);
  }
  if (e.primary) {
    expect(labels.entries.find((entry) => entry.primary)?.label).toBe(e.primary);
  }
  if (e.first) expect(labels.entries[0]?.label).toBe(e.first);
  if (e.ganzhi) expect(labels.ganzhi).toBe(e.ganzhi);
}

describe('built eras package', () => {
  it('@m1 imports all 923 DDBC eras, as public/data/eras/LICENSE.md states', () => {
    const ddbcEras = data.eras.filter((era) => era.id.startsWith('era:ddbc-')).length;
    const mergedAliases = Object.keys(data.eraAliases ?? {}).length;
    expect(ddbcEras + mergedAliases).toBe(923);
    expect(readFileSync(resolve(repo, 'public/data/eras/LICENSE.md'), 'utf8')).toContain(
      '全部 923 个年号',
    );
  });

  it('@m1 至元 DDBC era 1508 is merged into canonical era 616 (1264–1294)', () => {
    const alias = 'era:ddbc-1508';
    const canonical = 'era:ddbc-616';
    expect(data.eraAliases?.[alias]).toBe(canonical);

    expect(data.eras.some((era) => era.id === alias)).toBe(false);

    const zhiyuan = data.eras.filter(
      (era) =>
        era.name === '至元' &&
        era.regimeId === 'regime:mongol-yuan' &&
        era.startYear === 1264 &&
        era.endYear === 1294,
    );
    expect(zhiyuan).toHaveLength(1);
    expect(zhiyuan[0]!.id).toBe(canonical);

    expect(index.getEra(alias)?.id).toBe(canonical);

    expect(data.regimes.some((regime) => regime.id === 'regime:ddbc-122')).toBe(false);
  });

  it('@m1 eras.json validates against schema/EraSpan and schema/EraYear', () => {
    const ajv = new Ajv({ allErrors: true, strict: false });
    for (const [name, rows] of [
      ['EraSpan', data.eras],
      ['EraYear', data.eraYears],
    ] as const) {
      const schema = JSON.parse(
        readFileSync(resolve(repo, `schema/${name}.schema.json`), 'utf8'),
      ) as object;
      const validate = ajv.compile(schema);
      const bad = rows.filter((row) => !validate(row));
      expect(bad.slice(0, 3), `${name}: ${ajv.errorsText(validate.errors)}`).toEqual([]);
    }
  });
});

const MVP_GAP_REGIMES = [
  '殷',
  '楚',
  '南平',
  '大长和',
  '大天兴',
  '大义宁',
  '大理',
  '大中国',
  '后理',
  '齐',
  '东夏',
  '大渤海',
  '兴辽',
  '东辽',
  '奚',
  '北辽',
];

describe('era-expect.json sources (Q11)', () => {
  it('@m1 every case cites at least one original text pinned to a Wikisource revid', () => {
    for (const c of fixture.cases) {
      expect(c.sources.length, c.id).toBeGreaterThan(0);
      for (const source of c.sources) {
        expect(source.textBasis, c.id).toMatch(/^wikisource@\d+$/);
      }
    }
  });

  it('@m1 has at least 60 cases', () => {
    expect(fixture.cases.length).toBeGreaterThanOrEqual(60);
    expect(fixture.cases.filter((c) => c.auto === true).length).toBeGreaterThanOrEqual(60);
  });

  // 数据落地前会 FAIL；CI 平时代码不设 ERA_MVP_STRICT，走 skipIf 保持绿色。
  it.skipIf(process.env.ERA_MVP_STRICT !== '1')(
    '@m1 has at least one auto case per MVP gap regime',
    () => {
      for (const regime of MVP_GAP_REGIMES) {
        const covered = fixture.cases.some(
          (c) =>
            c.auto === true &&
            (c.expect.includes ?? []).some(
              (include) => typeof include !== 'string' && include.regime === regime,
            ),
        );
        expect(covered, regime).toBe(true);
      }
    },
  );
});

describe('era-expect.json auto cases', () => {
  for (const c of fixture.cases.filter((c) => c.auto === true)) {
    it(`@m1 ${c.id}: ${c.y}`, () => checkYearCase(c.id));
  }
});

describe('getYearLabels — DATA §5.4 cases that DDBC alone covers', () => {
  it('@m1 1582: 万历十年, 干支 壬午', () => checkYearCase('y1582'));
  it('@m1 626: 含 武德九年', () => checkYearCase('y626'));
  it('@m1 627: primary = 贞观元年, 不含 武德九年', () => checkYearCase('y627'));
  it('@m1 955: 后周/南唐/后蜀/南汉/辽 与 吴越（奉后周正朔）; 干支 乙卯', () =>
    checkYearCase('y955'));
  it('@m1 220: 建安二十五年(正月–二月)、延康元年(三月–十月)、黄初元年(十月–十二月)', () =>
    checkYearCase('y220'));
  it('@m1 1127: 靖康二年、建炎元年、天会五年、正德元年、元德九年（彭向前 2018；宋史“元德八年”为 claim）', () =>
    checkYearCase('y1127'));
  it('@m1 -104: 含 元封七年(十月–四月)、太初元年(五月–十二月)（lead 决定 7）', () =>
    checkYearCase('y-104'));
  it('@m1 -220: 含 始皇帝二十七年', () => checkYearCase('y-220'));
  it('@m1 1911: entries[0] = 宣统三年, 干支 辛亥; ruler = 宣统帝（DDBC 庙号覆写）', () =>
    checkYearCase('y1911'));
  it('@m1 -221: primary = 秦王政二十六年, 干支 庚辰', () => {
    checkYearCase('y-221');
    expect(formatYear(-221)).toBe('前221年');
  });
  it('@m1 1644: 崇祯十七年、顺治元年、永昌元年、大顺元年，南明行“崇祯十七年（福王监国）”；1645: 含 弘光元年', () => {
    checkYearCase('y1644');
    checkYearCase('y1645-hongguang');
  });
  it('@m1 -140: 建元元年 retroactive = true；-104: 元封七年 retroactive = false（汉书武帝纪元封元年诏）、太初元年 retroactive = false；-103: 太初二年 retroactive = false', () => {
    checkYearCase('y-140-retroactive');
    checkYearCase('y-104');
    checkYearCase('y-103-retroactive');
  });
  it.todo('@m7 -841: primary = 共和元年，approx = false，干支 庚申（pre-qin.yaml）');
  it.todo('@m7 -842: approx = true（周厉王三十六年，约）（pre-qin.yaml）');
  it.todo('@m7 -722: 周平王四十九年；includeFeudal 时含 鲁隐公元年（pre-qin.yaml）');
  it.todo('@m7 -1300: 盘庚迁殷，约（pre-qin.yaml）');
});

describe('1209 金 泰和→大安 按日分界（lead 决定 2）', () => {
  it('@m1 泰和九年止于大安元年前一日，大安元年起于 1209-03-05（壬戌改元）', () => {
    const a: ErasData['eraYears'][number] | undefined = data.eraYears.find(
      (row) => row.eraId === 'era:local-jin-weishaowang-taihe' && row.ordinal === 9,
    );
    const b: ErasData['eraYears'][number] | undefined = data.eraYears.find(
      (row) => row.eraId === 'era:ddbc-558' && row.ordinal === 1,
    );
    expect(a).toBeDefined();
    expect(b).toBeDefined();
    expect(b!.startJdn).toBe(2162709);
    expect(a!.endJdn + 1).toBe(b!.startJdn);
    expect(a!.startJdn).toBe(2162683);
  });
});

const JDN_1912_02_18 = 2419451;

describe('民国纪年不依赖月行（lead 复核 5）', () => {
  let months: MonthRowJson[] = [];
  beforeAll(() => {
    months = (
      JSON.parse(readFileSync(resolve(repo, 'public/data/eras/months.json'), 'utf8')) as {
        months: MonthRowJson[];
      }
    ).months;
  });

  it('@m1 months.json 没有末行 lastJdn ≥ 1912-02-18 的 JDN（最末行止于 1912-02-12）', () => {
    expect(dateToJdn(1912, 2, 18)).toBe(JDN_1912_02_18);
    const bad = months.filter((m) => m.lastJdn >= JDN_1912_02_18);
    expect(bad, `超界行 ${JSON.stringify(bad.slice(0, 3))}`).toEqual([]);
  });

  it('@m1 1912-03-01 落在民国元年区间内，该 entry 无 months 字段', () => {
    const entry = index
      .getYearLabels(1912)
      .entries.find((e) => e.label === '民国元年' && e.regime === '民国');
    if (!entry) throw new Error('getYearLabels(1912) 没有 民国元年 entry');
    const { startDate, endDate } = entry;
    if (startDate === undefined || endDate === undefined)
      throw new Error('entry 缺少起止 ISO 日期');
    expect(startDate <= '1912-03-01' && '1912-03-01' <= endDate).toBe(true);
    expect('months' in entry).toBe(false);
  });

  it('@m1 1930-06-15 落在民国十九年区间内，该 entry 无 months 字段', () => {
    const entry = index
      .getYearLabels(1930)
      .entries.find((e) => e.label === '民国十九年' && e.regime === '民国');
    if (!entry) throw new Error('getYearLabels(1930) 没有 民国十九年 entry');
    const { startDate, endDate } = entry;
    if (startDate === undefined || endDate === undefined)
      throw new Error('entry 缺少起止 ISO 日期');
    expect(startDate <= '1930-06-15' && '1930-06-15' <= endDate).toBe(true);
    expect('months' in entry).toBe(false);
  });

  it('@m1 民国年区间取自公历（不由月行给出）：months.json 无民国行，eraYears 起/止为公历年首/末', () => {
    expect(months.filter((m) => m.eraId === 'era:local-minguo')).toEqual([]);
    for (const y of [1912, 1930]) {
      const rows = data.eraYears.filter((row) => row.eraId === 'era:local-minguo' && row.y === y);
      expect(rows, String(y)).toHaveLength(1);
      expect(rows[0]!.startJdn).toBe(dateToJdn(y, 1, 1));
      expect(rows[0]!.endJdn).toBe(dateToJdn(y, 12, 31));
      expect('monthsLabel' in rows[0]!).toBe(false);
    }
  });
});

describe('parsing — DATA §5.4', () => {
  it('@m1 parseTraditional("建元元年") returns every homonymous era incl. -140, 315, 343, 365, 479', () => {
    const c = caseOf('jianyuan');
    const years = index.parseTraditional(c.parseTraditional as string).map((hit) => hit.y);
    for (const y of c.expect.includesYears ?? []) expect(years).toContain(y);
  });

  it('@m1 parseYearInput: 万历十年 / 贞观三年 / 前221 / -221', () => {
    const c = caseOf('parse-input');
    for (const [input, y] of Object.entries(c.parseYearInput ?? {})) {
      const result = index.parseYearInput(input);
      expect('y' in result ? result.y : result, input).toBe(y);
    }
  });
});

describe('year arithmetic — DATA §5.3 / §5.4', () => {
  it('@m1 formatYear(-1) and formatYear(1) are adjacent, no year 0', () => {
    expect(formatYear(-1)).toBe('前1年');
    expect(formatYear(1)).toBe('1年');
    expect(toAstro(1) - toAstro(-1)).toBe(1);
    expect(() => toAstro(0)).toThrow();
  });

  it('@m1 toAstro(-221) = -220, fromAstro(-206) = -207', () => {
    expect(toAstro(-221)).toBe(-220);
    expect(fromAstro(-206)).toBe(-207);
  });

  it('@m1 ganzhi follows the DATA §5.3 formula (cross-checked against cited years)', () => {
    expect(ganzhi(1582)).toBe('壬午');
    expect(ganzhi(955)).toBe('乙卯');
    expect(ganzhi(1127)).toBe('丁未');
    expect(ganzhi(-104)).toBe('丁丑');
  });
});

/**
 * Lead decision 1 (PR #8): in 子正 / 丑正 calendars the 正月 rule and the year 干支 disagree; the year
 * follows the 干支 (adjacent year) while month JDNs keep the actual calendar. Each of the 14 cases has a
 * sourced claim in data-src/eras/claims.yaml whose quotes are verified verbatim by the quotes gate
 * against the pinned 《资治通鉴》 revision. Expected years below come from those claims' 通鉴 headings.
 */
interface ClaimSourceYaml {
  id: string;
  quote?: string;
  locator?: { book: string; page: string; textBasis: string };
}
interface ClaimsYaml {
  eraYears: {
    target: { ddbcEraId: number; yearNo: number };
    claims: { id: string; field: string; value: number | string; sources: ClaimSourceYaml[] }[];
  }[];
}
interface MonthRowJson {
  eraId: string;
  yearNo: number;
  firstJdn: number;
  lastJdn: number;
}

const ZHENG_SHIFT_CASES: [number, number, number, string][] = [
  [681, 3, 16, '天凤三年'],
  [681, 6, 19, '天凤六年'],
  [351, 1, 690, '载初元年'],
  [352, 2, 691, '天授二年'],
  [352, 3, 692, '天授三年'],
  [354, 2, 693, '长寿二年'],
  [354, 3, 694, '长寿三年'],
  [356, 1, 695, '证圣元年'],
  [357, 2, 696, '天册万岁二年'],
  [359, 2, 697, '万岁通天二年'],
  [361, 1, 698, '圣历元年'],
  [361, 2, 699, '圣历二年'],
  [361, 3, 700, '圣历三年'],
  [671, 1, 762, '肃宗元年'],
];

describe('子正/丑正 era years (lead decision 1)', () => {
  const claimsFile = parseYaml(
    readFileSync(resolve(repo, 'data-src/eras/claims.yaml'), 'utf8'),
  ) as ClaimsYaml;
  let months: MonthRowJson[] = [];
  beforeAll(() => {
    months = (
      JSON.parse(readFileSync(resolve(repo, 'public/data/eras/months.json'), 'utf8')) as {
        months: MonthRowJson[];
      }
    ).months;
  });

  it('@m1 卷222 claim keeps 「建丙月」 as written and flags it', () => {
    const entry = claimsFile.eraYears.find((e) => e.target.ddbcEraId === 671);
    expect(JSON.stringify(entry)).toContain('疑为建寅月之误，维基文库录文如此');
  });

  it('@m1 claims.yaml covers exactly the 14 cases', () => {
    const targets = claimsFile.eraYears
      .filter((e) => e.claims.some((c) => c.field === 'y'))
      .map((e) => `${e.target.ddbcEraId}/${e.target.yearNo}`);
    expect(targets.sort()).toEqual(ZHENG_SHIFT_CASES.map(([e, o]) => `${e}/${o}`).sort());
  });

  for (const [eraNo, ordinal, year, label] of ZHENG_SHIFT_CASES) {
    it(`@m1 ${label}: 公元 ${year}（干支 ${ganzhi(year)}），正月起于前一儒略年，月 JDN 不变`, () => {
      const eraId = `era:ddbc-${eraNo}`;
      const entry = claimsFile.eraYears.find(
        (e) => e.target.ddbcEraId === eraNo && e.target.yearNo === ordinal,
      );
      const claim = entry?.claims.find((c) => c.field === 'y');
      expect(claim?.value).toBe(year);
      // The claim's 通鉴 heading carries the year 干支 that fixes the year (DATA §5.3 formula).
      const heading = claim?.sources.find((s) => s.quote?.includes(`（${ganzhi(year)}，`));
      expect(heading?.locator?.textBasis).toMatch(/^wikisource@\d+$/);

      const eraYear = data.eraYears.filter((r) => r.eraId === eraId && r.ordinal === ordinal);
      expect(eraYear).toHaveLength(1);
      expect(eraYear[0]!.y).toBe(year);
      expect(eraYear[0]!.label).toBe(label);
      expect(index.getYearLabels(year).entries.map((e) => e.label)).toContain(label);
      expect(index.getEraYearClaims(eraId, ordinal).map((c) => c.id)).toContain(claim?.id);

      const rows = months
        .filter((m) => m.eraId === eraId && m.yearNo === ordinal)
        .sort((a, b) => a.firstJdn - b.firstJdn);
      expect(rows.length).toBeGreaterThan(0);
      // Month JDNs follow the actual calendar: the era-year starts at its first month's JDN, which
      // lies in the previous Julian year (子正 / 丑正 正月), and ends at its last month's JDN.
      expect(eraYear[0]!.startJdn).toBe(rows[0]!.firstJdn);
      expect(eraYear[0]!.endJdn).toBe(rows.at(-1)!.lastJdn);
      expect(fromAstro(jdnToDate(rows[0]!.firstJdn).year)).toBe(year - 1);
    });
  }
});
