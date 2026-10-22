# 舆图千年 · 数据文档（来源 · 许可 · 模型 · 流水线）

> 与 [`DESIGN.md`](DESIGN.md) 配套。调研原始记录见 [`docs/research/`](research/)。
> 年份约定：历史纪年整数，公元前为负，**无 0 年**（前 1 年之后是 1 年）；区间一律 **[validFrom, validTo)** 半开（TGAZ 闭区间 `end` 入库时 +1）。

## 目录
1. 数据包与许可分层
2. 实体通用字段（来源、置信度）
3. 政区单元：版本、谱系、几何（县积木法）
4. 政权与疆域切片
5. 纪年：年号表、查询与解析规格、单元测试
6. 水系、运河、海岸线
7. 长城、关隘、军事
8. 路网与路线规划
9. 经济序列、物价与货币换算
10. 环境与灾害
11. 构建流水线与校验
12. 来源总表（指向 research/）

---

## 1. 数据包与许可分层
代码 MIT；数据按来源许可**分包发布**，避免把不兼容的许可混进同一数据库：

| 数据包（`public/data/<pkg>/`） | 内容 | 主要来源 | 发布许可 |
|---|---|---|---|
| `core` | 政权、疆域切片、实体元数据（自建）、专题、色板 | 自建（参考公开史籍）、Natural Earth（CC0）、geoBoundaries（CC BY 4.0/ODbL 视国别，中国 ADM2 为 CC BY 4.0？以 research 为准） | **CC BY-NC 4.0** |
| `admin` | 政区单元版本、谱系、治所点、县积木面 | TGAZ（CC BY-NC 4.0）、CBDB（CC BY-NC-SA 4.0）派生 | **CC BY-NC-SA 4.0**（因 CBDB SA） |
| `eras` | 年号/帝王纪年月表 | DDBC 時間規範資料庫（CC BY-SA 3.0）+ 公版史籍年表 | **CC BY-SA 3.0**（独立文件，不与 NC 数据合并） |
| `osm` | 长城、运河等取自 OSM 的几何 | OpenStreetMap（ODbL 1.0） | **ODbL 1.0**（派生数据库），渲染图须署名 “© OpenStreetMap contributors” |
| `econ` | 价格、工资、户口序列 | IISH/GPIH（CC BY-SA 4.0）、Maddison（CC BY 4.0）、自录史籍数字 | 按序列标注；混合 SA 序列的文件以 **CC BY-SA 4.0** 发布 |
| `env` | 灾害、气候 | REACHES（NOAA，公有领域）等 | CC0 / 按源 |
| 外部不入库 | DEM 瓦片（Mapterhorn，CC BY 4.0，运行时请求）、可选底图 | — | 运行时署名 |
| **不得公开** | CHGIS V6 整层（EULA 禁止整层再分发）、Hartwell 数据、清代粮价资料库原始数据 | — | 仅本地 `data-private/`（.gitignore），构建产物不得包含其几何；只有取得书面许可后才可改变 |

每个包含 `LICENSE.md` 与 `SOURCES.json`；应用内“关于数据”页由 `SOURCES.json` 自动生成；地图右下角署名随启用图层动态变化。

## 2. 实体通用字段
```ts
type Year = number;                 // 无 0 年
type Confidence = 'high' | 'medium' | 'low';
interface SourceRef {
  id: string;                       // 'tgaz', 'cbdb', 'ddbc-time', 'osm', 'hanshu-dili', ...
  locator?: string;                 // 记录 id / 卷页 / URL
  quote?: string;                   // ≤ 200 字原文
  license: string;                  // SPDX 风格
}
interface EntityBase {
  id: string;                       // `${type}:${slug}`，全站唯一，稳定
  type: EntityType;
  name: string;                     // 简体主名
  nameTrad?: string;                // 繁体
  altNames?: { name: string; kind: 'alias'|'formal'|'colloquial'|'foreign'; from?: Year; to?: Year }[];
  validFrom?: Year; validTo?: Year; // 存续
  approxStart?: boolean; approxEnd?: boolean; // 先秦“约”
  present?: string;                 // 今地，如“今浙江杭州市”
  presentPlaceIds?: string[];       // 对应今政区 place:cn-xxxxxx
  confidence: Confidence;
  sources: SourceRef[];
  tags?: string[];
}
```

