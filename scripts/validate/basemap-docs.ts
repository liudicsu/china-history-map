/**
 * BM-6 文档门：docs/OPEN_ISSUES.md 的 BM-6 小节数字必须与底图 sidecar
 * （public/data/core/basemap.sources.json，gitignore 的构建产物）一致，防止文档与
 * 构建结果漂移（steering item 3）。checkBasemapDocNumbers 是纯函数，测试用
 * synthetic fixtures 驱动；main() 遵循 attribution-consistency 的 VALIDATE_ROOT
 * 惯例（fixtures 根缺少文件时整门跳过）。
 */
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { isMain } from '../lib/cli';
import { ROOT_DIR, isRecord, parseDataFileResult } from '../lib/io';
import { reportIssues, type Issue } from '../lib/issues';

const OPEN_ISSUES_FILE = 'docs/OPEN_ISSUES.md';
const SIDECAR_FILE = 'public/data/core/basemap.sources.json';
const DATA_BUILD_HINT = '；干净检出后请先运行 npm run data:fetch && npm run data:build';
const NEXT_HEADING_RE = /^### /;
/** BM-6 的洞元组：`(113.1747,35.3402) 0.749 km² → CN-SD`（省码可省略）。 */
const HOLE_TUPLE_SOURCE =
  '\\((-?[\\d.]+),\\s*(-?[\\d.]+)\\) ([\\d.]+) km²(?:\\s*→\\s*([^\\s，。；、（(]{1,12}))?';
/** 文档元组里 “→” 后的省码必须形如 CN-XX（两位大写），否则报 ERROR。 */
const HOLE_CODE_RE = /^CN-[A-Z]{2}$/;
/** sidecar 洞面积 ≥ 0.001 km² 才必须逐条列进文档；更小的洞允许只作汇总。 */
const LISTABLE_HOLE_KM2 = 0.001;

const PARTS_PHRASE = '本地构建数 (\\d+) 片';
const TO_NEIGHBOURS_PHRASE = '归邻国 (\\d+) 片 ([\\d.]+) km²';
const COASTAL_SPLIT_PHRASE = '中国 ([\\d.]+) km²、邻国 ([\\d.]+) km²';
const RESTORED_PHRASE = '恢复入中国合计 ([\\d.]+) km²';
const DROPPED_PHRASE = '丢弃 (\\d+) 片 ([\\d.]+) m²';

interface SidecarNumber {
  value: number | undefined;
  at: string;
}

interface SidecarHole {
  lon: number;
  lat: number;
  areaKm2: number;
  code?: string;
  at: string;
}

function formatSidecarValue(value: unknown): string {
  return JSON.stringify(value ?? null);
}

function readNumber(holder: unknown, key: string, at: string): SidecarNumber {
  const raw = isRecord(holder) ? holder[key] : undefined;
  return { value: typeof raw === 'number' && Number.isFinite(raw) ? raw : undefined, at };
}

/** 保留 n 位小数的十进制安全舍入：先做 epsilon 修正，避免 1.15*10=11.499… 这类
 * 浮点陷阱把本应进位的值舍成 1.1（round1 等都走这里）。 */
function roundTo(value: number, digits: number): number {
  const scale = 10 ** digits;
  return Math.round((value + Number.EPSILON * Math.abs(value)) * scale) / scale;
}

function round1(value: number): number {
  return roundTo(value, 1);
}

function round4(value: number): number {
  return roundTo(value, 4);
}

function round3(value: number): number {
  return roundTo(value, 3);
}

function describeHole(hole: { lon: number; lat: number; areaKm2: number; code?: string }): string {
  return `(${hole.lon}, ${hole.lat}) ${hole.areaKm2} km²${hole.code ? ` → ${hole.code}` : ''}`;
}

