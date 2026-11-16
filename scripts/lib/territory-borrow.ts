/**
 * 关键年 / 年段借图（TR-56 / TR-57）：
 * 北宋 CHGIS 邻年（1000 / 1040 / 1080 / 1100 / 1126）已按 TR-28 被 1111 谭图北宋面裁去
 * （「邻年近似，借 1111 谭图」），但被借的 1111 谭图面只在 1111 年显示，邻年宋腹地因此整片空白。
 * 本模块补上「借」的另一半：把 1111 谭图面作为显式近似（独立 `borrow` 图层）显示。
 *
 * - 不改 piece 的 vf / vt。离散关键年见 `KEY_YEAR_BORROWS`（TR-56）；年段见
 *   `data-src/regimes/territory/borrow-windows.yaml`（TR-57 起，第一窗 1101–1110）。
 * - 捐面入政权年表 `borrow-entry-years.yaml`（TR-59）：开边、纳土晚于借图年的面，在入宋前整面不借；
 *   关键年与年段同用一张表，避免相邻年闪烁。
 * - 只借 `vf = vt = tanYear` 且 `sources[0].tracedFrom = 'tan-atlas'` 的谭图面；CHGIS 1111 不借。
 * - 年份按政权存续裁（辽 1125 亡，不借到 1126；西夏 1038 立，不借到 1000）。
 * - 某政权在某借图年已有同年谭图面（将来补了分年谭图）时，该政权该年自动不再借。
 * - 借来的面减去该年**其他政权**的本年实有 piece：本年数据优先于邻年近似，避免跨政权重叠
 *   （现只有辽南京 / 西京道与 CHGIS 北宋 1000 / 1040 / 1080 易蔚应一带约 7431 km²）。同政权本年
 *   CHGIS 片已按 TR-28 被同一批谭图面裁过，与借来的面不重叠（门禁 + 测试锁定），不再逐面求差。
 * - 连续年且对他政权本年 piece 的差集不变时，同一捐面输出一条年段要素（半开 [y0, y1)），
 *   不为窗内每一年复制一套面。离散关键年与年段分开输出，即使几何相同也不与邻窗合并。
 * - 出年（TR-62B）：入境年表一行可另设 `to`（半开 [from, to)），借图年 ≥ to 时该面整面不借
 *   （如入金、失陷后不再画）；`to` 须另带冻结出处 `toCite`。未设 `to` 的行行为不变。
 * - 跨政权借图（TR-61）：规则设 `donorRegimeId` 时，借的是**另一政权**的谭图面（如南宋借 1111 北宋面），
 *   且只借入境年表里为显示政权登记过的面（白名单，未登记的一律不借，宁少勿多）；同政权规则仍是
 *   「未登记即一直可借」。
 * - 规则子集（TR-71）：跨政权规则可另设 `pieceIds`，只借白名单里列出的这些面（如宋蒙战争期只画核心区）；
 *   挂入境年表时其余面不挂到该规则上，故该规则不借；其他规则不受影响。
 * - 借图只是近似，不表示该年疆域与 1111 相同。
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import jsts from 'jsts';
import type { JstsGeometry } from 'jsts';
import type { Feature, MultiPolygon, Polygon } from 'geojson';
import { ROOT_DIR, displayPath, isRecord, parseDataFileResult } from './io';
import type { Issue } from './issues';
import { aliveIn, type PieceRecord } from './regimes';
import { borrowDisplayLabel, type BorrowSource } from '../../src/map/borrow-label';

export interface BorrowWindow {
  /** 闭区间起点（含）。 */
  from: number;
  /** 闭区间终点（含）。显示为半开 [from, to + 1)。 */
  to: number;
}

