/**
 * Frozen data model for 舆图千年.
 *
 * Transcribed from docs/DATA.md §2–§10 and docs/DESIGN.md §3.1.
 * Run `npm run schema:gen` after changing this file.
 */

import type { Geometry, LineString } from './geojson';
import type {
  ClaimMethod,
  Confidence,
  Economy,
  EntityType,
  Method,
  PackageId,
  Polity,
  Region,
  ReviewStatus,
  School,
  UnitChangeKind,
  UnitLevel,
} from './enums';

export type {
  ClaimMethod,
  Confidence,
  Economy,
  EntityType,
  Method,
  PackageId,
  Polity,
  Region,
  ReviewStatus,
  School,
  UnitChangeKind,
  UnitLevel,
};

/**
 * Historical year, integer, no year zero.
 *
 * @see docs/DATA.md §2
 */
export type Year = number;

/**
 * Basemap a hand-drawn geometry was traced from, DATA §1.2 ODbL decision 4.
 * `osm` is accepted on SourceRef so the licenses gate can reject it outside the
 * osm package; hand-drawn territory pieces only allow the values below.
 */
export type TracedFrom =
  | 'naturalearth'
  | 'hydrosheds'
  | 'pd-historic-map'
  | 'dem-hillshade'
  | 'tan-atlas'
  | 'chgis'
  | 'cliopatria'
  | 'historical-basemaps';

/**
 * A bibliographic or dataset reference attached to an entity or claim.
 *
 * @see docs/DATA.md §2
 */
export interface SourceRef {
  /** Stable source id, e.g. 'tgaz', 'cbdb', 'ddbc-time', 'osm', 'hanshu-dili'. */
  id: string;
  /** Record id / book, volume, page / URL. Required for numbers and quotations. */
  locator?: string;
  /** Verbatim quotation, ≤ 200 characters, findable in the public-domain original. */
  quote?: string;
  kind?: 'primary' | 'secondary-compilation' | 'dataset' | 'estimate';
  /** SPDX-style license identifier. */
  license: string;
  version?: string;
  sha256?: string;
  /** Basemap the geometry was traced from; only valid for hand-drawn pieces. */
  tracedFrom?: TracedFrom | 'osm';
  /**
   * Pinned Wikisource revision of the cited volume, formatted as
   * `wikisource@<revid>`.
   */
  textBasis?: string;
  /**
   * `false` means the locator names only the book and volume (卷次) and no
   * print page number has been checked yet; print pages are added later by the
   * owner (TASKS §0.5, lead decision Q3).
   */
  pageVerified?: boolean;
}

/**
 * Fields shared by every interactive entity.
 *
 * @see docs/DATA.md §2
 * @see docs/DESIGN.md §3.1
 */
export interface EntityBase {
  id: string;
  type: EntityType;
  name: string;
  nameTrad?: string;
  altNames?: {
    name: string;
    kind: 'alias' | 'formal' | 'colloquial' | 'foreign' | 'self';
    from?: Year;
    to?: Year;
  }[];
  validFrom?: Year;
  validTo?: Year;
  approxStart?: boolean;
  approxEnd?: boolean;
  /** Data cutoff (e.g. TGAZ 1911), not the actual abolition date. */
  censoredEnd?: boolean;
  present?: string;
  presentPlaceIds?: string[];
  confidence: Confidence;
  method?: Method;
  sources: SourceRef[];
  /** Multiple parallel claims, DESIGN §19. */
  claims?: Claim[];
  preferredClaimId?: string;
  /** D7: all content is AI-generated; schema enforces the literal true. */
  aiGenerated: true;
  review?: {
    status: ReviewStatus;
    verifier?: string;
    date?: string;
    evidence?: { sourceId: string; excerptSha256: string }[];
  };
  wikidata?: string;
  tags?: string[];
}

/**
 * A parallel/contested statement about one field.
 *
 * @see docs/DATA.md §2
 * @see docs/DESIGN.md §19.1
 */
