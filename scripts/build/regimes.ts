/**
 * Territory-hand build (PR10): hand-drawn pieces, missing-data marks, capital
 * points and tribal areas from `data-src/regimes/` only. The core package never
 * reads other packages' build products; `admin/hand-piece-clip.json` is a
 * client-runtime overlay produced in M2.
 */
import { execFileSync } from 'node:child_process';
import {
  closeSync,
  mkdirSync,
  openSync,
  rmSync,
  statSync,
  writeFileSync,
  writeSync,
} from 'node:fs';
import { join } from 'node:path';
import type { Feature } from 'geojson';
import { MVP_RANGE } from '../../src/config';
import { ROOT_DIR, isRecord } from '../lib/io';
import {
  displayEnd,
  loadCapitals,
  loadMissingMarks,
  loadRegimes,
  loadTerritoryPieces,
  loadTribalAreas,
  type CapitalPoint,
  type MissingMark,
  type PieceRecord,
  type TribalRecord,
} from '../lib/regimes';
import { upsertSourcesRecords } from '../lib/sources-json';
import {
  KEY_YEAR_BORROWS,
  allBorrowRules,
  borrowIndexEntries,
  buildBorrowFeatures,
  regimeLives,
  type BorrowYearsEntry,
  type KeyYearBorrow,
} from '../lib/territory-borrow';
import { validateTerritory } from '../validate/territory';

type Range = readonly [number, number];

export interface TerritoryBuildInput {
  regimes: Record<string, unknown>[];
  pieces: PieceRecord[];
  missing: MissingMark[];
  capitals: CapitalPoint[];
  tribal: TribalRecord[];
}

export interface TerritoryLayers {
  piece: Feature[];
  missing: Feature[];
  capital: Feature[];
  tribal: Feature[];
  /** TR-56 / TR-57：离散关键年与登记年段借 1111 谭图面（邻年近似），独立 fid 编号。 */
  borrow: Feature[];
}

export interface TerritoryMissingEntry {
  regimeId: string;
  from: number;
  to: number;
  note?: string;
  fids: number[];
}

export interface TerritoryRegimeEntry {
  id: string;
  name: string;
  start: number;
  end: number;
  subYear?: boolean;
  startJdn?: number;
  endJdn?: number;
  startLunar?: { eraId: string; yearNo: number; month: number; leap?: boolean };
  endLunar?: { eraId: string; yearNo: number; month: number; leap?: boolean };
  [key: string]: unknown;
}

export interface TerritoryIndex {
  schema: string;
  range: [number, number];
  pieces: Record<string, unknown>[];
  missing: TerritoryMissingEntry[];
  capitals: Record<string, unknown>[];
  tribal: Record<string, unknown>[];
  regimes: TerritoryRegimeEntry[];
  /** TR-56 / TR-57：各政权借图的离散年份、年段与标注（`borrow` 图层的说明）。 */
  borrows: BorrowYearsEntry[];
  clip: { file: string; note: string };
}

export interface RegimesBuildOptions {
  root?: string;
  outDir?: string;
  buildDir?: string;
  tippecanoe?: string | null;
}

const LAYER_NAMES = ['piece', 'missing', 'capital', 'tribal', 'borrow'] as const;
type LayerName = (typeof LAYER_NAMES)[number];

const CLIP_FILE = 'admin/hand-piece-clip.json';
const CLIP_NOTE = 'M2 前为空；客户端运行时按此隐藏/裁剪手绘 piece（DATA §1.2 构建期派生值第 2 条）';

function slimLunar(value: unknown): TerritoryRegimeEntry['startLunar'] | undefined {
  if (!isRecord(value)) return undefined;
  const eraId = value.eraId;
  const yearNo = value.yearNo;
  const month = value.month;
  if (typeof eraId !== 'string' || typeof yearNo !== 'number' || typeof month !== 'number') {
    return undefined;
  }
  const out: { eraId: string; yearNo: number; month: number; leap?: boolean } = {
    eraId,
    yearNo,
    month,
  };
  if (value.leap === true) out.leap = true;
  return out;
}

