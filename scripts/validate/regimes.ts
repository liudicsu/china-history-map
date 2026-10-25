import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { COVERAGE_END_YEAR, MVP_RANGE } from '../../src/config';
import { isMain } from '../lib/cli';
import { ROOT_DIR, displayPath, isRecord } from '../lib/io';
import { reportIssues, type Issue, type IssueLevel } from '../lib/issues';
import {
  DATA_TABLE_FILE,
  EXCLUDED_FILE,
  loadDataTable,
  loadExcluded,
  loadPending,
  loadRegimes,
  type DataTableEntry,
  type ExcludedDynasty,
  type Located,
  type PendingDynasty,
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

export function readDdbcDynastyIds(sqlitePath: string): Set<string> {
  const db = new Database(sqlitePath, { readonly: true });
  try {
    const rows = db.prepare('select id from t_dynasty').all() as { id: number | string }[];
    return new Set(rows.map((row) => String(row.id)));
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
  pending: Located<PendingDynasty>[] = [],
  ddbcIds?: Set<string>,
): Issue[] {
  const issues: Issue[] = [];
  const known = new Map<string, DdbcDynasty>();
  if (dynasties !== null) {
    for (const dynasty of dynasties) known.set(String(dynasty.id), dynasty);
  }
  const knownIds = ddbcIds ?? new Set(known.keys());

  const included = new Map<string, string>();
  for (const regime of regimes) {
    const rawId = regime.value.ddbcDynastyId;
    if (typeof rawId !== 'string' && typeof rawId !== 'number') continue;
    const id = String(rawId);
    const regimeId = String(regime.value.id);
    if (!included.has(id)) included.set(id, regimeId);

    if (dynasties !== null && !knownIds.has(id)) {
      issues.push({
        level: 'error',
        file: regime.file,
        path: `${regime.path}.ddbcDynastyId`,
        message: `政权 ${regimeId} 的 ddbcDynastyId ${id} 不在 DDBC t_dynasty 中`,
      });
    }
  }

  const excludedIds = new Set<string>();
  for (const entry of excluded) {
    const id = entry.value.ddbcDynastyId;
    if (id !== undefined) excludedIds.add(id);
  }
  const pendingIds = new Set<string>();

  for (const entry of pending) {
    const id = entry.value.ddbcDynastyId;
    if (id === undefined) continue;
    pendingIds.add(id);
    let reported = false;

    if (excludedIds.has(id)) {
      issues.push({
        level: 'error',
        file: entry.file,
        path: entry.path,
        message: `DDBC t_dynasty ${id} 同时列在 pending.yaml 与 excluded.yaml`,
      });
      reported = true;
    }

    if (included.has(id)) {
      issues.push({
        level: 'error',
        file: entry.file,
        path: entry.path,
        message: `DDBC t_dynasty ${id} 已被政权 ${included.get(id)} 收录，应从 pending.yaml 删除`,
      });
      reported = true;
    }

    if (dynasties !== null) {
      const dynasty = known.get(id);
      const inRange =
        dynasty !== undefined &&
        dynasty.firstJdn < MVP_JDN_RANGE[1] &&
        dynasty.lastJdn >= MVP_JDN_RANGE[0];

      if (!inRange) {
        issues.push({
          level: 'error',
          file: entry.file,
          path: entry.path,
          message: `pending.yaml 的 ddbcDynastyId ${id} 不是与 MVP_RANGE 相交的 DDBC 政权`,
        });
      } else if (!reported) {
        issues.push({
          level: 'warn',
          file: entry.file,
          path: entry.path,
          message: `DDBC t_dynasty ${id}「${dynasty.name}」暂缓收录（pending.yaml：${entry.value.reason}；计划 ${entry.value.plannedPr}）`,
        });
      }
    }
  }

  if (dynasties === null) {
    issues.unshift({
      level: 'warn',
      file: 'data-raw/ddbc/time.sqlite',
      path: '$',
      message:
        '缺少 data-raw/ddbc/time.sqlite，跳过 DDBC t_dynasty 收录检查（先运行 npm run data:fetch -- --only=ddbc-time）',
    });
    return issues;
  }

  const level = ddbcInclusionLevel(regimes.length);

  let uncovered = 0;
  for (const dynasty of dynastiesInMvpRange(dynasties)) {
    const id = String(dynasty.id);
    if (included.has(id) || excludedIds.has(id) || pendingIds.has(id)) continue;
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
      message: `政权表为空：${uncovered} 个与 MVP_RANGE 相交的 DDBC 政权待收录（PR8/PR9 录入政权后此项为 ERROR；暂缓的写入 pending.yaml）`,
    });
  }

  for (const entry of excluded) {
    const id = entry.value.ddbcDynastyId;
    if (id === undefined) continue;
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

export function checkDataTableInclusion(
  regimes: Located<Record<string, unknown>>[],
  table: Located<DataTableEntry>[],
  excluded: Located<ExcludedDynasty>[],
  pending: Located<PendingDynasty>[],
): Issue[] {
  const issues: Issue[] = [];

  const regimeIds = new Set<string>();
  for (const regime of regimes) {
    if (typeof regime.value.id === 'string') regimeIds.add(regime.value.id);
  }

  const excludedById = new Map<string, Located<ExcludedDynasty>>();
  for (const entry of excluded) {
    const id = entry.value.regimeId;
    if (id !== undefined) excludedById.set(id, entry);
  }

  const pendingById = new Map<string, Located<PendingDynasty>>();
  const pendingDdbcIds = new Set<string>();
  for (const entry of pending) {
    const id = entry.value.regimeId;
    if (id !== undefined) pendingById.set(id, entry);
    const ddbcDynastyId = entry.value.ddbcDynastyId;
    if (ddbcDynastyId !== undefined) pendingDdbcIds.add(ddbcDynastyId);
  }

  const tableIds = new Set<string>();
  for (const entry of table) {
    const id = entry.value.regimeId;
    tableIds.add(id);
    const ddbcDynastyId = entry.value.ddbcDynastyId;
    const covered =
      regimeIds.has(id) ||
      excludedById.has(id) ||
      pendingById.has(id) ||
      (ddbcDynastyId !== undefined && pendingDdbcIds.has(ddbcDynastyId));
    if (!covered) {
      issues.push({
        level: 'error',
        file: entry.file,
        path: entry.path,
        message: `DATA §4.1 表中的 ${id}（${entry.value.name}）未收录，也未列入 excluded.yaml 或 pending.yaml`,
      });
    }
  }

  for (const entry of pending) {
    const id = entry.value.regimeId;
    if (id === undefined) continue;
    let reported = false;

    if (excludedById.has(id)) {
      issues.push({
        level: 'error',
        file: entry.file,
        path: entry.path,
        message: `政权 ${id} 同时列在 pending.yaml 与 excluded.yaml`,
      });
      reported = true;
    }

    if (regimeIds.has(id)) {
      issues.push({
        level: 'error',
        file: entry.file,
        path: entry.path,
        message: `政权 ${id} 已被政权表收录，应从 pending.yaml 删除`,
      });
      reported = true;
    }

    if (!tableIds.has(id)) {
      issues.push({
        level: 'error',
        file: entry.file,
        path: entry.path,
        message: `pending.yaml 的 regimeId ${id} 不在 DATA §4.1 表中`,
      });
      reported = true;
    }

    if (!reported) {
      issues.push({
        level: 'warn',
        file: entry.file,
        path: entry.path,
        message: `政权 ${id} 暂缓收录（pending.yaml：${entry.value.reason}；计划 ${entry.value.plannedPr}）`,
      });
    }
  }

  for (const entry of excluded) {
    const id = entry.value.regimeId;
    if (id === undefined) continue;

    if (regimeIds.has(id)) {
      issues.push({
        level: 'error',
        file: entry.file,
        path: entry.path,
        message: `政权 ${id} 既被政权表收录，又列在 excluded.yaml`,
      });
    }

    if (!tableIds.has(id)) {
      issues.push({
        level: 'error',
        file: entry.file,
        path: entry.path,
        message: `excluded.yaml 的 regimeId ${id} 不在 DATA §4.1 表中`,
      });
    }
  }

  return issues;
}

export const PERIPHERAL_GROUP = '周边（灰）';

// 依据 DESIGN §13.1：政权色板按地域色系划分，境外诸国统一用灰色；
// 另见 ADR 0007 / docs/review/cn-authority-audit.md B4：喀喇汗按中国历史上的
// 少数民族政权归入「西北」，不进入周边灰色系。因此「周边（灰）」分组与
// labels.region: overseas 必须一一对应。
export function checkPeripheralGroupRegion(
  regimes: Located<Record<string, unknown>>[],
  table: Located<DataTableEntry>[],
): Issue[] {
  const issues: Issue[] = [];
  const regimeById = new Map<string, Located<Record<string, unknown>>>();
  for (const regime of regimes) {
    if (typeof regime.value.id === 'string') regimeById.set(regime.value.id, regime);
  }

  for (const entry of table) {
    const regime = regimeById.get(entry.value.regimeId);
    if (regime === undefined) continue;

    const labels = regime.value.labels;
    const region = isRecord(labels) ? labels.region : undefined;
    const isOverseas = region === 'overseas';
    const isPeripheral = entry.value.group === PERIPHERAL_GROUP;

    if (isPeripheral && !isOverseas) {
      issues.push({
        level: 'error',
        file: entry.file,
        path: entry.path,
        message: `政权 ${entry.value.regimeId} 属于周边（灰）分组，周边（灰）分组须 labels.region 为 overseas`,
      });
    }

    if (isOverseas && !isPeripheral) {
      issues.push({
        level: 'error',
        file: entry.file,
        path: entry.path,
        message: `政权 ${entry.value.regimeId} 的 labels.region 为 overseas，labels.region 为 overseas 的政权须归入 周边（灰） 分组`,
      });
    }
  }

  return issues;
}

export function pendingBlocksBuild(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.BUILD_KIND === 'release' || env.BUILD_KIND === 'preview';
}

export function checkPendingForBuild(
  pending: Located<PendingDynasty>[],
  env: NodeJS.ProcessEnv = process.env,
): Issue[] {
  if (!pendingBlocksBuild(env) || pending.length === 0) return [];

  return pending.map((entry) => {
    const id =
      entry.value.ddbcDynastyId !== undefined
        ? `DDBC t_dynasty ${entry.value.ddbcDynastyId}`
        : `政权 ${entry.value.regimeId}`;
    return {
      level: 'error',
      file: entry.file,
      path: entry.path,
      message: `BUILD_KIND=${env.BUILD_KIND} 构建要求 pending.yaml 为空：${id} 仍暂缓收录（计划 ${entry.value.plannedPr}）`,
    };
  });
}

export interface EraMonthKey {
  eraId: string;
  yearNo: number;
  month: number;
  leap: boolean;
  firstJdn: number;
  lastJdn: number;
}

export function loadEraMonths(rootDir: string = ROOT_DIR): Map<string, EraMonthKey> {
  const file = join(rootDir, 'public/data/eras/months.json');
  const map = new Map<string, EraMonthKey>();
  if (!existsSync(file)) return map;
  try {
    const raw = JSON.parse(readFileSync(file, 'utf8')) as { months?: unknown };
    const months = Array.isArray(raw.months) ? raw.months : [];
    for (const row of months) {
      if (!isRecord(row)) continue;
      if (typeof row.eraId !== 'string') continue;
      if (!integer(row.yearNo) || !integer(row.month)) continue;
      if (!integer(row.firstJdn) || !integer(row.lastJdn)) continue;
      const leap = row.leap === true;
      const key = `${row.eraId}|${row.yearNo}|${row.month}|${leap ? 1 : 0}`;
      map.set(key, {
        eraId: row.eraId,
        yearNo: row.yearNo,
        month: row.month,
        leap,
        firstJdn: row.firstJdn,
        lastJdn: row.lastJdn,
      });
    }
  } catch {
    // 缺文件或损坏时跳过对照
  }
  return map;
}

function eraMonthLookupKey(eraId: string, yearNo: number, month: number, leap: boolean): string {
  return `${eraId}|${yearNo}|${month}|${leap ? 1 : 0}`;
}

function checkLunarRef(
  add: (path: string, message: string) => void,
  field: 'startLunar' | 'endLunar',
  value: unknown,
  calendarYear: number | undefined,
  months: Map<string, EraMonthKey> | undefined,
): void {
  if (value === undefined) return;
  if (!isRecord(value)) {
    add(`.${field}`, `${field} 必须是对象`);
    return;
  }
  if (typeof value.eraId !== 'string' || value.eraId.length === 0) {
    add(`.${field}.eraId`, 'eraId 必须是非空字符串');
  }
  if (!integer(value.yearNo) || value.yearNo < 1) {
    add(`.${field}.yearNo`, 'yearNo 必须是正整数');
  }
  if (!integer(value.month) || value.month < 1 || value.month > 12) {
    add(`.${field}.month`, 'month 必须是 1–12 的整数');
  }
  if (value.leap !== undefined && typeof value.leap !== 'boolean') {
    add(`.${field}.leap`, 'leap 必须是布尔值');
  }
  if (!Array.isArray(value.sources) || value.sources.length < 1) {
    add(`.${field}.sources`, '至少需要 1 条 sources');
  } else {
    const first = value.sources[0];
    if (!isRecord(first) || typeof first.locator !== 'string' || first.locator.length === 0) {
      add(`.${field}.sources[0].locator`, 'sources 须含 locator');
    }
  }

  if (
    months &&
    months.size > 0 &&
    typeof value.eraId === 'string' &&
    integer(value.yearNo) &&
    integer(value.month)
  ) {
    const leap = value.leap === true;
    const hit = months.get(eraMonthLookupKey(value.eraId, value.yearNo, value.month, leap));
    if (!hit) {
      add(
        `.${field}`,
        `months.json 无 (${value.eraId}, yearNo=${value.yearNo}, month=${value.month}, leap=${leap})`,
      );
    } else if (integer(calendarYear)) {
      const [a, b] = calendarYearJdnRange(calendarYear);
      if (hit.lastJdn < a || hit.firstJdn >= b) {
        add(
          `.${field}`,
          `农历月 JDN ${hit.firstJdn}–${hit.lastJdn} 不在公历 ${calendarYear} 年（JDN ${a}–${b - 1}）`,
        );
      }
    }
  }
}

export function checkRegime(
  regime: Located<Record<string, unknown>>,
  knownRegimeIds: Set<string>,
  months?: Map<string, EraMonthKey>,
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

  if (entity.startJdn !== undefined && !integer(entity.startJdn)) {
    add('.startJdn', 'startJdn 必须是整数');
  }
  if (entity.endJdn !== undefined && !integer(entity.endJdn)) {
    add('.endJdn', 'endJdn 必须是整数');
  }

  const endBeyondCoverage = entity.endBeyondCoverage;
  if (endBeyondCoverage !== undefined && typeof endBeyondCoverage !== 'boolean') {
    add('.endBeyondCoverage', 'endBeyondCoverage 必须是布尔值');
  }
  if (endBeyondCoverage === true) {
    if (endOk && end !== COVERAGE_END_YEAR) {
      add('.end', `endBeyondCoverage 为 true 时 end 必须等于 ${COVERAGE_END_YEAR}，当前为 ${end}`);
    }
    if (entity.endJdn !== undefined) {
      add('.endBeyondCoverage', 'endBeyondCoverage 为 true 时不得同时给出 endJdn');
    }
    if (entity.approxEnd === true) {
      add('.endBeyondCoverage', 'endBeyondCoverage 为 true 时不得同时设置 approxEnd');
    }
    if (entity.censoredEnd === true) {
      add(
        '.endBeyondCoverage',
        'endBeyondCoverage 为 true 时不得同时设置 censoredEnd（只用 endBeyondCoverage）',
      );
    }
  }
  if (endOk && end > COVERAGE_END_YEAR) {
    add(
      '.end',
      `end ${end} 超出 v1 覆盖上限 ${COVERAGE_END_YEAR}；仍存续的政权 end 取 ${COVERAGE_END_YEAR} 并标 endBeyondCoverage: true`,
    );
  }

  if (startOk && endOk) {
    if (start > end) add('.start', `start ${start} 大于 end ${end}`);

    if (start === end) {
      if (entity.startJdn === undefined) {
        add('.startJdn', 'start===end 时必须给出 startJdn');
      }
      if (entity.endJdn === undefined) {
        add('.endJdn', 'start===end 时必须给出 endJdn');
      }
      if (entity.subYear !== true) add('.subYear', 'start===end 时 subYear 必须为 true');
    }
  }

  if (integer(entity.startJdn) && integer(entity.endJdn) && entity.startJdn > entity.endJdn) {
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

  checkLunarRef(add, 'startLunar', entity.startLunar, startOk ? start : undefined, months);
  checkLunarRef(add, 'endLunar', entity.endLunar, endOk ? end : undefined, months);

  if (!Array.isArray(entity.sources) || entity.sources.length < 1) {
    add('.sources', '至少需要 1 条 sources');
  }

  if (entity.nominalAllegiance !== undefined && !Array.isArray(entity.nominalAllegiance)) {
    add('.nominalAllegiance', 'nominalAllegiance 必须是数组');
  }

  const labels = entity.labels;
  const polity = isRecord(labels) ? labels.polity : undefined;
  if (
    polity === 'fanzhen' &&
    (entity.nominalAllegiance === undefined ||
      (Array.isArray(entity.nominalAllegiance) && entity.nominalAllegiance.length === 0))
  ) {
    add(
      '.nominalAllegiance',
      '藩镇（polity: fanzhen）必须填写 nominalAllegiance（名义所奉政权及起止年）',
    );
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
  options: { dynasties?: DdbcDynasty[] | null; env?: NodeJS.ProcessEnv } = {},
): Issue[] {
  const regimes = loadRegimes(rootDir);
  const excluded = loadExcluded(rootDir);
  const pending = loadPending(rootDir);
  const dataTable = loadDataTable(rootDir);
  const issues: Issue[] = [
    ...regimes.issues,
    ...excluded.issues,
    ...pending.issues,
    ...dataTable.issues,
  ];
  const pendingBuildIssues = checkPendingForBuild(pending.items, options.env ?? process.env);
  const dataTablePath = join(rootDir, DATA_TABLE_FILE);
  const dataTableIssues = existsSync(dataTablePath)
    ? [
        ...checkDataTableInclusion(regimes.items, dataTable.items, excluded.items, pending.items),
        ...checkPeripheralGroupRegion(regimes.items, dataTable.items),
      ]
    : [];

  const knownRegimeIds = new Set(
    regimes.items.map((item) => item.value.id).filter((id): id is string => typeof id === 'string'),
  );
  const months = loadEraMonths(rootDir);
  for (const regime of regimes.items) issues.push(...checkRegime(regime, knownRegimeIds, months));

  let dynasties: DdbcDynasty[] | null;
  let ddbcIds: Set<string> | undefined;
  if (options.dynasties !== undefined) {
    dynasties = options.dynasties;
  } else {
    const sqlitePath = ddbcSqlitePath(rootDir);
    if (!existsSync(sqlitePath)) {
      dynasties = null;
    } else {
      try {
        dynasties = readDdbcDynasties(sqlitePath);
        ddbcIds = readDdbcDynastyIds(sqlitePath);
      } catch (error) {
        issues.push({
          level: 'error',
          file: displayPath(sqlitePath, rootDir),
          path: '$',
          message: `读取 DDBC t_dynasty 失败：${error instanceof Error ? error.message : String(error)}`,
        });
        issues.push(...dataTableIssues);
        issues.push(...pendingBuildIssues);
        return issues;
      }
    }
  }

  issues.push(
    ...checkDdbcInclusion(regimes.items, excluded.items, dynasties, pending.items, ddbcIds),
  );
  issues.push(...dataTableIssues);
  issues.push(...pendingBuildIssues);
  return issues;
}

export function main(): void {
  reportIssues('regimes', validateRegimes());
}

if (isMain(import.meta.url)) main();