export interface Claim {
  id: string;
  field: string;
  value: unknown;
  sources: SourceRef[];
  school: School;
  /** How the value was obtained; required by the numbers gate for numeric values (ADR 0005). */
  method?: ClaimMethod;
  note?: string;
}

/**
 * Event date stored as JDN plus the original lunar date.
 *
 * @see docs/DATA.md §2
 */
export interface HistDate {
  /**
   * Julian day number. In `core` this may only be entered by hand, backed by a
   * date source that is not DDBC (original text + a public-domain calendar
   * table); build scripts must never generate it (§1.2).
   */
  jdn?: number;
  y: Year;
  lunar?: {
    eraId: string;
    yearNo: number;
    month: number;
    leap?: boolean;
    day?: number;
  };
  precision: 'year' | 'month' | 'day' | 'approx';
}

/**
 * One version of an administrative unit: name, generic, level, parent and
 * seat are all unchanged for the whole interval.
 *
 * @see docs/DATA.md §3.2
 */
export interface UnitVersion extends EntityBase {
  type: 'unit';
  tgazId?: string;
  cbdbAddrId?: number;
  clusterId: string;
  level: UnitLevel;
  /** 县/州/郡/府/路/道/省/军/监/厅/卫/都护府/侯国/羁縻… */
  generic: string;
  regimeId: string;
  parents: {
    id: string;
    from: Year;
    to: Year;
    confidence: Confidence;
    source: SourceRef;
  }[];
  seat?: {
    lng: number;
    lat: number;
    confidence: Confidence;
    presentLocation?: string;
  };
  geomRef?: {
    pkg: 'admin';
    fid: number;
    method: 'county-blocks' | 'voronoi-split' | 'digitized' | 'none';
    confidence: Confidence;
  };
}

/**
 * An event connecting unit versions.
 *
 * @see docs/DATA.md §3.2
 */
export interface UnitChange {
  id: string;
  date: HistDate;
  kind: UnitChangeKind;
  from: string[];
  to: string[];
  /** ≤ 60 characters, e.g. “避唐国号改唐为塘”. */
  note?: string;
  sources: SourceRef[];
}

/**
 * A cluster of names/instances referring to the same lineage.
 *
 * @see docs/DATA.md §3.2
 */
export interface LineageCluster {
  id: string;
  displayName: string;
  members: string[];
  modernPlaceIds: string[];
}

/**
 * Modern county × year attribution segment.
 *
 * @see docs/DATA.md §3.2
 */
export interface CountyYearSegment {
  placeId: string;
  vf: Year;
  vt: Year;
  /** All attached counties are listed (e.g. 钱塘/仁和, 上元/江宁). */
  units: { unitId: string; areaShare: number }[];
  relation: 'seat' | 'within' | 'inferred' | 'regime-only';
  parentChain: string[];
  regimeId: string;
  confidence: Confidence;
}

/**
 * A polity, khanate, local regime, fanzhen, rebel regime, etc.
 *
 * @see docs/DATA.md §4
 */
/** 农历月引用：角标「至四月」「四月起」等，对照 eras/months.json。 */
export interface LunarMonthRef {
  eraId: string;
  yearNo: number;
  month: number;
  leap?: boolean;
  sources: SourceRef[];
}

