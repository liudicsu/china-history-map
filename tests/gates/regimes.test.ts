import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import { afterEach, describe, expect, it } from 'vitest';
import { MVP_RANGE } from '../../src/config';
import { loadRegimes, type ExcludedDynasty, type Located } from '../../scripts/lib/regimes';
import {
  calendarYearJdnRange,
  checkDdbcInclusion,
  checkRegime,
  ddbcInclusionLevel,
  ddbcSqlitePath,
  dynastiesInMvpRange,
  gregorianCalendarJdn,
  julianCalendarJdn,
  MVP_JDN_RANGE,
  readDdbcDynasties,
  validateRegimes,
  type DdbcDynasty,
} from '../../scripts/validate/regimes';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const goodFixture = resolve(repo, 'tests/fixtures/good/regimes/regimes.yaml');
const badDir = resolve(repo, 'tests/fixtures/bad/regimes');
const require = createRequire(import.meta.url);
const tsxCli = require.resolve('tsx/cli');

const tempDirs: string[] = [];

function makeTempRoot(fixture?: string): string {
  const root = mkdtempSync(join(tmpdir(), 'regimes-gate-'));
  tempDirs.push(root);
  if (fixture) {
    const target = join(root, 'data-src/regimes/907-1279.yaml');
    mkdirSync(dirname(target), { recursive: true });
    copyFileSync(fixture, target);
  }
  return root;
}

function fixtureMessages(name: string): string {
  const loaded = loadRegimes(makeTempRoot(resolve(badDir, name)));
  expect(loaded.issues).toEqual([]);
  const known = new Set(loaded.items.map((item) => String(item.value.id)));
  known.add('regime:fixture-alpha');
  return loaded.items
    .flatMap((item) => checkRegime(item, known))
    .map((issue) => issue.message)
    .join('\n');
}

function located<T>(value: T, file = 'data-src/regimes/excluded.yaml', path = '$'): Located<T> {
  return { value, file, path };
}

function locatedRegime(
  id: string,
  ddbcDynastyId?: string | number,
): Located<Record<string, unknown>> {
  const value: Record<string, unknown> = { id, type: 'regime' };
  if (ddbcDynastyId !== undefined) value.ddbcDynastyId = ddbcDynastyId;
  return located(value, 'data-src/regimes/907-1279.yaml', '$[0]');
}

function excludedEntry(id: string): Located<ExcludedDynasty> {
  return located({ ddbcDynastyId: id, name: `夹具${id}`, reason: '夹具不收理由' });
}

function fakeDynasty(id: string, firstJdn: number, lastJdn: number): DdbcDynasty {
  return { id, name: `夹具${id}`, firstJdn, lastJdn };
}

const RANGE_START = MVP_JDN_RANGE[0];

afterEach(() => {
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop() as string, { recursive: true, force: true });
  }
});