## 3. 政区单元
### 3.1 版本模型
一个“单元版本” = 名称、通名、层级、上级、治所在一段时间内都不变的记录；任何一项变化产生新版本。版本之间用**变动事件**连接。
```ts
interface UnitVersion extends EntityBase {
  type: 'unit';
  tgazId?: string;                  // hvd_xxxxx
  cbdbAddrId?: number;
  level: 'regime-direct' | 'r1' | 'r2' | 'county' | 'sub';   // 统一层级
  generic: string;                  // 通名：县/州/郡/府/路/道/省/军/监/厅/卫/都护府/侯国…
  regimeId: string;                 // 所属政权（版本内不变；改朝换代视为新版本或 reparent 事件）
  parents: { id: string; from: Year; to: Year }[]; // 上级版本（可多段，版本内改隶允许）
  seat?: { lng: number; lat: number; confidence: Confidence; presentLocation?: string };
  geomRef?: { pkg: 'admin'; fid: number; method: GeomMethod; confidence: Confidence };
  lineageKey: string;               // 同一“地方”的谱系键（见 3.2）
}
type GeomMethod = 'county-blocks' | 'voronoi-in-parent' | 'buffer-point' | 'digitized' | 'none';

interface UnitChange {
  id: string; year: Year; month?: number; day?: number;
  kind: 'create' | 'rename' | 'reparent' | 'split' | 'merge' | 'abolish' | 'restore' | 'relocate-seat' | 'upgrade' | 'downgrade';
  from: string[]; to: string[];     // 版本 id
  note?: string;                    // ≤ 60 字，例“避唐国号改唐为塘”
  sources: SourceRef[];
}
```
### 3.2 谱系（lineage）
- `preceded by`（TGAZ）与 `ADDR_BELONGS_DATA`（CBDB）构建有向图；**反向索引**生成“去向”。
- `lineageKey`：以今县级政区为锚（治所点落在哪个今县级单元），同一锚内按时间排序的版本构成“这个地方的名字史”；同地多县（山阴/会稽、钱塘/仁和）都挂在同一锚下，泳道显示为并行条。
- 断档（如山阴县 589–620 省入会稽县）由“版本缺口 + 同锚他县存续”自动推断为 `merge`/`restore`，置信度 medium，需人工复核清单。
- TGAZ 1820/1911 断面记录与时间序列记录按（名称、通名、治所距离 < 5 km、时间重叠）合并。

### 3.3 几何：现代县积木法（county blocks）
没有可公开再分发的历史县界面，因此：
1. **积木**：今县级政区面（geoBoundaries CHN ADM2/ADM3，或其他许可合适的县界；以 research A 结论为准）共约 2,800 块，再按需切分为更细的“乡镇积木”（可选，M6）。
2. **分配**：对每个年份断点 y，把每块积木分配给“治所最近（在同一上级/同一政权范围内）的历史县版本”：先按州府面（若有）约束，再在其内做**治所 Voronoi**，以积木质心归属；积木内含多个治所时，用 Voronoi 直接切割积木（`d3-delaunay` + `@turf/intersect`）。
3. **合并**：同一版本的积木 dissolve（mapshaper `-dissolve2`）→ 县面；县面 dissolve 得州府面，再得一级面；与疆域切片求交裁剪边疆。
4. **版本化**：只在“分配结果发生变化”的年份断点生成新面；面带 `vf/vt`。
5. **置信度**：`county-blocks` 方法统一为 medium（边界示意，治所 high），UI 在县级 LOD 显示“县界为近似”。
6. 若取得 CHGIS 授权，可把 `digitized` 几何（CHGIS 州府面）替换进来，作为 high。

## 4. 政权与疆域切片
沿用 v1 的 `Regime`/`Slice` 模型（v1 内容已移入本节，字段名不变），补充：
- 时间起点前移至商（约前 1600）；先秦政权与诸侯国（商、西周、周王畿、春秋十二诸侯、战国七雄等）作为 `regime`，疆域为 `low` 置信度示意面，核心为**都城/封国点**（殷墟、郑州商城、偃师商城、丰镐、成周洛邑、齐临淄、鲁曲阜、晋新田、楚郢、秦雍/栎阳/咸阳……），这些点 `confidence` 由考古定位决定（多为 high）。
- 疆域切片与政区面一致性：县级面一律裁剪到其所属政权在该年的疆域内；疆域切片优先由一级政区面 dissolve 得出（有政区数据的时期），无政区数据的时期（草原、先秦）才用手绘示意面。