export interface KeyYearBorrow {
  /** 被借谭图面的年份（vf = vt = tanYear）。TR-101：`source: chgis` 时为被借 CHGIS 面的年份。 */
  tanYear: number;
  /**
   * TR-101：被借面的来源。缺省为谭图（tracedFrom = tan-atlas）；`chgis` 只借**同政权**
   * vf = vt = tanYear、tracedFrom = chgis 的面（不得设 donorRegimeId / pieceIds，不挂入境年表）。
   */
  source?: BorrowSource;
  /** 借到的离散关键年（不含 tanYear；按政权存续再裁）。 */
  years?: readonly number[];
  /** 借到的闭区间年段（不含 tanYear；按政权存续再裁）。 */
  windows?: readonly BorrowWindow[];
  /** 参与借图的政权（借图面以此政权显示）。 */
  regimeIds: readonly string[];
  /**
   * 被借谭图面所属政权（TR-61 跨政权借图，如南宋借 1111 北宋面）；缺省为显示政权本身。
   * 设了此项的规则只借 `entryYears` 里登记过的面（白名单），未登记的面一律不借。
   */
  donorRegimeId?: string;
  /**
   * TR-71：只借白名单里的这部分面（跨政权规则专用，须为入境年表已登记的面、非空、不重复）。
   * 缺省为整张白名单。用于战时只画有出处证明一直属该政权的核心区面（宁少勿多）。
   */
  pieceIds?: readonly string[];
  /**
   * 捐面入政权年表（TR-59，见 `BORROW_ENTRY_YEARS_FILE`）：piece id → 首个显示年（含）。
   * 借图年 < 该年时此面整面不借（开边、纳土、建筑前尚未入宋）；不做几何差集。
   * 由 `allBorrowRules` 按 tanYear + 政权挂到每条规则（关键年与年段同用一张表）。
   */
  entryYears?: Readonly<Record<string, number>>;
  /**
   * 捐面出政权年表（TR-62B，同一张 `borrow-entry-years.yaml` 的可选 `to`）：piece id → 首个不再显示的年。
   * 显示区间半开 [from, to)：借图年 ≥ 该年时此面整面不借。未登记 `to` 的面不受影响。
   */
  exitYears?: Readonly<Record<string, number>>;
  /** 界面 / 数据里的统一标注。 */
  label: string;
  note: string;
  tr: string;
  /** 配置来源文件（年段 YAML）；缺省为本模块里的 KEY_YEAR_BORROWS。 */
  sourceFile?: string;
}

export const KEY_YEAR_BORROW_LABEL = '邻年近似、借 1111 谭图';

export const KEY_YEAR_BORROWS: readonly KeyYearBorrow[] = [
  {
    tanYear: 1111,
    years: [1000, 1040, 1080, 1100, 1126],
    regimeIds: ['regime:northern-song', 'regime:khitan-liao', 'regime:western-xia'],
    label: KEY_YEAR_BORROW_LABEL,
    note: '北宋 CHGIS 关键年已按 TR-28 被 1111 谭图北宋面裁去，此处补显 1111 谭图北宋 / 辽 / 西夏面作邻年近似；待分年谭图入库后替换，不代表该年疆域与 1111 相同（TR-56）',
    tr: 'TR-56',
  },
];

export const BORROW_WINDOWS_FILE = 'data-src/regimes/territory/borrow-windows.yaml';
export const BORROW_ENTRY_YEARS_FILE = 'data-src/regimes/territory/borrow-entry-years.yaml';

/** 年表一行的文献依据：须钩到 wikisource-books.yaml 已冻结（revid + sha256）的页面。 */
export interface BorrowCite {
  book: string;
  page: string;
  revid: number;
  quote: string;
}

/**
 * 入宋年表一行：某政权某 tanYear 谭图面最早从哪一年起可借，及其文献依据。
 * TR-62B：可选 `to`（出年，半开 [from, to)，to 那年起不再借）与其独立依据 `toCite`。
 */
export interface BorrowEntryYear {
  tanYear: number;
  regimeId: string;
  pieceId: string;
  from: number;
  /** 出年（不含）：借图年 ≥ to 时整面不借。缺省为一直可借。 */
  to?: number;
  tr: string;
  cite: BorrowCite;
  /** `to` 的依据（与 `cite` 分开写；设了 `to` 必须有）。 */
  toCite?: BorrowCite;
  note: string;
  path: string;
}

export interface RegimeLife {
  start: number;
  end: number;
}

/** TR-69：索引里的窗自带标注与 TR 号（同一政权多窗各自标注）。 */
export interface BorrowIndexWindow extends BorrowWindow {
  label: string;
  tr: string;
}

export interface BorrowYearsEntry {
  regimeId: string;
  tanYear: number;
  years: number[];
  windows?: BorrowIndexWindow[];
  /** TR-69：统一为 `借 <tanYear> 谭图（非本年实测）`（规则 label 仍留在配置里作说明）。 */
  label: string;
  note: string;
  tr: string;
  pieceCount: number;
  /** TR-101：只在借 CHGIS 面时写 `chgis`；谭图借面不写此字段（索引字节不变）。 */
  source?: 'chgis';
}

export interface BorrowSchedule {
  years: number[];
  windows: BorrowWindow[];
}

function propId(props: Record<string, unknown>): string {
  return typeof props.id === 'string' ? props.id : String(props.id ?? '');
}