export interface Regime extends EntityBase {
  type: 'regime';
  start: Year;
  end: Year;
  /**
   * 不满一年的政权必填 JDN；显示区间 [start, end]（实现半开 [start, end+1)）。
   * 人工录入，sources 写明非 DDBC 的日期依据；构建脚本不得生成（§1.2）。
   */
  startJdn?: number;
  endJdn?: number;
  /** start===end 时必须为 true（地图加“本年内存续约 n 个月”角标）。 */
  subYear?: boolean;
  /** 开国农历月（年中起：角标「X月起」）。 */
  startLunar?: LunarMonthRef;
  /** 亡国农历月（年中止：角标「至X月」）。 */
  endLunar?: LunarMonthRef;
  /**
   * 政权在 v1 覆盖上限（COVERAGE_END_YEAR=1911）之后仍存续；此时 end 必须等于
   * 1911，且不得同时给 endJdn、approxEnd 或 censoredEnd。
   */
  endBeyondCoverage?: boolean;
  beginEvent: string;
  endEvent: string;
  capitals: { settlementId: string; from: Year; to: Year }[];
  labels: {
    polity: Polity;
    economy: Economy;
    region: Region;
  };
  /** Only used for primary-era selection, never for colouring. */
  legitimacyTags?: ('zhengtong-tongjian' | 'zhengtong-shiji' | 'concurrent')[];
  /** Nominal allegiance of fanzhen/local regimes. */
  nominalAllegiance?: {
    regimeId: string;
    from: Year;
    to: Year;
    kind: 'vassal' | 'follows-era' | 'titular';
  }[];
  colorKey: string;
  selfName?: string | { name: string; from: Year; to: Year }[];
  exonyms?: { name: string; by: string }[];
  tgazRegimeIds?: string[];
  cbdbDy?: number;
  ddbcDynastyId?: string;
}

/**
 * Fields shared by both territory piece branches.
 *
 * Records live next to their geometry: hand-drawn pieces in
 * `core/territory-hand.json` (+ `.pmtiles`), units-dissolve pieces in
 * `admin/territory-units.json` (+ `.pmtiles`). The two layers are only
 * overlaid at runtime and are never merged into one geometry.
 *
 * @see docs/DATA.md §4
 */
export interface TerritoryPieceBase {
  id: string;
  type: 'territory-piece';
  regimeId: string;
  vf: Year;
  vt: Year;
  /**
   * 不满一年的政权/片段；人工录入并附非 DDBC 日期依据，构建脚本不得生成
   * （§1.2 构建期派生值）。
   */
  startJdn?: number;
  endJdn?: number;
  /** vf===vt 时必须为 true；显示区间 [vf, vt]（实现半开 [vf, vt+1)）。 */
  subYear?: boolean;
  confidence: Confidence;
  method: 'hand-drawn' | 'algorithmic';
  /** Participates in the licenses and refs gates. */
  sources: SourceRef[];
  aiGenerated: true;
  review?: EntityBase['review'];
  /** tracedFrom=tan-atlas 的 piece 若 confidence 高于 low，须指向 docs/review/ 下已存在的签核文件（相对路径，不得含 ..；validate/territory.ts 门禁）。 */
  confidenceReview?: string;
  /**
   * 多说并列（DESIGN §19）。疆域 piece 目前只用 `field: 'geometry'`：`value` 为
   * `{ file, pieceId }`，指向 piece 加载器之外的 claim 几何文件（TR-32：降级的
   * CHGIS 面）；文件与 pieceId 必须存在、且 claim 面的 `claimOf` 回指本 piece
   * （validate/territory.ts 门禁）。
   */
  claims?: Claim[];
}

/**
 * 手描疆域 piece 的行政层级标注；省略表示普通府州军监。`capital-direct-county` = 直属京县（不隶府州、直属京师之县，如北宋 1111 年三泉縣）。
 * 谭图 piece 若有此字段，gcp sidecar 的 `admin_level` 必须相同，反之亦然（validate/territory.ts 门禁）。
 */
export type TerritoryAdminLevel = 'capital-direct-county';

/**
 * A hand-drawn piece in `core`. `sources[0].tracedFrom` is required and must be
 * one of the allowed basemaps (enforced by validate/schema.ts).
 */
