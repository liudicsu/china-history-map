import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT_DIR, displayPath, isRecord, parseDataFileResult } from '../lib/io';
import type { Issue } from '../lib/issues';
import { EXCLUDED_FILE, loadExcluded } from '../lib/regimes';
import type { EraSpan } from '../../schema/types';
import type { EraTables } from './eras-lib';
import type { EraOverride } from './eras-overrides';

export const REGIME_IDS_PATH = 'data-src/eras/regime-ids.yaml';
const OPEN_ISSUES_PATH = 'docs/OPEN_ISSUES.md';
const OVERRIDES_PATH = 'data-src/eras/overrides.yaml';
const REGIME_ID_PATTERN = /^regime:[a-z0-9]+(-[a-z0-9]+)*$/;
const DDBC_REGIME_ID_PATTERN = /^regime:ddbc-(\d+)$/;

export interface RegimeLifespan {
  from: 'pr16' | 'pr9';
  start: number;
  end: number;
  startJdn?: number;
  endJdn?: number;
}

export interface RegimeSelfName {
  name: string;
  from: number;
  to: number;
}

export interface RegimeIdKnownEntry {
  name: string;
  ddbcDynastyId?: number;
  ddbcDynastyIds?: number[];
  lifespan?: RegimeLifespan;
  selfName?: RegimeSelfName[];
}

export interface RegimeIdIndex {
  /** #16 regime id -> entry */
  known: Map<string, RegimeIdKnownEntry>;
  /** DDBC t_dynasty id -> #16 regime id */
  byDdbc: Map<number, string>;
  /** ids referenced by eras with no #16 counterpart */
  noCounterpart: Map<string, { name: string; reason: string }>;
  /** ids whose regime is known by name but not yet in the regimes table */
  pending: Map<string, { name: string; openIssue: string; reason: string }>;
}

function emptyIndex(): RegimeIdIndex {
  return {
    known: new Map(),
    byDdbc: new Map(),
    noCounterpart: new Map(),
    pending: new Map(),
  };
}