function firstTracedFrom(props: Record<string, unknown>): string | undefined {
  const sources = props.sources;
  if (!Array.isArray(sources)) return undefined;
  const first: unknown = sources[0];
  return isRecord(first) && typeof first.tracedFrom === 'string' ? first.tracedFrom : undefined;
}

/** 可借的谭图面：同政权、vf = vt = tanYear、tracedFrom = tan-atlas、有几何。 */
export function isBorrowableTanPiece(
  record: PieceRecord,
  regimeId: string,
  tanYear: number,
): boolean {
  const props = record.props;
  return (
    props.regimeId === regimeId &&
    props.vf === tanYear &&
    props.vt === tanYear &&
    firstTracedFrom(props) === 'tan-atlas' &&
    isRecord(record.geometry)
  );
}

/** TR-101：可借的 CHGIS 面：同政权、vf = vt = year、tracedFrom = chgis、有几何。 */
export function isBorrowableChgisPiece(
  record: PieceRecord,
  regimeId: string,
  year: number,
): boolean {
  const props = record.props;
  return (
    props.regimeId === regimeId &&
    props.vf === year &&
    props.vt === year &&
    firstTracedFrom(props) === 'chgis' &&
    isRecord(record.geometry)
  );
}

/** 规则来源对应的可借面判断（缺省谭图）。 */
export function isBorrowablePiece(
  record: PieceRecord,
  regimeId: string,
  year: number,
  source: BorrowSource = 'tan',
): boolean {
  return source === 'chgis'
    ? isBorrowableChgisPiece(record, regimeId, year)
    : isBorrowableTanPiece(record, regimeId, year);
}

/** 规则里被借谭图面的所属政权：跨政权规则为 `donorRegimeId`，否则为显示政权本身。 */
export function donorRegimeOf(borrow: KeyYearBorrow, regimeId: string): string {
  return borrow.donorRegimeId ?? regimeId;
}

/** 一条规则对某政权可借的谭图面（不论年份；逐年是否显示见 `donorShownIn`）。 */
export function borrowDonors(
  pieces: readonly PieceRecord[],
  regimeId: string,
  borrow: KeyYearBorrow,
): PieceRecord[] {
  const donorRegime = donorRegimeOf(borrow, regimeId);
  return pieces.filter(
    (p) =>
      isBorrowablePiece(p, donorRegime, borrow.tanYear, borrow.source) &&
      // 跨政权借图只借入境年表登记过的面（白名单）。
      (borrow.donorRegimeId === undefined || borrow.entryYears?.[propId(p.props)] !== undefined),
  );
}

/**
 * 捐面在借图年 year 是否在政权内：同政权规则下入宋年表无此面视为一直可借；
 * 跨政权规则（`donorRegimeId`）下未登记的面一律不借。登记了出年 `to`（TR-62B）时
 * 只在 from ≤ year < to 借（半开）。
 */
export function donorShownIn(borrow: KeyYearBorrow, donor: PieceRecord, year: number): boolean {
  const id = propId(donor.props);
  const to = borrow.exitYears?.[id];
  if (to !== undefined && year >= to) return false;
  const from = borrow.entryYears?.[id];
  if (from === undefined) return borrow.donorRegimeId === undefined;
  return year >= from;
}

function shownIn(record: PieceRecord, year: number): boolean {
  const { vf, vt } = record.props;
  return typeof vf === 'number' && typeof vt === 'number' && aliveIn(vf, vt, year);
}

export function discreteBorrowYears(borrow: KeyYearBorrow): number[] {
  return [...(borrow.years ?? [])];
}

/** 一条规则里离散年与年段展开后的年份（未按存续 / 本年谭图再裁）。 */
export function configuredBorrowYears(borrow: KeyYearBorrow): number[] {
  const years = new Set<number>(discreteBorrowYears(borrow));
  for (const window of borrow.windows ?? []) {
    if (!Number.isInteger(window.from) || !Number.isInteger(window.to) || window.from > window.to)
      continue;
    for (let year = window.from; year <= window.to; year++) years.add(year);
  }
  return [...years].sort((a, b) => a - b);
}

function yearApplies(
  year: number,
  borrow: KeyYearBorrow,
  pieces: readonly PieceRecord[],
  life: RegimeLife,
  range: readonly [number, number],
  regimeId: string,
): boolean {
  return (
    year !== borrow.tanYear &&
    year >= range[0] &&
    year < range[1] &&
    aliveIn(life.start, life.end, year) &&
    !pieces.some(
      (p) =>
        p.props.regimeId === regimeId &&
        // TR-101：借 CHGIS 面的年份只要本政权有任何本年面就不借；谭图规则口径不变。
        (borrow.source === 'chgis' || firstTracedFrom(p.props) === 'tan-atlas') &&
        shownIn(p, year),
    )
  );
}