export interface HandDrawnTerritoryPiece extends TerritoryPieceBase {
  source: 'hand-drawn';
  method: 'hand-drawn';
  geomRef: { pkg: 'core'; fid: number };
  /** 行政层级（可选，枚举见 TerritoryAdminLevel）；谭图 piece 须与 sidecar admin_level 一致。 */
  adminLevel?: TerritoryAdminLevel;
  /**
   * 若本 piece 曾被 `territory-clip-chgis-by-tan` 按谭图墨线裁过，记裁切所用谭图年
   * （现为 1111）。门禁：凡脚本规则下应被裁的 CHGIS 面必须有此字段且值正确（TR-29）。
   */
  clippedByTanYear?: Year;
}

/** A piece dissolved from administrative units, stored in `admin`. */
export interface UnitsDissolveTerritoryPiece extends TerritoryPieceBase {
  source: 'units-dissolve';
  method: 'algorithmic';
  geomRef: { pkg: 'admin'; fid: number };
}

/**
 * A territory polygon/version belonging to a regime.
 *
 * @see docs/DATA.md §4
 */
export type TerritoryPiece = HandDrawnTerritoryPiece | UnitsDissolveTerritoryPiece;

/**
 * Event dates computed from the DDBC month table, stored in
 * `eras/event-dates.json` and keyed by entity id.
 *
 * This file belongs to the `eras` package. It is joined to `core` entities by
 * id only at runtime in the browser; build scripts (including
 * `scripts/build/regimes.ts`) must never read it or write its values into
 * `core` (DATA §1.2 构建期派生值).
 *
 * @see docs/DATA.md §1.2
 * @see docs/adr/0003-cross-package-runtime-join.md
 */
export interface EraEventDates {
  [entityId: string]: {
    /** Julian day number computed from the DDBC month table. */
    jdn: number;
    /** Proleptic ISO-like date, e.g. "-0221-03-01" or "0960-02-04". */
    gregorian: string;
    sources: SourceRef[];
  };
}

/**
 * Client-side instructions for hiding or clipping a hand-drawn piece once an
 * `admin` dissolve piece covers the same area, stored in
 * `admin/hand-piece-clip.json` and keyed by TerritoryPiece id.
 *
 * This file belongs to the `admin` package and is joined to `core` hand-drawn
 * pieces only at runtime in the browser. `scripts/build/regimes.ts` must not
 * read admin products and must never rewrite `core` `vf`/`vt` (DATA §1.2 构建期
 * 派生值).
 *
 * @see docs/DATA.md §1.2
 * @see docs/adr/0003-cross-package-runtime-join.md
 */
export interface HandPieceClip {
  [territoryPieceId: string]: {
    action: 'hide' | 'clip';
    /** units-dissolve piece ids that take over the area. */
    clipBy?: string[];
  };
}

/**
 * One locator-map row generated from Wikisource section headings.
 *
 * `book` is the logical book title from `wikisource-books.yaml`; `chapter` and
 * `page` are the Wikisource subpage name; `wikisourceTitle` is the full page
 * title used for API requests.
 *
 * @see docs/TASKS_FOR_OPENCODE.md §2.11
 */
export interface WikisourceLocator {
  book: string;
  chapter: string;
  wikisourceTitle: string;
  page: string;
  revid: number;
  /** Exact section heading, or null when the page has no sections. */
  heading: string | null;
  sectionIndex: number;
}

/**
 * A ruler associated with an era span.
 *
 * @see docs/DATA.md §5.2
 */
export interface Ruler {
  id: string;
  regimeId: string;
  /** 周宣王/唐太宗/秦王政/宣统帝 */
  title: string;
  templeName?: string;
  personalName?: string;
  reign: [HistDate, HistDate];
  ddbcEmperorId?: number;
  wikidata?: string;
}

/**
 * One era (nianhao, regnal era, gonghe, pre-Qin regnal).
 *
 * @see docs/DATA.md §5.2
 */