function intersectsRange(start: number, end: number, range: Range): boolean {
  return Math.max(start, range[0]) < Math.min(displayEnd(start, end), range[1]);
}

function byString(left: string, right: string): number {
  return left.localeCompare(right);
}

function propId(props: Record<string, unknown>): string {
  return typeof props.id === 'string' ? props.id : String(props.id ?? '');
}

function selectedPieces(input: TerritoryBuildInput, range: Range): TerritoryBuildInput['pieces'] {
  return input.pieces
    .filter((record) => {
      const vf = record.props.vf;
      const vt = record.props.vt;
      return typeof vf === 'number' && typeof vt === 'number' && intersectsRange(vf, vt, range);
    })
    .sort((left, right) => byString(propId(left.props), propId(right.props)));
}

function selectedCapitals(input: TerritoryBuildInput, range: Range): CapitalPoint[] {
  return input.capitals
    .filter((capital) => intersectsRange(capital.from, capital.to, range))
    .sort((left, right) => byString(left.id, right.id));
}

function selectedTribal(input: TerritoryBuildInput, range: Range): TerritoryBuildInput['tribal'] {
  return input.tribal
    .filter((record) => {
      const from = record.props.from;
      const to = record.props.to;
      return typeof from === 'number' && typeof to === 'number' && intersectsRange(from, to, range);
    })
    .sort((left, right) => byString(propId(left.props), propId(right.props)));
}

function sortedMarks(input: TerritoryBuildInput): MissingMark[] {
  return [...input.missing].sort(
    (left, right) =>
      byString(left.regimeId, right.regimeId) || left.from - right.from || left.to - right.to,
  );
}

function regimeNames(input: TerritoryBuildInput): Map<string, string> {
  const names = new Map<string, string>();
  for (const regime of input.regimes) {
    if (typeof regime.id !== 'string') continue;
    names.set(
      regime.id,
      typeof regime.name === 'string' && regime.name.trim().length > 0 ? regime.name : regime.id,
    );
  }
  return names;
}

function buildMissingLayer(
  input: TerritoryBuildInput,
  range: Range,
): { features: Feature[]; fidsByMark: number[][] } {
  const features: Feature[] = [];
  const fidsByMark: number[][] = [];
  const names = regimeNames(input);

  const capitalsByRegime = new Map<string, CapitalPoint[]>();
  for (const capital of input.capitals) {
    const list = capitalsByRegime.get(capital.regimeId);
    if (list) list.push(capital);
    else capitalsByRegime.set(capital.regimeId, [capital]);
  }
  for (const list of capitalsByRegime.values()) {
    list.sort((left, right) => byString(left.id, right.id));
  }

  for (const mark of sortedMarks(input)) {
    const fids: number[] = [];
    for (const capital of capitalsByRegime.get(mark.regimeId) ?? []) {
      let y0 = Math.max(mark.from, capital.from);
      let y1 = Math.min(displayEnd(mark.from, mark.to), displayEnd(capital.from, capital.to));
      y0 = Math.max(y0, range[0]);
      y1 = Math.min(y1, range[1]);
      if (!(y0 < y1)) continue;
      // fid 从 1 开始：tippecanoe --use-attribute-for-id 不能用 0
      // （"Can't represent too-large feature ID 0"），feature-state 在 fid 0 上失效。
      const fid = features.length + 1;
      fids.push(fid);
      features.push({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [capital.lng, capital.lat] },
        properties: {
          fid,
          regimeId: mark.regimeId,
          name: names.get(mark.regimeId) ?? mark.regimeId,
          capitalId: capital.id,
          y0,
          y1,
        },
      });
    }
    fidsByMark.push(fids);
  }

  return { features, fidsByMark };
}