function clipClosedWindow(
  from: number,
  to: number,
  borrow: KeyYearBorrow,
  pieces: readonly PieceRecord[],
  life: RegimeLife,
  range: readonly [number, number],
  regimeId: string,
  exclude: ReadonlySet<number> = new Set(),
): BorrowWindow[] {
  const windows: BorrowWindow[] = [];
  let start: number | undefined;
  for (let year = from; year <= to; year++) {
    const ok = !exclude.has(year) && yearApplies(year, borrow, pieces, life, range, regimeId);
    if (ok) {
      start ??= year;
    } else if (start !== undefined) {
      windows.push({ from: start, to: year - 1 });
      start = undefined;
    }
  }
  if (start !== undefined) windows.push({ from: start, to });
  return windows;
}

/**
 * 某借图规则下，各政权实际借到的离散年与年段：列出的年 / 窗 ∩ 政权存续 ∩ range，
 * 并去掉该政权该年已有本年谭图面的年份。离散年不并入邻接年段。
 */
export function borrowScheduleByRegime(
  borrow: KeyYearBorrow,
  pieces: readonly PieceRecord[],
  lives: ReadonlyMap<string, RegimeLife>,
  range: readonly [number, number],
): Map<string, BorrowSchedule> {
  const out = new Map<string, BorrowSchedule>();
  for (const regimeId of borrow.regimeIds) {
    const life = lives.get(regimeId);
    if (!life) continue;
    if (borrowDonors(pieces, regimeId, borrow).length === 0) continue;
    const years = discreteBorrowYears(borrow)
      .filter((year) => yearApplies(year, borrow, pieces, life, range, regimeId))
      .sort((a, b) => a - b);
    const exclude = new Set(years);
    const windows: BorrowWindow[] = [];
    for (const window of borrow.windows ?? []) {
      if (!Number.isInteger(window.from) || !Number.isInteger(window.to) || window.from > window.to)
        continue;
      windows.push(
        ...clipClosedWindow(window.from, window.to, borrow, pieces, life, range, regimeId, exclude),
      );
    }
    if (years.length === 0 && windows.length === 0) continue;
    out.set(regimeId, { years, windows });
  }
  return out;
}

/**
 * 某借图规则下，各政权实际借到的年份（离散年 ∪ 年段展开），供覆盖检查与既有测试使用。
 */
export function borrowYearsByRegime(
  borrow: KeyYearBorrow,
  pieces: readonly PieceRecord[],
  lives: ReadonlyMap<string, RegimeLife>,
  range: readonly [number, number],
): Map<string, number[]> {
  const out = new Map<string, number[]>();
  for (const [regimeId, schedule] of borrowScheduleByRegime(borrow, pieces, lives, range)) {
    const years = new Set(schedule.years);
    for (const window of schedule.windows)
      for (let year = window.from; year <= window.to; year++) years.add(year);
    out.set(
      regimeId,
      [...years].sort((a, b) => a - b),
    );
  }
  return out;
}

/** 低于此面积（deg²，约 0.01 km²）的相交视为共边，不做差集，保留原几何字节。 */
const TOUCH_EPS_DEG2 = 1e-6;

interface Native {
  regimeId: unknown;
  geometry: JstsGeometry;
}

export interface BorrowFeatureProps {
  fid: number;
  id: string;
  regimeId: string;
  y0: number;
  y1: number;
  borrowedFrom: number;
  confidence: unknown;
  approx: string;
}

interface BorrowRow {
  y0: number;
  y1: number;
  id: string;
  props: Omit<BorrowFeatureProps, 'fid'>;
  geometry: unknown;
}

function clipAgainstNatives(
  donorGeometry: unknown,
  natives: readonly Native[],
  reader: { read: (geometry: unknown) => JstsGeometry },
  writer: { write: (geometry: JstsGeometry) => unknown },
): unknown | undefined {
  let geometry: unknown = donorGeometry;
  let g: JstsGeometry | undefined;
  for (const native of natives) {
    const current = g ?? reader.read(donorGeometry);
    g = current;
    if (!current.getEnvelopeInternal().intersects(native.geometry.getEnvelopeInternal())) continue;
    if (!current.intersects(native.geometry)) continue;
    if (current.intersection(native.geometry).getArea() <= TOUCH_EPS_DEG2) continue;
    g = current.difference(native.geometry);
    geometry = writer.write(g);
  }
  if (g && g.isEmpty()) return undefined;
  const type = isRecord(geometry) ? geometry.type : undefined;
  if (type !== 'Polygon' && type !== 'MultiPolygon') return undefined;
  return geometry;
}