## 5. 纪年
### 5.1 数据模型
```ts
interface Dynasty { id: string; name: string; parentId?: string; kind: 'central'|'regional'|'frontier'|'foreign-in-china' }
interface Ruler { id: string; dynastyId: string; title: string; /* 周宣王 / 唐太宗 / 秦王政 */ personalName?: string }
interface EraSpan {
  id: string;                       // 'tang-zhenguan'
  dynastyId: string; rulerId: string;
  kind: 'nianhao' | 'regnal';       // 年号 / 帝王（诸侯）纪年
  name: string;                     // '贞观' 或 '周宣王'（regnal 时为纪年主体）
  startJdn: number; endJdn: number; // 首月首日 / 末月末日（儒略日数），来自 DDBC 月表
  startYear: Year; startMonth?: number; startLeap?: boolean; // 便于显示
  endYear: Year; endMonth?: number;
  firstYearNumber: number;          // 通常 1；regnal 可为即位元年
  approx?: boolean;                 // 前841前
  note?: string;
  sources: SourceRef[];
}
interface MonthRow { eraId: string; yearNo: number; month: number; leap: boolean; startJdn: number; days: 29|30; ganzhiDay?: string }
```
来源与优先级：DDBC 月表（CC BY-SA 3.0，自秦始皇二十七年起逐月）> 史记十二诸侯年表 / 六国年表（公版原典，前 841–前 221 诸侯纪年，手工录入）> 夏商周断代工程年表（前 841 前，`approx=true`）。CBDB `NIAN_HAO`（年粒度）只作交叉校验，不并入发布文件（许可不兼容）。

### 5.2 查询函数规格
```ts
// 某公元年内所有在用纪年（含年中改元），按“重要度”排序
eraLabelsForYear(y: Year, opts?: { focusRegimeId?: string; includeFeudal?: boolean }): EraLabel[];
interface EraLabel {
  dynasty: string; era: string; yearNo: number;  // '后周','显德',2
  text: string;                                   // '后周显德二年'
  fromMonth?: number; toMonth?: number;           // 年内部分区间（农历月）
  approx: boolean; kind: 'nianhao'|'regnal';
}
ganzhiOfYear(y: Year): string;                    // 955 → '乙卯'；-841 → '庚申'
parseYearInput(s: string): { year: Year; candidates?: EraLabel[] } | { error: string };
formatYear(y: Year, style?: 'cn'|'bc'): string;   // -221 → '前221年'
```
- “公元年 ↔ 农历年”对齐：以农历年（正月朔）所在公元年为准；年号 N 年覆盖的公元年 = 其正月朔所在公元年；年中改元按月表拆分。
- 排序：焦点政权 > 中原王朝 > 面积大者；吴越、荆南等奉中原正朔的政权显示“行后周正朔”。

### 5.3 必须通过的单元测试（`src/lib/era/era.test.ts`）
| 输入 | 期望（必须包含） |
|---|---|
| `eraLabelsForYear(1582)` | 明 万历十年；干支 壬午 |
| `627` | 唐 贞观元年（正月起） |
| `626` | 唐 武德九年（全年；贞观改元在次年正月） |
| `955` | 后周 显德二年、南唐 保大十三年、辽 应历五年、后蜀 广政十八年、南汉 乾和十三年、北汉 乾祐八年（沿用后汉年号）|
| `1644` | 明 崇祯十七年、清 顺治元年、大顺 永昌元年、南明 弘光（元年未改元前为崇祯十七年，五月福王监国、次年改元弘光 → 1644 显示“崇祯十七年”于南明行）、大西 大顺元年 |
| `-221` | 秦王政二十六年（备注：是年称始皇帝）；周已亡（前 256）不出现 |
| `-841` | 共和元年（周）；`approx=false` |
| `-842` | `approx=true`（周厉王三十七年，约） |
| `-722` | 周平王四十九年；`includeFeudal` 时含 鲁隐公元年 |
| `-140` | 汉 建元元年 |
| `1` | 汉 元始元年 |
| `parseYearInput('万历十年')` | 1582 |
| `parseYearInput('贞观三年')` | 629 |
| `parseYearInput('建元元年')` | 候选 ≥ 2（汉武帝 前140、前秦苻坚 365 …） |
| `parseYearInput('前221')`/`'-221'` | -221 |
| `formatYear(-1)` 与 `formatYear(1)` 相邻 | 无 0 年 |
注：南明、大西等细节以 DDBC 月表为准，测试期望值写入 `tests/fixtures/era-expect.json` 并附来源。

