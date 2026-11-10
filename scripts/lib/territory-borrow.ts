/**
 * 关键年借图（TR-56，负责人裁定 2026-11-10）：北宋 CHGIS 邻年（1000 / 1040 / 1080 / 1100 / 1126）
 * 已按 TR-28 `CLIP_NEIGHBOR_CHGIS_YEARS` 被 1111 谭图北宋面裁去（「邻年近似，借 1111 谭图」），
 * 但被借的 1111 谭图面只在 1111 年显示，邻年宋腹地因此整片空白。本模块补上「借」的另一半：
 * 在这几个**离散关键年**里把 1111 谭图面作为显式近似（独立 `borrow` 图层）一并显示。
 *
 * - 只借到列出的离散年份，不改 piece 的 vf / vt，不扩成连续年段（1001–1039 等仍是缺数据）。
 * - 只借 `vf = vt = tanYear` 且 `sources[0].tracedFrom = 'tan-atlas'` 的谭图面；CHGIS 1111 不借。
 * - 年份按政权存续裁（辽 1125 亡，不借到 1126；西夏 1038 立，不借到 1000）。
 * - 某政权在某借图年已有同年谭图面（将来补了分年谭图）时，该政权该年自动不再借。
 * - 借来的面减去该年**其他政权**的本年实有 piece：本年数据优先于邻年近似，避免跨政权重叠
 *   （现只有辽南京 / 西京道与 CHGIS 北宋 1000 / 1040 / 1080 易蔚应一带约 7431 km²）。同政权本年
 *   CHGIS 片已按 TR-28 被同一批谭图面裁过，与借来的面不重叠（门禁 + 测试锁定），不再逐面求差。
 * - 借图只是近似，不表示该年疆域与 1111 相同；missing.yaml 不改（辽 / 西夏这些年仍标缺数据）。
 */
import jsts from 'jsts';
import type { JstsGeometry } from 'jsts';
import type { Feature, MultiPolygon, Polygon } from 'geojson';
import { isRecord } from './io';
import { aliveIn, type PieceRecord } from './regimes';

export interface KeyYearBorrow {
  /** 被借谭图面的年份（vf = vt = tanYear）。 */
  tanYear: number;
  /** 借到的离散关键年（不含 tanYear；按政权存续再裁）。 */
  years: readonly number[];
  /** 参与借图的政权。 */
  regimeIds: readonly string[];
  /** 界面 / 数据里的统一标注。 */
  label: string;
  note: string;
  tr: string;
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

export interface RegimeLife {
  start: number;
  end: number;
}

export interface BorrowYearsEntry {
  regimeId: string;
  tanYear: number;
  years: number[];
  label: string;
  note: string;
  tr: string;
  pieceCount: number;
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

function shownIn(record: PieceRecord, year: number): boolean {
  const { vf, vt } = record.props;
  return typeof vf === 'number' && typeof vt === 'number' && aliveIn(vf, vt, year);
}

/**
 * 某借图规则下，各政权实际借到的年份：列出的年 ∩ 政权存续 ∩ range，
 * 并去掉该政权该年已有本年谭图面的年份。
 */
export function borrowYearsByRegime(
  borrow: KeyYearBorrow,
  pieces: readonly PieceRecord[],
  lives: ReadonlyMap<string, RegimeLife>,
  range: readonly [number, number],
): Map<string, number[]> {
  const out = new Map<string, number[]>();
  for (const regimeId of borrow.regimeIds) {
    const life = lives.get(regimeId);
    if (!life) continue;
    const hasDonor = pieces.some((p) => isBorrowableTanPiece(p, regimeId, borrow.tanYear));
    if (!hasDonor) continue;
    const years = borrow.years.filter(
      (year) =>
        year !== borrow.tanYear &&
        year >= range[0] &&
        year < range[1] &&
        aliveIn(life.start, life.end, year) &&
        !pieces.some(
          (p) =>
            p.props.regimeId === regimeId &&
            firstTracedFrom(p.props) === 'tan-atlas' &&
            shownIn(p, year),
        ),
    );
    if (years.length > 0)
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

/**
 * 生成 `borrow` 图层：每个（借图年, 谭图面）一个要素，y0 = 年、y1 = 年 + 1，
 * fid 自 1 起本层独立编号（不占用 piece 存储 fid，TR-33 不受影响）。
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

  const rows: {
    year: number;
    id: string;
    props: Omit<BorrowFeatureProps, 'fid'>;
    geometry: unknown;
  }[] = [];
  for (const borrow of borrows) {
    const byRegime = borrowYearsByRegime(borrow, pieces, lives, range);
    for (const [regimeId, years] of byRegime) {
      const donors = pieces
        .filter((p) => isBorrowableTanPiece(p, regimeId, borrow.tanYear))
        .sort((a, b) => propId(a.props).localeCompare(propId(b.props)));
      for (const year of years) {
        const natives = nativeOf(year).filter((native) => native.regimeId !== regimeId);
        for (const donor of donors) {
          let geometry: unknown = donor.geometry;
          let g: JstsGeometry | undefined;
          for (const native of natives) {
            g ??= reader.read(donor.geometry);
            if (!g.getEnvelopeInternal().intersects(native.geometry.getEnvelopeInternal()))
              continue;
            if (!g.intersects(native.geometry)) continue;
            if (g.intersection(native.geometry).getArea() <= TOUCH_EPS_DEG2) continue;
            g = g.difference(native.geometry);
            geometry = writer.write(g);
          }
          if (g && g.isEmpty()) continue;
          const type = isRecord(geometry) ? geometry.type : undefined;
          if (type !== 'Polygon' && type !== 'MultiPolygon') continue;
          rows.push({
            year,
            id: propId(donor.props),
            geometry,
            props: {
              id: propId(donor.props),
              regimeId,
              y0: year,
              y1: year + 1,
              borrowedFrom: borrow.tanYear,
              confidence: donor.props.confidence,
              approx: borrow.label,
            },
          });
        }
      }
    }
  }
  rows.sort((a, b) => a.year - b.year || a.id.localeCompare(b.id));
  return rows.map((row, index) => ({
    type: 'Feature' as const,
    geometry: row.geometry as Polygon | MultiPolygon,
    properties: { fid: index + 1, ...row.props },
  }));
}

/** 索引用的借图摘要（不算几何）：每政权一条，列出实际借到的年份。 */
export function borrowIndexEntries(
  pieces: readonly PieceRecord[],
  lives: ReadonlyMap<string, RegimeLife>,
  range: readonly [number, number],
  borrows: readonly KeyYearBorrow[] = KEY_YEAR_BORROWS,
): BorrowYearsEntry[] {
  const entries: BorrowYearsEntry[] = [];
  for (const borrow of borrows) {
    for (const [regimeId, years] of borrowYearsByRegime(borrow, pieces, lives, range)) {
      entries.push({
        regimeId,
        tanYear: borrow.tanYear,
        years,
        label: borrow.label,
        note: borrow.note,
        tr: borrow.tr,
        pieceCount: pieces.filter((p) => isBorrowableTanPiece(p, regimeId, borrow.tanYear)).length,
      });
    }
  }
  return entries.sort((a, b) => a.regimeId.localeCompare(b.regimeId) || a.tanYear - b.tanYear);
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