function geometryKey(geometry: unknown): string {
  return JSON.stringify(geometry);
}

/**
 * 生成 `borrow` 图层。离散关键年仍是每个（年, 谭图面）一条，y0 = 年、y1 = 年 + 1；
 * 年段在差集稳定时每个捐面一条（y0 = from，y1 = to + 1，半开）。fid 自 1 起本层独立编号
 * （不占用 piece 存储 fid，TR-33 不受影响）。
 */
export function buildBorrowFeatures(
  pieces: readonly PieceRecord[],
  lives: ReadonlyMap<string, RegimeLife>,
  range: readonly [number, number],
  borrows: readonly KeyYearBorrow[] = KEY_YEAR_BORROWS,
): Feature<Polygon | MultiPolygon, BorrowFeatureProps>[] {
  const reader = new jsts.io.GeoJSONReader();
  const writer = new jsts.io.GeoJSONWriter();
  const nativeCache = new Map<number, Native[]>();
  const nativeOf = (year: number): Native[] => {
    let list = nativeCache.get(year);
    if (!list) {
      list = pieces
        .filter((p) => shownIn(p, year) && isRecord(p.geometry))
        .map((p) => ({ regimeId: p.props.regimeId, geometry: reader.read(p.geometry) }));
      nativeCache.set(year, list);
    }
    return list;
  };

  const rows: BorrowRow[] = [];
  const pushRow = (
    y0: number,
    y1: number,
    donor: PieceRecord,
    regimeId: string,
    borrow: KeyYearBorrow,
    geometry: unknown,
  ) => {
    rows.push({
      y0,
      y1,
      id: propId(donor.props),
      geometry,
      props: {
        id: propId(donor.props),
        regimeId,
        y0,
        y1,
        borrowedFrom: borrow.tanYear,
        confidence: donor.props.confidence,
        // TR-69：要素标注与索引一致，统一按窗写「借 1111 谭图（非本年实测）」。
        approx: borrowDisplayLabel(borrow.tanYear, borrow.source),
      },
    });
  };

  for (const borrow of borrows) {
    const byRegime = borrowScheduleByRegime(borrow, pieces, lives, range);
    for (const [regimeId, schedule] of byRegime) {
      const donors = borrowDonors(pieces, regimeId, borrow).sort((a, b) =>
        propId(a.props).localeCompare(propId(b.props)),
      );
      for (const year of schedule.years) {
        const natives = nativeOf(year).filter((native) => native.regimeId !== regimeId);
        for (const donor of donors) {
          if (!donorShownIn(borrow, donor, year)) continue;
          const geometry = clipAgainstNatives(donor.geometry, natives, reader, writer);
          if (geometry === undefined) continue;
          pushRow(year, year + 1, donor, regimeId, borrow, geometry);
        }
      }
      for (const window of schedule.windows) {
        for (const donor of donors) {
          let runStart: number | undefined;
          let runGeom: unknown;
          let runKey: string | undefined;
          const flush = (endExclusive: number) => {
            if (runStart === undefined || runGeom === undefined) return;
            pushRow(runStart, endExclusive, donor, regimeId, borrow, runGeom);
          };
          for (let year = window.from; year <= window.to; year++) {
            const natives = nativeOf(year).filter((native) => native.regimeId !== regimeId);
            const geometry = donorShownIn(borrow, donor, year)
              ? clipAgainstNatives(donor.geometry, natives, reader, writer)
              : undefined;
            const key = geometry === undefined ? undefined : geometryKey(geometry);
            if (runStart !== undefined && key === runKey) continue;
            if (runStart !== undefined) flush(year);
            if (key === undefined) {
              runStart = undefined;
              runGeom = undefined;
              runKey = undefined;
              continue;
            }
            runStart = year;
            runGeom = geometry;
            runKey = key;
          }
          if (runStart !== undefined) flush(window.to + 1);
        }
      }
    }
  }
  rows.sort((a, b) => a.y0 - b.y0 || a.y1 - b.y1 || a.id.localeCompare(b.id));
  return rows.map((row, index) => ({
    type: 'Feature' as const,
    geometry: row.geometry as Polygon | MultiPolygon,
    properties: { fid: index + 1, ...row.props },
  }));
}