export function checkBasemapDocNumbers(openIssuesMd: string, sidecar: unknown): Issue[] {
  const issues: Issue[] = [];
  const fail = (path: string, message: string): void => {
    issues.push({ level: 'error', file: OPEN_ISSUES_FILE, path, message });
  };

  const lines = openIssuesMd.split('\n');
  const start = lines.findIndex((line) => line.startsWith('### BM-6 '));
  if (start < 0) {
    fail('$', '缺少 ### BM-6 小节，无法核对文档与 sidecar 数字');
    return issues;
  }
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i += 1) {
    if (NEXT_HEADING_RE.test(lines[i])) {
      end = i;
      break;
    }
  }
  const section = lines.slice(start, end).join('\n');
  const headingPath = `line ${start + 1}`;

  /** 匹配处所在行（整篇文档的 1-based 行号）。 */
  const pathOf = (index: number): string =>
    `line ${start + section.slice(0, index).split('\n').length}`;

  const gaps = isRecord(sidecar) ? sidecar.gaps : undefined;
  const parts = readNumber(gaps, 'parts', 'gaps.parts');
  const toNeighbours = isRecord(gaps) ? gaps.toNeighbours : undefined;
  const toNeighboursCount = readNumber(toNeighbours, 'count', 'gaps.toNeighbours.count');
  const toNeighboursArea = readNumber(toNeighbours, 'areaKm2', 'gaps.toNeighbours.areaKm2');
  const coastalSplit = isRecord(gaps) ? gaps.coastalSplit : undefined;
  const toChina = readNumber(coastalSplit, 'areaKm2ToChina', 'gaps.coastalSplit.areaKm2ToChina');
  const toNeighbour = readNumber(
    coastalSplit,
    'areaKm2ToNeighbour',
    'gaps.coastalSplit.areaKm2ToNeighbour',
  );
  const restored = isRecord(gaps) ? gaps.restored : undefined;
  const restoredArea = readNumber(restored, 'areaKm2', 'gaps.restored.areaKm2');
  const dropped = isRecord(gaps) ? gaps.dropped : undefined;
  const droppedCount = readNumber(dropped, 'count', 'gaps.dropped.count');
  const droppedArea = readNumber(dropped, 'areaM2', 'gaps.dropped.areaM2');

  const mismatch = (
    path: string,
    what: string,
    unit: string,
    docValue: number,
    sidecarNumber: SidecarNumber,
  ): void => {
    fail(
      path,
      `BM-6 ${what}不一致：文档 ${docValue} ${unit}，sidecar ${sidecarNumber.at} ${formatSidecarValue(
        sidecarNumber.value,
      )}`,
    );
  };

  const checkIntegerPhrase = (
    re: RegExp,
    phrase: string,
    sidecarNumber: SidecarNumber,
    what: string,
    unit: string,
  ): void => {
    const match = re.exec(section);
    if (!match) {
      fail(headingPath, `缺少必需短语“${phrase}”`);
      return;
    }
    const docValue = Number(match[1]);
    if (docValue !== sidecarNumber.value) {
      mismatch(pathOf(match.index), what, unit, docValue, sidecarNumber);
    }
  };

  /** sidecar 值先按文档口径保留 1 位小数再比较（文档写的就是 1 位小数）。 */
  const checkAreaPhrase = (
    re: RegExp,
    group: number,
    phrase: string,
    sidecarNumber: SidecarNumber,
    what: string,
    unit: string,
  ): void => {
    const match = re.exec(section);
    if (!match) {
      fail(headingPath, `缺少必需短语“${phrase}”`);
      return;
    }
    checkAreaAt(match, group, sidecarNumber, what, unit);
  };

  const checkAreaAt = (
    match: RegExpExecArray,
    group: number,
    sidecarNumber: SidecarNumber,
    what: string,
    unit: string,
  ): void => {
    const docValue = Number(match[group]);
    const expected = sidecarNumber.value === undefined ? undefined : round1(sidecarNumber.value);
    if (docValue !== expected) {
      mismatch(pathOf(match.index), what, unit, docValue, sidecarNumber);
    }
  };

  checkIntegerPhrase(new RegExp(PARTS_PHRASE), PARTS_PHRASE, parts, '本地构建数', '片');

  const toNeighboursRe = new RegExp(TO_NEIGHBOURS_PHRASE);
  const toNeighboursMatch = toNeighboursRe.exec(section);
  if (!toNeighboursMatch) {
    fail(headingPath, `缺少必需短语“${TO_NEIGHBOURS_PHRASE}”`);
  } else {
    const docCount = Number(toNeighboursMatch[1]);
    if (docCount !== toNeighboursCount.value) {
      mismatch(pathOf(toNeighboursMatch.index), '归邻国片数', '片', docCount, toNeighboursCount);
    }
    checkAreaAt(toNeighboursMatch, 2, toNeighboursArea, '归邻国面积', 'km²');
  }

  const coastalRe = new RegExp(COASTAL_SPLIT_PHRASE);
  const coastalMatch = coastalRe.exec(section);
  if (!coastalMatch) {
    fail(headingPath, `缺少必需短语“${COASTAL_SPLIT_PHRASE}”`);
  } else {
    checkAreaAt(coastalMatch, 1, toChina, '中国面积', 'km²');
    checkAreaAt(coastalMatch, 2, toNeighbour, '邻国面积', 'km²');
  }

  checkAreaPhrase(
    new RegExp(RESTORED_PHRASE),
    1,
    RESTORED_PHRASE,
    restoredArea,
    '恢复入中国合计',
    'km²',
  );

  const droppedRe = new RegExp(DROPPED_PHRASE);
  const droppedMatch = droppedRe.exec(section);
  if (!droppedMatch) {
    fail(headingPath, `缺少必需短语“${DROPPED_PHRASE}”`);
  } else {
    const docCount = Number(droppedMatch[1]);
    if (docCount !== droppedCount.value) {
      mismatch(pathOf(droppedMatch.index), '丢弃片数', '片', docCount, droppedCount);
    }
    checkAreaAt(droppedMatch, 2, droppedArea, '丢弃面积', 'm²');
  }

  const sidecarHoles = collectSidecarHoles(sidecar);
  const docHoles: Array<{
    lon: number;
    lat: number;
    areaKm2: number;
    code?: string;
    index: number;
  }> = [];
  for (const match of [...section.matchAll(new RegExp(HOLE_TUPLE_SOURCE, 'g'))]) {
    const codeGroup = typeof match[4] === 'string' ? match[4] : undefined;
    const docHole: {
      lon: number;
      lat: number;
      areaKm2: number;
      code?: string;
      index: number;
    } = {
      lon: Number(match[1]),
      lat: Number(match[2]),
      areaKm2: Number(match[3]),
      code: codeGroup,
      index: match.index,
    };
    if (codeGroup !== undefined && !HOLE_CODE_RE.test(codeGroup)) {
      fail(
        pathOf(match.index),
        `BM-6 洞 ${describeHole(docHole)} 省码 ${codeGroup} 不是合法的两位省码（应为 CN-XX）`,
      );
      docHole.code = undefined;
    }
    docHoles.push(docHole);
  }
  /** 一对一消耗：每个文档元组最多满足一个 sidecar 洞，多余的 sidecar 洞即缺失。 */
  const consumed = new Set<number>();
  const missingHoles: SidecarHole[] = [];
  for (const hole of sidecarHoles) {
    const consumedDocIndex = docHoles.findIndex(
      (docHole, j) => !consumed.has(j) && holesMatch(hole, docHole),
    );
    if (consumedDocIndex >= 0) {
      consumed.add(consumedDocIndex);
      continue;
    }
    if (hole.areaKm2 >= LISTABLE_HOLE_KM2) missingHoles.push(hole);
  }
  for (const docHole of docHoles) {
    if (sidecarHoles.some((hole) => holesMatch(hole, docHole))) continue;
    fail(
      pathOf(docHole.index),
      `BM-6 洞 ${describeHole(docHole)} 在 sidecar 洞清单（gaps.holesFilled.inland/afterRestore 与 validity.countryHolesFilled）中不存在`,
    );
  }
  if (missingHoles.length > 0) {
    fail(
      headingPath,
      `BM-6 缺少 sidecar 洞（areaKm2 ≥ ${LISTABLE_HOLE_KM2}）：${missingHoles
        .map((hole) => `${describeHole(hole)}（${hole.at}）`)
        .join('；')}`,
    );
  }

  return issues;
}

