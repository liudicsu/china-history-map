import { existsSync } from 'node:fs';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { MVP_RANGE } from '../../src/config';
import { isMain } from '../lib/cli';
import { ROOT_DIR, displayPath, isRecord } from '../lib/io';
import { reportIssues, type Issue, type IssueLevel } from '../lib/issues';
import {
  EXCLUDED_FILE,
  loadExcluded,
  loadRegimes,
  type ExcludedDynasty,
  type Located,
} from '../lib/regimes';

export interface DdbcDynasty {
  id: string;
  name: string;
  firstJdn: number;
  lastJdn: number;
}

function integer(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value);
}

export function julianCalendarJdn(year: number, month: number, day: number): number {
  const a = Math.floor((14 - month) / 12);
  const y = year + 4800 - a;
  const m = month + 12 * a - 3;
  return day + Math.floor((153 * m + 2) / 5) + 365 * y + Math.floor(y / 4) - 32083;
}

export function gregorianCalendarJdn(year: number, month: number, day: number): number {
  const a = Math.floor((14 - month) / 12);
  const y = year + 4800 - a;
  const m = month + 12 * a - 3;
  return (
    day +
    Math.floor((153 * m + 2) / 5) +
    365 * y +
    Math.floor(y / 4) -
    Math.floor(y / 100) +
    Math.floor(y / 400) -
    32045
  );
}

export function calendarYearJdnRange(year: number): [number, number] {
  if (year < 1582) {
    return [julianCalendarJdn(year, 1, 1), julianCalendarJdn(year + 1, 1, 1)];
  }
  if (year > 1582) {
    return [gregorianCalendarJdn(year, 1, 1), gregorianCalendarJdn(year + 1, 1, 1)];
  }
  return [julianCalendarJdn(1582, 1, 1), gregorianCalendarJdn(1583, 1, 1)];
}

export const MVP_JDN_RANGE: readonly [number, number] = [
  julianCalendarJdn(MVP_RANGE[0], 1, 1),
  julianCalendarJdn(MVP_RANGE[1], 1, 1),
];

export function ddbcSqlitePath(rootDir: string = ROOT_DIR): string {
  return join(rootDir, 'data-raw', 'ddbc', 'time.sqlite');
}

interface DdbcRow {
  id: number | string;
  name: string | null;
  firstJdn: number;
  lastJdn: number;
}

export function readDdbcDynasties(sqlitePath: string): DdbcDynasty[] {
  const db = new Database(sqlitePath, { readonly: true });
  try {
    const rows = db
      .prepare(
        `select d.id as id,
                (select n.name
                   from t_dynasty_names n
                  where n.dynasty_id = d.id
                  order by case when n.language_id = 1 then 0 else 1 end,
                           n.ranking,
                           n.language_id,
                           n.name
                  limit 1) as name,
                min(m.first) as firstJdn,
                max(m.last) as lastJdn
           from t_dynasty d
           join t_emperor e on e.dynasty_id = d.id
           join t_era r on r.emperor_id = e.id
           join t_month m on m.era_id = r.id
          group by d.id
          order by cast(d.id as integer)`,
      )
      .all() as DdbcRow[];

    return rows.map((row) => ({
      id: String(row.id),
      name: row.name ?? '',
      firstJdn: Number(row.firstJdn),
      lastJdn: Number(row.lastJdn),
    }));
  } finally {
    db.close();
  }
}

export function dynastiesInMvpRange(dynasties: DdbcDynasty[]): DdbcDynasty[] {
  return dynasties.filter(
    (dynasty) => dynasty.firstJdn < MVP_JDN_RANGE[1] && dynasty.lastJdn >= MVP_JDN_RANGE[0],
  );
}

export function ddbcInclusionLevel(regimeCount: number): IssueLevel {
  return regimeCount === 0 ? 'warn' : 'error';
}

