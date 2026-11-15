import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import { afterEach, describe, expect, it } from 'vitest';
import { MVP_RANGE } from '../../src/config';
import {
  PENDING_FILE,
  REGIMES_DIR,
  loadDataTable,
  loadPending,
  loadRegimes,
  type DataTableEntry,
  type ExcludedDynasty,
  type Located,
  type PendingDynasty,
} from '../../scripts/lib/regimes';
import { ROOT_DIR } from '../../scripts/lib/io';
import {
  calendarYearJdnRange,
  checkDataTableInclusion,
  checkPeripheralGroupRegion,
  checkDdbcInclusion,
  checkPendingForBuild,
  checkRegime,
  ddbcInclusionLevel,
  ddbcSqlitePath,
  dynastiesInMvpRange,
  gregorianCalendarJdn,
  julianCalendarJdn,
  MVP_JDN_RANGE,
  PERIPHERAL_GROUP,
  pendingBlocksBuild,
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

function pendingEntry(
  id: string,
  reason = '夹具暂缓理由',
  plannedPr = 'PR9',
  path = '$[0]',
): Located<PendingDynasty> {
  return located({ ddbcDynastyId: id, reason, plannedPr }, PENDING_FILE, path);
}

function writeRootFile(root: string, relativePath: string, content: string): void {
  const target = join(root, relativePath);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, content);
}

function fakeDynasty(id: string, firstJdn: number, lastJdn: number): DdbcDynasty {
  return { id, name: `夹具${id}`, firstJdn, lastJdn };
}

const RANGE_START = MVP_JDN_RANGE[0];
const ddbcSqlitePresent = existsSync(ddbcSqlitePath());
// CI data job sets REQUIRE_DDBC_SQLITE=1 (ci.yml); there a missing sqlite must FAIL, not skip.
const ddbcSqliteRequired = Boolean(process.env.CI) && process.env.REQUIRE_DDBC_SQLITE === '1';

afterEach(() => {
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop() as string, { recursive: true, force: true });
  }
});