/**
 * piece 运行时 fid = 文件里存的 `geomRef.fid`（TR-33，牵头方 2026-10-26 ①）。
 * 此前按 id 排序重新编号，新文件插入后运行时 fid 与存储 fid 漂移；现直接用存储值，
 * 缺失或非法（非 core / 非 ≥1 整数）即构建失败。存储 fid 全局唯一由 T8 门禁保证。
 */
export function storedPieceFid(props: Record<string, unknown>): number {
  const geomRef = props.geomRef;
  if (
    isRecord(geomRef) &&
    geomRef.pkg === 'core' &&
    typeof geomRef.fid === 'number' &&
    Number.isInteger(geomRef.fid) &&
    geomRef.fid >= 1
  ) {
    return geomRef.fid;
  }
  throw new Error(
    `piece ${propId(props)} 缺少合法的存储 fid（geomRef: { pkg: 'core', fid: 正整数 }）；运行时 fid 直接取存储值（TR-33）`,
  );
}

/**
 * 运行时 fid 门禁（TR-33）：piece 图层每个要素的 `fid` 与索引 `geomRef.fid` 都必须等于
 * 该 piece 文件里存的 `geomRef.fid`，且图层内 fid 不重复。返回问题列表（空 = 通过）。
 */
export function checkRuntimePieceFids(
  input: TerritoryBuildInput,
  layers: Pick<TerritoryLayers, 'piece'>,
  index: Pick<TerritoryIndex, 'pieces'>,
): string[] {
  const issues: string[] = [];
  const stored = new Map<string, unknown>();
  for (const record of input.pieces) {
    const geomRef = record.props.geomRef;
    stored.set(propId(record.props), isRecord(geomRef) ? geomRef.fid : undefined);
  }
  const seen = new Map<unknown, string>();
  for (const feature of layers.piece) {
    const props = feature.properties ?? {};
    const id = propId(props);
    const fid = props.fid;
    if (!stored.has(id)) issues.push(`piece 图层要素 ${id} 不在输入 piece 中`);
    else if (fid !== stored.get(id))
      issues.push(`piece ${id} 运行时 fid ${String(fid)} ≠ 存储 fid ${String(stored.get(id))}`);
    const dup = seen.get(fid);
    if (dup !== undefined) issues.push(`piece 图层 fid ${String(fid)} 重复：${dup} 与 ${id}`);
    else seen.set(fid, id);
  }
  for (const record of index.pieces) {
    const id = propId(record);
    const geomRef = record.geomRef;
    const fid = isRecord(geomRef) ? geomRef.fid : undefined;
    if (!stored.has(id)) issues.push(`索引 piece ${id} 不在输入 piece 中`);
    else if (fid !== stored.get(id))
      issues.push(
        `索引 piece ${id} geomRef.fid ${String(fid)} ≠ 存储 fid ${String(stored.get(id))}`,
      );
  }
  return issues;
}

export function buildTerritoryLayers(
  input: TerritoryBuildInput,
  range: Range = MVP_RANGE,
  borrows: readonly KeyYearBorrow[] = KEY_YEAR_BORROWS,
): TerritoryLayers {
  const piece: Feature[] = selectedPieces(input, range).map((record) => {
    const props = record.props;
    const vf = props.vf as number;
    const vt = props.vt as number;
    const fid = storedPieceFid(props);
    return {
      type: 'Feature',
      geometry: record.geometry as Feature['geometry'],
      properties: {
        fid,
        id: props.id,
        regimeId: props.regimeId,
        vf,
        vt,
        y0: vf,
        y1: displayEnd(vf, vt),
        confidence: props.confidence,
        subYear: props.subYear === true,
      },
    };
  });

  const capital: Feature[] = selectedCapitals(input, range).map((record, index) => {
    const fid = index + 1;
    return {
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [record.lng, record.lat] },
      properties: {
        fid,
        id: record.id,
        regimeId: record.regimeId,
        name: record.name,
        y0: record.from,
        y1: displayEnd(record.from, record.to),
        confidence: record.confidence,
      },
    };
  });

  const tribal: Feature[] = selectedTribal(input, range).map((record, index) => {
    const props = record.props;
    const from = props.from as number;
    const to = props.to as number;
    const fid = index + 1;
    return {
      type: 'Feature',
      geometry: record.geometry as Feature['geometry'],
      properties: {
        fid,
        id: props.id,
        name: props.name,
        y0: from,
        y1: displayEnd(from, to),
        confidence: props.confidence,
      },
    };
  });

  return {
    piece,
    missing: buildMissingLayer(input, range).features,
    capital,
    tribal,
    borrow: buildBorrowFeatures(input.pieces, regimeLives(input.regimes), range, borrows),
  };
}

