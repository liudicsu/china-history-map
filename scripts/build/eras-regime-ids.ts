import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT_DIR, displayPath, isRecord, parseDataFileResult } from '../lib/io';
import type { Issue } from '../lib/issues';
import type { EraTables } from './eras-lib';
import type { EraOverride } from './eras-overrides';

export const REGIME_IDS_PATH = 'data-src/eras/regime-ids.yaml';
const OVERRIDES_PATH = 'data-src/eras/overrides.yaml';
const REGIME_ID_PATTERN = /^regime:[a-z0-9]+(-[a-z0-9]+)*$/;
const DDBC_REGIME_ID_PATTERN = /^regime:ddbc-(\d+)$/;

export interface RegimeIdIndex {
  /** #16 regime id -> entry */
  known: Map<string, { name: string; ddbcDynastyId?: number }>;
  /** DDBC t_dynasty id -> #16 regime id */
  byDdbc: Map<number, string>;
  /** ids referenced by eras with no #16 counterpart */
  noCounterpart: Map<string, { name: string; reason: string }>;
}

function emptyIndex(): RegimeIdIndex {
  return { known: new Map(), byDdbc: new Map(), noCounterpart: new Map() };
}

function snapshotIssue(file: string, path: string, message: string): Issue {
  return { level: 'error', file, path, message };
}

export function validateRegimeIdSnapshot(
  data: unknown,
  file = REGIME_IDS_PATH,
): { index: RegimeIdIndex; issues: Issue[] } {
  const index = emptyIndex();
  const issues: Issue[] = [];

  if (!isRecord(data)) {
    issues.push(snapshotIssue(file, '$', '政权 id 快照必须是对象'));
    return { index, issues };
  }
  if (data.version !== 1) {
    issues.push(snapshotIssue(file, '$.version', 'version 必须为 1'));
  }

  const seenIds = new Set<string>();

  if (!Array.isArray(data.regimes)) {
    issues.push(snapshotIssue(file, '$.regimes', 'regimes 必须是数组'));
  } else {
    data.regimes.forEach((raw, entryIndex) => {
      const path = `$.regimes[${entryIndex}]`;
      if (!isRecord(raw)) {
        issues.push(snapshotIssue(file, path, 'regimes 条目必须是对象'));
        return;
      }

      const id = raw.id;
      const idOk = typeof id === 'string' && REGIME_ID_PATTERN.test(id);
      if (!idOk) {
        issues.push(snapshotIssue(file, `${path}.id`, `id 格式错误：${String(id)}`));
      }

      const name = typeof raw.name === 'string' ? raw.name : '';
      if (name.trim().length === 0) {
        issues.push(snapshotIssue(file, `${path}.name`, 'name 不能为空'));
      }

      let ddbcDynastyId: number | undefined;
      if (raw.ddbcDynastyId !== undefined) {
        if (
          typeof raw.ddbcDynastyId !== 'number' ||
          !Number.isInteger(raw.ddbcDynastyId) ||
          raw.ddbcDynastyId <= 0
        ) {
          issues.push(snapshotIssue(file, `${path}.ddbcDynastyId`, 'ddbcDynastyId 必须是正整数'));
        } else {
          ddbcDynastyId = raw.ddbcDynastyId;
        }
      }

      if (!idOk) return;

      if (seenIds.has(id)) {
        issues.push(snapshotIssue(file, `${path}.id`, `id 重复：${id}`));
        return;
      }
      seenIds.add(id);

      if (!index.known.has(id)) {
        index.known.set(id, ddbcDynastyId === undefined ? { name } : { name, ddbcDynastyId });
      }

      if (ddbcDynastyId !== undefined) {
        const existing = index.byDdbc.get(ddbcDynastyId);
        if (existing !== undefined) {
          issues.push(
            snapshotIssue(
              file,
              `${path}.ddbcDynastyId`,
              `ddbcDynastyId 重复：${ddbcDynastyId}（${existing} 与 ${id}）`,
            ),
          );
        } else {
          index.byDdbc.set(ddbcDynastyId, id);
        }
      }
    });
  }

  if (data.noCounterpart !== undefined) {
    if (!Array.isArray(data.noCounterpart)) {
      issues.push(snapshotIssue(file, '$.noCounterpart', 'noCounterpart 必须是数组'));
    } else {
      data.noCounterpart.forEach((raw, entryIndex) => {
        const path = `$.noCounterpart[${entryIndex}]`;
        if (!isRecord(raw)) {
          issues.push(snapshotIssue(file, path, 'noCounterpart 条目必须是对象'));
          return;
        }

        const id = raw.id;
        const idOk = typeof id === 'string' && REGIME_ID_PATTERN.test(id);
        if (!idOk) {
          issues.push(snapshotIssue(file, `${path}.id`, `id 格式错误：${String(id)}`));
        } else if (DDBC_REGIME_ID_PATTERN.test(id)) {
          issues.push(
            snapshotIssue(file, `${path}.id`, `noCounterpart 不能使用 DDBC 政权 id：${id}`),
          );
        }

        const name = typeof raw.name === 'string' ? raw.name : '';
        if (name.trim().length === 0) {
          issues.push(snapshotIssue(file, `${path}.name`, 'name 不能为空'));
        }

        const reason = typeof raw.reason === 'string' ? raw.reason : '';
        if (reason.trim().length === 0) {
          issues.push(snapshotIssue(file, `${path}.reason`, 'reason 不能为空'));
        }

        if (!idOk) return;

        if (seenIds.has(id)) {
          issues.push(snapshotIssue(file, `${path}.id`, `id 重复：${id}`));
          return;
        }
        seenIds.add(id);

        if (!index.noCounterpart.has(id)) {
          index.noCounterpart.set(id, { name, reason });
        }
      });
    }
  }

  return { index, issues };
}

