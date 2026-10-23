import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { EraSpan } from '../../schema/types';
import { ROOT_DIR } from '../../scripts/lib/io';
import { dateToJdn } from '../../src/lib/era/calendar';
import type { EraRegime, EraRuler } from '../../src/lib/era';
import { ganzhi } from '../../src/lib/era/year';
import {
  type AddEraOverride,
  type EraOverride,
  type FollowErasOverride,
  type PatchEraOverride,
  loadEraOverrides,
} from '../../scripts/build/eras-overrides';
import {
  checkRegimeRef,
  ddbcDynastyOf,
  loadRegimeIdIndex,
  regimeIdForDynasty,
  validateBuiltRegimeIds,
  validateOverrideRegimeRefs,
  validateRegimeIdSnapshot,
} from '../../scripts/build/eras-regime-ids';
import { buildEraTables, monthName, type EraMonthRow } from '../../scripts/build/eras-lib';

function row(partial: Partial<EraMonthRow> = {}): EraMonthRow {
  const month = partial.month ?? 1;
  const leap = partial.leap ?? false;
  return {
    monthId: 1,
    eraId: 1,
    eraName: '甲元',
    eraAltNames: [],
    emperorId: 1,
    emperorName: '甲祖',
    emperorAltNames: [],
    dynastyId: 1,
    dynastyName: '甲国',
    year: 1,
    month,
    leap,
    monthNameTrad: monthName(month, leap).replace(/^闰/, '閏').replace(/月$/, ''),
    first: dateToJdn(100, month, 1),
    last: dateToJdn(100, month, 29),
    ganzhi: ganzhi(100),
    startFrom: 1,
    status: 'S',
    ...partial,
  };
}

function eraRegime(id: string, ddbcDynastyId: number = 1): EraRegime {
  return { id, name: '唐', nameTrad: '唐', ddbcDynastyId };
}

function eraRuler(regimeId: string): EraRuler {
  return {
    id: 'ruler:ddbc-1',
    regimeId,
    name: '甲祖',
    nameTrad: '甲祖',
    altNames: [],
    ddbcEmperorId: 1,
  };
}

function eraSpan(regimeId: string, id = 'era:ddbc-1'): EraSpan {
  return {
    id,
    regimeId,
    rulerId: 'ruler:ddbc-1',
    kind: 'nianhao',
    name: '甲元',
    startJdn: dateToJdn(100, 1, 1),
    endJdn: dateToJdn(100, 2, 29),
    startYear: 100,
    endYear: 100,
    firstYearNumber: 1,
    confidence: 'high',
    sources: [],
  };
}

function badFollowErasOverride(id: string, regimeName: string): FollowErasOverride {
  return {
    id,
    op: 'follow-eras',
    reason: '测试',
    sources: [],
    regime: { id: regimeName, name: '楚' },
    rulerName: '馬殷',
    follows: { ddbcEraIds: [1] },
    from: '0900-01-01',
    to: '0901-01-01',
  };
}

function badAddEraOverride(override: {
  id: string;
  eraRegimeId: string;
  yearsAuto?: NonNullable<AddEraOverride['yearsAuto']>;
}): AddEraOverride {
  return {
    id: override.id,
    op: 'add-era',
    reason: '测试',
    sources: [],
    era: {
      slug: `fake-${override.id}`,
      regimeId: override.eraRegimeId,
      regimeName: '楚',
      rulerName: '馬殷',
      name: '楚元',
      kind: 'nianhao',
      confidence: 'high',
    },
    ...(override.yearsAuto
      ? { yearsAuto: override.yearsAuto }
      : {
          years: [
            {
              ordinal: 1,
              y: 910,
              firstMonth: 1,
              lastMonth: 12,
              firstDay: '0910-01-01',
              lastDay: '0910-12-31',
            },
          ],
        }),
  };
}

function badPatchEraOverride(id: string, regimeId: string): PatchEraOverride {
  return {
    id,
    op: 'patch-era',
    reason: '测试',
    sources: [],
    target: { ddbcEraId: 1 },
    set: { regimeId },
  };
}