export interface EraSpan {
  id: string;
  regimeId: string;
  rulerId: string;
  kind: 'nianhao' | 'regnal' | 'gonghe' | 'pre-qin-regnal';
  /** '贞观' / '秦王政' / '共和' */
  name: string;
  /** Aggregated from the DDBC month table; computed for pre-Qin. */
  startJdn: number;
  endJdn: number;
  startYear: Year;
  startMonth?: number;
  startLeap?: boolean;
  endYear: Year;
  endMonth?: number;
  firstYearNumber: number;
  approx?: boolean;
  retroactive?: boolean;
  followsEraOf?: string;
  confidence: Confidence;
  note?: string;
  sources: SourceRef[];
}

/**
 * Precomputed era × year row.
 *
 * @see docs/DATA.md §5.2
 */
export interface EraYear {
  y: Year;
  eraId: string;
  ordinal: number;
  /** e.g. '万历十年' */
  label: string;
  firstMonth: number;
  lastMonth: number;
  /** e.g. '五月–十二月' */
  monthsLabel?: string;
  startJdn: number;
  endJdn: number;
  primary: boolean;
  displayOrder: number;
}

/**
 * One month row of an era, loaded on demand.
 *
 * @see docs/DATA.md §5.2
 */
export interface MonthRow {
  eraId: string;
  yearNo: number;
  month: number;
  leap: boolean;
  firstJdn: number;
  lastJdn: number;
  ganzhiDay1?: string;
  /** 月首非初一时为月内日序，如 27 表示该行从二十七日起。 */
  startFrom?: number;
}

/**
 * Result of getYearLabels for one year.
 *
 * @see docs/DATA.md §5.3
 */
export interface YearLabel {
  y: Year;
  /** '前221年' / '1582年' */
  yLabel: string;
  ganzhi: string;
  /** true when y < -841. */
  approx: boolean;
  entries: {
    regimeId: string;
    regime: string;
    ruler?: string;
    era: string | null;
    ordinal: number;
    label: string;
    months?: string;
    startDate?: string;
    endDate?: string;
    primary: boolean;
    followsEraOf?: string;
    retroactive?: boolean;
    confidence: Confidence;
    source: string;
  }[];
}

/**
 * A dated phase of a river, lake or coastline.
 *
 * @see docs/DATA.md §6
 */
export interface WaterPhase extends Omit<EntityBase, 'method'> {
  type: 'water';
  kind: 'river' | 'lake' | 'coast';
  /** Stable system id, e.g. 'yellow-river'. */
  systemId: string;
  phase: string;
  vf: Year;
  vt: Year;
  method: 'waypoints' | 'traced-from-raster' | 'modern-proxy';
  /** Waypoints for review, each with provenance. */
  waypoints: {
    name: string;
    lng: number;
    lat: number;
    confidence: Confidence;
    source?: SourceRef;
  }[];
  geomRef: { pkg: 'core' | 'osm'; fid: number };
}

/**
 * A canal, irrigation work, weir, seawall, plank road, dike or hub.
 *
 * @see docs/DATA.md §6
 */
export interface Work extends EntityBase {
  type: 'work';
  kind: 'canal' | 'irrigation' | 'weir' | 'seawall' | 'plank-road' | 'dike' | 'hub';
  builtBy?: string;
  built?: HistDate;
  lengthKm?: { min: number; max: number };
  laborers?: { min: number; max: number };
  /** Directly feeds the route graph. */
  status: {
    from: Year;
    to: Year;
    state: 'open' | 'silted' | 'seasonal' | 'blocked-by-yellow-river' | 'abandoned';
  }[];
  events: string[];
}

/**
 * One segment of a wall or border trench.
 *
 * @see docs/DATA.md §7
 */