export function buildTerritoryIndex(
  input: TerritoryBuildInput,
  layers: TerritoryLayers,
  range: Range = MVP_RANGE,
  borrows: readonly KeyYearBorrow[] = KEY_YEAR_BORROWS,
): TerritoryIndex {
  const pieces = selectedPieces(input, range).map((record) => {
    const fid = storedPieceFid(record.props);
    const props = { ...record.props };
    // Index entries are TerritoryPiece: hand-drawn → core geomRef (ADR 0002).
    // Do not leave a bare `fid` (additionalProperties: false). fid = 存储值（TR-33）。
    props.geomRef = { pkg: 'core', fid };
    return props;
  });

  const { fidsByMark } = buildMissingLayer(input, range);
  const missing = sortedMarks(input).map((mark, index) => {
    const entry: TerritoryMissingEntry = {
      regimeId: mark.regimeId,
      from: mark.from,
      to: mark.to,
      fids: fidsByMark[index] ?? [],
    };
    if (mark.note !== undefined) entry.note = mark.note;
    return entry;
  });

  const capitals = selectedCapitals(input, range).map((record, index) => ({
    ...record,
    fid: index + 1,
  }));

  const tribal = selectedTribal(input, range).map((record, index) => ({
    ...record.props,
    fid: index + 1,
  }));

  const regimes: TerritoryRegimeEntry[] = [];
  for (const regime of input.regimes) {
    if (typeof regime.id !== 'string') continue;
    const start = regime.start;
    const end = regime.end;
    if (
      typeof start !== 'number' ||
      !Number.isInteger(start) ||
      typeof end !== 'number' ||
      !Number.isInteger(end)
    ) {
      continue;
    }
    if (!intersectsRange(start, end, range)) continue;

    const entry: TerritoryRegimeEntry = {
      id: regime.id,
      name:
        typeof regime.name === 'string' && regime.name.trim().length > 0 ? regime.name : regime.id,
      start,
      end,
    };
    if (regime.subYear === true) entry.subYear = true;
    if (typeof regime.startJdn === 'number') entry.startJdn = regime.startJdn;
    if (typeof regime.endJdn === 'number') entry.endJdn = regime.endJdn;
    const startLunar = slimLunar(regime.startLunar);
    if (startLunar) entry.startLunar = startLunar;
    const endLunar = slimLunar(regime.endLunar);
    if (endLunar) entry.endLunar = endLunar;
    regimes.push(entry);
  }

  return {
    schema: 'territory-hand/1',
    range: [range[0], range[1]],
    pieces,
    missing,
    capitals,
    tribal,
    regimes,
    borrows: borrowIndexEntries(input.pieces, regimeLives(input.regimes), range, borrows),
    clip: { file: CLIP_FILE, note: CLIP_NOTE },
  };
}

function collectSourcesFrom(value: unknown, collected: Record<string, unknown>[]): void {
  if (!Array.isArray(value)) return;
  for (const source of value) {
    if (isRecord(source)) collected.push(source);
  }
}