function refMessages(override: EraOverride): string {
  return validateOverrideRegimeRefs([override], loadRegimeIdIndex(ROOT_DIR).index)
    .map((issue) => issue.message)
    .join('\n');
}

describe('@m1 eras regime ids', () => {
  it('@m1 loads the committed snapshot with no issues and the PR #16 mappings', () => {
    const { index, issues } = loadRegimeIdIndex(ROOT_DIR);
    expect(issues).toEqual([]);
    expect(index.known.has('regime:chu-ma')).toBe(true);
    expect(index.known.has('regime:jingnan')).toBe(true);
    expect(index.known.has('regime:yin-min')).toBe(true);
    expect(index.known.has('regime:xi')).toBe(true);
    expect(index.byDdbc.get(67)).toBe('regime:tang');
    expect(index.byDdbc.get(88)).toBe('regime:jin');
  });

  it('@m1 loads the real overrides with no issues and every regime ref passes', () => {
    const result = loadEraOverrides(ROOT_DIR);
    expect(result.issues).toEqual([]);
    const { index, issues } = loadRegimeIdIndex(ROOT_DIR);
    expect(issues).toEqual([]);
    expect(validateOverrideRegimeRefs(result.overrides, index)).toEqual([]);
  });

  it('@m1 rejects ids that are not in the snapshot, including the old regime:local-* ids', () => {
    const { index } = loadRegimeIdIndex(ROOT_DIR);
    const ids = [
      'regime:does-not-exist',
      'regime:local-chu',
      'regime:local-yin',
      'regime:local-nanping',
      'regime:local-xi',
    ];
    for (const id of ids) {
      expect(checkRegimeRef(id, index)).toMatch(/不在政权表/);
      expect(checkRegimeRef(id, index)).toContain(id);
    }
  });

  it('@m1 maps claimed DDBC ids to their PR #16 regime id in the error message', () => {
    const { index } = loadRegimeIdIndex(ROOT_DIR);
    expect(checkRegimeRef('regime:ddbc-67', index)).toMatch(/对应 regime:tang/);
    expect(checkRegimeRef('regime:ddbc-88', index)).toMatch(/对应 regime:jin/);
  });

  it('@m1 keeps the DDBC id when no regime claims that dynasty and for noCounterpart ids', () => {
    const { index } = loadRegimeIdIndex(ROOT_DIR);
    expect(checkRegimeRef('regime:ddbc-28', index)).toBeUndefined();
    expect(checkRegimeRef('regime:local-dashun', index)).toBeUndefined();
  });

  it('@m1 errors on a follow-eras override whose regime.id is not in the snapshot', () => {
    const text = refMessages(
      badFollowErasOverride('regime-refs-follow-id', 'regime:nope-follow-id'),
    );
    expect(text).toMatch(/follow-eras regime\.id：/);
    expect(text).toContain('regime:nope-follow-id');
  });

  it('@m1 errors on a follow-eras override whose follows.regimeId is not in the snapshot', () => {
    const base = badFollowErasOverride('regime-refs-follow-ref', 'regime:chu-ma');
    const override: FollowErasOverride = {
      ...base,
      follows: { regimeId: 'regime:nope-follow-ref' },
    };
    const text = refMessages(override);
    expect(text).toMatch(/follow-eras follows\.regimeId：/);
    expect(text).toContain('regime:nope-follow-ref');
  });

  it('@m1 errors on an add-era override whose era.regimeId is not in the snapshot', () => {
    const text = refMessages(
      badAddEraOverride({ id: 'regime-refs-add-era', eraRegimeId: 'regime:nope-era' }),
    );
    expect(text).toMatch(/add-era era\.regimeId：/);
    expect(text).toContain('regime:nope-era');
  });

  it('@m1 errors on an add-era yearsAuto.calendarRegime string not in the snapshot', () => {
    const text = refMessages(
      badAddEraOverride({
        id: 'regime-refs-cal-str',
        eraRegimeId: 'regime:chu-ma',
        yearsAuto: {
          calendarRegime: 'regime:nope-cal-str',
          firstY: 910,
          lastY: 911,
          firstDay: '0910-01-01',
          lastDay: '0911-12-31',
        },
      }),
    );
    expect(text).toMatch(/add-era yearsAuto\.calendarRegime：/);
    expect(text).toContain('regime:nope-cal-str');
  });

  it('@m1 errors on an add-era yearsAuto.calendarRegime array element not in the snapshot', () => {
    const text = refMessages(
      badAddEraOverride({
        id: 'regime-refs-cal-arr',
        eraRegimeId: 'regime:chu-ma',
        yearsAuto: {
          calendarRegime: ['regime:chu-ma', 'regime:nope-cal-arr'],
          firstY: 910,
          lastY: 911,
          firstDay: '0910-01-01',
          lastDay: '0911-12-31',
        },
      }),
    );
    expect(text).toMatch(/add-era yearsAuto\.calendarRegime：/);
    expect(text).toContain('regime:nope-cal-arr');
  });

  it('@m1 errors on a patch-era override whose set.regimeId is not in the snapshot', () => {
    const text = refMessages(badPatchEraOverride('regime-refs-patch', 'regime:nope-patch'));
    expect(text).toMatch(/patch-era set\.regimeId：/);
    expect(text).toContain('regime:nope-patch');
  });

  it('@m1 reports duplicate ids in the snapshot', () => {
    const result = validateRegimeIdSnapshot({
      version: 1,
      regimes: [
        { id: 'regime:test-dup', name: '甲' },
        { id: 'regime:test-dup', name: '乙' },
      ],
    });
    expect(result.issues.map((issue) => issue.message).join('\n')).toMatch(/id 重复/);
  });

  it('@m1 reports the same ddbcDynastyId on two regimes', () => {
    const result = validateRegimeIdSnapshot({
      version: 1,
      regimes: [
        { id: 'regime:test-ddbc-a', name: '甲', ddbcDynastyId: 67 },
        { id: 'regime:test-ddbc-b', name: '乙', ddbcDynastyId: 67 },
      ],
    });
    expect(result.issues.map((issue) => issue.message).join('\n')).toMatch(/ddbcDynastyId 重复/);
  });

  it('@m1 reports a snapshot id that does not match the required format', () => {
    const result = validateRegimeIdSnapshot({
      version: 1,
      regimes: [{ id: 'regime:Bad_Id', name: '甲' }],
    });
    expect(result.issues.map((issue) => issue.message).join('\n')).toMatch(/id 格式错误/);
  });

  it('@m1 reports a snapshot entry without a name', () => {
    const result = validateRegimeIdSnapshot({
      version: 1,
      regimes: [{ id: 'regime:test-noname' }],
    });
    expect(result.issues.map((issue) => issue.message).join('\n')).toMatch(/name 不能为空/);
  });

  it('@m1 reports a noCounterpart entry without a reason', () => {
    const result = validateRegimeIdSnapshot({
      version: 1,
      regimes: [],
      noCounterpart: [{ id: 'regime:test-noreason', name: '乙' }],
    });
    expect(result.issues.map((issue) => issue.message).join('\n')).toMatch(/reason 不能为空/);
  });

  it('@m1 reports a noCounterpart id that is also listed as a regime', () => {
    const result = validateRegimeIdSnapshot({
      version: 1,
      regimes: [{ id: 'regime:test-share', name: '甲' }],
      noCounterpart: [{ id: 'regime:test-share', name: '甲', reason: '测试' }],
    });
    expect(result.issues.map((issue) => issue.message).join('\n')).toMatch(/id 重复/);
  });

  it('@m1 reports a snapshot version other than 1', () => {
    const result = validateRegimeIdSnapshot({ version: 2, regimes: [] });
    expect(result.issues.map((issue) => issue.message).join('\n')).toMatch(/version 必须为 1/);
  });

  it('@m1 reports a snapshot that is not an object', () => {
    const result = validateRegimeIdSnapshot('not an object');
    expect(result.issues.map((issue) => issue.message).join('\n')).toMatch(/必须是对象/);
  });

  it('@m1 accepts a minimal valid snapshot with no issues', () => {
    const result = validateRegimeIdSnapshot({
      version: 1,
      regimes: [{ id: 'regime:test-ok', name: '甲', ddbcDynastyId: 67 }],
      noCounterpart: [{ id: 'regime:test-noc', name: '乙', reason: '测试' }],
    });
    expect(result.issues).toEqual([]);
    expect(result.index.known.get('regime:test-ok')).toEqual({ name: '甲', ddbcDynastyId: 67 });
    expect(result.index.byDdbc.get(67)).toBe('regime:test-ok');
    expect(result.index.noCounterpart.get('regime:test-noc')).toEqual({
      name: '乙',
      reason: '测试',
    });
  });

  it('@m1 reports a missing snapshot file', () => {
    const dir = mkdtempSync(join(tmpdir(), 'regime-ids-'));
    try {
      const { index, issues } = loadRegimeIdIndex(dir);
      expect(issues.length).toBeGreaterThan(0);
      expect(issues.map((issue) => issue.message).join('\n')).toMatch(
        /缺少政权 id 快照文件：data-src\/eras\/regime-ids\.yaml/,
      );
      expect(index.known.size).toBe(0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('@m1 reports an era whose built regime id corresponds to a PR #16 regime', () => {
    const { index } = loadRegimeIdIndex(ROOT_DIR);
    const messages = validateBuiltRegimeIds(
      { regimes: [], rulers: [], eras: [eraSpan('regime:ddbc-67')] },
      index,
    );
    expect(messages.join('\n')).toMatch(/era era:ddbc-1：/);
    expect(messages.join('\n')).toMatch(/对应 regime:tang/);
  });

  it('@m1 reports a built regime id that is not in the snapshot', () => {
    const { index } = loadRegimeIdIndex(ROOT_DIR);
    const messages = validateBuiltRegimeIds(
      { regimes: [eraRegime('regime:nope')], rulers: [], eras: [] },
      index,
    );
    expect(messages.join('\n')).toMatch(/regime regime:nope：/);
    expect(messages.join('\n')).toMatch(/不在政权表/);
  });

  it('@m1 accepts built tables whose regime ids all pass', () => {
    const { index } = loadRegimeIdIndex(ROOT_DIR);
    expect(
      validateBuiltRegimeIds(
        {
          regimes: [eraRegime('regime:tang', 67)],
          rulers: [eraRuler('regime:tang')],
          eras: [eraSpan('regime:tang')],
        },
        index,
      ),
    ).toEqual([]);
  });

  it('@m1 buildEraTables uses regimeIdForDynasty for regimes, rulers and eras', () => {
    const rows = [
      row(),
      row({ month: 2, first: dateToJdn(100, 2, 1), last: dateToJdn(100, 2, 29) }),
    ];
    const built = buildEraTables(rows, {
      regimeIdForDynasty: (dynastyId) =>
        dynastyId === 1 ? 'regime:tang' : `regime:ddbc-${dynastyId}`,
    });
    expect(built.regimes[0]).toMatchObject({ id: 'regime:tang', ddbcDynastyId: 1 });
    expect(built.rulers[0]?.regimeId).toBe('regime:tang');
    expect(built.eras[0]?.regimeId).toBe('regime:tang');

    const baseline = buildEraTables(rows);
    expect(baseline.regimes[0]?.id).toBe('regime:ddbc-1');
    expect(baseline.rulers[0]?.regimeId).toBe('regime:ddbc-1');
    expect(baseline.eras[0]?.regimeId).toBe('regime:ddbc-1');
  });

  it('@m1 ddbcDynastyOf resolves DDBC ids directly and known ids via the index', () => {
    const { index } = loadRegimeIdIndex(ROOT_DIR);
    expect(ddbcDynastyOf('regime:ddbc-5')).toBe(5);
    expect(ddbcDynastyOf('regime:jin', index)).toBe(88);
    expect(ddbcDynastyOf('regime:chu-ma', index)).toBe(77);
    expect(ddbcDynastyOf('regime:unknown', index)).toBe(0);
  });

  it('@m1 regimeIdForDynasty maps a claimed dynasty or falls back to the DDBC id', () => {
    const { index } = loadRegimeIdIndex(ROOT_DIR);
    expect(regimeIdForDynasty(67, index)).toBe('regime:tang');
    expect(regimeIdForDynasty(28, index)).toBe('regime:ddbc-28');
  });
});