export interface WallSegment extends EntityBase {
  type: 'wall';
  builder: string;
  builtFrom: Year;
  builtTo?: Year;
  period:
    | 'warring-states'
    | 'qin'
    | 'han'
    | 'northern-dynasties'
    | 'sui'
    | 'jin-jiehao'
    | 'ming'
    | string;
  /** Opposing polities, phrased neutrally. */
  context?: string[];
  lengthKm?: number;
  remains?: 'well-preserved' | 'partial' | 'ruins' | 'traces' | 'none' | 'unknown';
  structure?:
    | 'rammed-earth'
    | 'stone'
    | 'brick'
    | 'trench'
    | 'mountain-barrier'
    | 'river-barrier'
    | 'beacon-line';
  dynastyGuess?: { regime: string; method: 'gwa-buffer-2km'; reviewed: boolean };
  /** 同类同区单一来源：同一 period + 同一 1° 网格只能有一个 pkg（DATA §1.2 第 5′ 条）。 */
  geomRef: { pkg: 'osm' | 'core'; fid: number };
}

/**
 * A structure on a wall (tower, bastion, beacon, etc.).
 *
 * @see docs/DATA.md §7
 */
export interface WallStructure extends EntityBase {
  type: 'wall-structure';
  /** 2012 survey code, e.g. 352101 敌台、352102 马面、353201 烽火台. */
  typeCode: string;
  segmentId?: string;
}

/**
 * A mountain pass, defile, ford, fort or corridor.
 *
 * @see docs/DATA.md §7
 */
export interface Pass extends EntityBase {
  type: 'pass';
  kind: 'pass' | 'xing' | 'ford' | 'fort' | 'corridor';
  /** Split versions when the pass moved (函谷/阳平/玉门). */
  versions: { from: Year; to: Year; lng: number; lat: number; note?: string }[];
  cameraPreset: { center: [number, number]; zoom: number; pitch: number; bearing: number };
  profileLine: [number, number][];
  annotations: { at: number; text: string }[];
  whyHere: {
    kind: 'height-diff' | 'corridor-width' | 'only-route' | 'river-crossing';
    at: [number, number];
    label: string;
  }[];
  battles: string[];
}

/**
 * A military unit: zhen, lu, wei, suo, bao, fanzhen, duhufu, garrison,
 * tuntian or horse pasture.
 *
 * @see docs/DATA.md §7
 */
export interface MilUnit extends EntityBase {
  type: 'mil';
  kind:
    | 'zhen'
    | 'lu'
    | 'wei'
    | 'suo'
    | 'bao'
    | 'fanzhen'
    | 'duhufu'
    | 'garrison'
    | 'tuntian'
    | 'horse-pasture';
  troops?: { y: Year; lo: number; hi: number; source: SourceRef }[];
}

/**
 * A battle, campaign or siege with step-by-step choreography.
 *
 * @see docs/DATA.md §7
 */
export interface Campaign extends EntityBase {
  type: 'event';
  kind: 'battle' | 'campaign' | 'siege';
  date: HistDate | [HistDate, HistDate];
  sides: {
    regime: string;
    commander?: string;
    strength?: { lo: number; hi: number; source: SourceRef };
  }[];
  steps: {
    t: HistDate;
    side: number;
    action: string;
    from?: string;
    to?: string;
    routeRef?: string[];
    geom?: Geometry;
    confidence: Confidence;
    source: SourceRef;
  }[];
  /** Supply line / canal dependency is a first-class concern. */
  logistics?: { supplyLine?: LineString; note: string };
  outcome?: string;
}

/**
 * A node in the historical route graph.
 *
 * @see docs/DATA.md §8
 */
export interface RouteNode {
  id: string;
  name: string;
  wikidata?: string;
  versions: {
    from: Year;
    to: Year;
    lng: number;
    lat: number;
    kind: 'city' | 'station' | 'pass' | 'port' | 'ferry' | 'lock' | 'granary';
    polity?: string;
  }[];
  dwellH?: number;
}

/**
 * An edge in the historical route graph.
 *
 * @see docs/DATA.md §8
 */