describe('@m1 regimes gate', () => {
  it('@m1 converts Julian calendar dates to JDN', () => {
    expect(julianCalendarJdn(907, 1, 1)).toBe(2052340);
    expect(julianCalendarJdn(1280, 1, 1)).toBe(2188578);
    expect(julianCalendarJdn(1000, 12, 31)).toBe(2086673);
  });

  it('@m1 converts Gregorian calendar dates to JDN', () => {
    expect(gregorianCalendarJdn(2000, 1, 1)).toBe(2451545);
  });

  it('@m1 computes the half-open JDN range of a calendar year', () => {
    expect(calendarYearJdnRange(1000)).toEqual([2086308, 2086674]);
    expect(calendarYearJdnRange(1582)).toEqual([
      julianCalendarJdn(1582, 1, 1),
      gregorianCalendarJdn(1583, 1, 1),
    ]);
  });

  it('@m1 derives the half-open MVP JDN range from MVP_RANGE', () => {
    expect(MVP_JDN_RANGE).toEqual([
      julianCalendarJdn(MVP_RANGE[0], 1, 1),
      julianCalendarJdn(MVP_RANGE[1], 1, 1),
    ]);
    expect(MVP_JDN_RANGE[0]).toBe(2052340);
    expect(MVP_JDN_RANGE[1]).toBe(2188578);
  });

  it('@m1 accepts the good fixture with zero issues', () => {
    const root = makeTempRoot(goodFixture);
    const loaded = loadRegimes(root);
    expect(loaded.issues).toEqual([]);
    expect(loaded.items).toHaveLength(3);

    const known = new Set(loaded.items.map((item) => String(item.value.id)));
    expect(loaded.items.flatMap((item) => checkRegime(item, known))).toEqual([]);
    expect(
      validateRegimes(root, {
        dynasties: [
          fakeDynasty('9001', RANGE_START, RANGE_START + 10),
          fakeDynasty('9002', RANGE_START, RANGE_START + 10),
          fakeDynasty('9003', RANGE_START, RANGE_START + 10),
        ],
      }),
    ).toEqual([]);
  });

  it('@m1 rejects start after end', () => {
    const messages = fixtureMessages('start-after-end.yaml');
    expect(messages).toMatch(/start 1000 大于 end 990/);
    expect(messages).not.toMatch(/至少需要 1 条 sources/);
  });

  it('@m1 rejects a same-year regime without JDNs', () => {
    const messages = fixtureMessages('same-year-no-jdn.yaml');
    expect(messages).toMatch(/startJdn 必须是整数/);
    expect(messages).toMatch(/endJdn 必须是整数/);
    expect(messages).not.toMatch(/subYear 必须为 true/);
  });

  it('@m1 rejects a same-year regime without subYear', () => {
    const messages = fixtureMessages('same-year-no-subyear.yaml');
    expect(messages).toMatch(/subYear 必须为 true/);
    expect(messages).not.toMatch(/startJdn 必须是整数/);
  });

  it('@m1 rejects a regime without sources', () => {
    const messages = fixtureMessages('no-sources.yaml');
    expect(messages).toMatch(/至少需要 1 条 sources/);
    expect(messages).not.toMatch(/start .* 大于 end/);
  });

  it('@m1 rejects nominalAllegiance outside the regime lifetime', () => {
    const messages = fixtureMessages('allegiance-outside-life.yaml');
    expect(messages).toMatch(/nominalAllegiance\[0\] 990–1005 不在存续期 1000–1010 内/);
    expect(messages).not.toMatch(/regimeId .* 不在政权表中/);
  });

  it('@m1 rejects nominalAllegiance to an unknown regime', () => {
    const messages = fixtureMessages('allegiance-unknown-regime.yaml');
    expect(messages).toMatch(/regimeId regime:fixture-missing 不在政权表中/);
    expect(messages).not.toMatch(/不在存续期/);
  });

  it('@m1 skips the nominalAllegiance lifetime check when start is not an integer', () => {
    const regime: Located<Record<string, unknown>> = {
      value: {
        id: 'regime:fixture-missing-start',
        type: 'regime',
        end: 1000,
        sources: [{ id: 'fixture-source', license: 'CC0-1.0', locator: '夹具' }],
        nominalAllegiance: [{ regimeId: 'regime:fixture-alpha', from: 900, to: 950 }],
      },
      file: 'data-src/regimes/907-1279.yaml',
      path: '$[0]',
    };

    const messages = checkRegime(regime, new Set(['regime:fixture-alpha']))
      .map((issue) => issue.message)
      .join('\n');

    expect(messages).toMatch(/start 必须是整数/);
    expect(messages).not.toMatch(/不在存续期/);
  });

  it('@m1 rejects reversed JDNs', () => {
    const messages = fixtureMessages('jdn-reversed.yaml');
    expect(messages).toMatch(/startJdn 2086600 大于 endJdn 2086500/);
  });

  it('@m1 rejects a JDN outside its calendar year', () => {
    const messages = fixtureMessages('jdn-outside-year.yaml');
    expect(messages).toMatch(/endJdn 2086674 不在 1000 年内（JDN 2086308–2086673）/);
    expect(messages).not.toMatch(/startJdn 2086500 不在 1000 年内/);
  });

  it('@m1 uses warn level while the regime table is empty', () => {
    expect(ddbcInclusionLevel(0)).toBe('warn');
    expect(ddbcInclusionLevel(1)).toBe('error');
  });

  it('@m1 warns for every uncovered in-range dynasty when regimes are empty', () => {
    const issues = checkDdbcInclusion(
      [],
      [],
      [
        fakeDynasty('9002', RANGE_START, RANGE_START + 10),
        fakeDynasty('9001', RANGE_START + 5, RANGE_START + 20),
        fakeDynasty('8000', RANGE_START - 100, RANGE_START - 1),
      ],
    );

    expect(issues.some((issue) => issue.level === 'error')).toBe(false);
    expect(issues).toHaveLength(3);
    expect(issues.filter((issue) => issue.message.startsWith('DDBC t_dynasty '))).toHaveLength(2);
    expect(issues.map((issue) => issue.message).join('\n')).toMatch(/9001/);
    expect(issues.map((issue) => issue.message).join('\n')).toMatch(/9002/);
    expect(issues.map((issue) => issue.message).join('\n')).not.toMatch(/8000/);
    expect(issues.at(-1)?.message).toMatch(/^政权表为空：2 个与 MVP_RANGE 相交/);
  });

  it('@m1 errors on an uncovered in-range dynasty once regimes exist', () => {
    const issues = checkDdbcInclusion(
      [locatedRegime('regime:fixture-alpha')],
      [],
      [fakeDynasty('9001', RANGE_START, RANGE_START + 10)],
    );

    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({ level: 'error' });
    expect(issues[0].message).toMatch(/DDBC t_dynasty 9001/);
  });

  it('@m1 clears an uncovered dynasty with an excluded entry', () => {
    const issues = checkDdbcInclusion(
      [locatedRegime('regime:fixture-alpha')],
      [excludedEntry('9001')],
      [fakeDynasty('9001', RANGE_START, RANGE_START + 10)],
    );

    expect(issues).toEqual([]);
  });

  it('@m1 errors on an excluded id that is not in DDBC', () => {
    const issues = checkDdbcInclusion(
      [],
      [excludedEntry('9999')],
      [fakeDynasty('9001', RANGE_START, RANGE_START + 10)],
    );

    const errors = issues.filter((issue) => issue.level === 'error');
    expect(errors).toHaveLength(1);
    expect(errors[0].message).toMatch(
      /excluded\.yaml 的 ddbcDynastyId 9999 不在 DDBC t_dynasty 中/,
    );
  });

  it('@m1 warns on an excluded id outside MVP_RANGE', () => {
    const issues = checkDdbcInclusion(
      [],
      [excludedEntry('8000')],
      [
        fakeDynasty('9001', RANGE_START, RANGE_START + 10),
        fakeDynasty('8000', RANGE_START - 100, RANGE_START - 1),
      ],
    );

    expect(issues.some((issue) => issue.level === 'error')).toBe(false);
    expect(
      issues.some((issue) =>
        /excluded\.yaml 的 ddbcDynastyId 8000 与 MVP_RANGE 不相交/.test(issue.message),
      ),
    ).toBe(true);
  });

  it('@m1 errors when a dynasty is both included and excluded', () => {
    const issues = checkDdbcInclusion(
      [locatedRegime('regime:fixture-alpha', '9001')],
      [excludedEntry('9001')],
      [fakeDynasty('9001', RANGE_START, RANGE_START + 10)],
    );

    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({ level: 'error' });
    expect(issues[0].message).toMatch(/既被政权 regime:fixture-alpha 收录，又列在 excluded\.yaml/);
  });

  it('@m1 errors when a regime names a dynasty in an empty DDBC list', () => {
    const issues = checkDdbcInclusion([locatedRegime('regime:fixture-alpha', '9001')], [], []);

    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({ level: 'error' });
    expect(issues[0].message).toBe(
      '政权 regime:fixture-alpha 的 ddbcDynastyId 9001 不在 DDBC t_dynasty 中',
    );
  });

  it('@m1 errors when a regime names an unknown DDBC dynasty', () => {
    const issues = checkDdbcInclusion(
      [locatedRegime('regime:fixture-alpha', '9999')],
      [],
      [fakeDynasty('9001', RANGE_START, RANGE_START + 10)],
    );

    expect(
      issues.some(
        (issue) =>
          issue.level === 'error' &&
          /政权 regime:fixture-alpha 的 ddbcDynastyId 9999 不在 DDBC t_dynasty 中/.test(
            issue.message,
          ),
      ),
    ).toBe(true);
  });

  it('@m1 returns exactly one skip warning when the sqlite is absent', () => {
    const issues = checkDdbcInclusion([locatedRegime('regime:fixture-alpha')], [], null);

    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({ level: 'warn' });
    expect(issues[0].message).toBe(
      '缺少 data-raw/ddbc/time.sqlite，跳过 DDBC t_dynasty 收录检查（先运行 npm run data:fetch -- --only=ddbc-time）',
    );
  });

  it('@m1 reads DDBC dynasties with names and min/max months', () => {
    const root = mkdtempSync(join(tmpdir(), 'ddbc-regimes-'));
    tempDirs.push(root);
    const sqlitePath = join(root, 'time.sqlite');
    const db = new Database(sqlitePath);
    try {
      db.exec(`
        create table t_dynasty (id integer primary key, type text not null);
        create table t_dynasty_names (
          dynasty_id integer not null,
          name text not null,
          ranking integer not null,
          language_id integer not null
        );
        create table t_emperor (id integer primary key, dynasty_id integer not null);
        create table t_era (id integer primary key, emperor_id integer not null);
        create table t_month (
          id integer primary key,
          year integer not null,
          month integer not null,
          era_id integer not null,
          first integer not null,
          last integer not null
        );
      `);
      db.exec(`
        insert into t_dynasty (id, type) values (20, 'chinese'), (10, 'chinese'), (30, 'chinese');
        insert into t_dynasty_names (dynasty_id, name, ranking, language_id)
          values (20, '乙', 0, 2), (20, '甲低', 5, 1), (20, '甲高', 1, 1), (10, '丙', 3, 2);
        insert into t_emperor (id, dynasty_id) values (200, 20), (100, 10);
        insert into t_era (id, emperor_id) values (2000, 200), (1000, 100);
        insert into t_month (id, year, month, era_id, first, last)
          values (1, 1, 1, 2000, 100, 130), (2, 1, 2, 2000, 101, 140),
                 (3, 1, 1, 1000, 200, 220);
      `);
    } finally {
      db.close();
    }

    const dynasties = readDdbcDynasties(sqlitePath);
    expect(dynasties.map((dynasty) => dynasty.id)).toEqual(['10', '20']);
    expect(dynasties.find((dynasty) => dynasty.id === '20')).toEqual({
      id: '20',
      name: '甲高',
      firstJdn: 100,
      lastJdn: 140,
    });
    expect(dynasties.find((dynasty) => dynasty.id === '10')).toEqual({
      id: '10',
      name: '丙',
      firstJdn: 200,
      lastJdn: 220,
    });
  });

  it('@m1 finds no errors in the current repository', () => {
    const issues = validateRegimes();
    expect(issues.filter((issue) => issue.level === 'error')).toEqual([]);

    const sqlitePath = ddbcSqlitePath();
    if (!existsSync(sqlitePath)) return;

    const dynasties = readDdbcDynasties(sqlitePath);
    const inRange = dynastiesInMvpRange(dynasties);
    expect(inRange.length).toBeGreaterThanOrEqual(1);

    const regimes = loadRegimes();
    if (regimes.items.length === 0) {
      const uncovered = issues.filter(
        (issue) => issue.level === 'warn' && issue.message.startsWith('DDBC t_dynasty '),
      );
      expect(uncovered).toHaveLength(inRange.length);
    }
  });

  it('@m1 CLI fails on a bad fixture and passes on the good fixture', () => {
    const badRoot = makeTempRoot(resolve(badDir, 'start-after-end.yaml'));
    const bad = spawnSync(process.execPath, [tsxCli, 'scripts/validate/regimes.ts'], {
      cwd: repo,
      env: { ...process.env, VALIDATE_ROOT: badRoot },
      encoding: 'utf8',
    });
    expect(bad.status).toBe(1);
    expect(bad.stdout).toContain('ERROR');

    const goodRoot = makeTempRoot(goodFixture);
    const good = spawnSync(process.execPath, [tsxCli, 'scripts/validate/regimes.ts'], {
      cwd: repo,
      env: { ...process.env, VALIDATE_ROOT: goodRoot },
      encoding: 'utf8',
    });
    expect(good.status).toBe(0);
    expect(good.stdout).toContain('regimes: 0 error(s)');
  });
});