function mergeIndexEntry(target: BorrowYearsEntry, source: BorrowYearsEntry): void {
  target.years = [...new Set([...target.years, ...source.years])].sort((a, b) => a - b);
  const windows = [...(target.windows ?? []), ...(source.windows ?? [])];
  if (windows.length > 0) target.windows = windows;
  if (source.tr && !target.tr.split(/,\s*/).includes(source.tr))
    target.tr = `${target.tr}, ${source.tr}`;
  if (source.note && source.note !== target.note) target.note = `${target.note}；${source.note}`;
}

/** 索引用的借图摘要（不算几何）：每政权 + tanYear 一条，离散年与年段分列；TR-69 起每窗自带 label / tr。 */
export function borrowIndexEntries(
  pieces: readonly PieceRecord[],
  lives: ReadonlyMap<string, RegimeLife>,
  range: readonly [number, number],
  borrows: readonly KeyYearBorrow[] = KEY_YEAR_BORROWS,
): BorrowYearsEntry[] {
  const merged = new Map<string, BorrowYearsEntry>();
  for (const borrow of borrows) {
    for (const [regimeId, schedule] of borrowScheduleByRegime(borrow, pieces, lives, range)) {
      const entry: BorrowYearsEntry = {
        regimeId,
        tanYear: borrow.tanYear,
        years: [...schedule.years],
        label: borrowDisplayLabel(borrow.tanYear, borrow.source),
        note: borrow.note,
        tr: borrow.tr,
        pieceCount: borrowDonors(pieces, regimeId, borrow).length,
      };
      if (borrow.source === 'chgis') entry.source = 'chgis';
      if (schedule.windows.length > 0)
        entry.windows = schedule.windows.map((w) => ({
          from: w.from,
          to: w.to,
          label: borrowDisplayLabel(borrow.tanYear, borrow.source),
          tr: borrow.tr,
        }));
      // TR-101：同年谭图与 CHGIS 借面分条，不互相合并。
      const key = `${regimeId}|${borrow.tanYear}|${borrow.source ?? 'tan'}`;
      const existing = merged.get(key);
      if (existing) mergeIndexEntry(existing, entry);
      else merged.set(key, entry);
    }
  }
  return [...merged.values()].sort(
    (a, b) => a.regimeId.localeCompare(b.regimeId) || a.tanYear - b.tanYear,
  );
}

/** 索引或配置里该年是否显示借图（离散年或闭区间年段）。 */
export function borrowCoversYear(
  entry: { years?: readonly number[]; windows?: readonly BorrowWindow[] },
  year: number,
): boolean {
  if (entry.years?.includes(year)) return true;
  for (const window of entry.windows ?? []) {
    if (window.from <= year && year <= window.to) return true;
  }
  return false;
}

/** 从政权表取存续区间（start / end 为整数者）。 */
export function regimeLives(regimes: readonly Record<string, unknown>[]): Map<string, RegimeLife> {
  const lives = new Map<string, RegimeLife>();
  for (const regime of regimes) {
    const { id, start, end } = regime;
    if (typeof id !== 'string') continue;
    if (typeof start !== 'number' || typeof end !== 'number') continue;
    if (!Number.isInteger(start) || !Number.isInteger(end)) continue;
    lives.set(id, { start, end });
  }
  return lives;
}

function parseWindow(raw: unknown): BorrowWindow | undefined {
  if (!isRecord(raw)) return undefined;
  const { from, to } = raw;
  if (typeof from !== 'number' || typeof to !== 'number') return undefined;
  return { from, to };
}

function parseBorrowRule(raw: unknown, sourceFile: string): KeyYearBorrow | undefined {
  if (!isRecord(raw)) return undefined;
  const { tanYear, label, note, tr, regimeIds, years, windows, donorRegimeId, pieceIds, source } =
    raw;
  if (source !== undefined && source !== 'chgis') return undefined;
  if (typeof tanYear !== 'number' || typeof label !== 'string' || typeof tr !== 'string')
    return undefined;
  if (!Array.isArray(regimeIds) || regimeIds.some((id) => typeof id !== 'string')) return undefined;
  if (donorRegimeId !== undefined && typeof donorRegimeId !== 'string') return undefined;
  if (
    pieceIds !== undefined &&
    (!Array.isArray(pieceIds) || pieceIds.some((id) => typeof id !== 'string'))
  )
    return undefined;
  const rule: KeyYearBorrow = {
    tanYear,
    regimeIds: regimeIds as string[],
    label,
    note: typeof note === 'string' ? note : '',
    tr,
    sourceFile,
  };
  if (source === 'chgis') rule.source = 'chgis';
  if (typeof donorRegimeId === 'string') rule.donorRegimeId = donorRegimeId;
  if (Array.isArray(pieceIds)) rule.pieceIds = pieceIds as string[];
  if (Array.isArray(years)) {
    if (years.some((year) => typeof year !== 'number')) return undefined;
    rule.years = years as number[];
  }
  if (Array.isArray(windows)) {
    const parsed: BorrowWindow[] = [];
    for (const window of windows) {
      const value = parseWindow(window);
      if (!value) return undefined;
      parsed.push(value);
    }
    rule.windows = parsed;
  }
  return rule;
}