/** sidecar 洞与文档洞元组：形心 4 位小数、面积 3 位小数；文档给了省码时须一致。 */
function holesMatch(
  hole: SidecarHole,
  docHole: { lon: number; lat: number; areaKm2: number; code?: string },
): boolean {
  return (
    round4(hole.lon) === round4(docHole.lon) &&
    round4(hole.lat) === round4(docHole.lat) &&
    round3(hole.areaKm2) === round3(docHole.areaKm2) &&
    (docHole.code === undefined || hole.code === docHole.code)
  );
}

function collectSidecarHoles(sidecar: unknown): SidecarHole[] {
  const holes: SidecarHole[] = [];
  if (!isRecord(sidecar)) return holes;
  const gaps = sidecar.gaps;
  const holesFilled = isRecord(gaps) ? gaps.holesFilled : undefined;
  for (const key of ['inland', 'afterRestore'] as const) {
    const branch = isRecord(holesFilled) ? holesFilled[key] : undefined;
    const list = isRecord(branch) ? branch.holes : undefined;
    if (!Array.isArray(list)) continue;
    list.forEach((hole, index) => {
      const parsed = parseSidecarHole(hole, `gaps.holesFilled.${key}.holes[${index}]`);
      if (parsed) holes.push(parsed);
    });
  }
  const validity = sidecar.validity;
  const countryHoles = isRecord(validity) ? validity.countryHolesFilled : undefined;
  const list = isRecord(countryHoles) ? countryHoles.holes : undefined;
  if (Array.isArray(list)) {
    list.forEach((hole, index) => {
      const parsed = parseSidecarHole(hole, `validity.countryHolesFilled.holes[${index}]`);
      if (parsed) holes.push(parsed);
    });
  }
  return holes;
}

