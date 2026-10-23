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
  applyRegimeSnapshotMeta,
  checkRegimeRef,
  ddbcDynastyOf,
  isPendingRegimeId,
  loadExcludedDdbcDynastyIds,
  loadRegimeIdIndex,
  type RegimeIdIndex,
  regimeIdForDynasty,
  validateBuiltRegimeIds,
  validateEraLifespans,
  validateExcludedDynastyIds,
  validateOverrideRegimeRefs,
  validatePendingAttributionOpenIssues,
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

type LifespanEra = Pick<
  EraSpan,
  'id' | 'name' | 'regimeId' | 'startYear' | 'endYear' | 'startJdn' | 'endJdn'
>;

function lifespanEra(partial: Partial<LifespanEra> = {}): LifespanEra {
  return {
    id: 'era:lifespan-test',
    name: '测试',
    regimeId: 'regime:test-lifespan',
    startYear: 100,
    endYear: 200,
    startJdn: 1000,
    endJdn: 2000,
    ...partial,
  };
}

function lifespanIndex(entry: Record<string, unknown> = {}): RegimeIdIndex {
  const result = validateRegimeIdSnapshot({
    version: 1,
    regimes: [
      {
        id: 'regime:test-lifespan',
        name: '测试',
        lifespanFrom: 'pr16',
        start: 100,
        end: 200,
        ...entry,
      },
    ],
  });
  expect(result.issues).toEqual([]);
  return result.index;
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
    expect(index.byDdbc.get(89)).toBe('regime:mongol-yuan');
    expect(index.byDdbc.get(122)).toBe('regime:mongol-yuan');
    expect(index.known.get('regime:mongol-yuan')).toMatchObject({
      ddbcDynastyId: 89,
      ddbcDynastyIds: [89, 122],
      selfName: [
        { name: '大蒙古国', from: 1206, to: 1271 },
        { name: '大元', from: 1271, to: 1368 },
      ],
    });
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

  it('@m1 maps every ddbcDynastyIds id and keeps the first id for backward compat', () => {
    const result = validateRegimeIdSnapshot({
      version: 1,
      regimes: [{ id: 'regime:test-multi-ddbc', name: '蒙古', ddbcDynastyIds: [89, 122] }],
    });
    expect(result.issues).toEqual([]);
    expect(result.index.known.get('regime:test-multi-ddbc')).toEqual({
      name: '蒙古',
      ddbcDynastyId: 89,
      ddbcDynastyIds: [89, 122],
    });
    expect(regimeIdForDynasty(89, result.index)).toBe('regime:test-multi-ddbc');
    expect(regimeIdForDynasty(122, result.index)).toBe('regime:test-multi-ddbc');
  });

  it('@m1 keeps the first snapshot dynasty as primary when the second is encountered first', () => {
    const snapshot = validateRegimeIdSnapshot({
      version: 1,
      regimes: [{ id: 'regime:test-merged', name: '大蒙古国/元', ddbcDynastyIds: [89, 122] }],
    });
    expect(snapshot.issues).toEqual([]);

    const rows = [
      row({ eraId: 1, emperorId: 1, dynastyId: 122, dynastyName: '蒙古' }),
      row({ eraId: 2, emperorId: 2, dynastyId: 89, dynastyName: '元' }),
    ];
    const built = buildEraTables(rows, {
      regimeIdForDynasty: (dynastyId) =>
        dynastyId === 89 || dynastyId === 122 ? 'regime:test-merged' : `regime:ddbc-${dynastyId}`,
      regimeMeta: (id) => {
        const known = snapshot.index.known.get(id);
        return {
          ...(known?.selfName ? { selfName: known.selfName } : {}),
          ...(known?.ddbcDynastyIds ? { ddbcDynastyIds: known.ddbcDynastyIds } : {}),
        };
      },
    });
    applyRegimeSnapshotMeta(built, snapshot.index);

    expect(built.regimes.find((regime) => regime.id === 'regime:test-merged')).toMatchObject({
      name: '大蒙古国/元',
      nameTrad: '元',
      ddbcDynastyId: 89,
      ddbcDynastyIds: [89, 122],
    });
  });

  it('@m1 reports a snapshot primary ddbc dynasty with no rows instead of keeping a non-primary nameTrad', () => {
    const snapshot = validateRegimeIdSnapshot({
      version: 1,
      regimes: [{ id: 'regime:test-merged', name: '大蒙古国/元', ddbcDynastyIds: [89, 122] }],
    });
    expect(snapshot.issues).toEqual([]);

    const rows = [row({ eraId: 1, emperorId: 1, dynastyId: 122, dynastyName: '蒙古' })];
    const built = buildEraTables(rows, {
      regimeIdForDynasty: (dynastyId) =>
        dynastyId === 89 || dynastyId === 122 ? 'regime:test-merged' : `regime:ddbc-${dynastyId}`,
      regimeMeta: (id) => {
        const known = snapshot.index.known.get(id);
        return {
          ...(known?.selfName ? { selfName: known.selfName } : {}),
          ...(known?.ddbcDynastyIds ? { ddbcDynastyIds: known.ddbcDynastyIds } : {}),
        };
      },
    });
    expect(built.errors?.join('\n')).toMatch(/regime:test-merged/);
    expect(built.errors?.join('\n')).toMatch(/DDBC 政权 89/);
    expect(built.regimes.find((regime) => regime.id === 'regime:test-merged')?.nameTrad).toBe(
      '蒙古',
    );

    applyRegimeSnapshotMeta(built, snapshot.index);
    expect(built.errors).toHaveLength(1);
  });

  it('@m1 rejects ddbcDynastyId together with ddbcDynastyIds', () => {
    const result = validateRegimeIdSnapshot({
      version: 1,
      regimes: [
        { id: 'regime:test-both-ddbc', name: '蒙古', ddbcDynastyId: 89, ddbcDynastyIds: [89, 122] },
      ],
    });
    expect(result.issues.map((issue) => issue.message).join('\n')).toMatch(
      /不能同时给出 ddbcDynastyId 与 ddbcDynastyIds/,
    );
  });

  it('@m1 rejects an empty or non-positive ddbcDynastyIds array', () => {
    for (const ddbcDynastyIds of [[], [0], [-1], [1.5], ['89']]) {
      const result = validateRegimeIdSnapshot({
        version: 1,
        regimes: [{ id: 'regime:test-bad-ddbc-ids', name: '蒙古', ddbcDynastyIds }],
      });
      expect(result.issues.map((issue) => issue.message).join('\n')).toMatch(
        /ddbcDynastyIds 必须是非空正整数数组/,
      );
    }
  });

  it('@m1 validates and stores a selfName segment array', () => {
    const result = validateRegimeIdSnapshot({
      version: 1,
      regimes: [
        {
          id: 'regime:test-self-name',
          name: '大蒙古国/元',
          selfName: [
            { name: '大蒙古国', from: 1206, to: 1271 },
            { name: '大元', from: 1271, to: 1368 },
          ],
        },
      ],
    });
    expect(result.issues).toEqual([]);
    expect(result.index.known.get('regime:test-self-name')?.selfName).toEqual([
      { name: '大蒙古国', from: 1206, to: 1271 },
      { name: '大元', from: 1271, to: 1368 },
    ]);
  });

  it('@m1 rejects malformed selfName segments', () => {
    const result = validateRegimeIdSnapshot({
      version: 1,
      regimes: [
        {
          id: 'regime:test-bad-self-name',
          name: '蒙古',
          selfName: [
            { name: '', from: 1206, to: 1271 },
            { name: '大元', from: 1271.5, to: 1368 },
            { name: '大元', from: 1400, to: 1300 },
          ],
        },
      ],
    });
    const text = result.issues.map((issue) => issue.message).join('\n');
    expect(text).toMatch(/selfName\.name 不能为空/);
    expect(text).toMatch(/selfName\.from 必须是整数/);
    expect(text).toMatch(/selfName\.from 不能晚于 to/);
  });

  it('@m1 validates excluded dynasty ids against built tables', () => {
    const { index } = loadRegimeIdIndex(ROOT_DIR);
    const messages = validateExcludedDynastyIds(
      {
        regimes: [eraRegime('regime:ddbc-122', 122)],
        rulers: [eraRuler('regime:ddbc-122')],
        eras: [eraSpan('regime:ddbc-122')],
      },
      loadExcludedDdbcDynastyIds(ROOT_DIR).ids,
    );
    expect(messages).toHaveLength(1);
    expect(messages[0]).toContain(
      '构建结果仍含已并入的 DDBC 政权 regime:ddbc-122（见 data-src/regimes/excluded.yaml）',
    );
    expect(
      validateExcludedDynastyIds(
        {
          regimes: [eraRegime('regime:mongol-yuan', 89)],
          rulers: [eraRuler('regime:mongol-yuan')],
          eras: [eraSpan('regime:mongol-yuan', 'era:ddbc-616')],
        },
        loadExcludedDdbcDynastyIds(ROOT_DIR).ids,
      ),
    ).toEqual([]);
    expect(index.byDdbc.get(122)).toBe('regime:mongol-yuan');
  });

  it('@m1 reports an error issue when the excluded dynasty list is missing', () => {
    const dir = mkdtempSync(join(tmpdir(), 'excluded-'));
    try {
      const { ids, issues } = loadExcludedDdbcDynastyIds(dir);
      expect(ids.size).toBe(0);
      expect(issues).toHaveLength(1);
      expect(issues[0]?.level).toBe('error');
      expect(issues[0]?.message).toBe('缺少 data-src/regimes/excluded.yaml');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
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

  it('@m1 rejects a lifespanFrom that is neither pr16 nor pr9', () => {
    const result = validateRegimeIdSnapshot({
      version: 1,
      regimes: [
        {
          id: 'regime:test-from',
          name: '甲',
          lifespanFrom: 'other',
          start: 100,
          end: 200,
        },
      ],
    });
    expect(result.issues.map((issue) => issue.message).join('\n')).toMatch(
      /lifespanFrom 必须为 pr16 或 pr9/,
    );
    expect(result.index.known.get('regime:test-from')?.lifespan).toBeUndefined();
  });

  it('@m1 requires lifespan start and end to be given together as integers', () => {
    const result = validateRegimeIdSnapshot({
      version: 1,
      regimes: [{ id: 'regime:test-partial', name: '甲', lifespanFrom: 'pr16', start: 100 }],
    });
    expect(result.issues.map((issue) => issue.message).join('\n')).toMatch(
      /start\/end 必须同时给出且为整数/,
    );
    expect(result.index.known.get('regime:test-partial')?.lifespan).toBeUndefined();
  });

  it('@m1 rejects a lifespan whose start is later than its end', () => {
    const result = validateRegimeIdSnapshot({
      version: 1,
      regimes: [
        { id: 'regime:test-order', name: '甲', lifespanFrom: 'pr16', start: 200, end: 100 },
      ],
    });
    expect(result.issues.map((issue) => issue.message).join('\n')).toMatch(/start 不能晚于 end/);
    expect(result.index.known.get('regime:test-order')?.lifespan).toBeUndefined();
  });

  it('@m1 requires startJdn and endJdn to be integers', () => {
    const result = validateRegimeIdSnapshot({
      version: 1,
      regimes: [
        {
          id: 'regime:test-jdn-int',
          name: '甲',
          lifespanFrom: 'pr16',
          start: 100,
          end: 200,
          startJdn: 1000.5,
        },
      ],
    });
    expect(result.issues.map((issue) => issue.message).join('\n')).toMatch(
      /startJdn\/endJdn 必须是整数/,
    );
    expect(result.index.known.get('regime:test-jdn-int')?.lifespan).toBeUndefined();
  });

  it('@m1 rejects a lifespan whose startJdn is later than its endJdn', () => {
    const result = validateRegimeIdSnapshot({
      version: 1,
      regimes: [
        {
          id: 'regime:test-jdn-order',
          name: '甲',
          lifespanFrom: 'pr16',
          start: 100,
          end: 200,
          startJdn: 2000,
          endJdn: 1000,
        },
      ],
    });
    expect(result.issues.map((issue) => issue.message).join('\n')).toMatch(
      /startJdn 不能晚于 endJdn/,
    );
    expect(result.index.known.get('regime:test-jdn-order')?.lifespan).toBeUndefined();
  });

  it('@m1 rejects startJdn or endJdn without start and end', () => {
    const result = validateRegimeIdSnapshot({
      version: 1,
      regimes: [{ id: 'regime:test-jdn-only', name: '甲', startJdn: 1000 }],
    });
    expect(result.issues.map((issue) => issue.message).join('\n')).toMatch(
      /startJdn\/endJdn 须与 start\/end 同时给出/,
    );
    expect(result.index.known.get('regime:test-jdn-only')?.lifespan).toBeUndefined();
  });

  it('@m1 stores a valid lifespan on the index', () => {
    const result = validateRegimeIdSnapshot({
      version: 1,
      regimes: [
        {
          id: 'regime:test-lifespan',
          name: '甲',
          lifespanFrom: 'pr16',
          start: 100,
          end: 200,
          startJdn: 1000,
          endJdn: 2000,
        },
      ],
    });
    expect(result.issues).toEqual([]);
    expect(result.index.known.get('regime:test-lifespan')).toEqual({
      name: '甲',
      lifespan: { from: 'pr16', start: 100, end: 200, startJdn: 1000, endJdn: 2000 },
    });
  });

  it('@m1 reads the real snapshot lifespans for xi and jingnan', () => {
    const { index } = loadRegimeIdIndex(ROOT_DIR);
    expect(index.known.get('regime:xi')?.lifespan).toEqual({
      from: 'pr16',
      start: 1123,
      end: 1123,
      startJdn: 2131264,
      endJdn: 2131497,
    });
    expect(index.known.get('regime:jingnan')?.lifespan).toMatchObject({
      from: 'pr16',
      start: 924,
      end: 963,
    });
  });

  it('@m1 rejects an era whose start year is before the regime lifespan', () => {
    const messages = validateEraLifespans(
      [lifespanEra({ startYear: 99, endYear: 200 })],
      lifespanIndex(),
    );
    expect(messages).toHaveLength(1);
    expect(messages[0]).toMatch(/早于政权 regime:test-lifespan 起始/);
  });

  it('@m1 rejects an era whose end year is after the regime lifespan', () => {
    const messages = validateEraLifespans(
      [lifespanEra({ startYear: 100, endYear: 201 })],
      lifespanIndex(),
    );
    expect(messages).toHaveLength(1);
    expect(messages[0]).toMatch(/晚于政权 regime:test-lifespan 终止/);
  });

  it('@m1 names PR #9 in the message for a pr9 regime lifespan', () => {
    const messages = validateEraLifespans(
      [lifespanEra({ startYear: 937, endYear: 1095 })],
      lifespanIndex({ lifespanFrom: 'pr9', start: 937, end: 1094 }),
    );
    expect(messages).toHaveLength(1);
    expect(messages[0]).toContain('晚于政权');
    expect(messages[0]).toContain('PR #9 政权表');
  });

  it('@m1 rejects an era whose startJdn is before the regime lifespan startJdn', () => {
    const messages = validateEraLifespans(
      [lifespanEra({ startJdn: 999 })],
      lifespanIndex({ startJdn: 1000, endJdn: 2000 }),
    );
    expect(messages).toHaveLength(1);
    expect(messages[0]).toContain('JDN');
    expect(messages[0]).toMatch(/早于政权 regime:test-lifespan 起始 100/);
  });

  it('@m1 rejects an era whose endJdn is after the regime lifespan endJdn', () => {
    const messages = validateEraLifespans(
      [lifespanEra({ endJdn: 2001 })],
      lifespanIndex({ startJdn: 1000, endJdn: 2000 }),
    );
    expect(messages).toHaveLength(1);
    expect(messages[0]).toContain('JDN');
    expect(messages[0]).toMatch(/晚于政权 regime:test-lifespan 终止 200/);
  });

  it('@m1 skips eras whose regime has no lifespan', () => {
    const result = validateRegimeIdSnapshot({
      version: 1,
      regimes: [{ id: 'regime:no-lifespan', name: '甲' }],
    });
    expect(result.issues).toEqual([]);
    expect(
      validateEraLifespans(
        [lifespanEra({ regimeId: 'regime:no-lifespan', startYear: 0, endYear: 9999 })],
        result.index,
      ),
    ).toEqual([]);
  });

  it('@m1 accepts eras exactly on the regime lifespan boundaries', () => {
    expect(validateEraLifespans([lifespanEra()], lifespanIndex())).toEqual([]);
    expect(
      validateEraLifespans(
        [lifespanEra({ startJdn: 1000, endJdn: 2000 })],
        lifespanIndex({ startJdn: 1000, endJdn: 2000 }),
      ),
    ).toEqual([]);
  });

  it('@m1 skips eras whose regime id is a DDBC id', () => {
    const { index } = loadRegimeIdIndex(ROOT_DIR);
    expect(validateEraLifespans([lifespanEra({ regimeId: 'regime:ddbc-5' })], index)).toEqual([]);
  });

  it('@m1 rejects a synthetic era before the real jingnan lifespan', () => {
    const { index } = loadRegimeIdIndex(ROOT_DIR);
    const messages = validateEraLifespans(
      [
        {
          id: 'era:local-test',
          name: '测试',
          regimeId: 'regime:jingnan',
          startYear: 907,
          endYear: 911,
          startJdn: 2052495,
          endJdn: 2053950,
        },
      ],
      index,
    );
    expect(messages).toHaveLength(1);
    expect(messages[0]).toMatch(/早于政权 regime:jingnan 起始 924/);
  });

  it('@m1 accepts a valid pendingAttribution entry', () => {
    const result = validateRegimeIdSnapshot({
      version: 1,
      regimes: [],
      pendingAttribution: [
        {
          id: 'regime:pending-test',
          name: '北元',
          openIssue: 'RG-24 北元政权待 1279–1911 阶段补入政权表',
          reason: '测试',
        },
      ],
    });
    expect(result.issues).toEqual([]);
    expect(result.index.pending.get('regime:pending-test')).toEqual({
      name: '北元',
      openIssue: 'RG-24 北元政权待 1279–1911 阶段补入政权表',
      reason: '测试',
    });
    expect(checkRegimeRef('regime:pending-test', result.index)).toBeUndefined();
    expect(isPendingRegimeId('regime:pending-test', result.index)).toBe(true);
  });

  it('@m1 rejects a pending id without the regime:pending- prefix', () => {
    const result = validateRegimeIdSnapshot({
      version: 1,
      regimes: [],
      pendingAttribution: [
        {
          id: 'regime:test-pending',
          name: '北元',
          openIssue: 'RG-24 北元政权待 1279–1911 阶段补入政权表',
          reason: '测试',
        },
      ],
    });
    expect(result.issues.map((issue) => issue.message).join('\n')).toMatch(
      /待归属政权 id 必须以 regime:pending- 开头/,
    );
  });

  it('@m1 rejects a pending entry without an openIssue', () => {
    const result = validateRegimeIdSnapshot({
      version: 1,
      regimes: [],
      pendingAttribution: [{ id: 'regime:pending-noissue', name: '北元', reason: '测试' }],
    });
    expect(result.issues.map((issue) => issue.message).join('\n')).toMatch(/openIssue 不能为空/);
  });

  it('@m1 rejects a pending entry without a reason', () => {
    const result = validateRegimeIdSnapshot({
      version: 1,
      regimes: [],
      pendingAttribution: [
        {
          id: 'regime:pending-noreason',
          name: '北元',
          openIssue: 'RG-24 北元政权待 1279–1911 阶段补入政权表',
        },
      ],
    });
    expect(result.issues.map((issue) => issue.message).join('\n')).toMatch(/reason 不能为空/);
  });

  it('@m1 rejects a pending id duplicated with a regimes entry', () => {
    const result = validateRegimeIdSnapshot({
      version: 1,
      regimes: [{ id: 'regime:pending-dup', name: '北元' }],
      pendingAttribution: [
        {
          id: 'regime:pending-dup',
          name: '北元',
          openIssue: 'RG-24 北元政权待 1279–1911 阶段补入政权表',
          reason: '测试',
        },
      ],
    });
    expect(result.issues.map((issue) => issue.message).join('\n')).toMatch(/id 重复/);
  });

  it('@m1 rejects a regime:pending- id used inside regimes', () => {
    const result = validateRegimeIdSnapshot({
      version: 1,
      regimes: [{ id: 'regime:pending-x', name: '北元' }],
    });
    expect(result.issues.map((issue) => issue.message).join('\n')).toMatch(
      /regime:pending- 前缀只能用于 pendingAttribution：regime:pending-x/,
    );
  });

  it('@m1 rejects a non-array pendingAttribution', () => {
    const result = validateRegimeIdSnapshot({
      version: 1,
      regimes: [],
      pendingAttribution: {},
    });
    expect(result.issues.map((issue) => issue.message).join('\n')).toMatch(
      /pendingAttribution 必须是数组/,
    );
  });

  it('@m1 validates pendingAttribution openIssue headings', () => {
    const { index } = validateRegimeIdSnapshot({
      version: 1,
      regimes: [],
      pendingAttribution: [
        {
          id: 'regime:pending-heading',
          name: '北元',
          openIssue: 'RG-24 北元政权待 1279–1911 阶段补入政权表',
          reason: '测试',
        },
      ],
    });
    expect(
      validatePendingAttributionOpenIssues(
        index,
        new Set(['RG-24 北元政权待 1279–1911 阶段补入政权表']),
      ),
    ).toEqual([]);
    const missing = validatePendingAttributionOpenIssues(index, new Set(['其他标题']));
    expect(missing).toHaveLength(1);
    expect(missing[0]?.message).toContain(
      'openIssue 不是 docs/OPEN_ISSUES.md 的标题：RG-24 北元政权待 1279–1911 阶段补入政权表',
    );
  });

  it('@m1 loads the real pendingAttribution and mongol-yuan lifespan', () => {
    const { index, issues } = loadRegimeIdIndex();
    expect(issues).toEqual([]);
    expect(index.pending.has('regime:pending-northern-yuan')).toBe(true);
    expect(index.known.get('regime:mongol-yuan')?.lifespan).toMatchObject({
      start: 1206,
      end: 1368,
    });
  });

  it('@m1 rejects eras after the real mongol-yuan end but accepts pending northern yuan', () => {
    const { index } = loadRegimeIdIndex();
    const ddbcEra = lifespanEra({
      id: 'era:ddbc-633',
      name: '至正',
      regimeId: 'regime:mongol-yuan',
      startYear: 1341,
      endYear: 1370,
      startJdn: 2210876,
      endJdn: 2221593,
    });
    const ddbcMessages = validateEraLifespans([ddbcEra], index);
    expect(ddbcMessages.join('\n')).toContain('晚于政权 regime:mongol-yuan 终止 1368');

    const localEra = lifespanEra({
      id: 'era:local-northern-yuan-zhizheng',
      name: '至正',
      regimeId: 'regime:mongol-yuan',
      startYear: 1369,
      endYear: 1370,
    });
    expect(validateEraLifespans([localEra], index).join('\n')).toContain(
      '晚于政权 regime:mongol-yuan 终止 1368',
    );

    const pendingEra = { ...localEra, regimeId: 'regime:pending-northern-yuan' };
    expect(validateEraLifespans([pendingEra], index)).toEqual([]);
    expect(checkRegimeRef(pendingEra.regimeId, index)).toBeUndefined();
  });
});