export function checkDdbcInclusion(
  regimes: Located<Record<string, unknown>>[],
  excluded: Located<ExcludedDynasty>[],
  dynasties: DdbcDynasty[] | null,
): Issue[] {
  if (dynasties === null) {
    return [
      {
        level: 'warn',
        file: 'data-raw/ddbc/time.sqlite',
        path: '$',
        message:
          '缺少 data-raw/ddbc/time.sqlite，跳过 DDBC t_dynasty 收录检查（先运行 npm run data:fetch -- --only=ddbc-time）',
      },
    ];
  }

  const issues: Issue[] = [];
  const level = ddbcInclusionLevel(regimes.length);
  const known = new Map<string, DdbcDynasty>();
  for (const dynasty of dynasties) known.set(String(dynasty.id), dynasty);

  const included = new Map<string, string>();
  for (const regime of regimes) {
    const rawId = regime.value.ddbcDynastyId;
    if (typeof rawId !== 'string' && typeof rawId !== 'number') continue;
    const id = String(rawId);
    const regimeId = String(regime.value.id);
    if (!included.has(id)) included.set(id, regimeId);

    if (!known.has(id)) {
      issues.push({
        level: 'error',
        file: regime.file,
        path: `${regime.path}.ddbcDynastyId`,
        message: `政权 ${regimeId} 的 ddbcDynastyId ${id} 不在 DDBC t_dynasty 中`,
      });
    }
  }

  const excludedIds = new Set(excluded.map((entry) => entry.value.ddbcDynastyId));

  let uncovered = 0;
  for (const dynasty of dynastiesInMvpRange(dynasties)) {
    const id = String(dynasty.id);
    if (included.has(id) || excludedIds.has(id)) continue;
    uncovered += 1;
    issues.push({
      level,
      file: EXCLUDED_FILE,
      path: '$',
      message: `DDBC t_dynasty ${id}「${dynasty.name}」与 MVP_RANGE 相交（JDN ${dynasty.firstJdn}–${dynasty.lastJdn}），政权表中没有 ddbcDynastyId 为 ${id} 的条目，也未在 excluded.yaml 写明不收理由`,
    });
  }

  if (level === 'warn' && uncovered > 0) {
    issues.push({
      level: 'warn',
      file: EXCLUDED_FILE,
      path: '$',
      message: `政权表为空：${uncovered} 个与 MVP_RANGE 相交的 DDBC 政权待收录（PR8/PR9 录入政权后此项为 ERROR）`,
    });
  }

  for (const entry of excluded) {
    const id = entry.value.ddbcDynastyId;
    const dynasty = known.get(id);
    if (!dynasty) {
      issues.push({
        level: 'error',
        file: entry.file,
        path: entry.path,
        message: `excluded.yaml 的 ddbcDynastyId ${id} 不在 DDBC t_dynasty 中`,
      });
      continue;
    }

    if (dynasty.firstJdn >= MVP_JDN_RANGE[1] || dynasty.lastJdn < MVP_JDN_RANGE[0]) {
      issues.push({
        level: 'warn',
        file: entry.file,
        path: entry.path,
        message: `excluded.yaml 的 ddbcDynastyId ${id} 与 MVP_RANGE 不相交，无需列出`,
      });
    }

    if (included.has(id)) {
      issues.push({
        level: 'error',
        file: entry.file,
        path: entry.path,
        message: `DDBC t_dynasty ${id} 既被政权 ${included.get(id)} 收录，又列在 excluded.yaml`,
      });
    }
  }

  return issues;
}