function parseSidecarHole(value: unknown, at: string): SidecarHole | undefined {
  if (!isRecord(value)) return undefined;
  const centroid = value.centroid;
  if (
    !Array.isArray(centroid) ||
    centroid.length !== 2 ||
    !centroid.every((item) => typeof item === 'number' && Number.isFinite(item))
  ) {
    return undefined;
  }
  const areaKm2 = value.areaKm2;
  if (typeof areaKm2 !== 'number' || !Number.isFinite(areaKm2)) return undefined;
  const code = typeof value.code === 'string' ? value.code : undefined;
  return { lon: centroid[0], lat: centroid[1], areaKm2, code, at };
}

export async function main(): Promise<void> {
  const rootDir = process.env.VALIDATE_ROOT ? resolve(process.env.VALIDATE_ROOT) : ROOT_DIR;
  const sidecarPath = resolve(rootDir, SIDECAR_FILE);
  if (!existsSync(sidecarPath)) {
    if (process.env.VALIDATE_ROOT) {
      reportIssues('basemap-docs', []);
      return;
    }
    reportIssues('basemap-docs', [
      {
        level: 'error',
        file: SIDECAR_FILE,
        path: '$',
        message: `缺少 ${SIDECAR_FILE}${DATA_BUILD_HINT}`,
      },
    ]);
    return;
  }
  const parsed = parseDataFileResult(sidecarPath, rootDir);
  if (parsed.issue) {
    reportIssues('basemap-docs', [parsed.issue]);
    return;
  }
  const docPath = resolve(rootDir, OPEN_ISSUES_FILE);
  if (!existsSync(docPath)) {
    reportIssues('basemap-docs', [
      {
        level: 'error',
        file: OPEN_ISSUES_FILE,
        path: '$',
        message: `缺少 ${OPEN_ISSUES_FILE}`,
      },
    ]);
    return;
  }
  const openIssuesMd = readFileSync(docPath, 'utf8');
  reportIssues('basemap-docs', checkBasemapDocNumbers(openIssuesMd, parsed.data));
}

if (isMain(import.meta.url)) void main();