/** 读取借图年段表；文件不存在视为没有年段（仍可用 KEY_YEAR_BORROWS）。 */
export function loadBorrowWindows(rootDir: string = ROOT_DIR): {
  items: KeyYearBorrow[];
  issues: Issue[];
} {
  const filePath = join(rootDir, BORROW_WINDOWS_FILE);
  const file = displayPath(filePath, rootDir);
  if (!existsSync(filePath)) return { items: [], issues: [] };
  const result = parseDataFileResult(filePath, rootDir);
  if (result.issue) return { items: [], issues: [result.issue] };
  if (result.data === null || result.data === undefined) return { items: [], issues: [] };
  if (!Array.isArray(result.data)) {
    return {
      items: [],
      issues: [{ level: 'error', file, path: '$', message: `${file} 顶层必须是列表` }],
    };
  }
  const items: KeyYearBorrow[] = [];
  const issues: Issue[] = [];
  result.data.forEach((raw, index) => {
    const rule = parseBorrowRule(raw, BORROW_WINDOWS_FILE);
    if (!rule) {
      issues.push({
        level: 'error',
        file,
        path: `$[${index}]`,
        message:
          '借图年段条目须含整数 tanYear、非空 label / tr / regimeIds，以及 years 或 windows（donorRegimeId 可选，须为字符串；pieceIds 可选，须为字符串列表；source 可选，只能为 chgis）',
      });
      return;
    }
    items.push(rule);
  });
  return { items, issues };
}

function parseCite(raw: unknown): BorrowCite | undefined {
  if (!isRecord(raw)) return undefined;
  const { book, page, revid, quote } = raw;
  if (typeof book !== 'string' || typeof page !== 'string' || typeof quote !== 'string')
    return undefined;
  if (!Number.isInteger(revid) || quote.trim() === '') return undefined;
  return { book, page, revid: revid as number, quote };
}

function parseEntryYear(raw: unknown, path: string): BorrowEntryYear | undefined {
  if (!isRecord(raw)) return undefined;
  const { tanYear, regimeId, pieceId, from, to, tr, cite, toCite, note } = raw;
  if (!Number.isInteger(tanYear) || !Number.isInteger(from)) return undefined;
  if (typeof regimeId !== 'string' || typeof pieceId !== 'string' || typeof tr !== 'string')
    return undefined;
  if (tr.trim() === '') return undefined;
  const parsedCite = parseCite(cite);
  if (!parsedCite) return undefined;
  // TR-62B：to / toCite 可选；写了就须是整数 / 完整依据（是否配对、是否晚于 from 由校验器报）。
  if (to !== undefined && !Number.isInteger(to)) return undefined;
  const parsedToCite = toCite === undefined ? undefined : parseCite(toCite);
  if (toCite !== undefined && !parsedToCite) return undefined;
  const entry: BorrowEntryYear = {
    tanYear: tanYear as number,
    regimeId,
    pieceId,
    from: from as number,
    tr,
    cite: parsedCite,
    note: typeof note === 'string' ? note : '',
    path,
  };
  if (to !== undefined) entry.to = to as number;
  if (parsedToCite) entry.toCite = parsedToCite;
  return entry;
}