export function checkRegime(
  regime: Located<Record<string, unknown>>,
  knownRegimeIds: Set<string>,
): Issue[] {
  const issues: Issue[] = [];
  const entity = regime.value;
  const id = String(entity.id);
  const add = (path: string, message: string): void => {
    issues.push({
      level: 'error',
      file: regime.file,
      path: `${regime.path}${path}`,
      message: `政权 ${id}：${message}`,
    });
  };

  const start = entity.start;
  const end = entity.end;
  const startOk = integer(start);
  const endOk = integer(end);
  if (!startOk) add('.start', 'start 必须是整数');
  if (!endOk) add('.end', 'end 必须是整数');

  if (startOk && endOk) {
    if (start > end) add('.start', `start ${start} 大于 end ${end}`);

    if (start === end) {
      if (!integer(entity.startJdn)) add('.startJdn', 'start===end 时 startJdn 必须是整数');
      if (!integer(entity.endJdn)) add('.endJdn', 'start===end 时 endJdn 必须是整数');
      if (entity.subYear !== true) add('.subYear', 'start===end 时 subYear 必须为 true');
    }
  }

  if (
    typeof entity.startJdn === 'number' &&
    typeof entity.endJdn === 'number' &&
    entity.startJdn > entity.endJdn
  ) {
    add('.startJdn', `startJdn ${entity.startJdn} 大于 endJdn ${entity.endJdn}`);
  }

  if (startOk && integer(entity.startJdn)) {
    const [a, b] = calendarYearJdnRange(start);
    if (entity.startJdn < a || entity.startJdn >= b) {
      add('.startJdn', `startJdn ${entity.startJdn} 不在 ${start} 年内（JDN ${a}–${b - 1}）`);
    }
  }

  if (endOk && integer(entity.endJdn)) {
    const [a, b] = calendarYearJdnRange(end);
    if (entity.endJdn < a || entity.endJdn >= b) {
      add('.endJdn', `endJdn ${entity.endJdn} 不在 ${end} 年内（JDN ${a}–${b - 1}）`);
    }
  }

  if (!Array.isArray(entity.sources) || entity.sources.length < 1) {
    add('.sources', '至少需要 1 条 sources');
  }

  const allegiances = entity.nominalAllegiance;
  if (Array.isArray(allegiances)) {
    allegiances.forEach((raw, index) => {
      if (!isRecord(raw)) {
        add(`.nominalAllegiance[${index}]`, `nominalAllegiance[${index}] 必须是对象`);
        return;
      }

      const from = raw.from;
      const to = raw.to;
      const fromOk = integer(from);
      const toOk = integer(to);
      if (startOk && endOk) {
        const intervalOk = fromOk && toOk && from <= to && start <= from && to <= end;
        if (!intervalOk) {
          add(
            `.nominalAllegiance[${index}]`,
            `nominalAllegiance[${index}] ${String(from)}–${String(to)} 不在存续期 ${String(start)}–${String(end)} 内`,
          );
        }
      } else {
        if (!fromOk) {
          add(`.nominalAllegiance[${index}].from`, `nominalAllegiance[${index}].from 必须是整数`);
        }
        if (!toOk) {
          add(`.nominalAllegiance[${index}].to`, `nominalAllegiance[${index}].to 必须是整数`);
        }
        if (fromOk && toOk && from > to) {
          add(
            `.nominalAllegiance[${index}]`,
            `nominalAllegiance[${index}] ${from}–${to} 的 from 大于 to`,
          );
        }
      }

      const target = raw.regimeId;
      if (typeof target !== 'string' || !knownRegimeIds.has(target)) {
        add(
          `.nominalAllegiance[${index}].regimeId`,
          `nominalAllegiance[${index}] 的 regimeId ${String(target)} 不在政权表中`,
        );
      } else if (target === id) {
        add(
          `.nominalAllegiance[${index}].regimeId`,
          `nominalAllegiance[${index}] 的 regimeId 不能指向政权自身`,
        );
      }
    });
  }

  return issues;
}

export function validateRegimes(
  rootDir: string = ROOT_DIR,
  options: { dynasties?: DdbcDynasty[] | null } = {},
): Issue[] {
  const regimes = loadRegimes(rootDir);
  const excluded = loadExcluded(rootDir);
  const issues: Issue[] = [...regimes.issues, ...excluded.issues];

  const knownRegimeIds = new Set(
    regimes.items.map((item) => item.value.id).filter((id): id is string => typeof id === 'string'),
  );
  for (const regime of regimes.items) issues.push(...checkRegime(regime, knownRegimeIds));

  let dynasties: DdbcDynasty[] | null;
  if (options.dynasties !== undefined) {
    dynasties = options.dynasties;
  } else {
    const sqlitePath = ddbcSqlitePath(rootDir);
    if (!existsSync(sqlitePath)) {
      dynasties = null;
    } else {
      try {
        dynasties = readDdbcDynasties(sqlitePath);
      } catch (error) {
        issues.push({
          level: 'error',
          file: displayPath(sqlitePath, rootDir),
          path: '$',
          message: `读取 DDBC t_dynasty 失败：${error instanceof Error ? error.message : String(error)}`,
        });
        return issues;
      }
    }
  }

  issues.push(...checkDdbcInclusion(regimes.items, excluded.items, dynasties));
  return issues;
}

export function main(): void {
  reportIssues('regimes', validateRegimes());
}

if (isMain(import.meta.url)) main();