export interface RouteEdge {
  id: string;
  a: string;
  b: string;
  mode:
    | 'road'
    | 'post'
    | 'river-down'
    | 'river-up'
    | 'canal'
    | 'sea'
    | 'portage'
    | 'ferry'
    | 'mountain-trail'
    | 'offroad';
  /** Multiple validity intervals, e.g. [[1289,1391],[1411,1855]]. */
  valid: [Year, Year][];
  lengthKm: number;
  climbM?: number;
  geomRef?: string;
  season?: {
    closedMonths?: number[];
    slowMonths?: Record<number, number>;
  };
  cost?: { grainPerTKm?: number; toll?: number };
  confidence: Confidence;
  sources: SourceRef[];
}

/**
 * A travel-speed rule in contemporary li per day.
 *
 * @see docs/DATA.md §8
 */
export type SpeedRule = {
  era: [Year, Year];
  mode: string;
  traveler: 'official' | 'courier' | 'merchant' | 'grain-barge' | 'army';
  load?: 'heavy' | 'empty';
  li: [number, number];
  source: SourceRef;
};

/**
 * Shared observation envelope for all series and point values.
 *
 * @see docs/DATA.md §9.1
 */
export interface Observation {
  dataset: string;
  entity?: { type: string; id: string };
  time: {
    y: Year;
    precision: 'year' | 'decade' | 'reign' | 'range';
    range?: [Year, Year];
  };
  value: {
    raw: number;
    unit: string;
    kind?: 'shipped' | 'arrived' | 'quota' | 'registered' | 'estimate';
  };
  /** Converted via UnitConv, expressed as an interval. */
  valueMetric?: { lo: number; hi: number; unit: string; method: string };
  definition?:
    'hu' | 'kou' | 'ding' | 'nankou' | 'zhuhu' | 'kehu' | 'registered' | 'scholar-estimate';
  /** Coverage of the statistic. */
  coverage?: string;
  source: SourceRef & { kind: 'primary' | 'secondary-compilation' | 'estimate' };
  confidence: Confidence;
  redistributable: boolean;
}

/**
 * An archaeological / historical metrological conversion.
 *
 * @see docs/DATA.md §9.5
 */
export interface UnitConv {
  quantity: 'length' | 'capacity' | 'weight' | 'area';
  unit: string;
  era: [Year, Year];
  system?: 'big' | 'small' | 'kuping' | 'caoping' | 'guanping';
  si: { lo: number; hi: number; unit: string };
  /** How the SI figures were obtained (numbers.ts). */
  method?: string;
  source: SourceRef;
}

/**
 * A price observation for one good.
 *
 * @see docs/DATA.md §9.5
 */
export interface PricePoint extends Observation {
  good: 'rice' | 'millet' | 'wheat' | 'silk' | 'salt' | 'cloth' | string;
  perUnit: string;
  currency: '文' | '贯' | '两银' | '钞' | '绢匹' | '克银';
  region?: string;
}

/**
 * A historical exchange-rate interval.
 *
 * @see docs/DATA.md §9.5
 */
export interface ExchangeRate {
  y: Year;
  region?: string;
  from: string;
  to: string;
  lo: number;
  hi: number;
  source: SourceRef;
}

/**
 * A currency in circulation.
 *
 * @see docs/DATA.md §9.5
 */
export interface Currency {
  id: string;
  name: string;
  era: [Year, Year];
  regionGeomRef?: string;
  weightG?: { lo: number; hi: number };
  note?: string;
}

/**
 * Record shape for each package's SOURCES.json.
 *
 * @see docs/TASKS_FOR_OPENCODE.md §0.3
 */
export interface SourcesRecord {
  file: string;
  sources: {
    id: string;
    license: string;
    url?: string;
    version?: string;
    sha256?: string;
    tracedFrom?: string;
  }[];
  builtAt: string;
  script: string;
}

/**
 * A package's SOURCES.json file.
 *
 * @see docs/TASKS_FOR_OPENCODE.md §0.3
 */
export type SourcesJson = SourcesRecord[];

export type { Geometry, LineString };