export function collectTerritorySources(input: TerritoryBuildInput): Record<string, unknown>[] {
  const raw: Record<string, unknown>[] = [];
  for (const record of input.pieces) collectSourcesFrom(record.props.sources, raw);
  for (const capital of input.capitals) collectSourcesFrom(capital.sources, raw);
  for (const record of input.tribal) collectSourcesFrom(record.props.sources, raw);

  const seen = new Set<string>();
  const sources: Record<string, unknown>[] = [];
  for (const source of raw) {
    const key = JSON.stringify({
      id: source.id,
      locator: source.locator,
      textBasis: source.textBasis,
      kind: source.kind,
      license: source.license,
    });
    if (seen.has(key)) continue;
    seen.add(key);
    sources.push(source);
  }
  return sources;
}

function findExecutable(name: string): string | undefined {
  const path = process.env.PATH ?? '';
  return path
    .split(':')
    .map((dir) => join(dir, name))
    .find((candidate) => {
      try {
        return statSync(candidate).isFile();
      } catch {
        return false;
      }
    });
}

function writeLayerFile(path: string, features: Feature[]): void {
  writeFileSync(path, `${JSON.stringify({ type: 'FeatureCollection', features }, null, 2)}\n`);
}

/**
 * TR-67：逐要素写出 FeatureCollection，不拼整串。借图层（5000+ 要素、每面整份几何）整体
 * `JSON.stringify(..., null, 2)` 会超出 V8 字符串上限（「Invalid string length」）。
 * 输出与 `writeLayerFile` 逐字节相同（缩进 2、要素再缩进 4、末尾换行），只是分块写入。
 */
export function writeLayerFileStreaming(path: string, features: readonly Feature[]): void {
  if (features.length === 0) {
    writeLayerFile(path, []);
    return;
  }
  const fd = openSync(path, 'w');
  try {
    writeSync(fd, '{\n  "type": "FeatureCollection",\n  "features": [\n');
    features.forEach((feature, i) => {
      // JSON.stringify 会把字符串里的换行转义为 \n，结构换行才是真换行，可安全整体再缩进。
      const body = JSON.stringify(feature, null, 2).replace(/\n/g, '\n    ');
      writeSync(fd, `${i === 0 ? '' : ',\n'}    ${body}`);
    });
    writeSync(fd, '\n  ]\n}\n');
  } finally {
    closeSync(fd);
  }
}