describe('@m1 regimes gate', () => {
  it('@m1 converts Julian calendar dates to JDN', () => {
    expect(julianCalendarJdn(907, 1, 1)).toBe(2052340);
    expect(julianCalendarJdn(1280, 1, 1)).toBe(2188578);
    expect(julianCalendarJdn(1369, 1, 1)).toBe(2221086);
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
    expect(MVP_JDN_RANGE[1]).toBe(2221086);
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
    expect(messages).toMatch(/start===end 时必须给出 startJdn/);
    expect(messages).toMatch(/start===end 时必须给出 endJdn/);
    expect(messages).not.toMatch(/subYear 必须为 true/);
  });

  it('@m1 rejects a same-year regime without subYear', () => {
    const messages = fixtureMessages('same-year-no-subyear.yaml');
    expect(messages).toMatch(/subYear 必须为 true/);
    expect(messages).not.toMatch(/必须给出 startJdn/);
    expect(messages).not.toMatch(/必须给出 endJdn/);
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

  it('@m1 rejects a non-integer startJdn on a multi-year regime', () => {
    const regime: Located<Record<string, unknown>> = {
      value: {
        id: 'regime:fixture-fractional-start-jdn',
        type: 'regime',
        start: 907,
        end: 910,
        startJdn: 2052400.5,
        sources: [{ id: 'fixture-source', license: 'CC0-1.0', locator: '夹具' }],
      },
      file: 'data-src/regimes/907-1279.yaml',
      path: '$[0]',
    };

    const issues = checkRegime(regime, new Set());
    expect(issues).toHaveLength(1);
    expect(issues[0]?.message).toMatch(/startJdn 必须是整数/);
  });

  it('@m1 rejects a non-integer endJdn on a multi-year regime', () => {
    const regime: Located<Record<string, unknown>> = {
      value: {
        id: 'regime:fixture-string-end-jdn',
        type: 'regime',
        start: 907,
        end: 910,
        endJdn: '2052600',
        sources: [{ id: 'fixture-source', license: 'CC0-1.0', locator: '夹具' }],
      },
      file: 'data-src/regimes/907-1279.yaml',
      path: '$[0]',
    };

    const issues = checkRegime(regime, new Set());
    expect(issues).toHaveLength(1);
    expect(issues[0]?.message).toMatch(/endJdn 必须是整数/);
  });

  it('@m1 rejects a non-array nominalAllegiance', () => {
    const regime: Located<Record<string, unknown>> = {
      value: {
        id: 'regime:fixture-non-array-allegiance',
        type: 'regime',
        start: 907,
        end: 910,
        nominalAllegiance: 'fixture',
        sources: [{ id: 'fixture-source', license: 'CC0-1.0', locator: '夹具' }],
      },
      file: 'data-src/regimes/907-1279.yaml',
      path: '$[0]',
    };

    const issues = checkRegime(regime, new Set());
    expect(issues).toHaveLength(1);
    expect(issues[0]?.message).toMatch(/nominalAllegiance 必须是数组/);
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

  it('@m1 warns only for a pending in-range dynasty when regimes exist', () => {
    const dynasties = [fakeDynasty('9001', RANGE_START, RANGE_START + 10)];
    const pending = [pendingEntry('9001')];

    const issues = checkDdbcInclusion(
      [locatedRegime('regime:fixture-alpha')],
      [],
      dynasties,
      pending,
    );

    expect(issues).toEqual([
      {
        level: 'warn',
        file: PENDING_FILE,
        path: '$[0]',
        message: 'DDBC t_dynasty 9001「夹具9001」暂缓收录（pending.yaml：夹具暂缓理由；计划 PR9）',
      },
    ]);

    const withoutPending = checkDdbcInclusion(
      [locatedRegime('regime:fixture-alpha')],
      [],
      dynasties,
    );
    expect(withoutPending).toHaveLength(1);
    expect(withoutPending[0]).toMatchObject({ level: 'error' });
    expect(withoutPending[0].message).toMatch(/DDBC t_dynasty 9001/);
  });

  it('@m1 errors when the same id is pending and excluded', () => {
    const issues = checkDdbcInclusion(
      [],
      [excludedEntry('9001')],
      [fakeDynasty('9001', RANGE_START, RANGE_START + 10)],
      [pendingEntry('9001')],
    );

    expect(issues).toEqual([
      {
        level: 'error',
        file: PENDING_FILE,
        path: '$[0]',
        message: 'DDBC t_dynasty 9001 同时列在 pending.yaml 与 excluded.yaml',
      },
    ]);
  });

  it('@m1 errors when a pending dynasty is already included by a regime', () => {
    const issues = checkDdbcInclusion(
      [locatedRegime('regime:fixture-alpha', '9001')],
      [],
      [fakeDynasty('9001', RANGE_START, RANGE_START + 10)],
      [pendingEntry('9001')],
    );

    expect(issues).toEqual([
      {
        level: 'error',
        file: PENDING_FILE,
        path: '$[0]',
        message: 'DDBC t_dynasty 9001 已被政权 regime:fixture-alpha 收录，应从 pending.yaml 删除',
      },
    ]);
  });

  it('@m1 errors when a pending id is not a DDBC dynasty', () => {
    const issues = checkDdbcInclusion([], [], [], [pendingEntry('9001')]);

    expect(issues).toEqual([
      {
        level: 'error',
        file: PENDING_FILE,
        path: '$[0]',
        message: 'pending.yaml 的 ddbcDynastyId 9001 不是与 MVP_RANGE 相交的 DDBC 政权',
      },
    ]);
  });

  it('@m1 errors when a pending id is outside MVP_RANGE', () => {
    const issues = checkDdbcInclusion(
      [],
      [],
      [fakeDynasty('9001', RANGE_START - 100, RANGE_START - 1)],
      [pendingEntry('9001')],
    );

    expect(issues).toEqual([
      {
        level: 'error',
        file: PENDING_FILE,
        path: '$[0]',
        message: 'pending.yaml 的 ddbcDynastyId 9001 不是与 MVP_RANGE 相交的 DDBC 政权',
      },
    ]);
  });

  it('@m1 still checks pending conflicts and skips unknown ids without the sqlite', () => {
    const issues = checkDdbcInclusion(
      [locatedRegime('regime:fixture-alpha', '9002')],
      [excludedEntry('9001')],
      null,
      [
        pendingEntry('9001', '夹具暂缓理由', 'PR9', '$[0]'),
        pendingEntry('9002', '夹具暂缓理由二', 'PR10', '$[1]'),
        pendingEntry('9003', '夹具暂缓理由三', 'PR11', '$[2]'),
      ],
    );

    const messages = issues.map((issue) => issue.message);
    expect(messages).toContain('DDBC t_dynasty 9001 同时列在 pending.yaml 与 excluded.yaml');
    expect(messages).toContain(
      'DDBC t_dynasty 9002 已被政权 regime:fixture-alpha 收录，应从 pending.yaml 删除',
    );
    expect(messages.join('\n')).not.toMatch(/9003/);
    expect(issues.filter((issue) => issue.level === 'error')).toHaveLength(2);
    expect(issues.filter((issue) => issue.level === 'warn')).toHaveLength(1);
  });

  it('@m1 blocks only release and preview builds on pending entries', () => {
    expect(pendingBlocksBuild({})).toBe(false);
    expect(pendingBlocksBuild({ BUILD_KIND: 'preview' })).toBe(true);
    expect(pendingBlocksBuild({ BUILD_KIND: 'release' })).toBe(true);
    expect(pendingBlocksBuild({ BUILD_KIND: 'ci' })).toBe(false);

    expect(checkPendingForBuild([], { BUILD_KIND: 'release' })).toEqual([]);

    const pending = [pendingEntry('9001'), pendingEntry('9002', '夹具暂缓理由二', 'PR10', '$[1]')];
    const release = checkPendingForBuild(pending, { BUILD_KIND: 'release' });
    expect(release).toHaveLength(2);
    expect(release[0]).toEqual({
      level: 'error',
      file: PENDING_FILE,
      path: '$[0]',
      message:
        'BUILD_KIND=release 构建要求 pending.yaml 为空：DDBC t_dynasty 9001 仍暂缓收录（计划 PR9）',
    });
    expect(release[1].message).toContain('9002');

    const preview = checkPendingForBuild([pendingEntry('9001')], { BUILD_KIND: 'preview' });
    expect(preview).toHaveLength(1);
    expect(preview[0].message).toContain('BUILD_KIND=preview');
    expect(checkPendingForBuild(pending, {})).toEqual([]);
  });

  it('@m1 repository pending.yaml is empty', () => {
    const pending = loadPending(repo);
    expect(pending.issues).toEqual([]);
    expect(pending.items).toEqual([]);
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
  });

  it.skipIf(!ddbcSqlitePresent && !ddbcSqliteRequired)(
    '@m1 DDBC sqlite: every in-range dynasty is reported on the current repository',
    () => {
      expect(
        existsSync(ddbcSqlitePath()),
        'REQUIRE_DDBC_SQLITE=1 但缺少 data-raw/ddbc/time.sqlite（data:fetch 未拉取 ddbc-time？）',
      ).toBe(true);

      const issues = validateRegimes();
      const sqlitePath = ddbcSqlitePath();
      const dynasties = readDdbcDynasties(sqlitePath);
      const inRange = dynastiesInMvpRange(dynasties);
      expect(inRange.length).toBeGreaterThanOrEqual(1);

      const regimes = loadRegimes();
      if (regimes.items.length === 0) {
        const pendingInRange = loadPending().items.filter((entry) =>
          inRange.some((dynasty) => String(dynasty.id) === String(entry.value.ddbcDynastyId)),
        ).length;
        const uncovered = issues.filter(
          (issue) =>
            issue.level === 'warn' &&
            issue.message.startsWith('DDBC t_dynasty ') &&
            !issue.message.includes('暂缓收录'),
        );
        expect(uncovered).toHaveLength(inRange.length - pendingInRange);
      }
    },
  );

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

  it('@m1 CLI rejects a non-empty pending.yaml in release builds', () => {
    const root = makeTempRoot();
    writeRootFile(
      root,
      join(REGIMES_DIR, 'cli.yaml'),
      [
        '- id: regime:fixture-cli',
        '  type: regime',
        '  name: 夹具 CLI',
        '  start: 950',
        '  end: 980',
        '  sources:',
        '    - id: fixture-source',
        '      license: CC0-1.0',
        '      locator: 夹具',
        '',
      ].join('\n'),
    );
    writeRootFile(
      root,
      PENDING_FILE,
      ['- ddbcDynastyId: "9001"', '  reason: 夹具暂缓理由', '  plannedPr: PR9', ''].join('\n'),
    );

    const env: NodeJS.ProcessEnv = { ...process.env, VALIDATE_ROOT: root };
    delete env.BUILD_KIND;
    const without = spawnSync(process.execPath, [tsxCli, 'scripts/validate/regimes.ts'], {
      cwd: repo,
      env,
      encoding: 'utf8',
    });
    expect(without.status).toBe(0);
    expect(without.stdout).not.toContain('构建要求 pending.yaml 为空');

    const release = spawnSync(process.execPath, [tsxCli, 'scripts/validate/regimes.ts'], {
      cwd: repo,
      env: { ...env, BUILD_KIND: 'release' },
      encoding: 'utf8',
    });
    expect(release.status).toBe(1);
    expect(release.stdout).toContain('构建要求 pending.yaml 为空');
  });

  function coverageRegime(
    overrides: Record<string, unknown> = {},
  ): Located<Record<string, unknown>> {
    return {
      value: {
        id: 'regime:fixture-coverage',
        type: 'regime',
        start: 1000,
        end: 1911,
        sources: [{ id: 'fixture-source', license: 'CC0-1.0', locator: '夹具' }],
        labels: { polity: 'kingdom', economy: 'agrarian', region: 'overseas' },
        ...overrides,
      },
      file: 'data-src/regimes/907-1279.yaml',
      path: '$[0]',
    };
  }

  it('@m1 accepts endBeyondCoverage with end at the coverage limit', () => {
    const issues = checkRegime(coverageRegime({ endBeyondCoverage: true }), new Set());
    expect(issues).toEqual([]);
  });

  it('@m1 rejects a non-boolean endBeyondCoverage', () => {
    const messages = checkRegime(coverageRegime({ endBeyondCoverage: 'yes' }), new Set())
      .map((issue) => issue.message)
      .join('\n');
    expect(messages).toMatch(/endBeyondCoverage 必须是布尔值/);
  });

  it('@m1 rejects endBeyondCoverage with an end before the coverage limit', () => {
    const messages = checkRegime(coverageRegime({ end: 1900, endBeyondCoverage: true }), new Set())
      .map((issue) => issue.message)
      .join('\n');
    expect(messages).toMatch(/1900/);
    expect(messages).toMatch(/1911/);
  });

  it('@m1 rejects endBeyondCoverage together with endJdn', () => {
    const messages = checkRegime(
      coverageRegime({ endBeyondCoverage: true, endJdn: 2090000 }),
      new Set(),
    )
      .map((issue) => issue.message)
      .join('\n');
    expect(messages).toMatch(/endBeyondCoverage 为 true 时不得同时给出 endJdn/);
  });

  it('@m1 rejects endBeyondCoverage together with approxEnd', () => {
    const messages = checkRegime(
      coverageRegime({ endBeyondCoverage: true, approxEnd: true }),
      new Set(),
    )
      .map((issue) => issue.message)
      .join('\n');
    expect(messages).toMatch(/endBeyondCoverage 为 true 时不得同时设置 approxEnd/);
  });

  it('@m1 rejects endBeyondCoverage together with censoredEnd', () => {
    const messages = checkRegime(
      coverageRegime({ endBeyondCoverage: true, censoredEnd: true }),
      new Set(),
    )
      .map((issue) => issue.message)
      .join('\n');
    expect(messages).toMatch(/endBeyondCoverage 为 true 时不得同时设置 censoredEnd/);
    expect(messages).toMatch(/只用 endBeyondCoverage/);
  });

  it('@m1 rejects an end beyond the coverage limit without endBeyondCoverage', () => {
    const messages = checkRegime(coverageRegime({ end: 1920 }), new Set())
      .map((issue) => issue.message)
      .join('\n');
    expect(messages).toMatch(/end 1920 超出 v1 覆盖上限 1911/);
    expect(messages).toMatch(/仍存续的政权 end 取 1911 并标 endBeyondCoverage: true/);
  });

  it('@m1 accepts a real end year at the coverage limit without endBeyondCoverage', () => {
    const issues = checkRegime(coverageRegime(), new Set());
    expect(issues).toEqual([]);
  });
});

describe('@m1 regimes fanzhen nominalAllegiance rule', () => {
  const FANZHEN_MESSAGE =
    '藩镇（polity: fanzhen）必须填写 nominalAllegiance（名义所奉政权及起止年）';

  function regimeFixture(
    id: string,
    polity: string | undefined,
    nominalAllegiance?: unknown,
  ): Located<Record<string, unknown>> {
    const labels: Record<string, unknown> = { economy: 'agrarian', region: 'zhongyuan' };
    if (polity !== undefined) labels.polity = polity;
    const value: Record<string, unknown> = {
      id,
      type: 'regime',
      start: 907,
      end: 910,
      labels,
      sources: [{ id: 'fixture-source', license: 'CC0-1.0', locator: '夹具' }],
    };
    if (nominalAllegiance !== undefined) value.nominalAllegiance = nominalAllegiance;
    return { value, file: 'data-src/regimes/907-1279.yaml', path: '$[0]' };
  }

  function messagesOf(regime: Located<Record<string, unknown>>): string {
    return checkRegime(regime, new Set(['regime:fixture-alpha']))
      .map((issue) => issue.message)
      .join('\n');
  }

  it('@m1 rejects a fanzhen regime without nominalAllegiance', () => {
    const regime = regimeFixture('regime:fixture-fanzhen-no-allegiance', 'fanzhen');
    const issues = checkRegime(regime, new Set(['regime:fixture-alpha']));

    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({
      level: 'error',
      path: '$[0].nominalAllegiance',
    });
    expect(issues[0].message).toContain(FANZHEN_MESSAGE);
    expect(messagesOf(regime)).toContain(FANZHEN_MESSAGE);
  });

  it('@m1 rejects a fanzhen regime with an empty nominalAllegiance', () => {
    const regime = regimeFixture('regime:fixture-fanzhen-empty-allegiance', 'fanzhen', []);
    const issues = checkRegime(regime, new Set(['regime:fixture-alpha']));

    expect(issues).toHaveLength(1);
    expect(issues[0].message).toContain(FANZHEN_MESSAGE);
  });

  it('@m1 accepts a fanzhen regime with a valid nominalAllegiance', () => {
    const regime = regimeFixture('regime:fixture-fanzhen-with-allegiance', 'fanzhen', [
      { regimeId: 'regime:fixture-alpha', from: 907, to: 910, kind: 'vassal' },
    ]);

    expect(checkRegime(regime, new Set(['regime:fixture-alpha']))).toEqual([]);
  });

  it('@m1 accepts a kingdom regime without nominalAllegiance', () => {
    const regime = regimeFixture('regime:fixture-kingdom-no-allegiance', 'kingdom');

    expect(checkRegime(regime, new Set(['regime:fixture-alpha']))).toEqual([]);
  });
});

describe('@m1 regimes DATA §4.1 table inclusion', () => {
  const DATA_TABLE = 'data-src/regimes/data-table.yaml';

  function tableEntry(
    regimeId: string,
    name = '夹具政权',
    ddbcDynastyId?: string,
  ): Located<DataTableEntry> {
    const value: DataTableEntry = { regimeId, name, group: '夹具组' };
    if (ddbcDynastyId !== undefined) value.ddbcDynastyId = ddbcDynastyId;
    return located(value, DATA_TABLE, '$[0]');
  }

  function excludedRegimeEntry(regimeId: string): Located<ExcludedDynasty> {
    return located(
      { regimeId, name: `夹具${regimeId}`, reason: '夹具不收理由' },
      'data-src/regimes/excluded.yaml',
      '$[0]',
    );
  }

  function pendingRegimeEntry(
    regimeId: string,
    reason = '夹具暂缓理由',
    plannedPr = 'PR9',
    path = '$[0]',
  ): Located<PendingDynasty> {
    return located({ regimeId, reason, plannedPr }, PENDING_FILE, path);
  }

  it('@m1 errors on a table entry that is neither included nor excluded nor pending', () => {
    const issues = checkDataTableInclusion(
      [],
      [tableEntry('regime:fixture-missing', '夹具缺项')],
      [],
      [],
    );

    expect(issues).toEqual([
      {
        level: 'error',
        file: DATA_TABLE,
        path: '$[0]',
        message:
          'DATA §4.1 表中的 regime:fixture-missing（夹具缺项）未收录，也未列入 excluded.yaml 或 pending.yaml',
      },
    ]);
  });

  it('@m1 accepts a table entry that is already an existing regime', () => {
    expect(
      checkDataTableInclusion(
        [locatedRegime('regime:fixture-alpha')],
        [tableEntry('regime:fixture-alpha')],
        [],
        [],
      ),
    ).toEqual([]);
  });

  it('@m1 warns only for a pending regimeId that is in the table', () => {
    const issues = checkDataTableInclusion(
      [],
      [tableEntry('regime:fixture-alpha')],
      [],
      [pendingRegimeEntry('regime:fixture-alpha')],
    );

    expect(issues).toEqual([
      {
        level: 'warn',
        file: PENDING_FILE,
        path: '$[0]',
        message: '政权 regime:fixture-alpha 暂缓收录（pending.yaml：夹具暂缓理由；计划 PR9）',
      },
    ]);
  });

  it('@m1 errors when a pending regimeId is already an existing regime', () => {
    const issues = checkDataTableInclusion(
      [locatedRegime('regime:fixture-alpha')],
      [tableEntry('regime:fixture-alpha')],
      [],
      [pendingRegimeEntry('regime:fixture-alpha')],
    );

    expect(issues).toEqual([
      {
        level: 'error',
        file: PENDING_FILE,
        path: '$[0]',
        message: '政权 regime:fixture-alpha 已被政权表收录，应从 pending.yaml 删除',
      },
    ]);
  });

  it('@m1 errors when a pending regimeId is not in the table', () => {
    const issues = checkDataTableInclusion(
      [],
      [],
      [],
      [pendingRegimeEntry('regime:fixture-missing')],
    );

    expect(issues).toEqual([
      {
        level: 'error',
        file: PENDING_FILE,
        path: '$[0]',
        message: 'pending.yaml 的 regimeId regime:fixture-missing 不在 DATA §4.1 表中',
      },
    ]);
  });

  it('@m1 errors when a regimeId is both pending and excluded', () => {
    const issues = checkDataTableInclusion(
      [],
      [tableEntry('regime:fixture-alpha')],
      [excludedRegimeEntry('regime:fixture-alpha')],
      [pendingRegimeEntry('regime:fixture-alpha')],
    );

    expect(issues).toEqual([
      {
        level: 'error',
        file: PENDING_FILE,
        path: '$[0]',
        message: '政权 regime:fixture-alpha 同时列在 pending.yaml 与 excluded.yaml',
      },
    ]);
  });

  it('@m1 accepts the ddbc-pending route for a table entry', () => {
    expect(
      checkDataTableInclusion(
        [],
        [tableEntry('regime:fixture-alpha', '夹具政权', '9001')],
        [],
        [pendingEntry('9001')],
      ),
    ).toEqual([]);
  });

  it('@m1 loader rejects pending entries with both or neither id field', () => {
    const root = makeTempRoot();
    writeRootFile(
      root,
      PENDING_FILE,
      [
        '- ddbcDynastyId: "9001"',
        '  regimeId: regime:fixture-alpha',
        '  reason: 夹具暂缓理由',
        '  plannedPr: PR9',
        '',
      ].join('\n'),
    );

    const both = loadPending(root);
    expect(both.items).toEqual([]);
    expect(both.issues).toHaveLength(1);
    expect(both.issues[0]).toMatchObject({
      level: 'error',
      file: PENDING_FILE,
      path: '$[0]',
    });
    expect(both.issues[0].message).toMatch(/不能同时包含 ddbcDynastyId 与 regimeId/);

    writeRootFile(
      root,
      PENDING_FILE,
      ['- reason: 夹具暂缓理由', '  plannedPr: PR9', ''].join('\n'),
    );

    const neither = loadPending(root);
    expect(neither.items).toEqual([]);
    expect(neither.issues).toHaveLength(1);
    expect(neither.issues[0]).toMatchObject({
      level: 'error',
      file: PENDING_FILE,
      path: '$[0]',
    });
    expect(neither.issues[0].message).toMatch(/必须包含 ddbcDynastyId 或 regimeId 之一/);
  });

  it('@m1 loads data-table entries with optional ddbcDynastyId', () => {
    const root = makeTempRoot();
    writeRootFile(
      root,
      DATA_TABLE,
      [
        '- regimeId: regime:fixture-alpha',
        '  name: 夹具甲',
        '  group: 夹具组',
        '- regimeId: regime:fixture-beta',
        '  name: 夹具乙',
        '  group: 夹具组',
        '  ddbcDynastyId: "9002"',
        '',
      ].join('\n'),
    );

    const result = loadDataTable(root);

    expect(result.issues).toEqual([]);
    expect(result.items.map((item) => item.value)).toEqual([
      { regimeId: 'regime:fixture-alpha', name: '夹具甲', group: '夹具组' },
      {
        regimeId: 'regime:fixture-beta',
        name: '夹具乙',
        group: '夹具组',
        ddbcDynastyId: '9002',
      },
    ]);
  });

  it('@m1 accepts a table entry covered by excluded.yaml regimeId', () => {
    expect(
      checkDataTableInclusion(
        [],
        [tableEntry('regime:fixture-alpha')],
        [excludedRegimeEntry('regime:fixture-alpha')],
        [],
      ),
    ).toEqual([]);
  });

  it('@m1 errors on an excluded regimeId that is not in the table', () => {
    const issues = checkDataTableInclusion(
      [],
      [],
      [excludedRegimeEntry('regime:fixture-missing')],
      [],
    );

    expect(issues).toEqual([
      {
        level: 'error',
        file: 'data-src/regimes/excluded.yaml',
        path: '$[0]',
        message: 'excluded.yaml 的 regimeId regime:fixture-missing 不在 DATA §4.1 表中',
      },
    ]);
  });

  it('@m1 errors on an excluded regimeId that already exists as a regime', () => {
    const issues = checkDataTableInclusion(
      [locatedRegime('regime:fixture-alpha')],
      [tableEntry('regime:fixture-alpha')],
      [excludedRegimeEntry('regime:fixture-alpha')],
      [],
    );

    expect(issues).toEqual([
      {
        level: 'error',
        file: 'data-src/regimes/excluded.yaml',
        path: '$[0]',
        message: '政权 regime:fixture-alpha 既被政权表收录，又列在 excluded.yaml',
      },
    ]);
  });
});

describe('@m1 regimes peripheral group ↔ region overseas', () => {
  const DATA_TABLE = 'data-src/regimes/data-table.yaml';

  function regimeWithRegion(id: string, region?: string): Located<Record<string, unknown>> {
    const labels: Record<string, unknown> = { polity: 'kingdom', economy: 'agrarian' };
    if (region !== undefined) labels.region = region;
    return located({ id, type: 'regime', labels }, 'data-src/regimes/907-1279.yaml', '$[0]');
  }

  function tableEntry(regimeId: string, group: string): Located<DataTableEntry> {
    return located({ regimeId, name: '夹具政权', group }, DATA_TABLE, '$[0]');
  }

  it('@m1 accepts 周边（灰） with labels.region overseas', () => {
    const issues = checkPeripheralGroupRegion(
      [regimeWithRegion('regime:fixture-alpha', 'overseas')],
      [tableEntry('regime:fixture-alpha', PERIPHERAL_GROUP)],
    );

    expect(issues).toEqual([]);
  });

  it('@m1 rejects 周边（灰） with a non-overseas labels.region', () => {
    const issues = checkPeripheralGroupRegion(
      [regimeWithRegion('regime:fixture-alpha', 'xiyu')],
      [tableEntry('regime:fixture-alpha', PERIPHERAL_GROUP)],
    );

    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({
      level: 'error',
      file: DATA_TABLE,
      path: '$[0]',
    });
    expect(issues[0]?.message).toContain('regime:fixture-alpha');
    expect(issues[0]?.message).toContain('周边（灰）分组须 labels.region 为 overseas');
  });

  it('@m1 rejects labels.region overseas in a non-peripheral group', () => {
    const issues = checkPeripheralGroupRegion(
      [regimeWithRegion('regime:fixture-alpha', 'overseas')],
      [tableEntry('regime:fixture-alpha', '西北')],
    );

    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({
      level: 'error',
      file: DATA_TABLE,
      path: '$[0]',
    });
    expect(issues[0]?.message).toContain('regime:fixture-alpha');
    expect(issues[0]?.message).toContain('labels.region 为 overseas 的政权须归入 周边（灰） 分组');
  });

  it('@m1 keeps regime:karakhanid in 西北 rather than 周边（灰）', () => {
    const regimes = loadRegimes(ROOT_DIR);
    const table = loadDataTable(ROOT_DIR);
    expect(regimes.issues).toEqual([]);
    expect(table.issues).toEqual([]);

    const karakhanid = regimes.items.find((item) => item.value.id === 'regime:karakhanid');
    const labels = karakhanid?.value.labels as Record<string, unknown> | undefined;
    expect(labels?.region).toBe('xiyu');

    const entry = table.items.find((item) => item.value.regimeId === 'regime:karakhanid');
    expect(entry?.value.group).toBe('西北');

    expect(checkPeripheralGroupRegion(regimes.items, table.items)).toEqual([]);
  });
});
