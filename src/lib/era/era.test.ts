/**
 * DATA §5.4 era acceptance tests (TASKS M1 §1.2, accept:m1).
 *
 * Runs in the `accept` Vitest project against the built `public/data/eras/eras.json`
 * (`npm run data:fetch -- --only=ddbc-time && npm run data:build -- --only=eras`).
 * Expected values come from tests/fixtures/era-expect.json, where every case cites an
 * original text pinned to a Wikisource revid — never DDBC output (lead decision Q11).
 * Cases that need overrides (PR 3) or the pre-Qin table (M7) are kept as it.todo.
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv from 'ajv';
import { beforeAll, describe, expect, it } from 'vitest';
import { createEraIndex, type ErasData } from './index';
import { formatYear, fromAstro, ganzhi, toAstro } from './year';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const erasPath = resolve(repo, 'public/data/eras/eras.json');

interface Expected {
  label: string;
  regime?: string;
  months?: string;
  followsEraOf?: boolean;
}
interface Case {
  id: string;
  y?: number;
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
        (w.followsEraOf === undefined || Boolean(entry.followsEraOf) === w.followsEraOf),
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

describe('era-expect.json sources (Q11)', () => {
  it('@m1 every case cites at least one original text pinned to a Wikisource revid', () => {
    for (const c of fixture.cases) {
      expect(c.sources.length, c.id).toBeGreaterThan(0);
      for (const source of c.sources) {
        expect(source.textBasis, c.id).toMatch(/^wikisource@\d+$/);
      }
    }
  });
});

describe('getYearLabels — DATA §5.4 cases that DDBC alone covers', () => {
  it('@m1 1582: 万历十年, 干支 壬午', () => checkYearCase('y1582'));
  it('@m1 626: 含 武德九年', () => checkYearCase('y626'));
  it('@m1 627: primary = 贞观元年, 不含 武德九年', () => checkYearCase('y627'));
  it('@m1 955: 后周/南唐/后蜀/南汉/辽 与 吴越（奉后周正朔）; 干支 乙卯', () =>
    checkYearCase('y955'));
  it.todo('955: 乾祐八年（北汉）— DDBC 作“乾佑”，名称更正待 overrides（PR 3）');
  it('@m1 220: 建安二十五年(正月–二月)、延康元年(三月–十月)、黄初元年(十月–十二月)', () =>
    checkYearCase('y220'));
  it('@m1 1127: 靖康二年、建炎元年、天会五年、正德元年', () => checkYearCase('y1127'));
  it.todo('1127: 元德九年 — 宋史夏國傳作“元德八年”，原典出处待定（Q11）');
  it('@m1 -104: 含 太初元年', () => checkYearCase('y-104'));
  it.todo('-104: 不含 元封七年 — 去重待 overrides（PR 3）');
  it('@m1 -220: 含 始皇帝二十七年', () => checkYearCase('y-220'));
  it('@m1 1911: entries[0] = 宣统三年, 干支 辛亥', () => checkYearCase('y1911'));
  it.todo('1911: ruler 显示“宣统帝” — DDBC 用庙号，显示名覆写待 overrides（PR 3）');
  it.todo(
    '-221: primary = 秦王政二十六年（注“是岁称始皇帝”），yLabel 前221年，干支 庚辰 — 待 overrides（PR 3）',
  );
  it.todo(
    '1644: 崇祯十七年、顺治元年、永昌元年、大顺元年，南明行“崇祯十七年（福王监国）” — 待 overrides（PR 3）',
  );
  it.todo(
    '-140: 建元元年 retroactive = true；-104/-103 retroactive = false — 待 overrides（PR 3）',
  );
  it.todo('@m7 -841: primary = 共和元年，approx = false，干支 庚申（pre-qin.yaml）');
  it.todo('@m7 -842: approx = true（周厉王三十六年，约）（pre-qin.yaml）');
  it.todo('@m7 -722: 周平王四十九年；includeFeudal 时含 鲁隐公元年（pre-qin.yaml）');
  it.todo('@m7 -1300: 盘庚迁殷，约（pre-qin.yaml）');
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