## 6. 水系、运河、海岸线（详细来源见 research/B）
```ts
interface WaterPhase extends EntityBase {
  type: 'water'; kind: 'river' | 'lake' | 'coast';
  systemId: string;                 // 'yellow-river'
  phase: string;                    // '1128-1855 夺淮期'
  geomRef: { pkg: 'core'|'osm'; fid: number };
}
interface Work extends EntityBase {   // 运河、渠、堰、海塘、栈道
  type: 'work'; kind: 'canal'|'irrigation'|'weir'|'seawall'|'plank-road'|'dike';
  builtBy?: string; builtYear?: Year; abandonedYear?: Year;
  lengthKm?: { min: number; max: number };
  laborers?: { min: number; max: number };
  events: string[];                 // event ids（开凿、疏浚、改线、淤废）
}
```
分期原则：主要河流（黄河、淮河、长江下游、海河水系）与湖泊（云梦泽、彭蠡/鄱阳、洞庭、太湖、巨野泽/梁山泊、洪泽湖、南四湖）按改道/形成年份分期，几何以今河道为基础 + 文献示意改绘，默认 `low/medium`。

## 7. 长城、关隘、军事（详见 research/B）
```ts
interface WallSegment extends EntityBase {
  type: 'wall'; builder: string /* regime id */; builtFrom: Year; builtTo?: Year;
  against?: string[];               // ['xiongnu','rouran','tujue','mongol']
  lengthKm?: number; remains?: 'well-preserved'|'partial'|'ruins'|'traces'|'none'|'unknown';
  structure?: 'rammed-earth'|'stone'|'brick'|'trench'|'beacon-line';
  geomRef: { pkg: 'osm'|'core'; fid: number };
}
interface Pass extends EntityBase {
  type: 'pass'; kind: 'pass'|'xing'|'ford'|'fort';
  cameraPreset: { center: [number,number]; zoom: number; pitch: number; bearing: number };
  profileLine: [number, number][];  // 2–5 点
  whyHere: { kind: 'height-diff'|'corridor-width'|'only-route'|'river-crossing'; at: [number,number]; label: string }[];
  battles: string[];
}
interface MilUnit extends EntityBase { type: 'mil'; kind: 'zhen'|'wei'|'suo'|'fanzhen'|'duhufu'|'garrison'; troops?: { year: Year; min: number; max: number; source: SourceRef }[] }
interface MilEvent extends EntityBase { type: 'event'; kind: 'battle'|'campaign'|'siege'; date: { y: Year; m?: number; d?: number }; sides: { regime: string; commander?: string; strength?: [number,number] }[]; outcome?: string; moves?: { side: number; path: [number,number][]; t0: number; t1: number }[] }
```

## 8. 路网
```ts
interface RouteNode { id: string; kind: 'seat'|'station'|'pass'|'port'|'ferry'|'junction'; lng: number; lat: number; vf: Year; vt: Year; dwellH?: number }
interface RouteEdge {
  id: string; a: string; b: string; vf: Year; vt: Year;
  mode: 'road'|'post-road'|'river'|'canal'|'sea'|'plank-road'|'track';
  km: number; downstreamOf?: 'a'|'b';   // 河流上下水
  seasonal?: { closedMonths?: number[]; slowMonths?: number[] };
  sources: SourceRef[]; confidence: Confidence;
}
// 速度表（km/日，[保守, 乐观]），可按时代覆盖
const SPEED = { official: { road: [50, 80], 'post-road': [80, 200 /* 急递 */], river: [30, 60], canal: [25, 45], sea: [60, 150], 'plank-road': [20, 35] },
                merchant: { road: [30, 40], river: [25, 50], canal: [20, 40], sea: [50, 120] },
                grain: { canal: [15, 30], river: [15, 35], sea: [50, 100] },
                army: { road: [20, 35], river: [20, 40] } };
```
序列化：每个“时代断面”（如 汉 2、唐 742、宋 1100、元 1300、明 1580、清 1820）一份 `graph/{y}.bin`（节点 Float32 坐标 + Int32 索引 + 边属性），查询年份取最近断面再按 vf/vt 过滤。兜底：中国范围 5 km 坡度代价栅格（DEM 预计算，Uint8，~1 MB）。参考模型：Stanford ORBIS（CC BY 3.0）。