/** 读取捐面入政权年表（TR-59）；文件不存在视为空表。 */
export function loadBorrowEntryYears(rootDir: string = ROOT_DIR): {
  items: BorrowEntryYear[];
  issues: Issue[];
} {
  const filePath = join(rootDir, BORROW_ENTRY_YEARS_FILE);
  const file = displayPath(filePath, rootDir);
  if (!existsSync(filePath)) return { items: [], issues: [] };
  const result = parseDataFileResult(filePath, rootDir);
  if (result.issue) return { items: [], issues: [result.issue] };
  if (result.data === null || result.data === undefined) return { items: [], issues: [] };
  if (!Array.isArray(result.data)) {
    return {
      items: [],
      issues: [{ level: 'error', file, path: '$', message: `${file} 顶层必须是列表` }],
    };
  }
  const items: BorrowEntryYear[] = [];
  const issues: Issue[] = [];
  result.data.forEach((raw, index) => {
    const entry = parseEntryYear(raw, `$[${index}]`);
    if (!entry) {
      issues.push({
        level: 'error',
        file,
        path: `$[${index}]`,
        message:
          '入宋年表条目须含整数 tanYear / from、非空 regimeId / pieceId / tr，以及 cite（book、page、整数 revid、非空 quote）；可选整数 to 与同形 toCite',
      });
      return;
    }
    items.push(entry);
  });
  return { items, issues };
}

/**
 * 把入宋年表按 tanYear + 政权挂到规则上（同一张表同时作用于关键年与年段）。
 * TR-71：规则设了 `pieceIds` 时只挂这些面的行（其余面不挂，跨政权白名单下即不借）。
 */
export function attachEntryYears(
  rules: readonly KeyYearBorrow[],
  entries: readonly BorrowEntryYear[],
): KeyYearBorrow[] {
  return rules.map((rule) => {
    // TR-101：借 CHGIS 面的规则不挂入境年表（年表只登记谭图面）。
    if (rule.source === 'chgis') return rule;
    const subset = rule.pieceIds === undefined ? undefined : new Set(rule.pieceIds);
    const matched = entries.filter(
      (entry) =>
        entry.tanYear === rule.tanYear &&
        rule.regimeIds.includes(entry.regimeId) &&
        (subset === undefined || subset.has(entry.pieceId)),
    );
    if (matched.length === 0) return rule;
    const entryYears: Record<string, number> = { ...(rule.entryYears ?? {}) };
    const exitYears: Record<string, number> = { ...(rule.exitYears ?? {}) };
    for (const entry of matched) {
      entryYears[entry.pieceId] = entry.from;
      if (entry.to !== undefined) exitYears[entry.pieceId] = entry.to;
    }
    // 该政权无 to 行：不挂 exitYears，规则对象与 TR-62B 前逐字段相同（TR-68 起只有南宋有 to 行）。
    if (Object.keys(exitYears).length === 0) return { ...rule, entryYears };
    return { ...rule, entryYears, exitYears };
  });
}

/**
 * TR-71：规则子集 `pieceIds` 只用于跨政权规则（同政权规则未登记即可借，子集无从约束）；
 * 须非空、不重复，且每个 id 都是该规则 tanYear + 政权在入境年表里登记过的面（防拼错后静默少画）。
 */
export function checkBorrowPieceIds(
  rules: readonly KeyYearBorrow[],
  entries: readonly BorrowEntryYear[],
): Issue[] {
  const issues: Issue[] = [];
  rules.forEach((rule, index) => {
    if (rule.pieceIds === undefined) return;
    const push = (message: string) =>
      issues.push({
        level: 'error',
        file: rule.sourceFile ?? BORROW_WINDOWS_FILE,
        path: `$[${index}].pieceIds`,
        message: `${message}（${rule.tr}）`,
      });
    if (rule.donorRegimeId === undefined) push('pieceIds 只用于跨政权规则（须设 donorRegimeId）');
    if (rule.pieceIds.length === 0) push('pieceIds 不得为空列表');
    const seen = new Set<string>();
    for (const id of rule.pieceIds) {
      if (seen.has(id)) push(`pieceIds 重复：${id}`);
      seen.add(id);
      const registered = entries.some(
        (entry) =>
          entry.pieceId === id &&
          entry.tanYear === rule.tanYear &&
          rule.regimeIds.includes(entry.regimeId),
      );
      if (!registered) push(`pieceIds 里的 ${id} 未在入境年表为该规则政权登记`);
    }
  });
  return issues;
}

/** TR-56 离散关键年与 YAML 年段合并、并挂上入宋年表后的全部借图规则。 */
export function allBorrowRules(rootDir: string = ROOT_DIR): {
  rules: KeyYearBorrow[];
  issues: Issue[];
  entries: BorrowEntryYear[];
} {
  const loaded = loadBorrowWindows(rootDir);
  const entries = loadBorrowEntryYears(rootDir);
  return {
    rules: attachEntryYears([...KEY_YEAR_BORROWS, ...loaded.items], entries.items),
    issues: [
      ...loaded.issues,
      ...entries.issues,
      ...checkBorrowPieceIds(loaded.items, entries.items),
    ],
    entries: entries.items,
  };
}