export function loadRegimeIdIndex(rootDir: string = ROOT_DIR): {
  index: RegimeIdIndex;
  issues: Issue[];
} {
  const path = join(rootDir, REGIME_IDS_PATH);
  const file = displayPath(path, rootDir);
  if (!existsSync(path)) {
    return {
      index: emptyIndex(),
      issues: [snapshotIssue(file, '$', `缺少政权 id 快照文件：${REGIME_IDS_PATH}`)],
    };
  }

  const result = parseDataFileResult(path, rootDir);
  if (result.issue) return { index: emptyIndex(), issues: [result.issue] };
  return validateRegimeIdSnapshot(result.data, file);
}

export function checkRegimeRef(regimeId: string, index: RegimeIdIndex): string | undefined {
  const ddbc = DDBC_REGIME_ID_PATTERN.exec(regimeId);
  if (ddbc) {
    const mapped = index.byDdbc.get(Number(ddbc[1]));
    if (mapped !== undefined) {
      return `regime:ddbc-${ddbc[1]} 在 PR #16 政权表中对应 ${mapped}，须改用 ${mapped}`;
    }
    return undefined;
  }

  if (index.known.has(regimeId) || index.noCounterpart.has(regimeId)) return undefined;
  return `政权 id ${regimeId} 不在政权表（data-src/eras/regime-ids.yaml，PR #16 快照）中`;
}

export function ddbcDynastyOf(regimeId: string, index?: RegimeIdIndex): number {
  const match = DDBC_REGIME_ID_PATTERN.exec(regimeId);
  if (match) return Number(match[1]);
  return index?.known.get(regimeId)?.ddbcDynastyId ?? 0;
}

export function regimeIdForDynasty(dynastyId: number, index?: RegimeIdIndex): string {
  return index?.byDdbc.get(dynastyId) ?? `regime:ddbc-${dynastyId}`;
}

function overrideIssue(file: string, index: number, id: string, message: string): Issue {
  const label = id.length > 0 ? id : `#${index + 1}`;
  return {
    level: 'error',
    file,
    path: `overrides[${index}]`,
    message: `条目 ${label}: ${message}`,
  };
}

export function validateOverrideRegimeRefs(
  overrides: EraOverride[],
  index: RegimeIdIndex,
  file = OVERRIDES_PATH,
): Issue[] {
  const issues: Issue[] = [];

  overrides.forEach((override, overrideIndex) => {
    const check = (field: string, regimeId: string | undefined): void => {
      if (regimeId === undefined) return;
      const error = checkRegimeRef(regimeId, index);
      if (error) {
        issues.push(overrideIssue(file, overrideIndex, override.id, `${field}：${error}`));
      }
    };

    if (override.op === 'follow-eras') {
      check('follow-eras regime.id', override.regime.id);
      check('follow-eras follows.regimeId', override.follows.regimeId);
    } else if (override.op === 'add-era') {
      check('add-era era.regimeId', override.era.regimeId);
      const calendarRegime = override.yearsAuto?.calendarRegime;
      if (Array.isArray(calendarRegime)) {
        for (const regimeId of calendarRegime) {
          check('add-era yearsAuto.calendarRegime', regimeId);
        }
      } else {
        check('add-era yearsAuto.calendarRegime', calendarRegime);
      }
    } else if (override.op === 'patch-era') {
      check('patch-era set.regimeId', override.set.regimeId);
    }
  });

  return issues;
}

export function validateBuiltRegimeIds(
  tables: Pick<EraTables, 'regimes' | 'rulers' | 'eras'>,
  index: RegimeIdIndex,
): string[] {
  const messages = new Set<string>();
  const check = (kind: string, ownerId: string, regimeId: string): void => {
    const error = checkRegimeRef(regimeId, index);
    if (error) messages.add(`${kind} ${ownerId}：${error}`);
  };

  for (const regime of tables.regimes) check('regime', regime.id, regime.id);
  for (const ruler of tables.rulers) check('ruler', ruler.id, ruler.regimeId);
  for (const era of tables.eras) check('era', era.id, era.regimeId);

  return [...messages];
}