function loadOpenIssueHeadings(rootDir: string): Set<string> {
  const path = join(rootDir, OPEN_ISSUES_PATH);
  if (!existsSync(path)) return new Set();
  const headings = new Set<string>();
  for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const text = line.trimStart();
    if (!text.startsWith('#')) continue;
    headings.add(text.replace(/^#+/, '').trim());
  }
  return headings;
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
      } else if (id.startsWith('regime:pending-')) {
        issues.push(
          snapshotIssue(
            file,
            `${path}.id`,
            `regime:pending- 前缀只能用于 pendingAttribution：${id}`,
          ),
        );
      }

      const name = typeof raw.name === 'string' ? raw.name : '';
      if (name.trim().length === 0) {
        issues.push(snapshotIssue(file, `${path}.name`, 'name 不能为空'));
      }

      let ddbcDynastyIds: number[] | undefined;
      if (raw.ddbcDynastyId !== undefined && raw.ddbcDynastyIds !== undefined) {
        issues.push(
          snapshotIssue(
            file,
            `${path}.ddbcDynastyIds`,
            '不能同时给出 ddbcDynastyId 与 ddbcDynastyIds',
          ),
        );
      } else if (raw.ddbcDynastyId !== undefined) {
        if (
          typeof raw.ddbcDynastyId !== 'number' ||
          !Number.isInteger(raw.ddbcDynastyId) ||
          raw.ddbcDynastyId <= 0
        ) {
          issues.push(snapshotIssue(file, `${path}.ddbcDynastyId`, 'ddbcDynastyId 必须是正整数'));
        } else {
          ddbcDynastyIds = [raw.ddbcDynastyId];
        }
      } else if (raw.ddbcDynastyIds !== undefined) {
        if (
          !Array.isArray(raw.ddbcDynastyIds) ||
          raw.ddbcDynastyIds.length === 0 ||
          !raw.ddbcDynastyIds.every(
            (id) => typeof id === 'number' && Number.isInteger(id) && id > 0,
          )
        ) {
          issues.push(
            snapshotIssue(file, `${path}.ddbcDynastyIds`, 'ddbcDynastyIds 必须是非空正整数数组'),
          );
        } else {
          ddbcDynastyIds = raw.ddbcDynastyIds;
        }
      }

      let selfName: RegimeSelfName[] | undefined;
      if (raw.selfName !== undefined) {
        if (!Array.isArray(raw.selfName) || raw.selfName.length === 0) {
          issues.push(snapshotIssue(file, `${path}.selfName`, 'selfName 必须是非空数组'));
        } else {
          const segments: RegimeSelfName[] = [];
          raw.selfName.forEach((segment, segmentIndex) => {
            const segmentPath = `${path}.selfName[${segmentIndex}]`;
            if (!isRecord(segment)) {
              issues.push(snapshotIssue(file, segmentPath, 'selfName 条目必须是对象'));
              return;
            }
            const segmentName = typeof segment.name === 'string' ? segment.name : '';
            if (segmentName.trim().length === 0) {
              issues.push(snapshotIssue(file, `${segmentPath}.name`, 'selfName.name 不能为空'));
            }
            const fromOk = typeof segment.from === 'number' && Number.isInteger(segment.from);
            const toOk = typeof segment.to === 'number' && Number.isInteger(segment.to);
            if (!fromOk) {
              issues.push(snapshotIssue(file, `${segmentPath}.from`, 'selfName.from 必须是整数'));
            }
            if (!toOk) {
              issues.push(snapshotIssue(file, `${segmentPath}.to`, 'selfName.to 必须是整数'));
            }
            if (fromOk && toOk && (segment.from as number) > (segment.to as number)) {
              issues.push(snapshotIssue(file, segmentPath, 'selfName.from 不能晚于 to'));
            }
            if (segmentName.trim().length > 0 && fromOk && toOk) {
              segments.push({
                name: segmentName,
                from: segment.from as number,
                to: segment.to as number,
              });
            }
          });
          if (segments.length === raw.selfName.length) selfName = segments;
        }
      }

      let lifespan: RegimeLifespan | undefined;
      const fromPresent = raw.lifespanFrom !== undefined;
      const startPresent = raw.start !== undefined;
      const endPresent = raw.end !== undefined;
      const startJdnPresent = raw.startJdn !== undefined;
      const endJdnPresent = raw.endJdn !== undefined;
      const hasLifespanField =
        fromPresent || startPresent || endPresent || startJdnPresent || endJdnPresent;

      if (hasLifespanField) {
        let lifespanOk = true;
        const from =
          raw.lifespanFrom === 'pr16' || raw.lifespanFrom === 'pr9'
            ? (raw.lifespanFrom as 'pr16' | 'pr9')
            : undefined;
        const startInt = typeof raw.start === 'number' && Number.isInteger(raw.start);
        const endInt = typeof raw.end === 'number' && Number.isInteger(raw.end);
        const yearsComplete = fromPresent && startPresent && endPresent;
        const yearsOk = yearsComplete && startInt && endInt;

        if ((fromPresent || startPresent || endPresent) && !yearsOk) {
          issues.push(snapshotIssue(file, `${path}.start`, 'start/end 必须同时给出且为整数'));
          lifespanOk = false;
        }

        if (fromPresent && from === undefined) {
          issues.push(
            snapshotIssue(file, `${path}.lifespanFrom`, 'lifespanFrom 必须为 pr16 或 pr9'),
          );
          lifespanOk = false;
        }

        if (yearsOk && from !== undefined && (raw.start as number) > (raw.end as number)) {
          issues.push(snapshotIssue(file, `${path}.start`, 'start 不能晚于 end'));
          lifespanOk = false;
        }

        if (startJdnPresent || endJdnPresent) {
          if (!startPresent || !endPresent) {
            issues.push(
              snapshotIssue(file, `${path}.startJdn`, 'startJdn/endJdn 须与 start/end 同时给出'),
            );
            lifespanOk = false;
          }

          const startJdnInt =
            raw.startJdn !== undefined &&
            typeof raw.startJdn === 'number' &&
            Number.isInteger(raw.startJdn);
          const endJdnInt =
            raw.endJdn !== undefined &&
            typeof raw.endJdn === 'number' &&
            Number.isInteger(raw.endJdn);
          if ((startJdnPresent && !startJdnInt) || (endJdnPresent && !endJdnInt)) {
            issues.push(snapshotIssue(file, `${path}.startJdn`, 'startJdn/endJdn 必须是整数'));
            lifespanOk = false;
          } else if (
            startJdnInt &&
            endJdnInt &&
            (raw.startJdn as number) > (raw.endJdn as number)
          ) {
            issues.push(snapshotIssue(file, `${path}.startJdn`, 'startJdn 不能晚于 endJdn'));
            lifespanOk = false;
          }
        }

        if (lifespanOk && yearsOk && from !== undefined) {
          lifespan = {
            from,
            start: raw.start as number,
            end: raw.end as number,
            ...(startJdnPresent ? { startJdn: raw.startJdn as number } : {}),
            ...(endJdnPresent ? { endJdn: raw.endJdn as number } : {}),
          };
        }
      }

      if (!idOk) return;

      if (seenIds.has(id)) {
        issues.push(snapshotIssue(file, `${path}.id`, `id 重复：${id}`));
        return;
      }
      seenIds.add(id);

      if (!index.known.has(id)) {
        const entry: RegimeIdKnownEntry = { name };
        if (ddbcDynastyIds !== undefined) {
          entry.ddbcDynastyId = ddbcDynastyIds[0];
          if (ddbcDynastyIds.length > 1) entry.ddbcDynastyIds = [...ddbcDynastyIds];
        }
        if (lifespan !== undefined) entry.lifespan = lifespan;
        if (selfName !== undefined) entry.selfName = selfName;
        index.known.set(id, entry);
      }

      if (ddbcDynastyIds !== undefined) {
        const field = raw.ddbcDynastyIds !== undefined ? 'ddbcDynastyIds' : 'ddbcDynastyId';
        for (const dynastyId of ddbcDynastyIds) {
          const existing = index.byDdbc.get(dynastyId);
          if (existing !== undefined) {
            issues.push(
              snapshotIssue(
                file,
                `${path}.${field}`,
                `ddbcDynastyId 重复：${dynastyId}（${existing} 与 ${id}）`,
              ),
            );
          } else {
            index.byDdbc.set(dynastyId, id);
          }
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
        } else if (id.startsWith('regime:pending-')) {
          issues.push(
            snapshotIssue(
              file,
              `${path}.id`,
              `regime:pending- 前缀只能用于 pendingAttribution：${id}`,
            ),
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

  if (data.pendingAttribution !== undefined) {
    if (!Array.isArray(data.pendingAttribution)) {
      issues.push(snapshotIssue(file, '$.pendingAttribution', 'pendingAttribution 必须是数组'));
    } else {
      data.pendingAttribution.forEach((raw, entryIndex) => {
        const path = `$.pendingAttribution[${entryIndex}]`;
        if (!isRecord(raw)) {
          issues.push(snapshotIssue(file, path, 'pendingAttribution 条目必须是对象'));
          return;
        }

        const id = raw.id;
        const formatOk = typeof id === 'string' && REGIME_ID_PATTERN.test(id);
        let idOk = formatOk;
        if (!formatOk) {
          issues.push(snapshotIssue(file, `${path}.id`, `id 格式错误：${String(id)}`));
        } else if (!id.startsWith('regime:pending-')) {
          issues.push(
            snapshotIssue(file, `${path}.id`, `待归属政权 id 必须以 regime:pending- 开头：${id}`),
          );
          idOk = false;
        }

        const name = typeof raw.name === 'string' ? raw.name : '';
        if (name.trim().length === 0) {
          issues.push(snapshotIssue(file, `${path}.name`, 'name 不能为空'));
        }

        const openIssue = typeof raw.openIssue === 'string' ? raw.openIssue : '';
        if (openIssue.trim().length === 0) {
          issues.push(snapshotIssue(file, `${path}.openIssue`, 'openIssue 不能为空'));
        }

        const reason = typeof raw.reason === 'string' ? raw.reason : '';
        if (reason.trim().length === 0) {
          issues.push(snapshotIssue(file, `${path}.reason`, 'reason 不能为空'));
        }

        if (!idOk || typeof id !== 'string') return;

        if (seenIds.has(id)) {
          issues.push(snapshotIssue(file, `${path}.id`, `id 重复：${id}`));
          return;
        }
        seenIds.add(id);

        if (!index.pending.has(id)) {
          index.pending.set(id, { name, openIssue, reason });
        }
      });
    }
  }

  return { index, issues };
}

export function validatePendingAttributionOpenIssues(
  index: RegimeIdIndex,
  headings: Set<string>,
  file = REGIME_IDS_PATH,
): Issue[] {
  const issues: Issue[] = [];
  for (const [id, entry] of index.pending) {
    if (!headings.has(entry.openIssue)) {
      issues.push(
        snapshotIssue(
          file,
          `$.pendingAttribution.${id}.openIssue`,
          `openIssue 不是 ${OPEN_ISSUES_PATH} 的标题：${entry.openIssue}`,
        ),
      );
    }
  }
  return issues;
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
  const validation = validateRegimeIdSnapshot(result.data, file);
  validation.issues.push(
    ...validatePendingAttributionOpenIssues(validation.index, loadOpenIssueHeadings(rootDir), file),
  );
  return validation;
}

export function isPendingRegimeId(regimeId: string, index: RegimeIdIndex): boolean {
  return index.pending.has(regimeId);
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

  if (index.known.has(regimeId) || index.noCounterpart.has(regimeId) || index.pending.has(regimeId))
    return undefined;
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

export function loadExcludedDdbcDynastyIds(rootDir: string = ROOT_DIR): {
  ids: Set<number>;
  issues: Issue[];
} {
  const ids = new Set<number>();
  const path = join(rootDir, EXCLUDED_FILE);
  const file = displayPath(path, rootDir);
  if (!existsSync(path)) {
    return {
      ids,
      issues: [snapshotIssue(file, '$', `缺少 ${EXCLUDED_FILE}`)],
    };
  }

  const excluded = loadExcluded(rootDir);
  for (const { value } of excluded.items) {
    if (value.ddbcDynastyId === undefined) continue;
    const id = Number(value.ddbcDynastyId);
    if (Number.isInteger(id) && id > 0) ids.add(id);
  }
  return { ids, issues: excluded.issues };
}

export function validateExcludedDynastyIds(
  tables: Pick<EraTables, 'regimes' | 'rulers' | 'eras'>,
  excludedDdbcIds: Set<number>,
): string[] {
  const messages = new Set<string>();
  const check = (regimeId: string): void => {
    const match = DDBC_REGIME_ID_PATTERN.exec(regimeId);
    if (!match) return;
    const ddbcId = Number(match[1]);
    if (!excludedDdbcIds.has(ddbcId)) return;
    messages.add(
      `构建结果仍含已并入的 DDBC 政权 regime:ddbc-${ddbcId}（见 data-src/regimes/excluded.yaml）`,
    );
  };

  for (const regime of tables.regimes) check(regime.id);
  for (const ruler of tables.rulers) {
    check(ruler.id);
    check(ruler.regimeId);
  }
  for (const era of tables.eras) {
    check(era.id);
    check(era.regimeId);
  }

  return [...messages];
}

export function applyRegimeSnapshotMeta(tables: EraTables, index: RegimeIdIndex): void {
  for (const [id, known] of index.known) {
    if (known.selfName === undefined && known.ddbcDynastyIds === undefined) continue;
    const regime = tables.regimes.find((item) => item.id === id);
    if (!regime) continue;
    regime.name = known.name;
    if (known.selfName !== undefined) regime.selfName = known.selfName;
    if (known.ddbcDynastyIds !== undefined) {
      const primary = known.ddbcDynastyIds[0]!;
      const present = tables.presentDdbcDynastyIds?.get(id);
      if (present !== undefined && !present.includes(primary)) {
        const message = `政权 ${id} 的主 DDBC 政权 ${primary} 在构建结果中无月行（当前名称 ${regime.nameTrad}）`;
        const errors = (tables.errors ??= []);
        if (!errors.includes(message)) errors.push(message);
      }
      regime.ddbcDynastyIds = known.ddbcDynastyIds;
      if (known.ddbcDynastyId !== undefined) regime.ddbcDynastyId = known.ddbcDynastyId;
    }
  }
}

export function validateEraLifespans(
  eras: readonly Pick<
    EraSpan,
    'id' | 'name' | 'regimeId' | 'startYear' | 'endYear' | 'startJdn' | 'endJdn'
  >[],
  index: RegimeIdIndex,
): string[] {
  const messages: string[] = [];

  for (const era of eras) {
    const lifespan = index.known.get(era.regimeId)?.lifespan;
    if (!lifespan) continue;

    const label = `era ${era.id}（${era.name}，${era.startYear}–${era.endYear}）`;
    const src = lifespan.from === 'pr9' ? 'PR #9 政权表' : 'PR #16 政权表';

    if (lifespan.startJdn !== undefined) {
      if (era.startJdn < lifespan.startJdn) {
        messages.push(
          `${label}早于政权 ${era.regimeId} 起始 ${lifespan.start}（${src}） JDN ${era.startJdn} < ${lifespan.startJdn}`,
        );
      }
    } else if (era.startYear < lifespan.start) {
      messages.push(`${label}早于政权 ${era.regimeId} 起始 ${lifespan.start}（${src}）`);
    }

    if (lifespan.endJdn !== undefined) {
      if (era.endJdn > lifespan.endJdn) {
        messages.push(
          `${label}晚于政权 ${era.regimeId} 终止 ${lifespan.end}（${src}） JDN ${era.endJdn} > ${lifespan.endJdn}`,
        );
      }
    } else if (era.endYear > lifespan.end) {
      messages.push(`${label}晚于政权 ${era.regimeId} 终止 ${lifespan.end}（${src}）`);
    }
  }

  return messages;
}