## 9. 经济序列、物价与货币（详见 research/C）
```ts
interface Series { id: string; name: string; unit: string; entity?: string; regionScope?: string;
  points: { y: Year; v?: number; lo?: number; hi?: number; confidence: Confidence; source: SourceRef }[] }
interface UnitConv { quantity: 'length'|'capacity'|'weight'|'area'; unit: '尺'|'升'|'斗'|'石'|'斤'|'两'|'亩'; from: Year; to: Year; si: { lo: number; hi: number }; source: SourceRef }
interface PricePoint { y: Year; region?: string; good: 'rice'|'millet'|'wheat'|'silk'|'salt'|...; unit: string; currency: '文'|'贯'|'两银'|'钞'|'绢匹'; lo: number; hi: number; source: SourceRef; confidence: Confidence }
interface ExchangeRate { y: Year; region?: string; from: string; to: string; lo: number; hi: number; source: SourceRef }
```
换算方法（输出区间 = 各方法结果的并集，标注各方法）：
1. **米价法**：历史价格 → 折合当时米量（用同期同地米价）→ 单位换算为今 kg → × 今米价区间（取 2024 零售 4–9 元/斤，参数化）。
2. **工资法**：历史价格 / 同期非技术劳工日工资 → 折合“劳动日” → × 今非技术劳工日工资区间。
3. **人均 GDP 法**（可选）：Maddison 人均 GDP 比值，只在有该年数据点时启用。
任何一步缺数据 → 该方法不出结果；三种方法都缺 → 显示“无可靠数据”。

## 10. 环境与灾害（详见 research/C）
REACHES（1368–1911 旱涝蝗等事件，公有领域）→ `event` 实体（kind: drought/flood/locust/famine），按县点；温度重建序列 → `series`。

## 11. 构建流水线与校验
```
scripts/
  fetch/      tgaz.ts（按 n 前缀遍历 + 详情抓取，限速 2 req/s，缓存到 data-raw/tgaz/）
              cbdb.ts（下载 SQLite → 抽取 ADDR_* / NIAN_HAO 到 data-raw/cbdb/*.json）
              ddbc-time.ts（下载 authority_time_chinese.zip → era 月表）
              osm.ts（Overpass 分 bbox 抽取长城/运河 → data-raw/osm/）
              geoboundaries.ts / naturalearth.ts / iish.ts / maddison.ts / reaches.ts
  build/      units.ts（版本化、谱系、合并 1820/1911 断面）
              blocks.ts（县积木分配与 dissolve，输出 GeoJSONSeq）
              tiles.sh（tippecanoe → pmtiles）
              eras.ts、graph.ts、series.ts、stories.ts、entities.ts（分片）
  validate/   lineage.ts（无环、区间连续、父子区间包含）、refs.ts（引用完整）、
              eras.ts（年号区间不重叠于同一政权、测试表）、colors.ts（色差）、
              licenses.ts（每个产物文件的来源许可集合 ⊆ 其包许可兼容集合）
```
`licenses.ts` 是硬性门禁：任何来自 `data-private/` 的字段出现在 `public/` 下即失败。

## 12. 来源总表
见 `docs/research/`：
- `research/A_admin_placenames_eras.md` — 政区/地名/年号（TGAZ、CHGIS、CBDB、DDBC、Wikidata 等）
- `research/B_geo_military_routes.md` — 河渠、长城、关隘、DEM、战役、路网
- `research/C_economy_prices.md` — 漕运、户口、赋税、贸易、物价货币、气候灾害
- `research/D_design_worker_probe_notes.md` — 设计主线的实测记录