export async function runRegimesBuild(options: RegimesBuildOptions = {}): Promise<void> {
  const root = options.root ?? ROOT_DIR;
  const buildDir = options.buildDir ?? join(root, 'data-build');
  const layerDir = join(buildDir, 'territory');
  const outDir = options.outDir ?? join(root, 'public', 'data', 'core');

  const issues = validateTerritory(root, { env: process.env });
  const errors = issues.filter((issue) => issue.level === 'error');
  if (errors.length > 0) {
    throw new Error(
      `疆域数据校验失败：\n${errors
        .slice(0, 20)
        .map((issue) => `${issue.file}:${issue.path} ${issue.message}`)
        .join('\n')}`,
    );
  }

  const input: TerritoryBuildInput = {
    regimes: loadRegimes(root).items.map((item) => item.value),
    pieces: loadTerritoryPieces(root).items.map((item) => item.value),
    missing: loadMissingMarks(root).items.map((item) => item.value),
    capitals: loadCapitals(root).items.map((item) => item.value),
    tribal: loadTribalAreas(root).items.map((item) => item.value),
  };

  const borrows = allBorrowRules(root).rules;
  const layers = buildTerritoryLayers(input, MVP_RANGE, borrows);
  const index = buildTerritoryIndex(input, layers, MVP_RANGE, borrows);
  const fidIssues = checkRuntimePieceFids(input, layers, index);
  if (fidIssues.length > 0) {
    throw new Error(
      `运行时 fid 与存储 fid 不一致（TR-33）：\n${fidIssues.slice(0, 20).join('\n')}`,
    );
  }
  const counts = {
    piece: layers.piece.length,
    missing: layers.missing.length,
    capital: layers.capital.length,
    tribal: layers.tribal.length,
    borrow: layers.borrow.length,
  };
  const total = LAYER_NAMES.reduce((sum, layer) => sum + counts[layer], 0);
  if (total === 0) {
    throw new Error('疆域层为空：至少需要一个 piece、都城点或部族地区');
  }

  // 校验通过后才清理上一次构建的输出：失败的构建必须保留旧文件。
  rmSync(join(outDir, 'territory-hand.pmtiles'), { force: true });
  rmSync(join(outDir, 'territory-hand.json'), { force: true });
  rmSync(join(outDir, 'territory-hand.sources.json'), { force: true });

  mkdirSync(layerDir, { recursive: true });
  for (const layer of LAYER_NAMES) {
    // TR-67：借图层逐要素流式写出（其余层体量小，仍整体写出）。
    if (layer === 'borrow')
      writeLayerFileStreaming(join(layerDir, `${layer}.geojson`), layers[layer]);
    else writeLayerFile(join(layerDir, `${layer}.geojson`), layers[layer]);
  }

  const tippecanoe =
    options.tippecanoe === undefined ? findExecutable('tippecanoe') : options.tippecanoe;
  if (!tippecanoe) {
    throw new Error('缺少 tippecanoe；请先运行 bash scripts/setup-tools.sh');
  }

  mkdirSync(outDir, { recursive: true });
  const pmtilesPath = join(outDir, 'territory-hand.pmtiles');
  const baseArgs = [
    '-o',
    pmtilesPath,
    '-q',
    '--force',
    '-Z0',
    '-z8',
    '--name=territory-hand',
    '--description=舆图千年 core territory-hand (PR10)',
    '--use-attribute-for-id=fid',
    '-r1',
    '--drop-rate=1',
    '--no-feature-limit',
    '--no-tile-size-limit',
    '--no-tiny-polygon-reduction',
  ];
  const layerArgs = (names: readonly LayerName[]): string[] =>
    names.flatMap((layer) => ['-L', `${layer}:${join(layerDir, `${layer}.geojson`)}`]);

  try {
    execFileSync(tippecanoe, [...baseArgs, ...layerArgs(LAYER_NAMES)], { stdio: 'inherit' });
  } catch (error) {
    // tippecanoe 可能拒绝空图层文件：仅跳过空图层的 -L 参数后重试。
    const empty = LAYER_NAMES.filter((layer) => counts[layer] === 0);
    const nonEmpty = LAYER_NAMES.filter((layer) => counts[layer] > 0);
    if (empty.length === 0 || nonEmpty.length === 0) throw error;
    execFileSync(tippecanoe, [...baseArgs, ...layerArgs(nonEmpty)], { stdio: 'inherit' });
  }

  const builtAt = new Date().toISOString();
  const sources = collectTerritorySources(input);
  const script = 'scripts/build/regimes.ts';

  writeFileSync(join(outDir, 'territory-hand.json'), `${JSON.stringify(index, null, 2)}\n`);
  writeFileSync(
    join(outDir, 'territory-hand.sources.json'),
    `${JSON.stringify(
      {
        file: 'core/territory-hand.pmtiles',
        sources,
        builtAt,
        script,
        layers: [...LAYER_NAMES],
        counts,
      },
      null,
      2,
    )}\n`,
  );

  upsertSourcesRecords(join(outDir, 'SOURCES.json'), [
    { file: 'core/territory-hand.pmtiles', sources, builtAt, script },
    { file: 'core/territory-hand.json', sources, builtAt, script },
  ]);

  for (const layer of LAYER_NAMES) {
    console.log(`[regimes] ${layer}: ${counts[layer]} 要素`);
  }
}
